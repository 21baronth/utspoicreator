/* The stock tile is a read-only reference layer. Project edits remain separate. */
(() => {
  const tiles = window.stockTiles || [];
  const pois = (window.stockPois || []).slice().sort((a,b)=>a.name.localeCompare(b.name));
  const lookup = new Map([...tiles,...pois].map(tile => [tile.id,tile]));
  const samples = new WeakMap(), relief = new WeakMap(), geometry = new WeakMap();
  const get = id => lookup.get(id);
  function heights(tile) {
    if (!samples.has(tile)) {
      const bytes = Uint8Array.from(atob(tile.heights), c => c.charCodeAt(0));
      const data = new DataView(bytes.buffer);
      samples.set(tile, Float32Array.from({length: bytes.length/2}, (_, i) => data.getInt16(i*2,true)/100));
    }
    return samples.get(tile);
  }
  function height(tile,x,y) {
    if (!tile || Math.abs(x)>tile.width/2 || Math.abs(y)>tile.depth/2) return null;
    const u=(x/tile.width+.5)*(tile.cols-1), v=(y/tile.depth+.5)*(tile.rows-1);
    const i=Math.min(tile.cols-2,Math.floor(u)), j=Math.min(tile.rows-2,Math.floor(v));
    const dx=u-i, dy=v-j, z=heights(tile), start=j*tile.cols+i;
    const a=z[start], b=z[start+1], c=z[start+tile.cols], d=z[start+tile.cols+1];
    return dx+dy<=1 ? a+dx*(b-a)+dy*(c-a) : d+(1-dx)*(c-d)+(1-dy)*(b-d);
  }
  function mesh(tile) {
    if (tile.flatMesh) return tile.flatMesh;
    if (geometry.has(tile)) return geometry.get(tile);
    const zs=heights(tile), points=[], faces=[], paths=[], roadFaces=[], uv=[];
    for (let y=0;y<tile.rows;y++) {
      for (let x=0;x<tile.cols;x++) {
        const i=y*tile.cols+x;
        points.push([(x/(tile.cols-1)-.5)*tile.width,(y/(tile.rows-1)-.5)*tile.depth,zs[i]]);
        if (x<tile.cols-1 && y<tile.rows-1 && !tile.mask?.has(y*(tile.cols-1)+x)) faces.push([i,i+tile.cols,i+1],[i+1,i+tile.cols,i+tile.cols+1]);
      }
    }
    for (const road of tile.roads) {
      const start=paths.length;
      let distance=0;
      const rows=[road[0]];
      for (let i=1;i<road.length;i++) {
        const prev=road[i-1], next=road[i];
        const steps=Math.max(1,Math.ceil(Math.hypot(next[0]-prev[0],next[1]-prev[1],next[3]-prev[3],next[4]-prev[4])/3));
        for (let j=1;j<=steps;j++) rows.push(prev.map((v,axis)=>v+(next[axis]-v)*j/steps));
      }
      rows.forEach((edges,i) => {
        const [lx,ly,lz,rx,ry,rz]=edges;
        if (i) {
          const prev=rows[i-1];
          distance+=Math.hypot(lx+rx-prev[0]-prev[3],ly+ry-prev[1]-prev[4])/2;
        }
        // The landscape spline supplies the corridor edges. Shade a narrower road within them.
        const narrow=.38;
        const center=[(lx+rx)/2,(ly+ry)/2,(lz+rz)/2];
        for (const [side,edge] of [[-1,[lx,ly,lz]],[1,[rx,ry,rz]]]) {
          const p=edge.map((value,axis) => center[axis]+(value-center[axis])*narrow);
          p[2]=Math.max(p[2],height(tile,p[0],p[1]) ?? p[2])+.16;
          paths.push(p);
          uv.push([distance,side,1]);
        }
        const at=start+i*2;
        if (i) roadFaces.push([at-2,at-1,at],[at-1,at+1,at]);
      });
    }
    const result={points,faces,paths,roadFaces,uv};
    geometry.set(tile,result);
    return result;
  }
  function raster(tile) {
    if (relief.has(tile)) return relief.get(tile);
    const canvas=document.createElement("canvas");
    canvas.width=tile.cols;
    canvas.height=tile.rows;
    const ctx=canvas.getContext("2d"), image=ctx.createImageData(canvas.width,canvas.height);
    const z=heights(tile);
    for (let y=0;y<tile.rows;y++) {
      for (let x=0;x<tile.cols;x++) {
        const i=y*tile.cols+x;
        const gx=z[y*tile.cols+Math.min(x+1,tile.cols-1)]-z[y*tile.cols+Math.max(x-1,0)];
        const gy=z[Math.min(y+1,tile.rows-1)*tile.cols+x]-z[Math.max(y-1,0)*tile.cols+x];
        const light=Math.max(-28,Math.min(28,(gx+gy)*(tile.id?.startsWith("sculpt-")?32:1.55)))+Math.min(18,Math.max(-12,z[i]*.36));
        image.data.set([86+light,74+light,54+light,255],i*4);
      }
    }
    ctx.putImageData(image,0,0);
    relief.set(tile,canvas);
    return canvas;
  }
  function drawPlan(ctx,tile,left,top,width,depth) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left,top,width,depth);
    ctx.clip();
    ctx.drawImage(raster(tile),left,top,width,depth);
    const pixel=(x,y)=>[left+(x/tile.width+.5)*width,top+(y/tile.depth+.5)*depth];
    const roadWidth=Math.max(1.4,7.6*width/tile.width);
    ctx.lineWidth=roadWidth;
    ctx.strokeStyle="#343b3a";
    ctx.lineJoin="round";
    ctx.lineCap="round";
    for (const road of tile.roads) {
      ctx.beginPath();
      road.forEach(([lx,ly,,rx,ry],i) => {
        const p=pixel((lx+rx)/2,(ly+ry)/2);
        if (i) ctx.lineTo(...p); else ctx.moveTo(...p);
      });
      ctx.stroke();
    }
    ctx.fillStyle="#f5bf74";
    for (const [x,y] of tile.anchors) {
      const [px,py]=pixel(x,y);
      ctx.beginPath();
      ctx.arc(px,py,Math.max(2,Math.min(4,width/90)),0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
  window.poiStock={get,height,mesh,drawPlan,tiles,pois};
})();
