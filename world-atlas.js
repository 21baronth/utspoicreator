// Read-only map of a saved world. Slot numbers identify chunks, not PLACE_nn maps.
const poiWorldAtlas = (() => {
  const biome = id => id ? id.replace(/^biom(\d+)$/i,"Biome $1") : "Unknown biome";
  const isPoi = r => /^PLACE_\d{2}$/.test(r.place);
  const isShop = r => /^SHOP_/i.test(r.place);
  const meters = n => n>=1000 ? (n/1000).toFixed(1)+" km" : Math.round(n)+" m";
  function trace(chunks,origin,goal) {
    if(!origin || !goal)return null;
    const dist=p=>Math.hypot(p.x-origin.x,p.y-origin.y);
    const first=chunks.reduce((a,b)=>dist(a)<dist(b)?a:b);
    if(dist(first)>756*1.75)return null;
    const parent=new Map([[first.slot,null]]), queue=[first];
    for(const row of queue){
      if(row===goal){
        const path=[];
        for(let r=row;r;r=parent.get(r.slot))path.push(r);
        return {path:path.reverse(),distance:dist(first)+756*(path.length-1)};
      }
      for(const id of row.links)if(!parent.has(id)){
        parent.set(id,row);queue.push(chunks[id]);
      }
    }
    return null;
  }
  function odds(history,maps,id) {
    if(!history)return "POI history unavailable. No estimate.";
    if(history.includes(id))return "Excluded on the next map. This POI is in the saved history.";
    const pool=new Set([...Array.from({length:22},(_,i)=>"PLACE_"+String(i+1).padStart(2,"0")),...maps.keys()]);
    for(const name of history)pool.delete(name);
    if(!pool.has(id)||pool.size<8)return "No reliable estimate for this pool.";
    const pct=n=>(100*n/pool.size).toFixed(1)+"%";
    return pool.size+" eligible POIs · "+pct(6)+" for six slots or "+pct(8)+" for eight. Assumes this PAK, a uniform shuffle and More Places off.";
  }
  function plot(canvas, chunks, trip, destination, origin, focus, caption) {
    const ctx=canvas.getContext("2d"), w=canvas.width, h=canvas.height;
    const path=trip?.path??[], onPath=new Set(path), show=focus&&path.length;
    const visible=show?path:chunks;
    const points=origin?[...visible,origin]:visible;
    const xs=points.map(r=>r.x),ys=points.map(r=>r.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.max(...ys),bottom=Math.min(...ys);
    const scale=Math.min((w-210)/Math.max(right-left,1512),(h-210)/Math.max(top-bottom,1512));
    const xy=r=>[w/2+((left+right)/2-r.x)*scale,h/2+((top+bottom)/2-r.y)*scale];
    const gold="#ffca79",mint="#85e8cc",white="#ecf3f3",blue="#afceea",dark="#102735";
    const gap=756*scale,rad=Math.min(18,gap*.31);
    ctx.fillStyle=dark;ctx.fillRect(0,0,w,h);
    function line(a,b,color,width){
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    function label(x,y,str,size,color,align="center"){
      ctx.font="600 "+size+"px Segoe UI, sans-serif";ctx.textAlign=align;
      ctx.strokeStyle=dark;ctx.lineWidth=8;ctx.strokeText(str,x,y);ctx.fillStyle=color;ctx.fillText(str,x,y);
    }
    for(let i=0;i<w;i+=50)line([i,0],[i,h],"#1e3b49",1);
    for(let i=0;i<h;i+=50)line([0,i],[w,i],"#1e3b49",1);
    ctx.lineCap=ctx.lineJoin="round";
    for(const r of visible)for(const id of r.links)if(id>r.slot&&(!show||onPath.has(chunks[id])))
      line(xy(r),xy(chunks[id]),"#698697",11);
    path.forEach((p,i)=>{if(i)line(xy(path[i-1]),xy(p),gold,10);});
    if(origin&&path.length){
      ctx.setLineDash([9,10]);line(xy(origin),xy(path[0]),mint,5);ctx.setLineDash([]);
    }
    const hits=[];
    for(const r of visible){
      const [x,y]=xy(r),main=isPoi(r)||isShop(r)||r.direction||r.role==="START";
      hits.push([x,y,r]);
      ctx.fillStyle=isPoi(r)?gold:isShop(r)?"#dcafff":r.direction?blue:white;
      ctx.strokeStyle=dark;ctx.lineWidth=4;ctx.beginPath();
      if(r.direction)ctx.rect(x-rad,y-rad,2*rad,2*rad);
      else if(isShop(r)){ctx.moveTo(x,y-rad*1.25);ctx.lineTo(x+rad*1.25,y);ctx.lineTo(x,y+rad*1.25);ctx.lineTo(x-rad*1.25,y);ctx.closePath();}
      else ctx.arc(x,y,main?rad:7,0,Math.PI*2);
      ctx.fill();ctx.stroke();
      if(r===destination){
        ctx.beginPath();ctx.arc(x,y,rad+9,0,Math.PI*2);ctx.lineWidth=4;ctx.strokeStyle=gold;ctx.stroke();
      }
      if(main){
        ctx.fillStyle=dark;ctx.textAlign="center";ctx.font="bold "+Math.floor(rad*1.04)+"px Segoe UI";
        ctx.fillText(r.direction?r.direction[0]:isShop(r)?"S":isPoi(r)?r.place.slice(-2):"+",x,y+rad*.36);
      }
    }
    if(origin){
      const [x,y]=xy(origin);
      ctx.strokeStyle=mint;ctx.lineWidth=6;ctx.beginPath();ctx.arc(x,y,rad+4,0,2*Math.PI);ctx.stroke();
    }
    label(36,53,caption,32,white,"left");
    label(36,h-30,trip?meters(trip.distance)+"  ·  "+path.length+" chunks":"Route unavailable",29,gold,"left");
    label(w-36,h-30,"756 m grid   /   +Y ↑",27,blue,"right");
    return (u,v)=>{
      const dist=([x,y])=>Math.hypot(x-u*w,y-v*h);
      const hit=hits.reduce((a,b)=>dist(a)<dist(b)?a:b);
      if(dist(hit)<Math.max(32,rad+15))return hit[2];
    };
  }
  function open(survey,maps,initial,find) {
    const $=key=>document.getElementById("world-"+key);
    const dialog=$("atlas"), canvas=$("map"), menu=$("target"), from=$("from");
    const {chunks,player,template,loop,excluded}=survey;
    const entry=chunks.find(c=>c.role==="START"), exits=chunks.filter(c=>c.direction);
    const title=r=>r.direction?r.direction+" → "+biome(r.destination):
      r.place?(maps.get(r.place)||r.place):r.role==="START"?"Entry":r.road;
    let target=chunks[initial]??exits[0]??chunks[0],focus=false,hit;
    const summary=biome(survey.biome)+" · Loop "+loop+" · "+template+" · "+chunks.length+" chunks · "+chunks.filter(isPoi).length+" POIs";
    $("summary").textContent=summary;
    from.options[0].disabled=!player;from.options[1].disabled=!entry;
    from.value=player?"save":entry?"entry":"";
    menu.replaceChildren(...[...chunks].sort((a,b)=>rank(a)-rank(b)||a.slot-b.slot).map(r=>new Option("#"+r.slot+" · "+title(r),r.slot)));
    function rank(r){return r.direction?0:r.place?1:2;}
    function button(r){
      const b=document.createElement("button");b.textContent=title(r);
      b.onclick=()=>{target=r;render();};b.setAttribute("aria-pressed",String(r===target));return b;
    }
    function render(){
      const origin=from.value==="save"?player:entry,trip=trace(chunks,origin,target);
      const stops=trip?.path.filter(r=>r.place)??[];
      menu.value=target.slot;
      $("fit").disabled=!trip;
      $("fit").setAttribute("aria-pressed",String(!!trip&&focus));
      $("fit").textContent=focus&&trip?"Whole map":"Focus route";
      $("title").textContent=title(target);
      $("detail").textContent="#"+target.slot+" · "+target.road+" · X "+target.x+" m · Y "+target.y+" m"+
        (target.yaw!=null?" · "+((Math.round(target.yaw)%360+360)%360)+"°":"");
      $("trip").textContent=trip?meters(trip.distance)+" by road · "+trip.path.length+" chunks · "+stops.length+" stops":"No connected route from this start.";
      $("find").hidden=!isPoi(target);
      $("find").textContent=maps.size?"Select in Save Finder":"Use this road in Save Finder";
      $("exits").replaceChildren(...exits.map(button));
      if(!exits.length)$("exits").textContent="No matching exit locations in this template.";
      $("stops").replaceChildren(...stops.map(r=>{
        const b=button(r);b.textContent="#"+r.slot+" · "+title(r);return b;
      }));
      if(!stops.length)$("stops").textContent="No stops on this route.";
      const caption=biome(survey.biome)+"   /   "+template+"   /   #"+target.slot+"   "+title(target).slice(0,39);
      hit=plot(canvas,chunks,trip,target,origin,focus,caption);
    }
    $("history").textContent=excluded?.length?"Excluded from the next draw · "+excluded.map(x=>maps.get(x)||x).join(", "):
      excluded?"No saved exclusions.":"No exclusion list in this save.";
    $("odds-label").hidden=!maps.size;
    $("odds").replaceChildren(...Array.from(maps,([id,name])=>new Option(name+" · "+id,id)));
    $("odds").onchange=()=>{$("chance").textContent=maps.size?odds(excluded,maps,$("odds").value):
      "Add your custom PAK in Save Finder to estimate its chances on the next map.";};
    $("odds").onchange();
    $("close").onclick=()=>dialog.close();
    $("find").onclick=()=>{dialog.close();find(target.slot);};
    $("fit").onclick=()=>{focus=!focus;render();};
    menu.onchange=()=>{target=chunks[Number(menu.value)];render();};
    from.onchange=render;
    canvas.onclick=e=>{
      const b=canvas.getBoundingClientRect(),row=hit((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);
      if(row){target=row;render();}
    };
    function save(blob,suffix){
      if(!blob)return;
      const link=document.createElement("a");link.href=URL.createObjectURL(blob);
      link.download=template.replace(/[^a-z0-9_-]/gi,"_")+"-loop-"+loop+suffix;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }
    $("png").onclick=()=>canvas.toBlob(blob=>save(blob,"-route.png"));
    $("json").onclick=()=>save(new Blob([JSON.stringify({schema:"uts-world-survey",version:1,...survey},null,2)],{type:"application/json"}),".uts-survey.json");
    render();dialog.showModal();$("exits").querySelector("button")?.focus();
  }
  return {open,trace,odds};
})();
