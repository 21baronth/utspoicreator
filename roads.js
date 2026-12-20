/* Local road surfaces shared by the plan view, 3D renderer and picking. */
(() => {
  function strips(road) {
    const half = road.length / 2, width = road.width;
    const shape = road.roadShape ?? "straight";
    const line = (ax, ay, bx, by, paint = true, stripWidth = width) => {
      const distance = Math.hypot(bx-ax, by-ay);
      const nx = (ay-by)/distance, ny = (bx-ax)/distance;
      return {width: stripWidth, paint, rows: [[ax,ay,nx,ny,0],[bx,by,nx,ny,distance]]};
    };
    if (shape === "left" || shape === "right") {
      const angle = Math.min(Math.PI/4, Math.asin(Math.min(1, .9*road.length/width)));
      const radius = half / Math.sin(angle), sign = shape === "left" ? 1 : -1;
      const rows = Array.from({length: 25}, (_, index) => {
        const t = -angle + 2*angle*index/24;
        return [radius*Math.sin(t), sign*radius*(Math.cos(t)-Math.cos(angle)),
                sign*Math.sin(t), Math.cos(t), radius*(t+angle)];
      });
      return [{width, paint: true, rows}];
    }
    if (shape === "tee" || shape === "cross") {
      const joint = Math.min(width/2, half);
      const reach = Math.max(half, width*.8);
      const result = [line(-joint,0,joint,0,false)];
      if (half > joint) {
        result.push(line(-half,0,-joint,0), line(joint,0,half,0));
      }
      result.push(line(0,-reach,0,-width/2,true,2*joint));
      if (shape === "cross") result.push(line(0,width/2,0,reach,true,2*joint));
      return result;
    }
    return [line(-half,0,half,0)];
  }
  function path(strip, fraction) {
    const offset = strip.width*fraction/2;
    return strip.rows.map(([x,y,nx,ny]) => [x+nx*offset,y+ny*offset]);
  }
  function polygon(strip) {
    return [...path(strip,-1), ...path(strip,1).reverse()];
  }
  function contains(road, x, y) {
    return strips(road).some(strip => {
      const points = polygon(strip);
      let inside = false;
      for (let i=0, j=points.length-1; i<points.length; j=i++) {
        const [ax,ay] = points[i], [bx,by] = points[j];
        if ((ay>y) !== (by>y) && x < (bx-ax)*(y-ay)/(by-ay)+ax) inside = !inside;
      }
      return inside;
    });
  }
  function mesh(road, elevation) {
    const points = [], uv = [], faces = [];
    for (const strip of strips(road)) {
      const start = points.length;
      const rows=[strip.rows[0]];
      for (let i=1;i<strip.rows.length;i++) {
        const a=strip.rows[i-1], b=strip.rows[i];
        const steps=elevation ? Math.max(1,Math.ceil((b[4]-a[4])/3)) : 1;
        for (let j=1;j<=steps;j++) rows.push(a.map((v,k)=>v+(b[k]-v)*j/steps));
      }
      for (const [x,y,nx,ny,distance] of rows) {
        for (const side of [-1,1]) {
          const px=x+nx*side*strip.width/2, py=y+ny*side*strip.width/2;
          points.push([px,py,elevation ? elevation(px,py) : px*(road.grade??0)/100]);
          uv.push([distance,side,Number(strip.paint)]);
        }
      }
      for (let i=start; i<points.length-2; i+=2) faces.push([i,i+1,i+2],[i+1,i+3,i+2]);
    }
    return {points,uv,faces};
  }
  function world(road,x,y=0) {
    const a=road.yaw*Math.PI/180, c=Math.cos(a),s=Math.sin(a);
    return {x:road.x+x*c-y*s,y:road.y+x*s+y*c,z:road.z+x*(road.grade??0)/100};
  }
  function ends(road) {
    const half=road.length/2, ends=[world(road,-half),world(road,half)];
    const reach=Math.max(half,road.width*.8);
    if (["tee","cross"].includes(road.roadShape)) ends.push(world(road,0,-reach));
    if (road.roadShape==="cross") ends.push(world(road,0,reach));
    return ends;
  }
  function nearest(objects,p,limit,exclude) {
    let result=null;
    for (const o of objects) {
      if (o.asset!==poiProject.street || o.hidden || o===exclude) continue;
      for (const end of ends(o)) {
        const distance=Math.hypot(p.x-end.x,p.y-end.y);
        if (distance<limit) { result={...end,road:o}; limit=distance; }
      }
    }
    return result;
  }
  function split(road) {
    return [-1,1].map(side=>({...road,...world(road,side*road.length/4),length:road.length/2}));
  }
  // Trim two perpendicular straights to tangent points on a quarter circle.
  function corner(objects,road,index) {
    const editable=o=>!o.hidden && !o.locked && !o.drape && (o.roadShape??"straight")==="straight";
    if (!editable(road) || index>1) return null;
    const joint=ends(road)[index], matches=[];
    for(const o of objects){
      if(o===road || o.asset!==poiProject.street)continue;
      for(const [i,p] of ends(o).entries())if(Math.hypot(p.x-joint.x,p.y-joint.y)<.015)matches.push([o,i,p]);
    }
    if(matches.length!==1)return null;
    const [other,j,point]=matches[0];
    if(!editable(other) || Math.abs(point.z-joint.z)>.02 || road.width!==other.width ||
       (road.roadType??"street")!==(other.roadType??"street") ||
       Math.abs(Math.cos((road.yaw-other.yaw)*Math.PI/180))>.0001)return null;
    const radius=Math.min(road.width*1.25,road.length*.45,other.length*.45);
    if(radius<road.width*.7 || radius<.15)return null;
    function trim(o,i){
      const sign=i?1:-1, length=o.length-radius;
      const p=world(o,sign*(o.length/2-radius)),far=ends(o)[1-i];
      return {p,item:{...o,x:(p.x+far.x)/2,y:(p.y+far.y)/2,z:(joint.z+far.z)/2,
        length,grade:100*sign*(joint.z-far.z)/length}};
    }
    const first=trim(road,index),second=trim(other,j);
    if([first,second].some(r=>Math.abs(r.item.grade)>30))return null;
    const a=first.p,b=second.p,dx=b.x-a.x,dy=b.y-a.y;
    const bend={asset:road.asset,width:road.width,roadType:road.roadType??"street",scale:1,
      x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:joint.z,length:Math.hypot(dx,dy),yaw:Math.atan2(dy,dx)*180/Math.PI,
      roadShape:dx*(joint.y-a.y)-dy*(joint.x-a.x)>0?"left":"right"};
    return {bend,trimmed:[first.item,second.item]};
  }
  function clearance(road,tile) {
    let below=0,above=0;
    for(const strip of strips(road)){
      for(let i=1;i<strip.rows.length;i++){
        const a=strip.rows[i-1],b=strip.rows[i];
        const n=Math.min(80,Math.max(1,Math.ceil((b[4]-a[4])/2)));
        for(let j=i===1?0:1;j<=n;j++){
          const t=j/n;
          for(const side of [-.45,0,.45]){
            const edge=strip.width*side;
            const p=world(road,a[0]+(b[0]-a[0])*t+edge*(a[2]+(b[2]-a[2])*t),
              a[1]+(b[1]-a[1])*t+edge*(a[3]+(b[3]-a[3])*t));
            const height=tile?poiStock.height(tile,p.x,p.y):0;
            if(height==null)continue;
            below=Math.max(below,height-p.z);
            above=Math.max(above,p.z-height);
          }
        }
      }
    }
    return {below,above};
  }
  window.poiRoads = {strips,path,polygon,contains,mesh,world,ends,nearest,split,corner,clearance};
})();
