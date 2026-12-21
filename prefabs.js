// Portable selections contain placement instructions only. IDs and ownership
// are local to a single copy. No stock actor identity may cross projects.
const poiPrefabs=(()=>{
  const street=poiProject.street;
  const fields=["id","asset","x","y","z","yaw","pitch","roll","scale","scaleX","scaleY","scaleZ",
    "length","width","roadType","roadShape","grade","drape","owner","layer","group","groupName","lootRef","alwaysSpawn"];
  const cleanName=s=>typeof s==="string"?s.replace(/[\x00-\x1f]/g," ").trim().slice(0,60):"";
  function entry(data){
    const name=cleanName(data?.name),anchor=data?.anchor;
    if(!name||!anchor||!["x","y","z"].every(k=>Number.isFinite(anchor[k])&&Math.abs(anchor[k])<=50000))
      throw Error("Give the prefab a name and a valid anchor.");
    if(!Array.isArray(data.items)||!data.items.length||data.items.length>2000)
      throw Error("A prefab needs between 1 and 2,000 placements.");
    const items=data.items.map(o=>{
      if(!o||typeof o!=="object")throw Error("Invalid prefab placement.");
      const item=Object.fromEntries(fields.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
      if(o.modules!==undefined){
        if(!Array.isArray(o.modules)||o.modules.length>8||o.modules.some(n=>!cleanName(n)))
          throw Error("Nested sets support up to eight levels.");
        item.modules=o.modules.map(cleanName);
      }
      for(const k of ["owner","layer","group","groupName"])if(item[k]!==undefined&&typeof item[k]!=="string")
        throw Error("Invalid group or interior reference.");
      if(Math.abs(item.z)>50000||["yaw","pitch","roll"].some(k=>Math.abs(item[k]??0)>1e6))
        throw Error("Invalid prefab height or angle.");
      if(poiSpawn.kind(item.asset)==="loot"&&o.stockRef!=null)item.lootRef??=o.stockRef;
      return item;
    });
    poiProject.parse(JSON.stringify({...poiProject.create(name,100000,100000),objects:items}));
    const ids=new Set(items.map(o=>o.id));
    for(const o of items)if(!ids.has(o.owner)||o.owner===o.id){delete o.owner;delete o.layer;}
    const {x,y,z}=anchor;
    const result={name,anchor:{x,y,z},items,...(typeof data.template==="string"?{template:data.template}:{})};
    if(data.ports!==undefined){
      if(!Array.isArray(data.ports)||data.ports.length>32)throw Error("Use up to 32 connection points.");
      const seen=new Set();
      result.ports=data.ports.map(p=>{
        const name=cleanName(p?.name);
        if(!name||seen.has(name.toLowerCase())||![p.x,p.y,p.z,p.yaw].every(n=>Number.isFinite(n)&&Math.abs(n)<=50000))
          throw Error("Use unique connection names and valid coordinates.");
        seen.add(name.toLowerCase());
        return {name,x:p.x,y:p.y,z:p.z,yaw:p.yaw%360};
      });
    }
    return result;
  }
  function capture(scene,items,primary,name,height){
    const {x,y}=primary;
    return entry({name,items,anchor:{x,y,z:height(primary)},template:scene.stockTile??""});
  }
  function pack(rows){
    return JSON.stringify({schema:"uts-poi-prefabs",version:1,prefabs:rows.map(entry)},null,2);
  }
  function unpack(raw){
    const data=JSON.parse(raw);
    if(data?.schema==="uts-poi"){
      const scene=poiProject.parse(raw);
      return [capture(scene,scene.objects,{x:0,y:0},scene.name,()=>0)];
    }
    if(data?.schema!=="uts-poi-prefabs"||data.version!==1||!Array.isArray(data.prefabs)||!data.prefabs.length)
      throw Error("Choose a prefab pack or a POI project JSON file.");
    return data.prefabs.map(entry);
  }
  const polygons=(o,assets)=>o.asset===street?
    poiRoads.strips(o).map(r=>poiRoads.polygon(r).map(([x,y])=>{const p=poiRoads.world(o,x,y);return [p.x,p.y];})):
    [poiGenerator.footprint(o,assets)];
  function bounds(items,assets){
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const o of items)for(const poly of polygons(o,assets))for(const [x,y] of poly){
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    return {left,right,top,bottom,width:right-left,depth:bottom-top,x:(left+right)/2,y:(top+bottom)/2};
  }
  function describe(data,assets){
    const missing=new Set(),parts=new Map();
    let actors=0,markers=0;
    for(const o of data.items){
      const asset=assets.get(o.asset),kind=poiSpawn.kind(o.asset);
      if(!asset&&o.asset!==street)missing.add(o.asset);
      if(kind)markers++;
      else if(o.asset.endsWith("_C"))actors++;
      const name=o.asset===street?"Road":kind?poiSpawn.names[kind]+" spawner":asset?.name??o.asset;
      parts.set(name,(parts.get(name)??0)+1);
    }
    return {missing:[...missing],parts,actors,markers,box:bounds(data.items,assets)};
  }
  const defaults=()=>({yaw:0,lift:0,columns:1,rows:1,gapX:1,gapY:1,follow:true,pivot:"anchor",group:true});
  function sockets(data,b){
    const {x,y,z}=data.anchor;
    const at=(name,x,y,yaw)=>({name,x,y,z,yaw});
    return [at("Original",x,y,0),at("Center",b.x,b.y,0),at("Left",b.left,b.y,180),
      at("Right",b.right,b.y,0),at("Top",b.x,b.top,-90),at("Bottom",b.x,b.bottom,90),...(data.ports??[])];
  }
  function pivotOf(data,box,pivot){
    const index=pivot==="anchor"?0:pivot==="center"?1:Number(pivot);
    const origin=sockets(data,box)[index];
    if(!origin)throw Error("Select a valid connection point.");
    return origin;
  }
  function nest(parent,child,assets,{to,from,turn=0,gap=0,lift=0}){
    if(![turn,gap,lift].every(Number.isFinite))throw Error("Check the connection offsets.");
    const a=pivotOf(parent,bounds(parent.items,assets),to),b=pivotOf(child,bounds(child.items,assets),from);
    const yaw=a.yaw+180-b.yaw+turn,r=a.yaw*Math.PI/180;
    const dest={x:a.x+gap*Math.cos(r),y:a.y+gap*Math.sin(r),z:a.z+lift};
    const names=new Set(parent.items.map(o=>o.modules?.[0]));
    let name=child.name;
    for(let i=2;names.has(name);i++)name=child.name.slice(0,50)+" "+i;
    const added=poiEdit.clone(poiEdit.relocate(child.items,b,dest,yaw));
    for(const o of added)o.modules=[name,...(o.modules??[])];
    return entry({...parent,items:[...parent.items,...added]});
  }
  function replace(data,oldId,newId,assets,scope){
    const a=assets.get(oldId),b=assets.get(newId);
    if(!a?.bounds||!b?.bounds||a.kind!=="mesh"||b.kind!=="mesh"||a.category!==b.category||oldId===newId)
      throw Error("Choose two different models from the same category.");
    let changed=0;
    const items=data.items.map(o=>{
      if(o.asset!==oldId||scope&&o.modules?.[0]!==scope)return o;
      const center=bounds([o],assets),next={...o,asset:newId},after=bounds([next],assets);
      const base=asset=>poiProject.placementBounds(asset.bounds,o)[2][0]/100;
      changed++;
      return {...next,x:o.x+center.x-after.x,y:o.y+center.y-after.y,z:o.z+base(a)-base(b)};
    });
    if(!changed)throw Error("No matching parts in this component.");
    return entry({...data,items});
  }
  function layout(data,box,settings,point,height){
    const {yaw,lift,columns,rows,gapX,gapY,follow,pivot}=settings;
    if(![yaw,lift,gapX,gapY,point.x,point.y].every(Number.isFinite)||
       ![rows,columns].every(n=>Number.isInteger(n)&&n>=1&&n<=50)||
       Math.abs(yaw)>360||Math.abs(lift)>500||gapX<0||gapY<0||gapX>1000||gapY>1000)
      throw Error("Check the angle, height and repeat spacing.");
    if(data.items.length*rows*columns>2000)throw Error("Reduce repeats to 2,000 placements or fewer.");
    const anchor=pivotOf(data,box,pivot);
    const {jitter=0,spin=0,seed=1}=settings;
    if(!Number.isInteger(seed)||seed<0||seed>4294967295||!(jitter>=0&&jitter<=100&&spin>=0&&spin<=180))
      throw Error("Use a whole seed, a shift up to 100 m and a turn up to 180°.");
    let state=seed;
    const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2147483648-1;};
    const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a),base=height(point);
    const batches=[];
    for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
      const u=i*(box.width+gapX),v=j*(box.depth+gapY);
      const dest={x:point.x+c*u-s*v+random()*jitter,y:point.y+s*u+c*v+random()*jitter};
      dest.z=(follow?height(dest):base)+lift;
      if(!Number.isFinite(dest.z))throw Error("Cannot find the ground at this position.");
      const batch=poiEdit.relocate(data.items,anchor,dest,yaw+random()*spin);
      for(const o of batch){
        // Right angles can introduce a fraction of a millimetre at the boundary.
        o.x=Math.round(o.x*1e8)/1e8||0;o.y=Math.round(o.y*1e8)/1e8||0;
        o.yaw%=360;
      }
      batches.push(batch);
    }
    return batches;
  }
  function copies(data,batches,group,family){
    return batches.flatMap(items=>{
      const copy=poiEdit.clone(items,group||family?data.name:undefined);
      if(family)copy.forEach((o,slot)=>{o.kitLink={family,slot,count:copy.length};});
      return copy;
    });
  }
  // Each group is an instance. Slot zero is the fixed reference in that instance.
  // Match by slot, never by asset name, selection order or proximity.
  function synchronize(scene,selected,data){
    const first=selected[0],link=first?.kitLink;
    if(!link||!first.group||!selected.every(o=>o.group===first.group&&o.kitLink?.family===link.family))
      throw Error("Select one complete linked group.");
    const groups=new Map(),all=new Map();
    for(const o of scene.objects){
      if(o.kitLink?.family===link.family)groups.set(o.group,[]);
      all.set(o.id,o);
    }
    for(const o of scene.objects)groups.get(o.group)?.push(o);
    const changes=new Map(),n=link.count;
    if(!Number.isInteger(n)||n<1||n>2000||selected.length!==n||data.items.length!==n)
      throw Error("Select one complete copy. Added or removed parts need a new variant.");
    const parts=Array(n);
    for(const part of data.items){
      const source=all.get(part.id);
      if(!source||source.group!==first.group)throw Error("The selected copy has changed.");
      parts[source.kitLink.slot]=part;
    }
    for(const [key,rows] of groups){
      rows.sort((a,b)=>a.kitLink?.slot-b.kitLink?.slot);
      if(!key||rows.length!==n||rows.some((o,i)=>o.kitLink?.family!==link.family||o.kitLink.slot!==i||o.kitLink.count!==n||!parts[i]))
        throw Error("A linked copy is incomplete. Detach it before updating.");
      if(rows.some(o=>o.locked||o.hidden||o.stockRef!=null))throw Error("Unlock and show linked copies before updating. Stock actors cannot be linked.");
      const ids=new Map(parts.map((o,i)=>[o.id,rows[i].id]));
      const fixed=all.get(parts[0].id);
      const moved=key===first.group?parts:poiEdit.relocate(parts,fixed,rows[0],rows[0].yaw-fixed.yaw);
      moved.forEach((o,i)=>{
        const old=rows[i],next={...o,id:old.id,group:key,groupName:old.groupName,kitLink:old.kitLink};
        if(o.owner)next.owner=ids.get(o.owner);
        changes.set(old.id,next);
      });
    }
    const result={...scene,objects:scene.objects.map(o=>changes.get(o.id)??o)};
    poiProject.parse(JSON.stringify(result));
    return {copies:groups.size,changes};
  }
  function check(scene,items,assets){
    const outside=({x,y})=>Math.abs(x)>scene.plane.width/2||Math.abs(y)>scene.plane.depth/2;
    let origins=0,edges=0,duplicates=0,conflicts=0;
    const markers=scene.objects.filter(o=>poiSpawn.kind(o.asset));
    const key=o=>[o.asset,...[o.x,o.y,o.z].map(n=>n.toFixed(3))].join("/");
    const seen=new Set(scene.objects.map(key));
    for(const o of items){
      if(outside(o))origins++;
      else if(polygons(o,assets).some(poly=>poly.some(([x,y])=>outside({x,y}))))edges++;
      const id=key(o);
      if(seen.has(id))duplicates++;
      seen.add(id);
      if(poiSpawn.kind(o.asset)){
        // Source IDs may be shared between repeated copies until insertion.
        const marker={...o,id:null};
        if(markers.some(q=>poiSpawn.conflict(marker,q)))conflicts++;
        markers.push(marker);
      }
    }
    return {origins,edges,duplicates,conflicts,overBudget:scene.objects.length+items.length>2000};
  }
  function starters(){
    const prop=(set,mesh,x,y,yaw=0,z=0)=>({
      asset:"/Game/Polygon"+set+"/Meshes/Props/SM_Prop_"+mesh+".SM_Prop_"+mesh,x,y,z,yaw,scale:1
    });
    const cone=(x,y)=>prop("StreetRacer","Barrier_Cone_03",x,y);
    const kit=(name,items)=>entry({name,items:items.map((o,i)=>({id:"part"+i,...o})),anchor:{x:0,y:0,z:0}});
    const marker=(kind,x,y,yaw,z=0)=>({asset:poiSpawn.ids[kind],x,y,yaw,z,scale:1});
    return [
      kit("Café terrace",[prop("Shops","Cafe_Table_Small_02",0,0),
        ...[[.91,0,180],[0,.91,270],[-.91,0,0],[0,-.91,90]].map(p=>prop("Shops","Cafe_Chair_01",...p))]),
      kit("Supply pallet",[prop("Apocalypse","Pallet_01",0,0),
        ...[-.34,.34].flatMap(x=>[-.34,.34].map(y=>prop("Military","Crate_Cube_03",x,y,0,.235))),
        prop("Farm","Crate_01",0,0,0,.867)]),
      kit("Garage with tools",[
        {asset:"/Game/PolygonFarm/Meshes/Buildings/SM_Bld_Garage_01.SM_Bld_Garage_01",x:0,y:0,z:0,scale:1,yaw:90},
        ...[prop("Town","Workbench_01",1.066,-4.069,90),prop("Apocalypse","WorkShelf_01",-1.434,-3.069,90),
          marker("loot",-.184,-5.569,90,.2)].map(o=>({...o,owner:"part0"}))]),
      kit("Service bay",[{asset:street,x:0,y:0,z:0,length:6.8,width:4.8,roadShape:"straight",roadType:"town",yaw:90,scale:1},
        marker("car",0,0,90),cone(-1.85,-2.8),cone(1.85,-2.8)]),
      kit("Roadside checkpoint",[cone(-3,-2),cone(3,-2),cone(-2.6,0),cone(2.6,0),cone(-2.2,2),cone(2.2,2)])
    ];
  }
  return {entry,capture,pack,unpack,polygons,bounds,describe,defaults,layout,copies,check,starters,sockets,pivotOf,nest,replace,synchronize};
})();
