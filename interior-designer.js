// The plan uses the shell's local XY axes. All distances shown to the user are world metres.
const poiDesigner=(()=>{
  const turn=(x,y,degrees)=>{
    const a=degrees*Math.PI/180;
    return [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
  };
  const round=v=>Math.round(v*1000)/1000;
  const range=values=>[Math.min(...values),Math.max(...values)];
  const overlaps=(a,b,gap=0)=>Math.abs(a.x-b.x)<a.rx+b.rx+gap && Math.abs(a.y-b.y)<a.ry+b.ry+gap;
  function floors(asset){
    const base=poiInteriors.meshGrid(asset);
    return [base,...base.levels.slice(1).map(z=>poiInteriors.meshGrid(asset,z)).filter(g=>g.cells.length>=32)];
  }
  function survey(grid){
    const {width:w,indoor,accessible,blocked,step}=grid;
    const walk=indoor.map((v,i)=>v&&!!accessible[i]);
    const portals=new Set(), clearance=new Set();
    const directions=[1,-1,w,-w];
    for(let i=0;i<walk.length;i++){
      if(!walk[i])continue;
      // A transition must actually cross open ground, not just be near an outside wall.
      if(directions.some(d=>!indoor[i+d]&&!blocked[i+d]&&grid.distance[i+d]>=0))portals.add(i);
      // Bridge short breaks in wall runs. Require open floor on both sides of the jambs.
      for(const d of [1,w]){
        const across=d===1?w:1;
        if(!blocked[i-d]||!blocked[i-2*d])continue;
        let n=1;
        while(n<=5&&walk[i+n*d])n++;
        if(n>5||!blocked[i+n*d]||!blocked[i+(n+1)*d])continue;
        const mid=i+Math.floor(n/2)*d;
        if(![-3,3].every(t=>walk[mid+t*across] &&
          (walk[i-d+t*across]||walk[i+n*d+t*across])))continue;
        for(let j=0;j<n;j++)portals.add(i+j*d);
      }
    }
    for(const i of portals)for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){
      const k=i+dx+dy*w;
      if(dx*dx+dy*dy<=9&&walk[k])clearance.add(k);
    }
    const labels=new Int32Array(walk.length).fill(-1),rooms=[];
    for(let i=0;i<walk.length;i++){
      if(!walk[i]||portals.has(i)||labels[i]!==-1)continue;
      const cells=[i];
      labels[i]=rooms.length;
      for(let j=0;j<cells.length;j++)for(const d of directions){
        const k=cells[j]+d;
        if(walk[k]&&labels[k]===-1&&!portals.has(k)){labels[k]=rooms.length;cells.push(k);}
      }
      const points=cells.map(grid.point);
      const [x0,x1]=range(points.map(p=>p[0])),[y0,y1]=range(points.map(p=>p[1]));
      const width=x1-x0+step,depth=y1-y0+step;
      const passage=Math.max(width,depth)>4*Math.min(width,depth)&&Math.min(width,depth)<=3;
      const midX=(x0+x1)/2,midY=(y0+y1)/2;
      const score=([x,y])=>(x-midX)**2+(y-midY)**2;
      const center=points.reduce((a,b)=>score(a)<score(b)?a:b);
      rooms.push({id:rooms.length,cells,width,depth,passage,center,area:cells.length*step*step});
    }
    return {walk,portals,clearance,labels,rooms:rooms.filter(r=>r.area>=1).sort((a,b)=>a.passage-b.passage||b.area-a.area)};
  }

  function plan(building,grid,assets,objects,above=Infinity){
    const {width:w,point,step,roof,floor,level}=grid;
    const [sx,sy,sz]=poiProject.scaleOf(building),base=building.z+level*sz;
    const local=p=>{
      const [x,y]=turn(p.x-building.x,p.y-building.y,-building.yaw);
      return [x/sx,y/sy];
    };
    const world=(x,y)=>{
      const [dx,dy]=turn(x*sx,y*sy,building.yaw);
      return {x:building.x+dx,y:building.y+dy};
    };
    const [x0,y0]=point(0);
    function index(x,y){
      const col=Math.round((x-x0)/step),row=Math.round((y-y0)/step);
      return col>=0&&col<w&&row>=0&&row<grid.depth ? col+row*w : -1;
    }
    const {walk,portals,clearance,rooms,labels}=survey(grid);
    const boxes=[];
    function footprint(o){
      const b=poiConstruction.box(o,assets,true);
      if(!b)return;
      const [x,y]=local(b.center),points=b.corners.map(local);
      const rx=Math.max(...points.map(p=>Math.abs(p[0]-x))),ry=Math.max(...points.map(p=>Math.abs(p[1]-y)));
      return {x,y,rx:Math.max(rx,.06),ry:Math.max(ry,.06),z:b.z,o};
    }
    for(const o of objects){
      if(o.id===building.id)continue;
      const b=footprint(o);
      if(!b||b.z[1]<base-.12||b.z[0]>=building.z+above*sz-.12)continue;
      const i=index(b.x,b.y);
      if(i<0||b.z[0]>=building.z+roof[i]*sz)continue;
      boxes.push(b);
    }
    const tile=(i,r=step/2)=>({x:point(i)[0],y:point(i)[1],rx:r,ry:r});
    const doors=[...clearance].map(i=>tile(i));
    const conflicts=boxes.filter(b=>b.z[0]<base+1.9&&doors.some(t=>overlaps(b,t)));
    function place(prop,x,y,z,yaw){
      const obj={asset:prop.id,x:0,y:0,z:0,scale:1,yaw,owner:building.id,layer:"furniture"};
      const b=poiConstruction.box(obj,assets);
      const p=world(x,y);
      return {...obj,x:round(p.x-b.center.x),y:round(p.y-b.center.y),z:round(z-b.z[0])};
    }
    // Reject changes that split an existing route or eliminate a doorway.
    function preservesRoutes(candidate,occupied){
      const blocked=b=>b.z[0]<base+1.9;
      const fixed=occupied.filter(blocked);
      const open=walk.map((v,i)=>v&&!fixed.some(b=>overlaps(b,tile(i),.16)));
      const reachable=extra=>{
        const seen=new Uint8Array(open.length),queue=[];
        const add=i=>{
          if(!seen[i]&&open[i]&&(!extra||!overlaps(extra,tile(i),.16))){seen[i]=1;queue.push(i);}
        };
        portals.forEach(add);
        for(let j=0;j<queue.length;j++)for(const d of [1,-1,w,-w])add(queue[j]+d);
        return seen;
      };
      const before=reachable(),after=reachable(candidate);
      return before.every((v,i)=>!v||after[i]||overlaps(candidate,tile(i),.16));
    }
    function furnish(room,props,anchor,wallOnly=false){
      const occupied=[...boxes],items=[];
      for(const prop of props){
        if(!prop?.bounds)continue;
        const choices=[];
        for(const angle of [0,90]){
          const yaw=building.yaw+angle;
          const [dx,dy,dz]=prop.bounds.map(([a,b])=>(b-a)/100);
          const rx=(angle?dy:dx)/Math.abs(sx)/2,ry=(angle?dx:dy)/Math.abs(sy)/2;
          const cols=Math.floor((rx+.124)/step),rows=Math.floor((ry+.124)/step);
          for(const i of room.cells){
            if(clearance.has(i))continue;
            const [x,y]=point(i),b={x,y,rx,ry};
            if(occupied.some(other=>overlaps(b,other,.22)))continue;
            let low=floor[i],high=low,ok=true;
            for(let u=-cols;u<=cols&&ok;u++)for(let v=-rows;v<=rows;v++){
              const j=i+u+w*v;
              if(labels[j]!==room.id||clearance.has(j)||(roof[j]-floor[i])*sz<dz+.12){ok=false;break;}
              low=Math.min(low,floor[j]);high=Math.max(high,floor[j]);
            }
            if(!ok||high-low>.08)continue;
            const edges=[cols+1,-cols-1,(rows+1)*w,-(rows+1)*w];
            const wall=edges.find(d=>grid.blocked[i+d]);
            if(wallOnly&&!wall)continue;
            const distance=anchor ? Math.hypot(x-anchor.x,y-anchor.y) : 0;
            const longSide=wall&&(Math.abs(wall)<w ? ry>=rx : rx>=ry);
            const score=(wall?3:0)+(longSide?1:0)-distance+(anchor?0:grid.distance[i]*.002);
            choices.push({...b,z:[building.z+high*sz],yaw,score});
          }
        }
        const best=choices.sort((a,b)=>b.score-a.score).find(b=>preservesRoutes(b,occupied));
        if(!best)continue;
        const obj=place(prop,best.x,best.y,best.z[0],best.yaw);
        items.push(obj);occupied.push(footprint(obj));
      }
      return items;
    }
    function shelf(prop,support,at){
      if(!support||!prop||!poiProject.previewGeometry(support.o.asset))return [];
      const {x,y}=at;
      const sample=p=>poiConstruction.levels(support.o,assets,p);
      const center=world(x,y);
      const zValues=sample(center);
      const shape=poiConstruction.box(place(prop,x,y,0,support.o.yaw),assets);
      const probes=shape.corners.map(p=>sample({x:center.x+.94*(p.x-center.x),y:center.y+.94*(p.y-center.y)}));
      const height=shape.z[1]-shape.z[0],results=[];
      for(const z of zValues){
        if(probes.some(hits=>!hits.some(h=>Math.abs(h-z)<.015)))continue;
        if([zValues,...probes].some(hits=>hits.some(h=>h>z+.015&&h<z+height+.02)))continue;
        if(z+height>building.z+roof[index(x,y)]*sz)continue;
        const obj=place(prop,x,y,z,support.o.yaw),bounds=footprint(obj);
        if(boxes.some(b=>b!==support&&overlaps(b,bounds,.01)&&b.z[1]>z+.005&&b.z[0]<z+height))continue;
        if(doors.some(t=>overlaps(t,bounds)))continue;
        results.push({z,obj});
      }
      return results;
    }
    return {grid,walk,portals,clearance,rooms,labels,boxes,conflicts,base,sx,sy,sz,footprint,index,furnish,shelf,world};
  }
  return {floors,survey,plan};
})();

function setupInteriorDesigner({assets,state,switchFloor,insert,inside,focus,frame}){
  const ui=name=>document.getElementById("room-"+name);
  const modal=ui("studio"),canvas=ui("plan"),ctx=canvas.getContext("2d");
  const theme=ui("theme"),mode=ui("mode"),prop=ui("prop"),zone=ui("zone"),story=ui("story"),tier=ui("tier");
  const props=[...assets.values()].filter(a=>a.category==="Props"&&a.bounds);
  const named=new Map(props.map(a=>[a.name,a]));
  const profiles=poiInteriors.profiles;
  for(const key of Object.keys(profiles))theme.add(new Option(key[0].toUpperCase()+key.slice(1),key));
  let plan,anchor,preview=[],view,tiers=[];
  const colors={selected:"#427670",clear:"#c08442",conflict:"#fa7869",item:"#90a3ba",preview:"#f5d488"};
  const metres=x=>x.toFixed(2)+" m";
  const selected=()=>plan.rooms.find(r=>r.id===+zone.value);
  function paint(){
    if(!modal.open||!plan)return;
    const {grid,walk,labels,clearance,boxes,conflicts,sx,sy}=plan;
    const {width,height}=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1;
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    const scale=Math.min((width-48)/(grid.width*grid.step*Math.abs(sx)),(height-48)/(grid.depth*grid.step*Math.abs(sy)));
    const [x,y]=grid.point(0),dx=scale*Math.abs(sx),dy=scale*Math.abs(sy);
    const left=(width-dx*grid.width*grid.step)/2,top=(height-dy*grid.depth*grid.step)/2;
    const tx=left+dx*(grid.step/2-x),ty=top+dy*(grid.step/2-y);
    view={dx,dy,tx,ty};
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle="#101c24";ctx.fillRect(0,0,width,height);
    ctx.strokeStyle="#233540";ctx.beginPath();
    if(scale<=0)return;
    for(let x=left;x<width;x+=scale){ctx.moveTo(x,0);ctx.lineTo(x,height);}
    for(let y=top;y<height;y+=scale){ctx.moveTo(0,y);ctx.lineTo(width,y);}
    ctx.stroke();
    const tileW=grid.step*dx,tileH=grid.step*dy;
    for(let i=0;i<walk.length;i++){
      if(!walk[i]&&!grid.blocked[i])continue;
      ctx.fillStyle=grid.blocked[i]?"#b7c4be":clearance.has(i)?colors.clear:labels[i]===selected()?.id?colors.selected:"#2b424f";
      ctx.fillRect(left+(i%grid.width)*tileW,top+Math.floor(i/grid.width)*tileH,tileW+.3,tileH+.3);
    }
    function drawBox(b,color){
      const x=tx+(b.x-b.rx)*dx,y=ty+(b.y-b.ry)*dy,w=2*b.rx*dx,h=2*b.ry*dy;
      ctx.fillStyle=color;ctx.strokeStyle="#13212d";
      ctx.fillRect(x,y,w,h);ctx.strokeRect(x,y,w,h);
      if(w>64&&h>17){
        ctx.fillStyle="#16262b";ctx.textAlign="center";ctx.font="600 11px Segoe UI";
        ctx.fillText(assets.get(b.o.asset).name,x+w/2,y+h/2+4,w-6);
      }
    }
    for(const b of boxes)drawBox(b,conflicts.includes(b)?colors.conflict:colors.item);
    plan.rooms.forEach((r,n)=>{
      if(r.area*dx*dy<2100)return;
      const [a,b]=r.center,px=tx+a*dx,py=ty+b*dy;
      ctx.fillStyle="#101c24";ctx.beginPath();ctx.arc(px,py,11,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=r===selected()?"#f5d488":"#dfebf3";ctx.textAlign="center";ctx.font="600 12px Segoe UI";
      ctx.fillText(n+1,px,py+4);
    });
    for(const o of preview)drawBox(plan.footprint(o),colors.preview);
    if(anchor){
      ctx.beginPath();ctx.arc(tx+anchor.x*dx,ty+anchor.y*dy,6,0,Math.PI*2);
      ctx.strokeStyle="white";ctx.lineWidth=2;ctx.stroke();
    }
    ctx.font="12px Segoe UI";ctx.fillStyle="#dfebf3";ctx.textAlign="left";
    ctx.fillRect(15,height-16,scale,2);ctx.fillText("1 m",15+scale+6,height-11);
    ctx.textAlign="right";ctx.fillText("Building axes",width-12,height-11);
  }
  function update(){
    const room=selected(),item=assets.get(prop.value);
    const {sx,sy}=plan;
    ui("size").textContent=room ? metres(room.width*Math.abs(sx))+" × "+metres(room.depth*Math.abs(sy))+"  ·  "+
      (room.area*Math.abs(sx*sy)).toFixed(1)+" m²" : "No usable room detected";
    const preset=mode.value==="preset",shelf=mode.value==="shelf";
    ui("theme-row").hidden=!preset;ui("prop-row").hidden=preset;ui("tier-row").hidden=!shelf;
    preview=[];
    let help="";
    if(shelf){
      const support=anchor&&plan.boxes.filter(b=>!b.o.hidden&&assets.get(b.o.asset)?.category==="Props"&&
        Math.abs(b.x-anchor.x)<=b.rx&&Math.abs(b.y-anchor.y)<=b.ry)
        .sort((a,b)=>b.z[1]-a.z[1])[0];
      tiers=anchor ? plan.shelf(item,support,anchor) : [];
      tier.replaceChildren(...tiers.map(({z},i)=>new Option(metres(z-plan.base)+" above floor",i)));
      tier.disabled=!tiers.length;
      if(tiers.length)preview=[tiers[0].obj];
      help=!support ? "Click an existing shelf or tabletop on the plan." :
        assets.get(support.o.asset).name+(tiers.length ? " · Choose a supported height." : " · No clear support here. Try another point or a smaller item.");
    }else if(room?.passage){
      help="Possible passage. Leave it clear or use manual placement in the viewport.";
    }else if(room){
      const choices=preset?profiles[theme.value].map(n=>named.get(n)):[item];
      preview=plan.furnish(room,choices,anchor,!preset);
      help=preset ? preview.length+" of "+choices.length+" pieces fit. " : "Click near the desired wall. ";
      help+=preview.length ? preview.map(o=>assets.get(o.asset).name).join(" · ") : "No clear fit found.";
    }
    ui("report").textContent=help;
    ready();
  }
  function ready(){
    const outside=preview.some(o=>!inside(o));
    ui("add").disabled=outside||!preview.length;
    ui("add").textContent=outside?"Outside project bounds":preview.length?"Add "+preview.length+(preview.length===1?" object":" objects"):"Add preview";
    paint();
  }
  function chooseMode(){
    const shelf=mode.value==="shelf";
    const choices=props.filter(a=>shelf ? a.bounds.every(([lo,hi])=>hi-lo<60) :
      /bench|shelf|chair|sofa|fridge|counter|bed |locker|desk|table |crate |cabinet|bookshelf|tyre rack/i.test(a.name));
    choices.sort((a,b)=>a.name.localeCompare(b.name));
    prop.replaceChildren(...choices.map(a=>new Option(a.name,a.id)));
    const initial=named.get(shelf?"Box 02":"Work Shelf 01");
    if(initial)prop.value=initial.id;
    update();
  }
  function refresh(keepZone=false){
    const {building,objects,floors,index}=state();
    anchor=null;
    const asset=assets.get(building.asset);
    plan=poiDesigner.plan(building,floors[index],assets,objects,floors[index+1]?.level);
    ui("building").textContent=asset.name;
    story.replaceChildren(...floors.map((g,i)=>new Option("Floor "+(i+1)+" · Z "+metres(building.z+g.level*plan.sz),i)));
    story.value=index;
    const last=zone.value;
    zone.replaceChildren(...plan.rooms.map((r,i)=>new Option((r.passage?"Passage ":"Room ")+(i+1)+" · "+(r.area*Math.abs(plan.sx*plan.sy)).toFixed(1)+" m²",r.id)));
    if(keepZone)zone.value=last;
    const access=ui("access");
    access.replaceChildren();
    access.classList.toggle("conflict",plan.conflicts.length>0);
    access.textContent=plan.conflicts.length ? plan.conflicts.length+" possible doorway obstructions" :
      plan.portals.size ? "No doorway conflicts detected" : "No doorway detected";
    for(const b of plan.conflicts){
      const button=document.createElement("button");
      button.textContent=(b.o.hidden?"Hidden · ":"Locate ")+assets.get(b.o.asset).name;
      button.disabled=!!b.o.hidden;
      button.onclick=()=>{modal.close();focus(b.o);};
      access.append(button);
    }
    update();
  }
  canvas.onclick=e=>{
    const {dx,dy,tx,ty}=view;
    const x=(e.offsetX-tx)/dx,y=(e.offsetY-ty)/dy,i=plan.index(x,y);
    const nearest=plan.rooms.find(r=>r.id===plan.labels[i]);
    if(nearest)zone.value=nearest.id;
    anchor={x,y};update();
  };
  new ResizeObserver(paint).observe(canvas);
  mode.onchange=chooseMode;
  story.onchange=()=>{switchFloor(+story.value);refresh();};
  tier.onchange=()=>{preview=[tiers[+tier.value].obj];ready();};
  zone.onchange=()=>{anchor=null;update();};
  theme.onchange=prop.onchange=update;
  ui("close").onclick=()=>{
    modal.close();
    const r=selected();
    if(r)frame({...plan.world(...r.center),z:plan.base+.7},
      Math.abs(r.width*plan.sx),Math.abs(r.depth*plan.sy));
  };
  ui("add").onclick=()=>{
    if(!preview.length||!preview.every(inside))return;
    insert(preview.map(o=>({...o,id:crypto.randomUUID()})),"Furnish interior");
    refresh(true);
  };
  return ()=>{
    const name=assets.get(state().building.asset).name;
    theme.value=/garage|repair/i.test(name)?"workshop":/diner/i.test(name)?"diner":/shop/i.test(name)?"shop":/house|trailer|motel/i.test(name)?"home":"storage";
    mode.value="preset";
    modal.showModal();refresh();
  };
}
