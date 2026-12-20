// Survey a proposed grade against the native 1 m desert lattice. All heights in the grid are cm.
const poiGrading=(()=>{
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
  function distance(x,y,poly){
    let inside=false, best=Infinity;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [a,b]=poly[j], [u,v]=poly[i], dx=u-a,dy=v-b;
      if((v>y)!==(b>y) && x<a+(y-b)*dx/dy) inside=!inside;
      const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);
      best=Math.min(best,(x-a-dx*t)**2+(y-b-dy*t)**2);
    }
    return inside ? 0 : Math.sqrt(best);
  }
  function survey(scene,obj,assets){
    const road=obj.asset===poiProject.street;
    const straight=road && (obj.roadShape??"straight")==="straight";
    const shapes=road ? poiRoads.strips(obj).map(strip=>poiRoads.polygon(strip).map(([x,y])=>{
      const p=poiRoads.world(obj,x,y);return [p.x,p.y];
    })) : [poiGenerator.footprint(obj,assets)];
    const base=scene.sculpt??Array(46*61).fill(0);
    const a=obj.yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const along=(x,y)=>(x-obj.x)*c+(y-obj.y)*s;
    const footprint=shapes.flat();
    const limits=footprint.map(([x,y])=>along(x,y));
    const left=Math.min(...limits),right=Math.max(...limits);
    const tile=poiSculpt.tile(scene);
    const terrain=p=>poiStock.height(tile,p.x,p.y)??0;
    const bottom=road ? 0 : poiProject.placementBounds(assets.get(obj.asset).bounds,obj)[2][0]/100;
    const level=obj.drape?terrain(obj):obj.z+bottom;
    const ends=road?poiRoads.ends(obj):[];
    const curved=road && ["left","right"].includes(obj.roadShape);
    const profile=curved ? poiRoads.strips(obj)[0].rows.map(([x,y])=>({t:x,z:terrain(poiRoads.world(obj,x,y))})) :
      Array.from({length:81},(_,i)=>{
        const t=left+(right-left)*i/80;
        return {t,z:terrain(poiRoads.world(obj,t))};
      });
    const cells=base.map((z,i)=>{
      const x=i%46-22.5,y=Math.floor(i/46)-30;
      return {x,y,i,z,t:along(x,y),d:Math.min(...shapes.map(poly=>distance(x,y,poly))),
        border:Math.abs(x)===22.5 || Math.abs(y)===30};
    });
    const outside=footprint.some(([x,y])=>Math.abs(x)>22.50001 || Math.abs(y)>30.00001);
    // Link only immediate neighbors. Their far endpoints must stay fixed.
    const links=[];
    if(road)for(const other of scene.objects){
      if(other===obj || other.asset!==poiProject.street || other.locked || other.hidden ||
         other.drape || (other.roadShape??"straight")!=="straight")continue;
      const points=poiRoads.ends(other);
      const matches=points.map(p=>ends.findIndex(e=>Math.hypot(p.x-e.x,p.y-e.y)<.015));
      if(matches.every(n=>n<0))continue;
      const a=other.yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
      const shape=poiRoads.polygon(poiRoads.strips(other)[0]).map(([x,y])=>{
        const p=poiRoads.world(other,x,y);return [p.x,p.y];
      });
      links.push({other,points,matches,shape,c,s});
    }
    function calculate(start,end,shoulder,blend,join=false){
      const grade=straight?(end-start)*100/obj.length:0;
      const mid=straight?(start+end)/2:start;
      const grid=base.slice(),changes=[];
      const linked=join?links.map(link=>{
        const [a,b]=link.matches.map((match,i)=>match<0?link.points[i].z:straight&&match===1?end:start);
        const slope=100*(b-a)/link.other.length;
        return {...link,slope,placement:{grade:clamp(slope,-30,30),z:(a+b)/2}};
      }):[];
      let cut=0,fill=0,fixed=false;
      for(const cell of cells){
        const {i,z,t,border,x,y}=cell;
        let d=cell.d, height=mid*100+grade*t;
        for(const link of linked){
          const {other,c,s,placement,slope}=link;
          const u=(x-other.x)*c+(y-other.y)*s, v=(y-other.y)*c-(x-other.x)*s;
          const dist=Math.hypot(Math.max(0,Math.abs(u)-other.length/2),Math.max(0,Math.abs(v)-other.width/2));
          const h=placement.z*100+u*slope;
          // At overlaps keep dirt below both paved surfaces.
          if(dist<d || dist===d && h<height){d=dist;height=h;}
        }
        if(d>=shoulder+blend)continue;
        const f=clamp((shoulder+blend-d)/blend,0,1);
        const target=clamp(Math.round(height),-2000,2000);
        if(border){if(d<=shoulder && Math.abs(target)>1)fixed=true;continue;}
        const dz=Math.round((target-z)*f*f*(3-2*f));
        if(!dz)continue;
        grid[i]=z+dz;
        changes.push({...cell,dz});
        if(dz>0)fill+=dz/100;else cut-=dz/100;
      }
      const placement=road ? {grade:clamp(grade,-30,30),z:mid,drape:false} : {z:mid-bottom};
      return {grid,cut,fill,changes,fixed,grade,mid,placement,linked};
    }
    return {shapes,road,straight,level,ends,profile,outside,terrain,calculate,links};
  }
  function render(plan,profile,survey,result){
    const ctx=plan.getContext("2d");
    ctx.fillStyle="#102338";ctx.fillRect(0,0,400,524);
    ctx.save();ctx.translate(200,262);ctx.scale(8,8);
    for(const {x,y,dz} of result.changes){
      ctx.fillStyle=dz>0?"#6ce8c7":"#ff9966";ctx.globalAlpha=Math.min(.96,.23+Math.abs(dz)/150);
      ctx.fillRect(x-.5,y-.5,1,1);
    }
    ctx.globalAlpha=1;ctx.lineWidth=.1;ctx.strokeStyle="#a4cfea35";ctx.beginPath();
    for(let i=-20;i<=20;i+=5){ctx.moveTo(i,-30);ctx.lineTo(i,30);}
    for(let i=-25;i<=25;i+=5){ctx.moveTo(-22.5,i);ctx.lineTo(22.5,i);}
    ctx.stroke();ctx.strokeStyle="#99c1de";ctx.strokeRect(-22.5,-30,45,60);
    ctx.lineWidth=.27;ctx.strokeStyle="#ffffff";ctx.fillStyle="#eaf4ff22";
    for(const shape of [...survey.shapes,...result.linked.map(l=>l.shape)]){
      ctx.beginPath();shape.forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath();ctx.fill();ctx.stroke();
    }
    if(survey.straight)for(const [i,p] of survey.ends.entries()){
      ctx.fillStyle="#ffce78";ctx.beginPath();ctx.arc(p.x,p.y,1.7,0,2*Math.PI);ctx.fill();
      ctx.fillStyle="#102338";ctx.font="bold 2.3px system-ui";ctx.textAlign="center";ctx.fillText(i?"B":"A",p.x,p.y+.8);
    }
    ctx.restore();
    const chart=profile.getContext("2d"), data=survey.profile;
    const design=p=>result.mid+result.grade*p.t/100;
    const levels=data.flatMap(p=>[p.z,design(p)]);
    const lo=Math.floor(Math.min(...levels)-.2),hi=Math.ceil(Math.max(...levels)+.2);
    const y=z=>16+125*(hi-z)/(hi-lo);
    chart.fillStyle="#102338";chart.fillRect(0,0,700,160);
    chart.font="17px system-ui";chart.fillStyle="#cee2f0";
    for(const z of [lo,(lo+hi)/2,hi]){
      chart.fillText(z+" m",8,y(z)+6);chart.fillRect(84,y(z),600,1);
    }
    for(const [fn,color] of [[p=>p.z,"#ffca76"],[design,"#6ce8c7"]]){
      chart.beginPath();chart.strokeStyle=color;chart.lineWidth=4;
      data.forEach((p,i)=>chart.lineTo(84+i*600/(data.length-1),y(fn(p))));chart.stroke();
    }
  }
  function open(scene,obj,assets,apply,corner=false){
    const data=survey(scene,obj,assets), $=id=>document.getElementById("grade-"+id);
    const dialog=$("dialog"),start=$("a"),end=$("b");
    $("title").textContent=corner?"Round corner":data.road?"Grade road":"Level foundation";
    $("apply").textContent=corner?"Apply corner":"Apply grade";
    $("name").textContent=data.road?poiProject.roadShapes[obj.roadShape??"straight"]+" · "+obj.length.toFixed(2)+" × "+obj.width+" m":assets.get(obj.asset).name;
    $("a-label").textContent=data.straight?"Start A (m)":"Level (m)";
    end.parentElement.hidden=$("sample").hidden=!data.straight;
    $("follow").checked=false;
    $("join").parentElement.hidden=!data.links.length;
    $("join").checked=corner;
    $("join").disabled=corner;
    $("join-label").textContent="Match adjoining straight roads ("+data.links.length+") · keep far ends fixed";
    let result;
    function update(){
      const inputs=[start,$("shoulder"),$("blend")];
      if(data.straight)inputs.push(end);
      $("apply").disabled=true;
      if(!inputs.every(el=>el.checkValidity())){
        $("warning").textContent="Use heights from −20 to 20 m, a 0–8 m shoulder and a 1–12 m blend.";
        return;
      }
      result=data.calculate(+start.value,+end.value,+$("shoulder").value,+$("blend").value,$("join").checked);
      const steepest=Math.max(Math.abs(result.grade),...result.linked.map(l=>Math.abs(l.slope)));
      const excessive=steepest>30.0000001;
      $("apply").disabled=excessive;
      $("percent").textContent=result.grade.toFixed(1)+"%";
      $("cut").textContent=result.cut.toFixed(1)+" m³";
      $("fill").textContent=result.fill.toFixed(1)+" m³";
      $("warning").textContent=[excessive?"Reduce all grades to 30% or less.":steepest>12?"Steep grade. Check it in game.":"",
        data.outside?"Footprint extends outside the plane.":"",
        result.fixed?"Outer edge stays at zero. Check the transition.":"",
        !excessive?result.changes.length+" terrain samples change. "+(result.linked.length?"Steepest grade "+steepest.toFixed(1)+"%.":"Other roads stay in place."):""].filter(Boolean).join(" ");
      render($("plan"),$("profile"),data,result);
    }
    const set=(a,b=a)=>{start.value=a.toFixed(2);end.value=b.toFixed(2);update();};
    $("sample").onclick=()=>set(...data.ends.map(data.terrain));
    $("level").onclick=()=>set(data.terrain(obj));
    $("zero").onclick=()=>set(0);
    $("apply").onclick=()=>{
      update();if($("apply").disabled)return;
      dialog.close();
      apply(result,$("follow").checked);
    };
    $("close").onclick=()=>dialog.close();
    dialog.oninput=update;
    if(data.straight && !obj.drape)set(data.ends[0].z,data.ends[1].z);
    else set(data.level);
    dialog.showModal();
  }
  return {survey,open};
})();
