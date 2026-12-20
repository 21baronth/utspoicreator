// The five actors the PAK writer can create. Keep identity checks exact for modded actors.
const poiSpawn=(()=>{
  const ids={
    loot:"/Game/_ITEMS/_ItemSpawner/BP_ItemSpawner.BP_ItemSpawner_C",
    car:"/Game/_CARS/BP_NewCarSpawner.BP_NewCarSpawner_C",
    trailer:"/Game/_CARS/BP_TrailerSpawner.BP_TrailerSpawner_C",
    vending:"/Game/_OBJECTS/Vendings/BP_ObjectSpawner_Vending.BP_ObjectSpawner_Vending_C",
    secret:"/Game/_ITEMS/_ItemSpawner/BP_SandSecret_Spawner.BP_SandSecret_Spawner_C"
  };
  const keys=Object.keys(ids), types=new Map(keys.map(k=>[ids[k],k]));
  const kind=asset=>types.get(asset);
  const names={loot:"Loot",car:"Car",trailer:"Trailer",vending:"Vending",secret:"Buried secret"};
  const icons={loot:["◆","#79d3ff"],car:["C","#ffad70"],trailer:["T","#f8d976"],vending:["V","#84e2b0"],secret:["×","#d0a7ff"]};
  const tips={
    loot:"Always Spawn bypasses the ordinary roll. When refreshing a save, a matching item within 0.50 m counts as present. Moving or collecting it can let it return.",
    car:"One eligible car across the world. The loop and discovered models limit the pool. An existing undiscovered car can block a refresh. F6 Survival can preview locked models.",
    trailer:"One small trailer across the world, from loop 3. F6 Survival can bypass the loop requirement. An existing trailer still blocks a new one.",
    vending:"New worlds roll each machine separately. A refreshed save adds three units at each free spot and keeps existing stock.",
    secret:"New worlds roll these by chance. A refresh fills clear spots and keeps partial digs. Place on sand with room to dig. Fully dug secrets can return."
  };
  // Desktop/save_objects.py uses strict 3D distances in centimetres. Multiple car
  // or trailer sites are alternatives for one vehicle. Loot matching is against
  // existing save records only, never a minimum spacing between two markers.
  const vehicle=k=>k==="car"||k==="trailer";
  // Same progression as Desktop/save_objects.py. Existing and discovered models
  // are filtered only once the save is available.
  const cars=[[0,"Wrangel"],[2,"Cobra"],[4,"Farmer"],[8,"Varan"],[10,"Sparrow"],[14,"Hamster"],[16,"Bear"]];
  const pool=(mode,loop)=>cars.filter(([unlock])=>mode==="preview"||unlock<=loop).map(([,name])=>name);
  function spacing(a,b){
    if(!a||!b||a==="loot"||b==="loot")return 0;
    if(vehicle(a)&&vehicle(b))return a===b?0:4.5;
    if(vehicle(a)||vehicle(b))return 2.8;
    return a==="secret"&&b==="secret" ? .5 : 1;
  }
  function conflict(a,b){
    const limit=spacing(kind(a.asset),kind(b.asset));
    if(!limit || a===b || (a.id && a.id===b.id))return;
    const distance=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
    if(distance<limit)return {other:b,distance,limit};
  }
  const title=item=>item.name.replace(/^_?ITEM_/i,"").replace(/_C$/,"").replace(/_parent$/i,"")
    .replaceAll("_"," ").replace(/([a-z])([A-Z])/g,"$1 $2")+(item.fixed?" · fixed":"");
  const source=o=>o.lootRef??o.stockRef;
  const guaranteed=(o,table)=>o.alwaysSpawn??table[source(o)]?.always??false;
  const fmt=n=>n.toFixed(2)+" m";
  const gap=c=>names[kind(c.other.asset)]+" at "+fmt(c.distance)+" · need "+fmt(c.limit);
  const template=s=>poiStock.get(s.stockTile??"/Game/_MAPS/_PLACES/PLACE_08");
  function forScene(s){
    const tile=poiSculpt.tile(s),holes=new Set(poiTerrain.holes(s));
    const {width,depth}=s.plane;
    return inspect(s,template(s)?.loot??{},o=>{
      if(Math.abs(o.x)>width/2||Math.abs(o.y)>depth/2)return null;
      const col=Math.min(width-1,Math.floor(o.x+width/2)),row=Math.min(depth-1,Math.floor(o.y+depth/2));
      if(holes.has(row*width+col))return null;
      return tile?poiStock.height(tile,o.x,o.y):0;
    });
  }
  function inspect(scene,table,ground){
    const rows=[], counts=Object.fromEntries(keys.map(k=>[k,0])), index=new Map();
    let always=0,ordinary=0;
    const automatic=Object.values(table).some(x=>!x.always);
    for(const o of scene.objects){
      const k=kind(o.asset);
      if(!k)continue;
      const row={o,k,n:++counts[k],issues:[],hits:0};
      rows.push(row);index.set(o.id,row);
      if(k==="loot"){
        const ref=source(o),item=table[ref];
        row.always=guaranteed(o,table);
        row.item=item?title(item):ref!=null?"Missing item #"+ref:"Automatic mix";
        if(ref!=null&&!item)row.issues.push("Choose an item from this template");
        else if(!ref&&!automatic)row.issues.push("No automatic loot pool in this template");
        else if(row.always)always++;else ordinary++;
      }else{
        row.ground=ground(o);
        if(k==="secret"){
          if(row.ground==null)row.issues.push("No sand surface here");
          else if(Math.abs(o.z-row.ground)>.1)row.issues.push(fmt(Math.abs(o.z-row.ground))+(o.z>row.ground?" above":" below")+" sand");
        }
      }
    }
    // Index nearby sites only, so large scenes and generated loot stay inexpensive.
    const cells=new Map();
    function addHit(row,other,distance,limit){
      row.hits++;
      if(!row.closest || distance<row.closest.distance)row.closest={other,distance,limit};
    }
    for(const r of rows){
      if(r.k==="loot")continue;
      const x=Math.floor(r.o.x/4.5),y=Math.floor(r.o.y/4.5);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        for(const b of cells.get([x+dx,y+dy].join())||[]){
          const c=conflict(r.o,b.o);
          if(!c)continue;
          addHit(r,b.o,c.distance,c.limit);addHit(b,r.o,c.distance,c.limit);
        }
      }
      const key=[x,y].join();
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(r);
    }
    for(const r of rows)if(r.closest)r.issues.push(gap(r.closest)+(r.hits>1?" · +"+(r.hits-1)+" more":""));
    return {rows,index,counts,always,ordinary,attention:rows.filter(r=>r.issues.length).length};
  }
  // Mirrors save_loot.loot_roll before matching existing items in a checkpoint.
  function roll({always,ordinary},more){
    return always+Math.min(ordinary,1+Math.floor(ordinary/(more?2:3)));
  }
  const rings={
    car:[[4.5,"Trailer"],[2.8,"Vending / secret"]],
    trailer:[[4.5,"Car"],[2.8,"Vending / secret"]],
    vending:[[2.8,"Vehicles"],[1,"Vending / secret"]],
    secret:[[2.8,"Vehicles"],[1,"Vending"],[.5,"Secret"]]
  };
  function conditions(k,mode,loop){
    if(k==="loot")return "Ordinary roll";
    if(k==="trailer" && mode!=="preview" && loop<3)return "Unlocks at loop 3";
    if(vehicle(k))return k==="car"?"One eligible car worldwide":"Needs a trailer-free world";
    if(mode==="new")return "Chance per marker";
    return k==="secret"?"Clear sand only":"3 units if clear";
  }
  return {ids,keys,kind,names,icons,tips,spacing,conflict,title,source,guaranteed,fmt,gap,inspect,roll,rings,conditions,pool,template,forScene};
})();
