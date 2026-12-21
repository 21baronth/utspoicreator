function setupPrefabPanel(api){
  const P=poiPrefabs,$=id=>document.getElementById("kit-"+id),dialog=$("dialog"),map=$("map");
  const assets=api.assets,ctx=map.getContext("2d"),num=n=>Number(n.toFixed(2));
  const controls=["yaw","lift","columns","rows","gapX","gapY"];
  const model=$("3d");
  let viewer,modelView=false,drag;
  let library=[],current,source,preview,site=false,transform,epoch=0;
  const status=text=>$("status").textContent=text;
  const count=n=>n+" object"+(n===1?"":"s");
  const make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
  const dimensions=b=>num(b.width)+" × "+num(b.depth)+" m";
  const card=(data,section,id)=>({data,section,id,info:P.describe(data,assets)});
  const saved=()=>library.filter(row=>row.id);
  function renderList(){
    const query=$("search").value.trim().toLowerCase();
    const list=$("list");
    list.replaceChildren();
    for(const section of ["Selection","Imported","My library","Starter sets"]){
      const rows=library.filter(r=>r.section===section&&[r.data.name,...r.info.parts.keys()].join(" ").toLowerCase().includes(query));
      if(!rows.length)continue;
      list.append(make("div",section+" · "+rows.length));
      for(const row of rows){
        const b=make("button","");
        b.setAttribute("aria-pressed",String(row===current));
        b.append(make("strong",row.data.name),make("small",count(row.data.items.length)+" · "+dimensions(row.info.box)));
        b.onclick=()=>select(row);
        list.append(b);
      }
    }
    if(!list.children.length)list.append(make("small","No matches. Try a part name."));
    $("backup").disabled=!saved().length;
    const total=library.filter(r=>r.section==="Imported").length;
    $("keep").hidden=!total;
    $("keep").textContent="Save imports ("+total+")";
  }
  function named(){
    const name=$("name").value.trim();
    if(!name)throw Error("Enter a prefab name first.");
    return {...current.data,name};
  }
  function select(row){
    current=row;
    const {data,info}=row;
    $("name").value=data.name;
    $("label").textContent=data.name;
    $("remove").hidden=!row.id&&row.section!=="Imported";
    $("remove").textContent=row.id?"Remove":"Dismiss";
    $("save").textContent=row.id?"Rename":"Save to library";
    $("summary").textContent=count(data.items.length)+" · "+dimensions(info.box)+" · "+info.markers+" spawners";
    $("parts").replaceChildren(...Array.from(info.parts,([name,n])=>make("span",n+" × "+name)));
    $("contents").open=false;
    for(const [key,value] of Object.entries(P.defaults())){
      if(typeof value==="boolean")$(key).checked=value;else $(key).value=value;
    }
    $("x").value=row.section==="Selection"?data.anchor.x:0;
    $("y").value=row.section==="Selection"?data.anchor.y:0;
    status(row.section==="Selection"?"Save this selection or place another copy.":row.section==="Imported"?
      "Imported for this session. Choose Save to library to keep this prefab.":"Select Site to position the layout, or place it in the viewport.");
    renderList();showSite(false,!$("model").disabled);
  }
  function settings(){
    const opts={};
    for(const key of controls)opts[key]=$(key).valueAsNumber;
    return {...opts,pivot:$("pivot").value,follow:$("follow").checked,group:$("group").checked};
  }
  function refresh(){
    preview=null;
    $("apply").disabled=$("cursor").disabled=true;
    $("total").textContent="";
    const check=$("check");
    check.classList.add("warning");
    try{
      const data=named(),info=current.info,opts=settings();
      const point={x:$("x").valueAsNumber,y:$("y").valueAsNumber};
      const batches=P.layout(data,info.box,opts,point,api.height),items=batches.flat();
      const box=P.bounds(items,assets);
      const {origins,edges,duplicates,conflicts,overBudget}=P.check(source,items,assets);
      preview={data,box,batches,items,point,opts};
      $("total").textContent=batches.length+" "+(batches.length===1?"copy":"copies")+" · "+count(items.length)+" · "+dimensions(box);
      const notes=[];
      if(info.missing.length)notes.push("Missing assets · "+info.missing.map(s=>s.split(".").at(-1)).slice(0,3).join(", "));
      if(origins)notes.push(origins+" outside the plane. Move the layout or try Center.");
      if(edges)notes.push(edges+" footprints cross the edge.");
      if(duplicates)notes.push(duplicates+" matching positions. Check for duplicates.");
      if(conflicts)notes.push(conflicts+" spawn spacing conflicts. Check the Spawn report.");
      if(overBudget)notes.push("Over 2,000 objects after placement. Extract an area before export.");
      if(info.actors)notes.push(info.actors+" stock actors may be project only.");
      if(data.items.some(o=>o.lootRef!=null)&&data.template!==(source.stockTile??""))
        notes.push("Review loot references against the destination template.");
      check.textContent=notes.join(" ")||"All origins fit. Use Validate after placement to check overlaps and spawn rules.";
      check.classList.toggle("warning",!!notes.length);
      $("cursor").disabled=!!info.missing.length;
      $("apply").disabled=!!origins||!!info.missing.length;
    }catch(e){check.textContent=e.message;}
    if(modelView&&!preview){showSite(false);return;}
    draw(true);
  }
  function showSite(value,three=false){
    site=value;modelView=three;
    model.hidden=!three;map.hidden=three;
    $("model").setAttribute("aria-pressed",String(three));
    $("site").setAttribute("aria-pressed",String(site));
    $("detail").setAttribute("aria-pressed",String(!site&&!three));
    map.style.cursor=site?"crosshair":"default";
    $("legend").textContent=site?"Click or drag to move · Gray existing · Coral outside · Gold pivot":"Top view · Mint props · Blue buildings · Gold pivot · +Y down";
    if(three)$("legend").textContent="Drag to orbit · Wheel to zoom · Double-click to fit";
    refresh();
  }
  function renderModel(fit=false){
    if(!dialog.open||!modelView||!preview||!model.clientWidth||!model.clientHeight)return;
    try{
      viewer??=createPoi3D(model,assets,()=>renderModel());
      const {items,box}=preview;
      if(fit){
        let low=Infinity,high=-Infinity;
        for(const o of items){
          const bounds=assets.get(o.asset)?.bounds;
          const [a,b]=bounds?poiProject.placementBounds(bounds,o)[2]:[0,50];
          low=Math.min(low,o.z+a/100);high=Math.max(high,o.z+b/100);
        }
        const height=high-low;
        viewer.fit({width:Math.max(.5,box.width,height),depth:Math.max(.5,box.depth,height)},[box.x,box.y,(low+high)/2]);
        viewer.zoom(-150);
      }
      const objects=items.map((o,i)=>({...o,id:"kit-"+i}));
      viewer.draw({plane:source.plane,objects,isolated:true},null,null,{minutes:740,textures:true});
    }catch{
      $("model").disabled=true;showSite(false);status("3D preview unavailable. Use Plan or Site.");
    }
  }
  model.onpointerdown=e=>{
    model.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY};
  };
  model.onpointermove=e=>{
    if(!drag||!viewer)return;
    viewer.orbit(e.clientX-drag.x,e.clientY-drag.y);
    drag={x:e.clientX,y:e.clientY};renderModel();
  };
  model.onlostpointercapture=()=>{drag=null;};
  model.onwheel=e=>{e.preventDefault();viewer?.zoom(e.deltaY);renderModel();};
  model.ondblclick=()=>renderModel(true);
  new ResizeObserver(()=>renderModel(true)).observe(model);
  function draw(fit=false){
    if(!dialog.open)return;
    if(modelView)return renderModel(fit);
    const w=map.clientWidth,h=map.clientHeight,dpr=devicePixelRatio||1;
    if(!w||!h)return;
    map.width=Math.round(w*dpr);map.height=Math.round(h*dpr);
    ctx.scale(dpr,dpr);ctx.fillStyle="#10283b";ctx.fillRect(0,0,w,h);
    transform=null;
    if(!preview)return;
    const {items,box,point}=preview,{plane}=source;
    const b=site?{...plane,x:0,y:0}:box;
    const scale=Math.max(.00001,Math.min((w-54)/Math.max(.5,b.width),(h-58)/Math.max(.5,b.depth)));
    const x=w/2-b.x*scale,y=h/2-b.y*scale;
    transform={scale,x,y};
    const X=v=>x+v*scale,Y=v=>y+v*scale;
    const step=Math.pow(10,Math.ceil(Math.log10(13/scale)));
    ctx.lineWidth=1;
    for(const [origin,extent,vertical] of [[x,w,true],[y,h,false]]){
      const gap=step*scale;
      for(let n=Math.ceil(-origin/gap);n*gap+origin<=extent;n++){
        const k=n*gap+origin;
        ctx.beginPath();ctx.moveTo(vertical?k:0,vertical?0:k);ctx.lineTo(vertical?k:w,vertical?h:k);
        ctx.strokeStyle=n%5?"#1a364b":"#28485d";ctx.stroke();
      }
    }
    if(site){
      ctx.strokeStyle="#89a6b7";
      ctx.strokeRect(X(-b.width/2),Y(-b.depth/2),b.width*scale,b.depth*scale);
    }
    function paint(o,existing){
      const kind=poiSpawn.kind(o.asset);
      const road=o.asset===poiProject.street,building=assets.get(o.asset)?.category==="Buildings";
      for(const poly of P.polygons(o,assets)){
        const outside=site&&poly.some(([u,v])=>Math.abs(u)>plane.width/2||Math.abs(v)>plane.depth/2);
        const color=existing?"#728799":outside?"#ff8874":kind?poiSpawn.icons[kind][1]:road?"#bfd0d8":building?"#79baff":"#79e6c2";
        ctx.beginPath();
        for(const [u,v] of poly)ctx.lineTo(X(u),Y(v));
        ctx.closePath();
        ctx.fillStyle=color+(existing?"41":"58");ctx.fill();
        ctx.strokeStyle=color;ctx.lineWidth=existing?.7:1.4;ctx.stroke();
      }
      if(kind&&!existing){
        ctx.fillStyle="#ffce76";ctx.beginPath();ctx.arc(X(o.x),Y(o.y),9,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#10283b";ctx.font="bold 11px Segoe UI";ctx.textAlign="center";ctx.fillText(poiSpawn.icons[kind][0],X(o.x),Y(o.y)+4);
      }
    }
    if(site)for(const o of source.objects)paint(o,true);
    for(const o of items)paint(o,false);
    const u=X(point.x),v=Y(point.y);
    ctx.strokeStyle="#ffcc73";ctx.lineWidth=2;ctx.beginPath();ctx.arc(u,v,5,0,Math.PI*2);ctx.stroke();
    const t=preview.opts.yaw*Math.PI/180;
    ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(u+15*Math.cos(t),v+15*Math.sin(t));ctx.stroke();
    ctx.textAlign="left";ctx.font="12px Segoe UI";ctx.fillStyle="#e8f4fa";
    const bar=step*scale>90?step/2:step;
    ctx.fillText(bar+" m",13,h-14);ctx.fillRect(13,h-9,bar*scale,2);
  }
  new ResizeObserver(draw).observe(map);
  function position(e){
    if(!site||!transform)return;
    const r=map.getBoundingClientRect(),{x,y,scale}=transform;
    const p=api.snap({x:(e.clientX-r.left-x)/scale,y:(e.clientY-r.top-y)/scale});
    $("x").value=p.x;$("y").value=p.y;refresh();
  }
  map.onpointerdown=e=>{if(site&&e.button===0){map.setPointerCapture(e.pointerId);position(e);}};
  map.onpointermove=e=>{if(map.hasPointerCapture(e.pointerId))position(e);};
  $("search").oninput=renderList;
  $("model").onclick=()=>showSite(false,true);
  $("site").onclick=()=>showSite(true);
  $("detail").onclick=()=>showSite(false);
  $("name").oninput=()=>{$("label").textContent=$("name").value;refresh();};
  $("controls").oninput=e=>{
    if(["kit-x","kit-y"].includes(e.target.id))showSite(true);
    else refresh();
  };
  $("turn").onclick=()=>{$("yaw").value=(($("yaw").valueAsNumber||0)+450)%360;refresh();};
  $("center").onclick=()=>{
    if(!preview)return;
    $("x").value=Number((preview.point.x-preview.box.x).toFixed(5));
    $("y").value=Number((preview.point.y-preview.box.y).toFixed(5));showSite(true);
  };
  $("close").onclick=()=>dialog.close();
  $("cursor").onclick=()=>{
    if(!preview||$("cursor").disabled)return;
    const {data,opts}=preview;
    dialog.close();api.cursor(data,opts);
  };
  $("apply").onclick=()=>{
    if(!preview||$("apply").disabled)return;
    const {data,batches,opts}=preview;
    dialog.close();api.insert(P.copies(data,batches,opts.group),"Place "+data.name);
  };
  function download(rows,name){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([P.pack(rows)],{type:"application/json"}));
    a.download=name.replace(/[^\p{L}\p{N} _-]+/gu,"-")+".uts-prefabs.json";
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  $("export").onclick=()=>{try{const data=named();download([data],data.name);}catch(e){status(e.message);}};
  $("backup").onclick=()=>download(saved().map(r=>r.data),"POI prefab library");
  $("save").onclick=async()=>{
    const row=current,token=epoch;
    $("save").disabled=true;
    try{
      const data=named(),id=row.id??crypto.randomUUID();
      await api.store("put",{id,...data});
      if(token!==epoch)return;
      const copy=card(data,"My library",id);
      if(row.id||row.section==="Imported")library[library.indexOf(row)]=copy;else library.unshift(copy);
      if(current===row){current=copy;$("save").textContent="Rename";$("remove").textContent="Remove";$("remove").hidden=false;}
      $("search").value="";renderList();status("Saved locally · "+data.name);
    }catch(e){status(e.name==="Error"?e.message:"Could not save locally. Use Export JSON for a portable copy.");}
    finally{$("save").disabled=false;}
  };
  $("remove").onclick=async()=>{
    const row=current,token=epoch;
    if(row.section==="Imported"){
      library=library.filter(r=>r!==row);$("search").value="";select(library[0]);return;
    }
    if(!row.id||!confirm("Remove "+row.data.name+" from this library?"))return;
    try{
      await api.store("delete",row.id);
      if(token!==epoch)return;
      library=library.filter(r=>r!==row);
      $("search").value="";select(library[0]);
    }catch{status("Could not remove the prefab.");}
  };
  $("import").onclick=()=>$("file").click();
  $("keep").onclick=async()=>{
    const token=epoch,imports=library.filter(row=>row.section==="Imported");
    const known=new Set(saved().map(row=>JSON.stringify(row.data)));
    const additions=[];
    for(const {data} of imports){
      const key=JSON.stringify(data);
      if(known.has(key))continue;
      known.add(key);additions.push({id:crypto.randomUUID(),...data});
    }
    $("keep").disabled=$("save").disabled=true;
    try{
      if(additions.length)await api.keep(additions);
      if(token!==epoch)return;
      library=library.filter(row=>!imports.includes(row));
      const rows=additions.map(({id,...data})=>card(data,"My library",id));
      library.unshift(...rows);$("search").value="";select(library[0]);
      status("Saved "+rows.length+" · Skipped "+(imports.length-rows.length)+" identical prefabs.");
    }catch{status("Could not store these imports. Your files are still available in this session.");}
    finally{$("keep").disabled=$("save").disabled=false;}
  };
  $("file").onchange=async()=>{
    const files=[...$("file").files],token=epoch;
    $("file").value="";
    if(!files.length)return;
    try{
      const additions=[];
      for(const file of files){
        const rows=P.unpack(await file.text());
        for(const row of rows)additions.push(card(row,"Imported"));
      }
      if(token!==epoch||!dialog.open)return;
      library.unshift(...additions);$("search").value="";select(additions[0]);
      $("list").scrollTop=0;
      status("Imported "+additions.length+" for this session · Placements only. Save to library to keep a copy.");
    }catch(e){status("Import failed · "+e.message);}
  };
  async function open(){
    const token=++epoch;
    source=api.scene();
    const starter=P.starters().map(data=>card(data,"Starter sets"));
    const imported=library.filter(r=>r.section==="Imported");
    const rows=[];let warning="";
    try{const selection=api.selection();if(selection)rows.push(card(selection,"Selection"));}
    catch(e){warning=e.message;}
    try{
      for(const row of await api.store("getAll")){
        try{rows.push(card(P.entry(row),"My library",row.id));}catch{warning="A saved prefab could not be read.";}
      }
    }catch{warning="Local storage unavailable. Export JSON to keep a copy.";}
    if(token!==epoch||source!==api.scene())return;
    library=[...rows,...imported,...starter];$("search").value="";
    dialog.showModal();select(library[0]);$("list").scrollTop=0;
    if(warning)status(warning);
  }
  return {open};
}
