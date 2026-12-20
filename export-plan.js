// Source indices stay in lineup order even when the installed manifest changes slot order.
const poiExportPlan=(()=>{
  const filename="UnderTheSand_POICreator_100_P.pak";
  const bytes=n=>n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(2)+" MB";
  const nameKey=p=>p.name.trim().toLowerCase();
  function nameProblem(project,projects){
    const key=nameKey(project);
    if(!key)return "Enter a name for this POI.";
    if(projects.some(p=>p!==project&&nameKey(p)===key))return "Duplicate name. Give each POI a distinct name.";
    return "";
  }
  function bundle(projects){
    return {schema:"uts-poi-lineup",version:1,projects};
  }
  function parseBundle(text){
    const data=JSON.parse(text);
    if(data?.schema!=="uts-poi-lineup"||data.version!==1||!Array.isArray(data.projects)||
       !data.projects.length||data.projects.length>77)throw new Error("Choose a saved lineup of 1–77 projects.");
    return data.projects.map(p=>poiProject.parse(JSON.stringify(p)));
  }
  function analyze(project,assets){
    const {objects,plane,stockTile}=project;
    const tile=poiStock.get(stockTile),blocks=[],notes=[];
    const reference=tile?.holes??[];
    if(stockTile&&(!poiProject.isStockPoi(stockTile)||!tile))blocks.push("World tiles are project only. Use Edit copy on a stock POI or start a flat plane.");
    else if(plane.width!==45||plane.depth!==60)blocks.push("Open this project in the editor and extract a 45 × 60 m area first.");
    if(project.holes&&(project.holes.length!==reference.length||project.holes.some((n,i)=>n!==reference[i])))
      blocks.push("Restore the original openings in Terrain before export.");
    if(!objects.length&&!project.sculpt)blocks.push("Place at least one supported object on this map.");
    if(objects.length>2000)blocks.push("Reduce this map to 2,000 placements or fewer.");
    const spawns=poiSpawn.forScene(project);
    const labels=new Map(),byId=new Map();
    const originals=new Map((tile?.placements??[]).map(o=>[o.stockRef,o]));
    const fields=["x","y","z","yaw","pitch","roll","scale","scaleX","scaleY","scaleZ"];
    const value=(o,key)=>o[key]??(key.startsWith("scale")?1:0);
    let roads=0,hidden=0,locked=0;
    for(const [i,o] of objects.entries()){
      const asset=assets.get(o.asset),road=o.asset===poiProject.street;
      labels.set(o.id,"#"+(i+1)+" · "+(road?"Road":asset?.name||o.asset));
      byId.set(o.id,o);
      if(o.hidden)hidden++;
      if(o.locked)locked++;
      if(road)roads++;
      if(o.asset.endsWith("_C")&&!poiSpawn.kind(o.asset)){
        const original=originals.get(o.stockRef);
        if(original?.asset!==o.asset||fields.some(k=>value(original,k)!==value(o,k)))
          notes.push({id:o.id,message:"Project-only actor. Restore the original transform or replace this actor."});
      }
    }
    for(const row of spawns.rows)for(const message of row.issues)notes.push({id:row.o.id,message});
    if(!blocks.length)notes.push(...poiEdit.validate(project,assets));
    return {blocks,notes,labels,byId,spawns,roads,hidden,locked,
      terrain:tile?.name??(project.sculpt?"Sculpted desert":"Flat desert")};
  }
  function review(project,projects,analysis,map){
    const blocks=[nameProblem(project,projects),...analysis.blocks].filter(Boolean);
    const unsupported=map?.unsupported??[];
    if(map?.error&&!unsupported.length&&!blocks.length)blocks.push(map.error);
    if(map?.error&&unsupported.length&&!map.error.includes("unsupported placement(s)"))blocks.push(map.error);
    const missed=new Set(unsupported.map(i=>i.id));
    const notes=analysis.notes.filter(n=>!missed.has(n.id));
    const issues=unsupported.map(i=>({id:i.id,message:i.reason,level:map.error?"Blocked":"Omitted"}));
    for(const n of notes)issues.push({...n,level:"Review"});
    return {blocks,issues,blocked:!!(blocks.length||map?.error),omitted:map&&!map.error?unsupported.length:0,
      warningCount:notes.length,missed};
  }
  function sitePlan(canvas,project,assets,issues){
    const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
    const {width,depth}=project.plane,scale=Math.min((w-28)/width,(h-28)/depth);
    const x=n=>w/2+n*scale,y=n=>h/2+n*scale;
    ctx.fillStyle="#102338";ctx.fillRect(0,0,w,h);
    ctx.fillStyle="#15446a";ctx.strokeStyle="#9ccce6";ctx.lineWidth=2;
    ctx.fillRect(x(-width/2),y(-depth/2),width*scale,depth*scale);
    ctx.strokeRect(x(-width/2),y(-depth/2),width*scale,depth*scale);
    const highlighted=new Map(issues.map(i=>[i.id,i.level==="Review"?"#ffc459":"#ff856c"]));
    const points=[];
    for(const o of project.objects){
      const road=o.asset===poiProject.street,k=poiSpawn.kind(o.asset);
      if(k||!assets.has(o.asset)&&!road){points.push(o);continue;}
      const color=highlighted.get(o.id)??(road?"#9fb2cc":"#d2edf9");
      const shapes=road?poiGenerator.strips(o):[poiGenerator.footprint(o,assets)];
      ctx.fillStyle=color+"4a";ctx.strokeStyle=color;ctx.lineWidth=1.4;
      for(const shape of shapes){
        ctx.beginPath();
        shape.forEach(([a,b],i)=>i?ctx.lineTo(x(a),y(b)):ctx.moveTo(x(a),y(b)));
        ctx.closePath();ctx.fill();if(!road)ctx.stroke();
      }
    }
    for(const o of points){
      ctx.fillStyle=highlighted.get(o.id)??"#72eed2";
      ctx.beginPath();ctx.arc(x(o.x),y(o.y),5,0,Math.PI*2);ctx.fill();
    }
  }
  return {filename,bytes,nameProblem,bundle,parseBundle,analyze,review,sitePlan};
})();
