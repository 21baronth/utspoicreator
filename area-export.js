/* Extract a 45 x 60 metre copy without changing the open project. */
(() => {
  function cropRoad(o) {
    const a = o.yaw * Math.PI/180, dx = Math.cos(a), dy = Math.sin(a);
    let start = -o.length/2, end = o.length/2;
    for (const [position, direction, limit] of [
      [o.x, dx, 22.5 - Math.abs(dy)*o.width/2],
      [o.y, dy, 30 - Math.abs(dx)*o.width/2]
    ]) {
      if (limit < 0) return null;
      if (Math.abs(direction) < 1e-9) {
        if (Math.abs(position) > limit + 1e-8) return null;
        continue;
      }
      const a = (-limit-position)/direction, b = (limit-position)/direction;
      start = Math.max(start, Math.min(a,b));
      end = Math.min(end, Math.max(a,b));
    }
    if (end-start < .1) return null;
    const shift = (start+end)/2;
    return {...o, x:o.x+shift*dx, y:o.y+shift*dy, z:o.z+shift*(o.grade??0)/100, length:end-start};
  }

  function extract(scene, center, name, assets) {
    const project = poiProject.create(name,45,60), edges = new Set();
    const outside = (x,y) => Math.abs(x)>22.50001 || Math.abs(y)>30.00001;
    if(scene.access){
      const edge=(v,d)=>Math.abs(Math.abs(v)-d)<1e-8?Math.sign(v)*d:v;
      const local=p=>({...p,x:edge(p.x-center.x,22.5),y:edge(p.y-center.y,30)});
      const inside=p=>!outside(p.x,p.y);
      const route=scene.access.route.map(local);
      const entry=scene.access.entry&&local(scene.access.entry);
      const goal=scene.access.goal&&local(scene.access.goal);
      // Never stitch points across a missing stretch of path.
      project.access={...scene.access,route:route.every(inside)?route:[],
        entry:entry&&inside(entry)?entry:null,parking:scene.access.parking.map(local)
          .filter(r=>poiAccess.lot(r).poly.every(([x,y])=>!outside(x,y)))};
      if(goal)project.access.goal=inside(goal)?goal:null;
      if(scene.access.walkStops){
        const stops=scene.access.walkStops.map(local);
        if(stops.every(inside)&&(!entry||inside(entry))&&(!goal||inside(goal)))project.access.walkStops=stops;
        else delete project.access.walkStops;
      }
      if(scene.access.starts)project.access.starts=scene.access.starts.map(local).filter(inside);
    }
    let shortened = 0;
    for (const source of scene.objects) {
      let obj = {...source,x:source.x-center.x,y:source.y-center.y};
      if (obj.asset === poiProject.street && (obj.roadShape ?? "straight") === "straight") {
        obj = cropRoad(obj);
        if (!obj) continue;
        if (obj.length < source.length - .001) shortened++;
      } else {
        if (outside(obj.x,obj.y)) continue;
        const shape = obj.asset === poiProject.street ? poiGenerator.strips(obj).flat() : poiGenerator.footprint(obj,assets);
        if (shape.some(([x,y])=>outside(x,y))) edges.add(obj.id);
      }
      project.objects.push(obj);
    }
    const ids = new Set(project.objects.map(o=>o.id));
    for (const obj of project.objects) {
      if (obj.owner && !ids.has(obj.owner)) { delete obj.owner; delete obj.layer; }
    }
    return {project,edges,shortened};
  }

  function setup(current, primary, assets, download) {
    const $ = name=>document.getElementById("area-"+name);
    const dialog=$("dialog"), canvas=$("map"), ctx=canvas.getContext("2d");
    let previous;
    return (action,ready) => {
      const scene=current(), {width,depth}=scene.plane;
      if (scene.stockTile || (width===45 && depth===60) || scene.holes?.length)
        return ready(scene,{x:0,y:0});
      const point=primary() || (previous?.scene===scene && previous.center) || {x:0,y:0};
      const center={x:point.x,y:point.y};
      const suggested=scene.name.slice(0,85)+" - POI";
      $("name").value=previous?.scene===scene ? previous.name : suggested;
      $("continue").textContent=action;
      $("selection").disabled=!primary();
      const scale=Math.min((canvas.width-28)/Math.max(45,width),(canvas.height-28)/Math.max(60,depth));
      const px=x=>canvas.width/2+x*scale, py=y=>canvas.height/2+y*scale;
      const shapes=scene.objects.map(o=>[o, o.asset===poiProject.street ?
        poiGenerator.strips(o) : [poiGenerator.footprint(o,assets)]]);
      const access=scene.access;
      const outlines=access?.parking.map(r=>poiAccess.lot(r).poly)??[];
      const path=access?poiAccess.route(access.route,poiAccess.profiles[access.profile]).path:[];
      const guidePoints=[...(access?.route??[]),...(access?.starts??[]),...(access?.walkStops??[]),...[access?.entry,access?.goal].filter(Boolean),
        ...outlines.flat().map(([x,y])=>({x,y}))];
      $("plan").hidden=!guidePoints.length;
      $("plan").onclick=()=>{
        const x=guidePoints.map(p=>p.x),y=guidePoints.map(p=>p.y);
        const mid=values=>Number(((Math.min(...values)+Math.max(...values))/2).toFixed(6));
        move(mid(x),mid(y));
      };
      let copy;
      function render() {
        const {project,edges,shortened}=extract(scene,center,$("name").value.trim(),assets);
        copy=project;
        const ids=new Set(project.objects.map(o=>o.id));
        ctx.fillStyle="#131917";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle="#353e35";
        ctx.fillRect(px(-width/2),py(-depth/2),width*scale,depth*scale);
        for (const [obj,polys] of shapes) {
          ctx.fillStyle=!ids.has(obj.id) ? "#72796e" : edges.has(obj.id) ? "#ff8466" :
            obj.asset===poiProject.street ? "#acbfc6" : "#f0bc78";
          for (const poly of polys) {
            ctx.beginPath();
            for (const [x,y] of poly) ctx.lineTo(px(x),py(y));
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.lineWidth=3;
        ctx.strokeStyle="#92f2bd";
        ctx.fillStyle="rgba(132,239,174,.09)";
        const box=[px(center.x-22.5),py(center.y-30),scale*45,scale*60];
        ctx.fillRect(...box);
        ctx.strokeRect(...box);
        const info=[];
        if(guidePoints.length){
          ctx.save();
          ctx.lineWidth=3;
          const dropped="#ff907d";
          if(access.route.length){
            info.push(project.access.route.length?"Path kept":"Path left out");
            ctx.strokeStyle=project.access.route.length?"#86f7d8":dropped;
            ctx.beginPath();
            for(const p of path)ctx.lineTo(px(p.x),py(p.y));
            ctx.stroke();
          }
          for(const [key,label] of [["entry","Walk start"],["goal","Destination"]]){
            if(!access[key])continue;
            info.push(label+(project.access[key]?" kept":" left out"));
            ctx.fillStyle=project.access[key]?"#7cd6ff":dropped;
            ctx.beginPath();ctx.arc(px(access[key].x),py(access[key].y),6,0,Math.PI*2);ctx.fill();
          }
          if(access.walkStops?.length){
            const kept=project.access.walkStops?.length;
            info.push(access.walkStops.length+" walking stops "+(kept?"kept":"left out"));
            ctx.fillStyle=kept?"#a0ead9":dropped;
            for(const p of access.walkStops){
              ctx.beginPath();ctx.arc(px(p.x),py(p.y),4,0,Math.PI*2);ctx.fill();
            }
          }
          if(access.starts?.length){
            info.push(project.access.starts.length+" / "+access.starts.length+" test starts kept");
            for(const p of access.starts){
              ctx.fillStyle=Math.abs(p.x-center.x)<=22.50001&&Math.abs(p.y-center.y)<=30.00001?"#c3adff":dropped;
              ctx.fillRect(px(p.x)-5,py(p.y)-5,10,10);
            }
          }
          if(outlines.length)info.push(project.access.parking.length+" / "+outlines.length+" parking rows kept");
          for(const poly of outlines){
            ctx.strokeStyle=poly.every(([x,y])=>Math.abs(x-center.x)<=22.50001&&Math.abs(y-center.y)<=30.00001)?"#ffdb7b":dropped;
            ctx.beginPath();
            for(const [x,y] of poly)ctx.lineTo(px(x),py(y));
            ctx.closePath();ctx.stroke();
          }
          ctx.restore();
        }
        $("count").textContent=ids.size+" of "+scene.objects.length+" placements · "+shortened+" roads shortened · "+
          edges.size+" footprints beyond the edge"+(info.length?" · "+info.join(" · "):"");
        $("continue").disabled=$("save").disabled=!ids.size || !project.name;
      }
      function move(x,y) {
        center.x=Math.max(-width/2,Math.min(width/2,x));
        center.y=Math.max(-depth/2,Math.min(depth/2,y));
        $("x").value=center.x;
        $("y").value=center.y;
        render();
      }
      function drag(e) {
        const r=canvas.getBoundingClientRect();
        move(Math.round(((e.clientX-r.left)/r.width-.5)*canvas.width/scale),
             Math.round(((e.clientY-r.top)/r.height-.5)*canvas.height/scale));
      }
      canvas.onpointerdown=e=>{ canvas.setPointerCapture(e.pointerId); drag(e); };
      canvas.onpointermove=e=>{ if (canvas.hasPointerCapture(e.pointerId)) drag(e); };
      $("x").onchange=$("y").onchange=()=>move(+$("x").value,+$("y").value);
      $("name").oninput=render;
      $("selection").onclick=()=>move(primary().x,primary().y);
      $("cancel").onclick=()=>dialog.close();
      $("save").onclick=()=>download(copy);
      $("continue").onclick=()=>{
        previous={scene,center,name:copy.name};
        dialog.close();
        ready(copy,center);
      };
      move(point.x,point.y);
      dialog.showModal();
    };
  }
  window.poiArea={extract,setup};
})();
