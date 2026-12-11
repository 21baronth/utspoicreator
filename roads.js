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
          points.push([px,py,elevation ? elevation(px,py) : 0]);
          uv.push([distance,side,Number(strip.paint)]);
        }
      }
      for (let i=start; i<points.length-2; i+=2) faces.push([i,i+1,i+2],[i+1,i+3,i+2]);
    }
    return {points,uv,faces};
  }
  window.poiRoads = {strips,path,polygon,contains,mesh};
})();
