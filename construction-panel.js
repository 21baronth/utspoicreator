// Construction previews are isolated from the project until Apply.
function setupConstruction(api){
  const C=poiConstruction, assets=api.assets, $=id=>document.getElementById("build-"+id);
  const dialog=$("dialog"),canvas=$("map"),model=$("3d"),ctx=canvas.getContext("2d");
  const num=id=>$(id).valueAsNumber, val=id=>$(id).value, checked=id=>$(id).checked;
  const fmt=v=>Number(v.toFixed(3)), avg=a=>(a[0]+a[1])/2;
  const mid=b=>({x:avg(b.x),y:avg(b.y)});
  const footprint=o=>C.box(o,assets,true);
  const panelList=[...assets.values()].filter(a=>a.kind==="mesh"&&a.bounds&&a.category==="Props");
  const family=a=>/fence/i.test(a.name)?"Fence":/wall/i.test(a.name)?"Wall":/barrier|barricade/i.test(a.name)?"Barrier":"Props";
  const partName=a=>a.name+" · "+a.source;
  const magnet=document.getElementById("magnet");
  function settings(){
    magnet.setAttribute("aria-pressed",String(checked("magnet")));
    api.draw();
  }
  magnet.onclick=()=>{$("magnet").checked=!checked("magnet");settings();};
  for(const id of ["magnet","radius","match","dims"])$(id).onchange=settings;
  const options=()=>({enabled:checked("magnet"),dims:checked("dims"),match:checked("match"),radius:Math.min(3,Math.max(.02,num("radius")||.6))});
  let scene,items,primary,visible,mode,points=[],pending,pivot,base,levelsKey="",three=false;
  let camera,viewer,drag,hover,owner;
  function supports(){
    return visible.filter(o=>!items.includes(o)&&assets.get(o.asset)?.bounds&&o.asset!==poiProject.street);
  }
  function fillPanels(id){
    const list=panelList.filter(a=>val("family")==="Props"||family(a)===val("family"));
    $("asset").replaceChildren(...list.map(a=>new Option(partName(a),a.id)));
    const first=list.find(a=>a.id===id)??list.find(a=>/^(Fence Wood Straight 01|Wall Brick 01|Barricade Concrete 01)$/i.test(a.name));
    if(first)$("asset").value=first.id;
  }
  function placePivot(p){
    $("origin").value="custom";$("x").value=fmt(p.x);$("y").value=fmt(p.y);
  }
  function placeCenter(p){$("u").value=fmt(p.x);$("v").value=fmt(p.y);}
  function aim(){
    const obj=visible.find(o=>o.id===val("base"));
    const b=obj&&C.box(obj,assets);
    if(b)placeCenter(b.center);
    else if(primary)placeCenter(primary);
  }
  function preparePoints(){
    const gate=val("gate"),last=points.length-(val("shape")==="closed"?0:1);
    $("gate").replaceChildren(new Option("No gate opening","-1"));
    for(let i=0;i<last;i++)$("gate").add(new Option("Side "+(i+1)+" · "+(i+1)+" → "+((i+1)%points.length+1),i));
    if(gate!==""&&Number(gate)<last)$("gate").value=gate;
    $("points").replaceChildren(...points.map((p,i)=>{
      const row=document.createElement("div");row.className="build-point";
      row.append(String(i+1));
      for(const axis of ["x","y"]){
        const el=document.createElement("input");
        el.type="number";el.step=".01";el.value=fmt(p[axis]);
        el.setAttribute("aria-label","Point "+(i+1)+" "+axis.toUpperCase());
        el.oninput=()=>{p[axis]=el.valueAsNumber;refresh();};
        row.append(el);
      }
      const del=document.createElement("button");del.textContent="×";del.title="Remove point "+(i+1);
      del.onclick=()=>{points.splice(i,1);preparePoints();refresh();};
      row.append(del);return row;
    }));
    $("add").disabled=points.length>=100;
  }
  function trace(around){
    const gap=num("pad");
    if(!(gap>=0))return warn("Enter a nonnegative inset or clearance.");
    const {width:w,depth:h}=scene.plane;
    let x0=-w/2+gap,x1=-x0,y0=-h/2+gap,y1=-y0;
    if(around){
      try{
        const b=C.bounds(items,assets);
        x0=b.x[0]-gap;x1=b.x[1]+gap;y0=b.y[0]-gap;y1=b.y[1]+gap;
      }catch(err){return warn(err.message);}
    }
    if(x0>=x1||y0>=y1)return warn("Reduce the inset to fit the lot.");
    points=[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}];
    $("shape").value="closed";preparePoints();refresh(true);
  }
  function warn(msg){
    $("message").textContent=msg;$("message").dataset.error="true";
    $("apply").disabled=true;pending=null;
  }
  function preview(){
    base=pivot=null;
    if(mode==="panels"){
      const asset=assets.get(val("asset"));
      if(!asset)throw Error("Choose a stock panel.");
      const lengths=asset.bounds.map(pair=>(pair[1]-pair[0])/100);
      $("spec").textContent=lengths.map(fmt).join(" × ")+" m · Fits the long axis to each run";
      $("cut").hidden=val("gate")==="-1";
      const path=hover?[...points,hover]:points;
      const plan=C.panels(asset,path,{closed:val("shape")==="closed",follow:checked("follow"),
        lift:num("lift"),flip:checked("flip"),gate:+val("gate"),width:num("width"),position:num("position")},api.height);
      const ratios=plan.runs.map(r=>r.ratio);
      const length=plan.runs.reduce((sum,r)=>sum+r.length,0);
      const min=Math.min(...ratios),max=Math.max(...ratios);
      return {...plan,summary:plan.items.length+" panels · "+length.toFixed(2)+" m built",
        message:(min<.65||max>1.35?"Large stretch · ":"")+"Panel length "+Math.round(min*100)+"–"+Math.round(max*100)+"%"+
          (plan.gate.length?" · "+num("width")+" m opening":"")+" · Check corners and slopes in 3D."};
    }
    if(!api.movable(items))throw Error("Select visible, unlocked models before opening Construct.");
    const b=C.bounds(items,assets);
    let next,summary=items.length+" selected",message="Gold shows the proposed placements. Apply once, undo once.";
    if(mode==="align"){
      $("ref").disabled=["gaps","centers"].includes(val("op"));
      $("axis").disabled=val("op")==="yaw";
      next=C.align(items,items.find(o=>o.id===val("ref")),assets,val("axis").toLowerCase(),val("op"));
    }else if(mode==="pivot"){
      const type=val("origin"),side=Number(val("side"))-1, corners=footprint(primary).corners;
      $("side-label").hidden=!["corner","edge"].includes(type);
      const a=corners[side],d=corners[(side+1)%4];
      pivot=type==="corner"?a:type==="edge"?{x:(a.x+d.x)/2,y:(a.y+d.y)/2}:
        type==="model"?primary:type==="center"?mid(b):{x:num("x"),y:num("y")};
      if(type!=="custom"){$("x").value=fmt(pivot.x);$("y").value=fmt(pivot.y);}
      next=C.rotate(items,pivot,num("angle"));
      summary+=" · "+num("angle")+"°";
    }else{
      base=visible.find(o=>o.id===val("base"));
      const at={x:num("u"),y:num("v")};
      if(![at.x,at.y,num("offset")].every(Number.isFinite))throw Error("Enter a position and offset.");
      const heights=base?C.levels(base,assets,at):[api.height(at)];
      const key=JSON.stringify([base?.id,heights]);
      if(levelsKey!==key){
        $("level").replaceChildren(...heights.map((z,i)=>new Option((i+1)+" · Z "+fmt(z)+" m",z)));
        levelsKey=key;
      }
      if(!heights.length)throw Error("No surface here. Center on the support or click inside it.");
      const z=Number(val("level"))+num("offset");
      next=items.map(o=>({...o,x:o.x+at.x-avg(b.x),y:o.y+at.y-avg(b.y),z:o.z+z-b.z[0]}));
      pivot=at;
      summary="Base at "+fmt(z)+" m · "+heights.length+" height"+(heights.length===1?"":"s");
      message=base&&!poiProject.previewGeometry(base.asset)?"Using the bounding box top. Verify this height.":
        "Sampled at the selection center. Check overhangs and clearance in 3D.";
    }
    return {items:next,summary,message};
  }
  function refresh(fit=false){
    if(!dialog.open)return;
    pending=null;
    $("apply").disabled=true;$("message").dataset.error="false";
    $("summary").textContent=mode==="panels"?points.length+" points":items.length+" selected";
    try{
      const plan=preview();
      const outside=plan.items.filter(o=>![o.x,o.y,o.z,o.yaw].every(Number.isFinite)||!api.inside(o)||
        footprint(o).corners.some(p=>Math.abs(p.x)>scene.plane.width/2+.0001||Math.abs(p.y)>scene.plane.depth/2+.0001));
      pending=plan;
      $("summary").textContent=plan.summary;
      $("message").textContent=outside.length?outside.length+" outside the site. Adjust the preview.":plan.message;
      $("message").dataset.error=String(!!outside.length);
      $("apply").disabled=!!outside.length||!!hover;
    }catch(err){warn(err.message);}
    if(fit)fitPlan();
    paint();
    if(three)render3d(fit);
  }
  function fitPlan(){
    const {width,depth}=scene.plane;
    camera={x:0,y:0,w:width,h:depth};
    if(mode==="panels"&&!points.length)return;
    const pts=mode==="panels"?points:[...items,...(pending?.items??[]),...(base?[base]:[])].flatMap(o=>footprint(o)?.corners??[]);
    if(pivot)pts.push(pivot);
    const range=k=>pts.map(p=>p[k]).filter(n=>Number.isFinite(n)&&Math.abs(n)<=100000);
    const xs=range("x"),ys=range("y");
    if(!xs.length||!ys.length||mode==="panels"&&points.length<2)return;
    const span=list=>Math.max(...list)-Math.min(...list);
    const center=list=>(Math.max(...list)+Math.min(...list))/2;
    camera={x:center(xs),y:center(ys),w:Math.max(2,span(xs)*1.23),h:Math.max(2,span(ys)*1.23)};
  }
  let project,unproject;
  function paint(){
    if(!dialog.open||three||!canvas.clientWidth||!camera)return;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.scale(dpr,dpr);
    const s=Math.max(.00001,Math.min((w-54)/camera.w,(h-50)/camera.h));
    project=p=>({x:w/2+(p.x-camera.x)*s,y:h/2+(p.y-camera.y)*s});
    unproject=p=>({x:camera.x+(p.x-w/2)/s,y:camera.y+(p.y-h/2)/s});
    const {width,depth}=scene.plane;
    const poly=(pts,stroke,fill,thick=1)=>{
      ctx.beginPath();
      pts.forEach((p,i)=>{const q=project(p);if(!i)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});
      if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
      ctx.strokeStyle=stroke;ctx.lineWidth=thick;ctx.stroke();
    };
    const text=(p,str,color)=>{
      ctx.font="600 12px Segoe UI";ctx.textAlign="center";ctx.textBaseline="middle";
      const n=ctx.measureText(str).width+10;
      ctx.fillStyle="#0a2134ef";ctx.fillRect(p.x-n/2,p.y-9,n,18);
      ctx.fillStyle=color;ctx.fillText(str,p.x,p.y);
    };
    ctx.fillStyle="#0e2032";ctx.fillRect(0,0,w,h);
    const corner=project({x:-width/2,y:-depth/2});
    ctx.fillStyle="#163448";ctx.fillRect(corner.x,corner.y,width*s,depth*s);
    ctx.strokeStyle="#81b5cc";ctx.strokeRect(corner.x,corner.y,width*s,depth*s);
    const step=10**Math.ceil(Math.log10(14/s)),a=unproject({x:0,y:0}),b=unproject({x:w,y:h});
    for(let x=Math.ceil(a.x/step);x<=b.x/step;x++)poly([{x:x*step,y:a.y},{x:x*step,y:b.y}],"#6589a133");
    for(let y=Math.ceil(a.y/step);y<=b.y/step;y++)poly([{x:a.x,y:y*step},{x:b.x,y:y*step}],"#6589a133");
    const mark=(shape,color,preview)=>{
      if(!shape.marker)return poly(shape.corners,color+(preview?"":"bb"),color+(preview?"66":"22"),preview?1.7:1);
      const p=project(shape.center);
      ctx.beginPath();ctx.arc(p.x,p.y,4,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
    };
    for(const o of visible){
      if(o.asset===poiProject.street){
        for(const strip of poiRoads.strips(o))
          poly(poiRoads.polygon(strip).map(([x,y])=>poiRoads.world(o,x,y)),"#89a1af77","#0a213499");
        continue;
      }
      const shape=footprint(o);
      if(!shape)continue;
      const color=base===o?"#8ecdfd":items.includes(o)?"#8fe5cf":"#85a6bd";
      mark(shape,color,false);
    }
    const gold="#ffcb76",red="#ff8b7b",mint="#8ff4d8";
    for(const o of pending?.items??[]){
      const shape=footprint(o),color=shape.corners.every(api.inside)?gold:red;
      mark(shape,color,true);
    }
    if(mode==="panels"){
      const path=hover?[...points,hover]:points.slice();
      if(path.length>2&&val("shape")==="closed")path.push(path[0]);
      for(let i=1;i<path.length;i++){
        const p=path[i-1],q=path[i],l=C.dist(p,q);
        if(!Number.isFinite(l))continue;
        if(!pending)poly([p,q],red,null,2);
        const c=project({x:(p.x+q.x)/2,y:(p.y+q.y)/2});
        if(l*s>60)text({x:c.x,y:c.y-16},l.toFixed(2)+" m",gold);
      }
      if(pending?.gate.length)poly(pending.gate,mint,null,4);
      points.forEach((p,i)=>{
        const q=project(p);
        ctx.fillStyle=mint;ctx.beginPath();ctx.arc(q.x,q.y,10,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#13293a";ctx.font="bold 12px Segoe UI";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(i+1,q.x,q.y);
      });
    }else if(pivot){
      const q=project(pivot);
      ctx.strokeStyle=gold;ctx.lineWidth=2;ctx.beginPath();ctx.arc(q.x,q.y,8,0,2*Math.PI);
      ctx.moveTo(q.x-15,q.y);ctx.lineTo(q.x+15,q.y);ctx.moveTo(q.x,q.y-15);ctx.lineTo(q.x,q.y+15);ctx.stroke();
    }
    text({x:65,y:h-17},"Grid "+fmt(step)+" m","#b5d2e7");
  }
  function render3d(fit=false){
    if(!dialog.open||!three||!model.clientWidth)return;
    try{
      viewer??=createPoi3D(model,assets,()=>render3d());
      const focus=[...(pending?.items??items),...(base?[base]:[])];
      const context=visible.filter(o=>mode==="panels"||!items.includes(o));
      const objects=pending?[...context,...pending.items.map((o,i)=>({...o,id:"build-preview-"+i}))]:visible;
      if(fit){
        const area=focus.length&&focus.every(footprint)?C.bounds(focus,assets):null;
        if(area){
          const h=area.z[1]-area.z[0];
          viewer.fit({width:Math.max(1,h,area.x[1]-area.x[0]),depth:Math.max(1,h,area.y[1]-area.y[0])},[avg(area.x),avg(area.y),avg(area.z)]);
        }else viewer.fit(scene.plane);
        viewer.zoom(-120);
      }
      viewer.draw({...scene,objects},null,null,{minutes:740,textures:true});
    }catch(error){$("model").disabled=true;setView(false);$("message").textContent="3D unavailable. Continue in Plan.";}
  }
  function setView(flag){
    three=flag;drag=hover=null;model.hidden=!flag;canvas.hidden=flag;
    $("model").setAttribute("aria-pressed",String(flag));$("plan").setAttribute("aria-pressed",String(!flag));
    $("hint").textContent=three?"Drag to orbit · Wheel to zoom · Fit frames the preview":
      (mode==="panels"?"Click to add · Drag points · Right-click point to remove · Mint gap for gate":
      mode==="pivot"?"Click to set pivot":mode==="support"?"Click to sample support":"Mint original · Gold preview")+" · Wheel to zoom · Right-drag to pan";
    refresh(true);
  }
  function tab(name){
    mode=name;
    for(const button of $("tabs").children){
      const key=button.dataset.build;$(key).hidden=key!==mode;
      button.setAttribute("aria-pressed",String(key===mode));
    }
    $("apply").textContent=({panels:"Build panels",align:"Apply alignment",pivot:"Rotate selection",support:"Place on surface"})[name];
    $("options").scrollTop=0;setView(false);
  }
  function pos(e){
    const b=canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};
  }
  function coord(e){
    const p=unproject(pos(e));
    return e.shiftKey?{x:fmt(p.x),y:fmt(p.y)}:api.snap(p);
  }
  const nearest=e=>points.findIndex(p=>C.dist(project(p),pos(e))<13);
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(!unproject)return;
    hover=null;
    const i=mode==="panels"?nearest(e):-1;
    if(e.button===2&&i>=0){points.splice(i,1);preparePoints();refresh();return;}
    if(e.button!==0)drag={pan:true,at:pos(e)};
    else if(mode==="panels"){
      if(i<0&&points.length>=100)return;
      if(i<0)points.push(coord(e));
      drag={index:i<0?points.length-1:i};preparePoints();
    }else if(mode==="pivot")placePivot(coord(e));
    else if(mode==="support")placeCenter(coord(e));
    if(drag)canvas.setPointerCapture(e.pointerId);
    refresh();
  };
  canvas.onpointermove=e=>{
    if(!unproject)return;
    if(drag?.pan){
      const a=unproject(drag.at),b=unproject(pos(e));camera.x+=a.x-b.x;camera.y+=a.y-b.y;drag.at=pos(e);paint();
    }else if(drag){
      points[drag.index]=coord(e);preparePoints();refresh();
    }else if(mode==="panels"&&points.length&&val("shape")==="open"&&points.length<100){
      hover=nearest(e)<0?coord(e):null;refresh();
    }
  };
  canvas.onlostpointercapture=()=>{drag=null;refresh();};
  canvas.onpointerleave=()=>{if(hover){hover=null;refresh();}};
  canvas.onwheel=e=>{
    e.preventDefault();if(!unproject)return;
    const p=unproject(pos(e)),factor=Math.exp(Math.sign(e.deltaY)*.16);
    if(Math.max(camera.w,camera.h)*factor>20000||Math.max(camera.w,camera.h)*factor<.2)return;
    camera.w*=factor;camera.h*=factor;
    camera.x=p.x+(camera.x-p.x)*factor;camera.y=p.y+(camera.y-p.y)*factor;paint();
  };
  model.onpointerdown=e=>{model.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY};};
  model.onpointermove=e=>{
    if(!drag||!viewer)return;
    viewer.orbit(e.clientX-drag.x,e.clientY-drag.y);drag={x:e.clientX,y:e.clientY};render3d();
  };
  model.onlostpointercapture=()=>{drag=null;};
  model.onwheel=e=>{e.preventDefault();viewer?.zoom(e.deltaY);render3d();};
  $("plan").onclick=()=>setView(false);$("model").onclick=()=>setView(true);
  $("fit").onclick=()=>refresh(true);
  $("close").onclick=()=>dialog.close();
  $("clear").onclick=()=>{points=[];preparePoints();setView(false);};
  $("lot").onclick=()=>trace(false);$("around").onclick=()=>trace(true);
  $("add").onclick=()=>{
    const p=points.at(-1)??{x:-4,y:0};points.push({x:p.x+4,y:p.y});
    preparePoints();refresh();$("points").lastChild.querySelector("input").focus();
  };
  $("center").onclick=()=>{aim();refresh(true);};
  for(const button of $("tabs").children)button.onclick=()=>tab(button.dataset.build);
  for(const button of dialog.querySelectorAll("[data-turn]"))button.onclick=()=>{$("angle").value=button.dataset.turn;refresh();};
  for(const control of $("options").querySelectorAll("select,input")){
    if($("settings").contains(control))continue;
    control.oninput=()=>{
      if(control===$("family"))fillPanels();
      if(control===$("shape"))preparePoints();
      if(control===$("base"))aim();
      if(control===$("x")||control===$("y"))$("origin").value="custom";
      refresh(control===$("base"));
    };
  }
  $("apply").onclick=()=>{
    if(!pending||$("apply").disabled)return;
    const changes=pending.items;
    dialog.close();
    if(mode==="panels"){
      const group=checked("group")?crypto.randomUUID():null;
      const name=assets.get(val("asset")).name+(val("shape")==="closed"?" perimeter":" run");
      api.insert(changes.map(o=>({...o,id:crypto.randomUUID(),...(group?{group,groupName:name}:{}),...(owner?{owner}:{})})),name);
    }else api.apply(changes,$("apply").textContent);
  };
  new ResizeObserver(()=>{if(dialog.open){paint();render3d();}}).observe($("stage"));
  document.getElementById("construct").onclick=()=>{
    const state=api.state();if(!state)return;
    ({scene,items,primary,visible,owner}=state);
    hover=drag=null;points=[];levelsKey="";
    const a=assets.get(state.asset);
    $("family").value=a&&panelList.includes(a)?family(a):"Fence";fillPanels(a?.id);
    $("shape").value="open";preparePoints();
    $("around").disabled=!items.length;
    $("ref").replaceChildren(...items.map((o,i)=>new Option((i+1)+" · "+api.title(o),o.id)));
    if(primary)$("ref").value=primary.id;
    $("base").replaceChildren(new Option("Terrain / working plane",""),...supports().map((o,i)=>new Option(
      api.title(o)+" · "+fmt(o.x)+", "+fmt(o.y)+" m",o.id)));
    $("origin").value="center";
    if(primary)placeCenter(primary);
    dialog.showModal();tab("panels");
  };
  return options;
}
