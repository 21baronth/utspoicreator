// Construction calculations use metres. Only ordinary placement transforms leave the editor.
const poiConstruction=(()=>{
  const rad=Math.PI/180, dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const turn=(x,y,yaw)=>({x:x*Math.cos(yaw*rad)-y*Math.sin(yaw*rad),y:x*Math.sin(yaw*rad)+y*Math.cos(yaw*rad)});
  const offset=(p,q)=>({x:p.x+q.x,y:p.y+q.y});
  const mid=pair=>(pair[0]+pair[1])/2;
  const size=pair=>pair[1]-pair[0];
  function box(o,assets,markers=false){
    const asset=assets.get(o.asset),bounds=asset?.bounds;
    if(markers&&!bounds&&asset?.kind==="actor"&&o.asset!==poiProject.street)
      return {marker:true,center:o,corners:[o,o,o,o],z:[o.z,o.z],width:0,depth:0};
    if(!bounds||o.asset===poiProject.street)return null;
    const [x,y,z]=poiProject.placementBounds(bounds,o).map(pair=>pair.map(v=>v/100));
    const at=(a,b)=>offset(o,turn(a,b,o.yaw));
    return {x,y,z:[o.z+z[0],o.z+z[1]],center:at(mid(x),mid(y)),width:size(x),depth:size(y),
      corners:[at(x[0],y[0]),at(x[1],y[0]),at(x[1],y[1]),at(x[0],y[1])]};
  }
  function bounds(items,assets){
    const b=items.map(o=>box(o,assets,true));
    if(!b.length||b.some(v=>!v))throw Error("Select models with known dimensions. Edit roads with the road tools.");
    const points=b.flatMap(v=>v.corners);
    const range=values=>[Math.min(...values),Math.max(...values)];
    return {x:range(points.map(p=>p.x)),y:range(points.map(p=>p.y)),z:range(b.flatMap(v=>v.z))};
  }
  function rotate(items,p,angle){
    if(![p.x,p.y,angle].every(Number.isFinite))throw Error("Choose a pivot and angle.");
    return items.map(o=>({...o,...offset(p,turn(o.x-p.x,o.y-p.y,angle)),yaw:o.yaw+angle}));
  }
  // Test the moving footprint against all four faces in the reference model's local frame.
  function magnet(obj,others,assets,radius,match){
    const b=box(obj,assets);
    if(!b)return null;
    const reach=radius+Math.hypot(b.width,b.depth)/2;
    let best=null;
    for(const target of others){
      if(target.hidden||target.id===obj.id||target.asset===poiProject.street)continue;
      const bounds=assets.get(target.asset)?.bounds;
      if(!bounds)continue;
      // A sphere around the asset origin also covers off-centre and tilted meshes.
      const scale=poiProject.scaleOf(target);
      const limit=reach+Math.hypot(...bounds.map(([a,b],i)=>Math.max(Math.abs(a),Math.abs(b))*scale[i]))/100;
      if(Math.abs(target.x-b.center.x)>limit||Math.abs(target.y-b.center.y)>limit)continue;
      const t=box(target,assets);
      if(!t||dist(b.center,t.center)>(Math.hypot(t.width,t.depth)+Math.hypot(b.width,b.depth))/2+radius)continue;
      if(t.z[0]>b.z[1]+.05||b.z[0]>t.z[1]+.05)continue;
      const delta=target.yaw-obj.yaw;
      const yaw=match?delta-90*Math.round(delta/90):0;
      const moved=rotate([obj],b.center,yaw)[0];
      const projected=box(moved,assets).corners.map(p=>turn(p.x-target.x,p.y-target.y,-target.yaw));
      const span=k=>[Math.min(...projected.map(p=>p[k])),Math.max(...projected.map(p=>p[k]))];
      for(const axis of ["x","y"]){
        const cross=axis==="x"?"y":"x",a=span(axis),s=span(cross);
        for(const side of [0,1]){
          const normal=t[axis][side]-a[1-side];
          if(Math.abs(normal)>radius)continue;
          const choices=[t[cross][0]-s[0],t[cross][1]-s[1],t[cross][1]-s[0],t[cross][0]-s[1]];
          let shift=choices.sort((p,q)=>Math.abs(p)-Math.abs(q))[0];
          const corner=Math.hypot(normal,shift)<=radius;
          if(!corner){
            if(s[1]<t[cross][0]||s[0]>t[cross][1])continue;
            shift=0;
          }
          const score=Math.hypot(normal,shift*.55)+Math.abs(yaw)*radius/180;
          if(best&&best.score<=score)continue;
          const xy=(u,v)=>axis==="x"?turn(u,v,target.yaw):turn(v,u,target.yaw);
          const point=(v)=>offset(target,xy(t[axis][side],v));
          const line=t[cross].map(point);
          best={score,kind:corner?"Corner":"Edge",target,line,
            contact:point(Math.max(s[0]+shift,t[cross][0])),
            obj:{...moved,...offset(moved,xy(normal,shift))}};
        }
      }
    }
    return best;
  }
  function align(items,primary,assets,axis,mode){
    // Preserve selected groups and attached interiors as rigid sets.
    const groups=new Map(), ids=new Map(items.map(o=>[o.id,o]));
    for(const o of items){
      const root=ids.get(o.owner)??o, key=root.group?"group/"+root.group:"object/"+root.id;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(o);
    }
    const units=[...groups.values()].map(rows=>({rows,span:bounds(rows,assets)[axis]}));
    const ref=units.find(u=>u.rows.includes(primary));
    const spread=mode==="gaps"||mode==="centers";
    if(!ref||units.length<(spread?3:2))throw Error("Select "+(spread?"three":"two")+" separate models or groups.");
    if(spread)units.sort((a,b)=>mid(a.span)-mid(b.span));
    const first=units[0].span,last=units.at(-1).span;
    const gap=(last[1]-first[0]-units.reduce((n,u)=>n+size(u.span),0))/(units.length-1);
    if(mode==="gaps"&&gap<-.00001)throw Error("Move the outer models further apart to leave room for all parts.");
    let cursor=first[0];
    const updated=new Map();
    units.forEach(({rows,span},i)=>{
      let next;
      if(mode==="yaw"){
        const root=rows.find(o=>!ids.has(o.owner))??rows[0];
        next=rows.includes(primary)?rows:rotate(rows,root,primary.yaw-root.yaw);
      }else{
        const coord=pair=>mode==="min"?pair[0]:mode==="max"?pair[1]:mid(pair);
        const shift=mode==="gaps"?cursor-span[0]:mode==="centers"?
          mid(first)+(mid(last)-mid(first))*i/(units.length-1)-mid(span):coord(ref.span)-coord(span);
        next=rows.map(o=>({...o,[axis]:o[axis]+shift}));
        cursor+=size(span)+gap;
      }
      next.forEach(o=>updated.set(o.id,o));
    });
    return items.map(o=>updated.get(o.id));
  }
  function panels(asset,points,opt,ground){
    if(!asset?.bounds)throw Error("Choose a panel.");
    if(points.length<(opt.closed?3:2))throw Error(opt.closed?"Mark at least three corners.":"Click the plan to mark both ends.");
    const [[x0,x1],[y0,y1],[base]]=asset.bounds.map(a=>a.map(v=>v/100));
    const alongX=x1-x0>=y1-y0, span=Math.max(x1-x0,y1-y0), half=Math.min(x1-x0,y1-y0)/2;
    const path=opt.closed?[...points,points[0]]:points;
    if(!Number.isFinite(span)||span<.1||!Number.isFinite(opt.lift))throw Error("Check panel dimensions and height.");
    const lengths=path.slice(1).map((p,i)=>dist(p,path[i]));
    if(lengths.some(l=>!Number.isFinite(l)||l<.1))throw Error("Keep consecutive corners at least 10 cm apart.");
    const angles=lengths.map((_,i)=>Math.atan2(path[i+1].y-path[i].y,path[i+1].x-path[i].x)/rad);
    const joint=i=>{
      const n=angles.length;
      if(!opt.closed&&(i===0||i===n))return 0;
      const angle=(angles[i%n]-angles[(i+n-1)%n])*rad;
      if(Math.cos(angle)<-.99999)throw Error("Remove the corner that doubles back.");
      return Math.abs(Math.cos(angle))<.0001?half:0;
    };
    const items=[],gate=[],runs=[];
    lengths.forEach((length,i)=>{
      const start=joint(i),end=length+joint(i+1), yaw=angles[i]-(alongX?0:90)+(opt.flip?180:0);
      const point=d=>offset(path[i],turn(d,0,angles[i]));
      const cut=i===opt.gate, width=opt.width, center=length*opt.position/100;
      if(cut&&(!Number.isFinite(width)||width<.1||!Number.isFinite(center)||
        center-width/2<start+.1||center+width/2>Math.min(end,length)-.1))
        throw Error("The opening needs space for a panel on each side. Adjust its width or position.");
      if(cut)gate.push(point(center-width/2),point(center+width/2));
      for(const [lo,hi] of cut?[[start,center-width/2],[center+width/2,end]]:[[start,end]]){
        const run=hi-lo;
        if(run<.1)throw Error("A segment is too short for the corner joint.");
        const count=Math.max(1,Math.round(run/span)), step=run/count, ratio=step/span;
        if(items.length+count>500)throw Error("Limit each build to 500 panels.");
        if(ratio<.05)throw Error("A panel would shrink below 5%. Lengthen the segment.");
        const sx=alongX?ratio:1,sy=alongX?1:ratio;
        const off=turn((x0+x1)*sx/2,(y0+y1)*sy/2,yaw);
        runs.push({count,ratio,length:run});
        for(let j=0;j<count;j++){
          const p=point(lo+(j+.5)*step),z=opt.follow?ground(p):ground(points[0]);
          items.push({asset:asset.id,x:p.x-off.x,y:p.y-off.y,z:z+opt.lift-base,yaw,scale:1,scaleX:sx,scaleY:sy});
        }
      }
    });
    return {items,gate,runs,lengths};
  }
  // Intersect the requested vertical line with the actual preview triangles.
  function levels(target,assets,at){
    const b=box(target,assets),mesh=poiProject.previewGeometry(target.asset);
    if(!b)return [];
    const p=turn(at.x-target.x,at.y-target.y,-target.yaw);
    if(p.x<b.x[0]||p.x>b.x[1]||p.y<b.y[0]||p.y>b.y[1])return [];
    if(!mesh)return [b.z[1]];
    const tilt=poiProject.tiltMatrix(target.pitch,target.roll),scale=poiProject.scaleOf(target);
    const pts=mesh.points.map(q=>poiProject.transform(tilt,q.map((v,i)=>v*scale[i])));
    const hits=[];
    for(const [i,j,k] of mesh.triangles){
      const [ax,ay,az]=pts[i],[bx,by,bz]=pts[j],[cx,cy,cz]=pts[k];
      const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(Math.abs(det)<1e-8)continue;
      const u=((by-cy)*(p.x-cx)+(cx-bx)*(p.y-cy))/det;
      const v=((cy-ay)*(p.x-cx)+(ax-cx)*(p.y-cy))/det;
      if(Math.min(u,v,1-u-v)<-1e-6)continue;
      const z=target.z+u*az+v*bz+(1-u-v)*cz;
      if(!hits.some(h=>Math.abs(h-z)<.012))hits.push(z);
    }
    return hits.sort((a,b)=>b-a);
  }
  return {box,bounds,magnet,rotate,align,panels,levels,dist};
})();
