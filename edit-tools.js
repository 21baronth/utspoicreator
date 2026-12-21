/* Shared placement geometry. All coordinates are in metres, headings in degrees. */
(() => {
  const rot=(x,y,yaw)=>{
    const r=yaw*Math.PI/180, c=Math.cos(r), s=Math.sin(r);
    return [c*x-s*y,s*x+c*y];
  };
  const id=()=>crypto.randomUUID();
  function relocate(items,anchor,point,yaw=0) {
    return items.map(o=>{
      const [dx,dy]=rot(o.x-anchor.x,o.y-anchor.y,yaw);
      return {...o,x:point.x+dx,y:point.y+dy,z:o.z+(point.z??anchor.z)-anchor.z,yaw:o.yaw+yaw};
    });
  }
  function clone(items,groupName) {
    const ids=new Map(items.map(o=>[o.id,id()]));
    const group=groupName ? id() : null, groups=new Map();
    const linked=new Map();
    for(const o of items)if(o.kitLink)linked.set(o.group,(linked.get(o.group)??0)+1);
    return items.map(o=>{
      const result={...o,id:ids.get(o.id)};
      if(o.kitLink&&(group||linked.get(o.group)!==o.kitLink.count))delete result.kitLink;
      delete result.locked;
      delete result.hidden;
      delete result.batch;
      if (o.owner && ids.has(o.owner)) result.owner=ids.get(o.owner);
      else { delete result.owner; delete result.layer; }
      if (group) Object.assign(result,{group,groupName});
      else if (o.group) {
        if (!groups.has(o.group)) groups.set(o.group,id());
        result.group=groups.get(o.group);
      }
      return result;
    });
  }
  function floor(building,asset,point,elevation) {
    if (!asset?.bounds || building.pitch || building.roll) return;
    const [dx,dy]=rot(point.x-building.x,point.y-building.y,-building.yaw);
    const [sx,sy,sz]=poiProject.scaleOf(building);
    const z=poiInteriors.floorAt(asset,dx/sx,dy/sy,elevation);
    if (Number.isFinite(z)) return building.z+z*sz;
  }
  function bottom(o,assets) {
    const bounds=assets.get(o.asset)?.bounds;
    return bounds ? poiProject.placementBounds(bounds,o)[2][0]/100 : 0;
  }
  function line(asset,start,end,spacing,extraYaw,height) {
    const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
    if (length<.1) return [];
    const [[x0,x1],[y0,y1],[z]]=asset.bounds.map(pair=>pair.map(v=>v/100));
    const span=Math.max(x1-x0,y1-y0);
    const panel=!spacing;
    const step=spacing || Math.max(.1,span);
    const count=panel ? Math.max(1,Math.round(length/step)) : Math.floor(length/step)+1;
    if (count>500) throw Error("Over 500 placements. Shorten the line or increase spacing.");
    const yaw=Math.atan2(dy,dx)*180/Math.PI+(y1-y0>x1-x0 ? -90 : 0)+extraYaw;
    const [ox,oy]=rot((x0+x1)/2,(y0+y1)/2,yaw);
    return Array.from({length:count},(_,i)=>{
      const t=(i+(panel ? .5 : 0))*step/length;
      const point={x:start.x+t*dx-ox,y:start.y+t*dy-oy};
      return {...point,asset:asset.id,z:height(point)-z,scale:1,yaw};
    });
  }

  function validate(scene,assets) {
    const problems=[], seen=new Map(), buildings=[], roads=[], entries=scene.objects;
    const issue=(obj,message,level="Review")=>problems.push({id:obj.id,message,level});
    const {width,depth}=scene.plane;
    const isRoad=o=>o.asset===poiProject.street;
    const ids=new Set(entries.map(o=>o.id));
    const tile=scene.sculpt?poiSculpt.tile(scene):poiStock.get(scene.stockTile);
    const openings=scene.holes ?? tile?.holes;
    const supports=[], elevated=[];
    const span=poly=>{
      const xs=poly.map(p=>p[0]), ys=poly.map(p=>p[1]);
      return {x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys),poly};
    };
    const crosses=(a,b)=>a.x0<b.x1 && b.x0<a.x1 && a.y0<b.y1 && b.y0<a.y1 &&
      poiGenerator.overlaps(a.poly,b.poly);
    for (const o of entries) {
      const a=assets.get(o.asset);
      if (!a && !isRoad(o)) { issue(o,"Missing asset","Error"); continue; }
      if (o.owner && !ids.has(o.owner)) issue(o,"Interior has no parent building");
      const signature=[o.asset,o.x,o.y,o.z,o.yaw%360,o.pitch||0,o.roll||0,...poiProject.scaleOf(o),o.roadType,o.roadShape,o.width,o.length,o.grade||0,!!o.drape].join("|");
      if (seen.has(signature)) issue(o,"Duplicate placement");
      seen.set(signature,o.id);
      const polys=isRoad(o) ? poiGenerator.strips(o) : [poiGenerator.footprint(o,assets)];
      if (polys.some(poly=>poly.some(([x,y])=>Math.abs(x)>width/2+.01 || Math.abs(y)>depth/2+.01)))
        issue(o,"Extends beyond the plane");
      if (a?.category==="Buildings" && a.bounds && !/SM_Bld_Bunker_(Wall|Concrete_Floor)/.test(o.asset)) {
        const [z0,z1]=poiProject.placementBounds(a.bounds,o)[2];
        buildings.push({o,...span(polys[0]),low:o.z+z0/100,high:o.z+z1/100});
      }
      if (isRoad(o)) {
        roads.push({o,segments:polys.map(span)});
        if(!o.drape){
          const {above,below}=poiRoads.clearance(o,tile);
          if(below>.10)issue(o,"Road buried by up to "+below.toFixed(2)+" m. Review the road grade.");
          if(above>.20)issue(o,"Road above ground by up to "+above.toFixed(2)+" m. Check its supports.");
          if(Math.abs(o.grade??0)>12)issue(o,"Steep road grade. Test the approach in game.");
        }
      }
      if (!isRoad(o) && a.bounds) {
        const [z0,z1]=poiProject.placementBounds(a.bounds,o)[2];
        const shape={o,...span(polys[0]),low:o.z+z0/100,high:o.z+z1/100};
        supports.push(shape);
        if (!tile && a.category==="Props" && !o.owner && shape.low>.35) elevated.push(shape);
      }
      if (a?.category==="Props" && !o.owner && a.bounds) {
        const ground=poiStock.height(tile,o.x,o.y)??0;
        if (!o.network && !(openings?.length && (o.layer==="basement" || o.stockRef || o.z<ground-1.25))
            && o.z+bottom(o,assets)<ground-.6) issue(o,"Base below terrain");
      }
    }
    for (const item of elevated) {
      if (!supports.some(b=>b.o!==item.o && b.low<item.low && b.high>=item.low-.2 && crosses(item,b)))
        issue(item.o,"Elevated prop without visible support");
    }
    buildings.sort((a,b)=>a.low-b.low);
    for (let i=0;i<buildings.length;i++) {
      const {o,high}=buildings[i];
      for (let j=i+1;j<buildings.length && buildings[j].low<high;j++) {
        if (crosses(buildings[i],buildings[j])) {
          issue(o,"Footprint overlaps "+assets.get(buildings[j].o.asset).name);
          break;
        }
      }
      if (roads.some(road=>road.segments.some(p=>crosses(buildings[i],p)))) issue(o,"Road crosses building footprint");
    }
    if (!tile && roads.length>1) {
      for (const {o} of roads) {
        // Include edge-to-edge joins, including rotated and curved pieces.
        const padded=poiGenerator.strips({...o,length:o.length+.1,width:o.width+.1}).map(span);
        if (!roads.some(r=>r.o!==o && r.segments.some(b=>padded.some(a=>crosses(a,b))))) issue(o,"Isolated road segment");
      }
    }
    return problems;
  }
  window.poiEdit={relocate,clone,floor,bottom,line,validate};
})();
