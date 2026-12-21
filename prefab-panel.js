function setupPrefabPanel(api){
  const P=poiPrefabs,$=id=>document.getElementById("kit-"+id),dialog=$("dialog"),map=$("map");
  const assets=api.assets,ctx=map.getContext("2d"),num=n=>Number(n.toFixed(2));
  const controls=["yaw","lift","columns","rows","gapX","gapY","jitter","spin","seed"];
  const model=$("3d");
  let viewer,modelView=false,drag;
  let library=[],current,source,preview,site=false,transform,epoch=0;
  let picking=false,review=null;
  const status=text=>$("status").textContent=text;
  const count=n=>n+" object"+(n===1?"":"s");
  const make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
  const dimensions=b=>num(b.width)+" × "+num(b.depth)+" m";
  const card=(data,section,id)=>({data,section,id,info:P.describe(data,assets),
    family:id?"saved-"+id:section==="Starter sets"?"starter-"+data.name:crypto.randomUUID()});
  const saved=()=>library.filter(row=>row.id);
  function thumbnail(row){
    if(row.icon)return row.icon;
    const icon=row.icon=document.createElement("canvas"),b=row.info.box;
    icon.width=icon.height=120;icon.setAttribute("aria-hidden","true");
    const c=icon.getContext("2d"),s=98/Math.max(.1,b.width,b.depth);
    c.translate(60,60);
    c.strokeStyle="#274156";c.lineWidth=1;
    for(let i=-40;i<=40;i+=20){
      c.beginPath();c.moveTo(-60,i);c.lineTo(60,i);c.moveTo(i,-60);c.lineTo(i,60);c.stroke();
    }
    for(const o of row.data.items){
      const color=poiSpawn.kind(o.asset)?"#ffcc70":assets.get(o.asset)?.category==="Buildings"?"#77bfff":
        o.asset===poiProject.street?"#b5ccdd":"#7ce2bd";
      for(const poly of P.polygons(o,assets)){
        c.beginPath();
        for(const [x,y] of poly)c.lineTo((x-b.x)*s,(y-b.y)*s);
        c.closePath();c.fillStyle=color+"70";c.fill();c.strokeStyle=color;c.lineWidth=2.4;c.stroke();
      }
    }
    return icon;
  }
  function renderList(){
    const query=$("search").value.trim().toLowerCase();
    const list=$("list");
    list.replaceChildren();
    for(const section of ["Selection","Drafts","Imported","My library","Starter sets"]){
      const rows=library.filter(r=>r.section===section&&[r.data.name,...r.info.parts.keys()].join(" ").toLowerCase().includes(query));
      if(!rows.length)continue;
      list.append(make("div",section+" · "+rows.length));
      for(const row of rows){
        const b=make("button","");
        b.setAttribute("aria-pressed",String(row===current));
        b.append(thumbnail(row),make("strong",row.data.name),make("small",count(row.data.items.length)+" · "+dimensions(row.info.box)));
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
    picking=false;review=null;
    const {data,info}=row;
    $("name").value=data.name;
    $("label").textContent=data.name;
    $("remove").hidden=!row.id&&!["Drafts","Imported"].includes(row.section);
    $("remove").textContent=row.id?"Remove":"Dismiss";
    $("save").textContent=row.id?"Rename":"Save to library";
    $("summary").textContent=count(data.items.length)+" · "+dimensions(info.box)+" · "+info.markers+" spawners";
    $("parts").replaceChildren(...Array.from(info.parts,([name,n])=>make("span",n+" × "+name)));
    $("contents").open=false;
    for(const [key,value] of Object.entries(P.defaults())){
      if(typeof value==="boolean")$(key).checked=value;else $(key).value=value;
    }
    $("link").checked=false;$("group").disabled=false;$("link-note").hidden=true;
    $("spin").value=$("jitter").value=0;$("seed").value=1;
    $("filter").value="";
    $("port-name").value="";$("heading").value=$("high").value=0;
    for(const id of ["replace","combine","connect","variation"])$(id).open=false;
    tools();
    dialog.querySelector(".kit-options").scrollTop=0;
    $("x").value=row.section==="Selection"?data.anchor.x:0;
    $("y").value=row.section==="Selection"?data.anchor.y:0;
    status(row.section==="Drafts"?"Draft for this session. Save to library or export to keep it.":row.section==="Selection"?"Save this selection or place another copy.":row.section==="Imported"?
      "Imported for this session. Choose Save to library to keep this prefab.":"Select Site to position the layout, or place it in the viewport.");
    renderList();showSite(false,!$("model").disabled);
  }
  function settings(){
    const opts={};
    for(const key of controls)opts[key]=$(key).valueAsNumber;
    const selected=api.selected(),first=selected[0];
    const existing=current.section==="Selection"&&first?.kitLink&&selected.length===first.kitLink.count&&
      selected.every(o=>o.group===first.group&&o.kitLink?.family===first.kitLink.family);
    return {...opts,pivot:$("pivot").value,follow:$("follow").checked,group:$("group").checked,
      family:$("link").checked?(existing?first.kitLink.family:current.family):undefined};
  }
  const guarded=fn=>()=>{try{fn();}catch(e){status(e.message);}};
  function options(id,rows){
    $(id).replaceChildren(...rows.map(([label,value])=>new Option(label,value)));
  }
  function ports(id,row,initial){
    options(id,P.sockets(row.data,row.info.box).map((p,i)=>[(i>=6?"◆ ":"")+p.name,["anchor","center"][i]??i]));
    $(id).value=initial;
  }
  const child=()=>library[Number($("child").value)];
  function childPorts(){
    if(child())ports("from",child(),"2");
  }
  function removals(id,values,remove){
    $(id).replaceChildren(...values.map((name,i)=>{
      const line=make("div",name),b=make("button","×");
      line.className="kit-part";b.title="Remove "+name;
      b.onclick=guarded(()=>remove(i));line.append(b);return line;
    }));
  }
  const selectedLink=()=>current.section==="Selection"||library.includes(current.origin)&&current.origin?.section==="Selection";
  function tools(){
    const data=current.data;
    $("back").disabled=current.section!=="Drafts"||(!current.history.length&&!library.includes(current.origin));
    $("mark").setAttribute("aria-pressed","false");
    ports("pivot",current,"anchor");ports("to",current,"3");
    options("child",library.map((r,i)=>[r.data.name+" · "+r.section,i]));
    $("child").value=library.findIndex(r=>r!==current);
    childPorts();
    const names=[...new Set(data.items.map(o=>o.modules?.[0]).filter(Boolean))];
    options("scope",[["Entire set",""],...names.map(n=>[n,n])]);oldModels();
    removals("modules",names,i=>{
      edit({...named(),items:current.data.items.filter(o=>o.modules?.[0]!==names[i])},"combine");
    });
    removals("ports",(data.ports??[]).map(p=>p.name+" · "+p.yaw+"°"),i=>{
      edit({...named(),ports:current.data.ports.filter((_,j)=>i!==j)},"connect");
    });
    const selected=api.selected(),first=selected[0];
    const linked=selectedLink()&&!!first?.kitLink&&selected.every(o=>o.group===first.group&&o.kitLink?.family===first.kitLink.family);
    $("linked").hidden=!linked;
    if(linked){
      const n=new Set(source.objects.filter(o=>o.kitLink?.family===first.kitLink.family).map(o=>o.group)).size;
      $("family").textContent=n+" linked "+(n===1?"copy":"copies")+" in this project";
    }
  }
  function edit(data,section){
    const clean=P.entry(data),old=current;
    const row=card(clean,"Drafts");
    row.origin=old.origin??old;
    row.history=old.section==="Drafts"?[...old.history,old.data].slice(-25):[];
    if(old.section==="Drafts")library[library.indexOf(old)]=row;
    else library.unshift(row);
    $("search").value="";select(row);
    if(section){
      $(section).open=true;
      $(section).scrollIntoView({block:"nearest"});
    }
  }
  $("variant").onclick=guarded(()=>{
    const data=named(),row=card({...data,name:data.name.slice(0,50)+" variant"},"Drafts");
    row.history=[];library.unshift(row);$("search").value="";select(row);$("name").select();
  });
  $("back").onclick=guarded(()=>{
    const old=current,previous=old.history.at(-1);
    const row=previous?card(previous,"Drafts"):old.origin;
    if(!row)return;
    if(previous){
      row.origin=old.origin;row.history=old.history.slice(0,-1);
      library[library.indexOf(old)]=row;
    }else library=library.filter(r=>r!==old);
    select(row);
  });
  function oldModels(){
    const scope=$("scope").value;
    const totals=new Map();
    for(const o of current.data.items){
      if(scope&&o.modules?.[0]!==scope)continue;
      const a=assets.get(o.asset);
      if(a?.bounds&&a.kind==="mesh")totals.set(a,(totals.get(a)??0)+1);
    }
    options("old",[...totals].map(([a,n])=>[n+" × "+a.name+" · "+a.source,a.id]));
    newModels();
  }
  function newModels(){
    const asset=assets.get($("old").value);
    const query=$("filter").value.trim().toLowerCase();
    const choices=asset&&$("replace").open?[...assets.values()].filter(a=>
      a.kind==="mesh"&&a.bounds&&a.category===asset.category&&a.id!==asset.id&&
      (a.name+" "+a.source).toLowerCase().includes(query)):[];
    options("new",choices.sort((a,b)=>a.name.localeCompare(b.name)).map(a=>[a.name+" · "+a.source,a.id]));
    $("swap").disabled=!choices.length;
  }
  $("filter").oninput=newModels;
  $("replace").ontoggle=newModels;
  $("old").onchange=newModels;$("scope").onchange=oldModels;
  $("swap").onclick=guarded(()=>edit(P.replace(named(),$("old").value,$("new").value,assets,$("scope").value),"replace"));
  $("child").onchange=childPorts;
  $("attach").onclick=guarded(()=>edit(P.nest(named(),child().data,assets,{
    to:$("to").value,from:$("from").value,gap:$("space").valueAsNumber,
    turn:$("twist").valueAsNumber,lift:$("rise").valueAsNumber
  }),"combine"));
  $("reroll").onclick=()=>{
    $("seed").value=crypto.getRandomValues(new Uint32Array(1))[0];
    if(!$("spin").valueAsNumber&&!$("jitter").valueAsNumber)$("spin").value=15;
    refresh();
  };
  $("link").oninput=()=>{
    const on=$("link").checked;
    if(on)$("group").checked=true;
    $("group").disabled=on;$("link-note").hidden=!on;
  };
  $("detach").onclick=guarded(()=>{
    const first=api.selected()[0],changes=new Map();
    for(const o of source.objects)if(o.group===first.group&&o.kitLink?.family===first.kitLink.family){
      if(o.locked||o.hidden)throw Error("Show and unlock this copy before detaching.");
      const copy={...o};delete copy.kitLink;changes.set(o.id,copy);
    }
    api.update(changes,"Detach prefab");dialog.close();
  });
  $("review").onclick=guarded(()=>{
    if(review){review=null;status("Review cancelled. The project is unchanged.");showSite(false);return;}
    const result=P.synchronize(source,api.selected(),named());
    if([...result.changes.values()].some(o=>!assets.has(o.asset)&&o.asset!==poiProject.street))
      throw Error("Restore missing models before updating linked copies.");
    const swaps=new Map();
    let moved=0;
    for(const o of source.objects){
      const next=result.changes.get(o.id);
      if(!next)continue;
      if(next.asset!==o.asset){
        const title=(assets.get(o.asset)?.name??o.asset)+" → "+(assets.get(next.asset)?.name??next.asset);
        swaps.set(title,(swaps.get(title)??0)+1);
      }
      if(["x","y","z","yaw","pitch","roll","scale","scaleX","scaleY","scaleZ"].some(k=>
        Math.abs((o[k]??0)-(next[k]??0))>1e-6))moved++;
    }
    $("impact").textContent=count(result.changes.size)+" across "+result.copies+" groups · "+moved+" transforms changed";
    $("diff").replaceChildren(...Array.from(swaps,([name,n])=>make("div",n+" × "+name)));
    review=result;showSite(false);
    dialog.querySelector(".kit-options").scrollTop=0;
  });
  $("mark").onclick=guarded(()=>{
    if(!picking&&!$("port-name").value.trim())throw Error("Name the connection point first.");
    picking=!picking;showSite(false);
  });
  function refresh(){
    preview=null;
    $("review").textContent=review?"Cancel review":"Review sync";
    $("apply").textContent=review?"Update linked copies":"Place at X, Y";
    $("cursor").hidden=!!review;
    dialog.querySelector(".kit-options").classList.toggle("review",!!review);
    $("changes").hidden=!review;$("detach").hidden=!!review;
    $("mark").setAttribute("aria-pressed",String(picking));
    $("apply").disabled=$("cursor").disabled=true;
    $("total").textContent="";
    const check=$("check");
    check.classList.add("warning");
    try{
      const data=named(),info=current.info,opts=picking||review?P.defaults():settings();
      const point=picking||review?data.anchor:{x:$("x").valueAsNumber,y:$("y").valueAsNumber};
      const batches=review?[[...review.changes.values()]]:P.layout(data,info.box,opts,point,api.height),items=batches.flat();
      const box=P.bounds(items,assets);
      const context=review?{...source,objects:source.objects.filter(o=>!review.changes.has(o.id))}:source;
      const {origins,edges,duplicates,conflicts,overBudget}=P.check(context,items,assets);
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
      if(picking){
        check.textContent="Click the original plan to add a point. Press Pick point again to cancel.";
        $("apply").disabled=$("cursor").disabled=true;
      }
      if(review){
        $("total").textContent=review.copies+" linked · "+count(items.length);
        status("Review all linked copies. Applying replaces their local edits. Ctrl+Z undoes the update.");
        $("apply").disabled||=!!edges;
      }
    }catch(e){check.textContent=e.message;}
    if(modelView&&!preview){showSite(false);return;}
    draw(true);
  }
  function showSite(value,three=false){
    if(value||three)picking=false;
    site=value;modelView=three;
    model.hidden=!three;map.hidden=three;
    $("model").setAttribute("aria-pressed",String(three));
    $("site").setAttribute("aria-pressed",String(site));
    $("detail").setAttribute("aria-pressed",String(!site&&!three));
    map.style.cursor=site&&!review||picking?"crosshair":"default";
    $("legend").textContent=site?"Click or drag to move · Gray existing · Coral outside · Gold pivot":"Top view · Mint props · Blue buildings · Gold pivot · +Y down";
    if(three)$("legend").textContent="Drag to orbit · Wheel to zoom · Double-click to fit";
    else if(picking)$("legend").textContent="Pick a point · Original orientation · +X right · +Y down";
    else if(review)$("legend").textContent=site?"Gray existing · Mint and blue proposed · Coral outside":"Proposed copies · Choose Site to check surrounding objects";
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
    if(site)for(const o of source.objects)if(!review?.changes.has(o.id))paint(o,true);
    for(const o of items)paint(o,false);
    if(review)return;
    if(!site&&preview.batches.length===1&&preview.data.ports?.length){
      const angle=items[0].yaw-preview.data.items[0].yaw;
      const ports=poiEdit.relocate(preview.data.ports,preview.data.items[0],items[0],angle);
      ctx.font="bold 12px Segoe UI";ctx.textAlign="center";
      for(const p of ports){
        const a=p.yaw*Math.PI/180,u=X(p.x),v=Y(p.y);
        ctx.fillStyle="#ffcd7a";ctx.strokeStyle="#ffcd7a";ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(u,v,4,0,2*Math.PI);ctx.fill();
        ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(u+16*Math.cos(a),v+16*Math.sin(a));ctx.stroke();
        ctx.fillText(p.name,Math.max(40,Math.min(w-40,u)),Math.max(13,v-10));
      }
    }
    const angle=items[0].yaw-preview.data.items[0].yaw;
    const [actual]=poiEdit.relocate([P.pivotOf(preview.data,current.info.box,preview.opts.pivot)],preview.data.items[0],items[0],angle);
    const u=X(actual.x),v=Y(actual.y);
    ctx.strokeStyle="#ffcc73";ctx.lineWidth=2;ctx.beginPath();ctx.arc(u,v,5,0,Math.PI*2);ctx.stroke();
    const t=actual.yaw*Math.PI/180;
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
  map.onpointerdown=e=>{
    if(review||e.button!==0)return;
    if(picking&&transform){
      const rect=map.getBoundingClientRect(),{x,y,scale}=transform;
      const data=current.data,p={name:$("port-name").value,x:num((e.clientX-rect.left-x)/scale),
        y:num((e.clientY-rect.top-y)/scale),z:data.anchor.z+$("high").valueAsNumber,yaw:$("heading").valueAsNumber};
      guarded(()=>{
        edit({...named(),ports:[...(data.ports??[]),p]},"connect");showSite(false);
        $("pivot").value=String(5+current.data.ports.length);refresh();
      })();
    }else if(site){map.setPointerCapture(e.pointerId);position(e);}
  };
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
    if(review){
      try{api.update(review.changes,"Update linked copies");dialog.close();}catch(e){status(e.message);}
      return;
    }
    const {data,batches,opts}=preview;
    dialog.close();api.insert(P.copies(data,batches,opts.group,opts.family),"Place "+data.name);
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
      if(row.id||["Drafts","Imported"].includes(row.section))library[library.indexOf(row)]=copy;else library.unshift(copy);
      if(current===row){current=copy;$("save").textContent="Rename";$("remove").textContent="Remove";$("remove").hidden=false;}
      const pivot=$("pivot").value;
      $("search").value="";renderList();tools();$("pivot").value=pivot;refresh();status("Saved locally · "+data.name);
    }catch(e){status(e.name==="Error"?e.message:"Could not save locally. Use Export JSON for a portable copy.");}
    finally{$("save").disabled=false;}
  };
  $("remove").onclick=async()=>{
    const row=current,token=epoch;
    if(["Drafts","Imported"].includes(row.section)){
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
    const imported=library.filter(r=>["Drafts","Imported"].includes(r.section));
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
