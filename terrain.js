/* One metre landscape cells. Painted masks belong to the project, never the
   shared stock reference. Keep the original mask available for PAK validation. */
(() => {
  const templates = ["PLACE_07","PLACE_10","PLACE_11","PLACE_12"];
  const holes = scene => scene.holes ?? poiStock.get(scene.stockTile)?.holes ?? [];
  const original = (cells,tile) => cells.length===(tile?.holes?.length ?? 0)
    && cells.every((v,i)=>v===tile.holes[i]);
  const canPaint = ({plane,stockTile}) => (!stockTile || poiProject.isStockPoi(stockTile))
    && [plane.width,plane.depth].every(n=>Number.isInteger(n) && n<=1024);
  const cache = new WeakMap();
  function display(scene) {
    if(scene.sculpt)return poiSculpt.tile(scene);
    const tile=poiStock.get(scene.stockTile), cells=holes(scene);
    if (!cells.length && !tile?.holes?.length) return tile;
    const {width,depth}=scene.plane;
    const hit=cache.get(cells);
    if (hit && hit.source===tile && hit.width===width && hit.depth===depth) return hit;
    const mask=new Set(cells);
    const result=tile ? {...tile,mask,source:tile} : {width,depth,meshes:[],anchors:[],roads:[],mask};
    if (!tile) {
      // Merge horizontal runs so large, mostly uncut planes stay inexpensive.
      const points=[], faces=[];
      const strip=(x,y,end)=>{
        if (end<=x) return;
        const i=points.length;
        for (const [u,v] of [[x,y],[end,y],[x,y+1],[end,y+1]])
          points.push([u-width/2,v-depth/2,-.005]);
        faces.push([i,i+2,i+1],[i+1,i+2,i+3]);
      };
      for (let y=0,j=0;y<depth;y++) {
        let start=0;
        while (j<cells.length && cells[j]<(y+1)*width) {
          const x=cells[j++]%width;
          strip(start,y,x);
          start=x+1;
        }
        strip(start,y,width);
      }
      result.flatMesh={points,faces,paths:[],roadFaces:[],uv:[]};
    }
    cache.set(cells,result);
    return result;
  }
  function drawMask(ctx,scene,left,top,w,h,cells=holes(scene)) {
    const {width,depth}=scene.plane;
    ctx.fillStyle="#0a121a";
    for (const n of cells) ctx.fillRect(left+n%width*w/width,top+Math.floor(n/width)*h/depth,
      w/width+.45,h/depth+.45);
  }
  function editor(scene,assets,apply) {
    const $=id=>document.getElementById(id);
    const dialog=$("terrain-dialog"), canvas=$("terrain-plan"), ctx=canvas.getContext("2d");
    const tile=poiStock.get(scene.stockTile), {width,depth}=scene.plane;
    const scale=Math.min((canvas.width-24)/width,(canvas.height-24)/depth);
    const left=(canvas.width-width*scale)/2, top=(canvas.height-depth*scale)/2;
    let cells=new Set(holes(scene)), drag=null;
    const history=[];
    const sorted=()=>[...cells].sort((a,b)=>a-b);
    const push=()=>{history.push(new Set(cells)); if (history.length>32) history.shift();};
    const point=e=>{
      const rect=canvas.getBoundingClientRect();
      return [Math.floor(((e.clientX-rect.left)*canvas.width/rect.width-left)/scale),
        Math.floor(((e.clientY-rect.top)*canvas.height/rect.height-top)/scale)];
    };
    function draw() {
      ctx.fillStyle="#141c22";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle="#65513b";ctx.fillRect(left,top,width*scale,depth*scale);
      if(tile) poiStock.drawPlan(ctx,tile,left,top,width*scale,depth*scale);
      ctx.fillStyle="#a9afa986";
      for (const obj of scene.objects) {
        const polys=obj.asset===poiProject.street ? poiGenerator.strips(obj) : [poiGenerator.footprint(obj,assets)];
        for (const poly of polys) {
          ctx.beginPath();
          for (const [x,y] of poly) ctx.lineTo(canvas.width/2+x*scale,canvas.height/2+y*scale);
          ctx.closePath();ctx.fill();
        }
      }
      ctx.fillStyle="#76dfce";
      for (const n of cells) ctx.fillRect(left+n%width*scale,top+Math.floor(n/width)*scale,scale,scale);
      const step=scale<4 ? 10 : 1;
      ctx.strokeStyle="#ffffff28";ctx.beginPath();
      for(let x=0;x<=width;x+=step) {
        ctx.moveTo(left+x*scale,top);ctx.lineTo(left+x*scale,top+depth*scale);
      }
      for(let y=0;y<=depth;y+=step) {
        ctx.moveTo(left,top+y*scale);ctx.lineTo(left+width*scale,top+y*scale);
      }
      ctx.stroke();
      $("terrain-undo").disabled=!history.length;
      $("terrain-count").textContent=cells.size+" open cells  /  "+width+" x "+depth+" m";
      $("terrain-export").textContent=original(sorted(),tile)
        ? (tile && !templates.includes(tile.name) ? "Reference terrain only." : "Original terrain. Playable export requires a supported 45 x 60 m project.")
        : "Custom cuts are saved in the project and preview only. Restore original openings for PAK export.";
    }
    function paint([x,y]) {
      const [a,b]=drag.start, rect=$("terrain-shape").value==="rect";
      if (rect) cells=new Set(history.at(-1));
      const radius=Number($("terrain-size").value);
      function stamp(i,j) {
        const x0=rect ? Math.min(a,i) : i-radius, y0=rect ? Math.min(b,j) : j-radius;
        const x1=rect ? Math.max(a,i) : i+radius, y1=rect ? Math.max(b,j) : j+radius;
        for(let v=Math.max(0,y0);v<=Math.min(y1,depth-1);v++)
          for(let u=Math.max(0,x0);u<=Math.min(x1,width-1);u++) {
            if(!rect && Math.hypot(u-i,v-j)>radius+.15) continue;
            const n=v*width+u;
            if ($("terrain-action").value==="cut") cells.add(n); else cells.delete(n);
          }
      }
      const [px,py]=drag.last, steps=rect ? 1 : Math.max(1,Math.abs(x-px),Math.abs(y-py));
      for(let i=1;i<=steps;i++) stamp(Math.round(px+(x-px)*i/steps),Math.round(py+(y-py)*i/steps));
      drag.last=[x,y];draw();
    }
    canvas.onpointerdown=e=>{
      const p=point(e);
      if(e.button || drag || p[0]<0 || p[1]<0 || p[0]>=width || p[1]>=depth) return;
      push();drag={start:p,last:p};canvas.setPointerCapture(e.pointerId);paint(p);
    };
    canvas.onpointermove=e=>{
      const p=point(e);
      $("terrain-xy").textContent="X "+(p[0]+.5-width/2)+"   Y "+(p[1]+.5-depth/2);
      if(drag) paint(p);
    };
    canvas.onlostpointercapture=()=>{drag=null;};
    $("terrain-reset").onclick=()=>{push();cells=new Set(tile?.holes);draw();};
    $("terrain-undo").onclick=()=>{if(!drag && history.length){cells=history.pop();draw();}};
    dialog.onkeydown=e=>{
      if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="z") {
        e.preventDefault();e.stopPropagation();$("terrain-undo").click();
      }
    };
    $("terrain-shape").onchange=()=>{$("terrain-size").disabled=$("terrain-shape").value==="rect";};
    $("terrain-apply").onclick=()=>{
      const next=sorted();
      dialog.close();
      if(JSON.stringify(next)!==JSON.stringify(holes(scene))) apply(original(next,tile) ? undefined : next);
    };
    draw();dialog.showModal();
  }
  window.poiTerrain={templates,holes,display,drawMask,canPaint,editor};
})();
