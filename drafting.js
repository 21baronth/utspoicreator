// Screen-only aids. No measuring points, guides or camera settings enter the project.
const poiDraft=(()=>{
  const glyphs={
    BP_ItemSpawner_C:["◆","#79d3ff"],BP_TrailerSpawner_C:["T","#f8d976"],
    BP_SandSecret_Spawner_C:["×","#d0a7ff"],BP_ObjectSpawner_Vending_C:["V","#84e2b0"],
    BP_NewCarSpawner_C:["C","#ffad70"]
  };
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  function setup(api) {
    const $=id=>document.getElementById(id),overlay=$("draft-overlay"),ctx=overlay.getContext("2d");
    const cube=$("view-cube"),select=$("camera-view");
    const enabled=()=>document.body.dataset.layout==="architect";
    const options=["limits","align-guides","conflicts","markers"];
    let blue=false,measuring=false,start,end,tip,problems=new Set(),lastBasis="";
    const active=id=>$(id).getAttribute("aria-pressed")==="true";
    function toggle(id,value){$(id).setAttribute("aria-pressed",String(value));}
    for(const id of options){
      try {toggle(id,localStorage.getItem("poi-draft-"+id)==="1");}catch{}
      $(id).onclick=()=>{
        const on=!active(id);
        toggle(id,on);
        try {localStorage.setItem("poi-draft-"+id,on?"1":"0");}catch{}
        if(id==="conflicts" && on)api.check();
        if(id==="limits" && on)api.status("Gold · map boundary. Cyan · 45 × 60 m reference around the selection or origin. Confirm the area at export.");
        if(id==="align-guides" && on)api.status("Dashed guides show nearby X and Y pivot alignments. Your Snap setting still controls placement.");
        if(id==="markers" && on)api.status("◆ Loot · C Car · T Trailer · V Vending · × Secret · + Other spawn point");
        if(id==="conflicts" && on)api.status("Red outlines are estimated conflicts. Open Review for details.");
        api.draw();
      };
    }
    function stop() {
      start=end=tip=null;
      measuring=false;toggle("measure",false);
      document.body.classList.remove("ruler-on");
    }
    function measure(){
      if(measuring){stop();api.status("Measure off");}
      else{
        if(!api.canMeasure())return api.status("Finish the current mode before measuring.");
        api.cancel();measuring=true;toggle("measure",true);
        document.body.classList.add("ruler-on");
        api.status("Click two points to measure. Esc clears the ruler.");
      }
      api.draw();
    }
    $("measure").onclick=measure;
    function point(x,y,commit=false){
      if(!measuring)return false;
      tip=api.sample(x,y);
      if(commit && tip){
        if(!start || end){start=tip;end=null;}
        else{end=tip;api.status(distance(start,end).toFixed(2)+" m · Click to measure again or Esc to finish");}
      }
      if(commit)api.draw();
      return true;
    }
    function choose(value) {
      if(!api.canView())return;
      stop();
      blue=value==="blueprint";
      api.camera(value);
      api.draw();
    }
    select.onchange=()=>choose(select.value);
    cube.addEventListener("click",e=>{
      const face=e.target.closest("[data-face]");
      if(face)choose(face.dataset.face);
    });
    function updateCamera(view) {
      const current=view?(view.elevation()||"perspective"):blue?"blueprint":"top";
      if(select.value!==current)select.value=current;
      $("orientation").hidden=!api.canView();
      if($("orientation").hidden)return;
      for (const opt of select.options)opt.disabled=!api.has3D()&&!["blueprint","top"].includes(opt.value);
      // Project the cube in the same right/up basis as the scene, including Mirror view.
      const {right,up,forward}=view?view.basis():{right:[1,0,0],up:[0,-1,0],forward:[0,0,-1]};
      const key=[...right,...up,...forward].map(n=>n.toFixed(3)).join(",");
      if(key===lastBasis)return;
      lastBasis=key;
      const svg=(name,props)=>{
        const el=document.createElementNS(cube.namespaceURI,name);
        for (const [k,v] of Object.entries(props))el.setAttribute(k,v);
        return el;
      };
      const names=[["left","right"],["front","back"],["","top"]];
      cube.replaceChildren();
      for(let i=0;i<3;i++){
        if(Math.abs(forward[i])<.01)continue;
        const s=forward[i]<0?1:-1,face=names[i][s===1?1:0];
        if(!face)continue;
        const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
          const pos=v=>24*(s*v[i]+a*v[(i+1)%3]+b*v[(i+2)%3]);
          return [pos(right),-pos(up)];
        });
        const g=svg("g",{"data-face":face});
        const title=svg("title",{});
        title.textContent="View from "+face;
        g.append(title,svg("polygon",{points:points.map(pair=>pair.join(",")).join(" ")}));
        if(Math.abs(forward[i])>.28){
          const text=svg("text",{x:24*s*right[i],y:-24*s*up[i]+4});
          text.textContent=face.toUpperCase()[0];
          g.append(text);
        }
        cube.append(g);
      }
    }
    function paint({scene,view,objects,ghost,selected,project,blocked}) {
      if(!enabled() || blocked){overlay.hidden=true;$("orientation").hidden=true;return;}
      updateCamera(view);
      if(!measuring&&!options.some(active)){overlay.hidden=true;return;}
      overlay.hidden=false;
      const w=overlay.clientWidth,h=overlay.clientHeight,d=Math.min(2,devicePixelRatio);
      if(!w||!h)return;
      if(overlay.width!==Math.round(w*d)||overlay.height!==Math.round(h*d)){
        overlay.width=Math.round(w*d);overlay.height=Math.round(h*d);
      }
      ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
      const {width,depth}=scene.plane;
      function path(points,color,dash=[],fill=null) {
        const p=points.map(project);
        if(p.some(v=>!v))return;
        ctx.beginPath();ctx.moveTo(...p[0]);
        for(const xy of p.slice(1))ctx.lineTo(...xy);
        if(p.length>2)ctx.closePath();
        if(fill){ctx.fillStyle=fill;ctx.fill();}
        ctx.lineWidth=1.7;ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([]);
      }
      function label(x,y,text,color="#fff3ce"){
        ctx.font="600 12px Segoe UI";
        const size=ctx.measureText(text).width+14;
        x=Math.min(w-size-5,Math.max(5,x-size/2));y=Math.min(h-26,Math.max(4,y));
        ctx.fillStyle="#102338ed";ctx.fillRect(x,y,size,22);
        ctx.fillStyle=color;ctx.fillText(text,x+7,y+15);
      }
      function rect(x,y,a,b,color,dash){
        path([[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
          const p={x:x+i*a/2,y:y+j*b/2};return {...p,z:api.height(p)+.04};
        }),color,dash);
      }
      if(active("limits")){
        rect(0,0,width,depth,"#ffbf59",[]);
        if(!scene.stockTile && !scene.holes?.length && (width!==45 || depth!==60)){
          rect(selected?.x??0,selected?.y??0,45,60,"#63ebff",[8,4]);
        }
      }
      const anchor=ghost||selected;
      if(anchor && active("align-guides")){
        for(const axis of ["x","y"]){
          let best=null,delta=.26;
          for(const obj of objects){
            if(obj.id===anchor.id)continue;
            const diff=Math.abs(anchor[axis]-obj[axis]);
            if(diff<delta){best=obj;delta=diff;}
          }
          const pos=best?.[axis]??0;
          if(!best && Math.abs(anchor[axis])>.25)continue;
          const ends=[-1,1].map(side=>axis==="x"?{x:pos,y:side*depth/2,z:anchor.z}:{x:side*width/2,y:pos,z:anchor.z});
          path(ends,axis==="x"?"#ff977e":"#78e3c4",[6,4]);
        }
      }
      if(active("conflicts")){
        for(const o of objects)if(problems.has(o.id)){
          const polygons=o.asset===poiProject.street?poiGenerator.strips(o):[poiGenerator.footprint(o,api.assets)];
          for(const poly of polygons)path(poly.map(([x,y])=>({x,y,z:o.z+.09})),"#ff6959",[],"#ff553840");
        }
      }
      if(active("markers"))for(const o of objects){
        if(api.assets.get(o.asset)?.category!=="Spawn points")continue;
        const p=project(o);if(!p)continue;
        const [symbol,color]=glyphs[o.asset.split(".").pop()]||["+","#faefce"];
        ctx.fillStyle=color;ctx.strokeStyle="#122a40";ctx.lineWidth=1.5;
        ctx.beginPath();ctx.arc(...p,10,0,2*Math.PI);ctx.fill();ctx.stroke();
        ctx.font="bold 13px Segoe UI";ctx.fillStyle="#102338";ctx.fillText(symbol,p[0]-ctx.measureText(symbol).width/2,p[1]+4.5);
      }
      if(!measuring)return;
      const b=end||tip;
      if(start&&b){
        path([start,b],"#ffcd6d");
        const p=project(start),q=project(b);
        if(p&&q)label((p[0]+q[0])/2,(p[1]+q[1])/2-30,distance(start,b).toFixed(2)+" m  ·  ΔZ "+(b.z-start.z).toFixed(2)+" m");
      }
      for (const o of [start,b]) {
        const p=o&&project(o);if(!p)continue;
        ctx.fillStyle="#ffcd6d";ctx.beginPath();ctx.arc(...p,4,0,2*Math.PI);ctx.fill();
      }
      label(w/2,h-34,(view?.elevation()?"Elevation":"Ground")+" · "+(!start?"Pick start":!end?"Pick end":"Click to restart")+" · Esc");
    }
    return {paint,point,stop,measure,choose,measuring:()=>measuring,blue:()=>blue&&enabled(),
      reset(){blue=false;stop();overlay.hidden=true;},
      issues(rows){problems=new Set(rows.filter(r=>/overlap|crosses|duplicate|beyond/i.test(r.message)).map(r=>r.id));}
    };
  }
  return {setup,distance};
})();
