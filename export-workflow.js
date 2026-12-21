window.poiSpawnSummary = function ({lootAdded, objectsAdded = {}}) {
  const {cars, trailers, vending, secrets, notes = []} = objectsAdded;
  const counts = [[lootAdded, "loot item"], [cars, "car"], [trailers, "trailer"],
    [vending, "vending machine"], [secrets, "buried secret"]]
    .filter(([count]) => count > 0)
    .map(([count, label]) => count + " " + label + (count === 1 ? "" : "s"));
  return [counts.length ? "Added " + counts.join(", ") : "No new placements", ...notes].join(". ");
};

function placementIssues(issues, dialog, focus) {
  const list = document.createElement("ul");
  for (const issue of issues) {
    const row = document.createElement("li");
    const label = "#" + issue.index + " · " + issue.reason + " · " + issue.asset;
    if (focus && issue.id) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "placement-issue";
      button.textContent = label;
      button.title = "Select in scene";
      button.onclick = () => { dialog.close(); focus(issue.id); };
      row.append(button);
    } else row.textContent = label;
    list.append(row);
  }
  return list;
}

window.setupInspection = function (api, chooseArea, primary, focus, status, getCamera, planner={}) {
  const open = document.getElementById("inspect-game");
  const dialog = document.getElementById("inspection");
  const field = name => document.getElementById("inspection-" + name);
  const launch = field("launch"), message = field("message"), view = field("view");
  const omit = field("omit"), light = field("light"), report = field("report");
  const mode = field("mode"), road = field("road"), choose = field("choose");
  const car=field("car"),heading=field("heading"),trailer=field("tow");
  const walkingStart=field("walking-start");
  const firstStop=()=>project?.access?.walkStops?.find(p=>project.access.entry&&
    Math.hypot(p.x-project.access.entry.x,p.y-project.access.entry.y)>.01);
  const startMenu=field("start");
  const selectedStart=()=>startMenu.value===""?null:project?.access?.starts?.[Number(startMenu.value)];
  let approaches = [],hasTrailer=false;
  const trailerConflict=()=>driving()&&hasTrailer&&trailer.value!=="none";
  function showApproach() {
    const row = approaches.find(r => String(r.slot) === road.value);
    field("approach").hidden = !row;
    if (!row) return;
    const inPlan=heading.value.startsWith("path");
    const saved=selectedStart();
    const start=saved?"Start at "+saved.name+"."+(trailerConflict()?" A trailer already exists. Choose No test trailer or another save.":""):
      driving()?car.value+" · "+heading.selectedOptions[0].textContent+
      (inPlan?". Check the start for obstacles and steep slopes.":" · "+row.distance+" m from the POI.")+
      (trailerConflict()?" A trailer already exists. Choose No test trailer or another save.":""):
      walkingStart.checked?"Start at the walking point facing "+(firstStop()?"the first walking stop.":project.access?.goal?"the pinned destination.":"the site center."):
      "Start on foot "+row.distance+" m away, facing the POI.";
    const estimate=row.anchor?.onFoot?.terrainEstimate && !saved && (driving()?!inPlan:!walkingStart.checked);
    field("approach").textContent = "Road #" + row.slot + " · " + row.place + " → " + project.name +
      " · " + poiSaveRoute.coords(row.anchor) + ". "+(estimate && driving()?"Choose a drive path or saved vehicle start. Terrain estimates are for walking only.":
        start+(estimate?" Estimated terrain height. Check for obstacles in game.":""))+" " + (row.driving == null ? "No connected driving route." :
        "From the saved position by road · " + poiSaveRoute.meters(row.driving) + ".");
  }
  road.onchange=()=>{updateControls();showApproach();};
  walkingStart.onchange=heading.onchange=car.onchange=trailer.onchange=()=>{updateControls();showApproach();};
  let preparing = false, project, target, camera;
  let testSite,log;
  const matchesSetup=s=>s.kind==="walk"||car.value===poiAccess.profiles[s.profile].name&&
    trailer.value===(s.trailer?"hitch":"none");
  const driving=()=>mode.value==="drive";
  const survival = () => mode.value === "survival"||driving();
  let environment,footGrid;
  function localStart(saved,plan){
    if(saved?.kind==="walk")return saved;
    if(!driving()){
      if(!walkingStart.checked||!plan.entry)return;
      const p=plan.entry,target=firstStop()??plan.goal;
      const dest=target&&poiAccess.distance(p,target)>.01?target:{x:0,y:0};
      return {...p,kind:"walk",yaw:poiAccess.angle(p,dest)*180/Math.PI};
    }
    let pose=saved;
    if(!pose){
      if(!heading.value.startsWith("path")||plan.route.length<2)return;
      const reverse=heading.value==="path-end",p=plan.route.at(reverse?-1:0),q=plan.route.at(reverse?-2:1);
      if(poiAccess.distance(p,q)<.05)return {error:"Separate the first two points in this direction by at least 5 cm."};
      pose={...p,kind:"drive",yaw:poiAccess.angle(p,q)*180/Math.PI};
    }
    const profile=Object.keys(poiAccess.profiles).find(k=>poiAccess.profiles[k].name===car.value);
    return {...pose,profile,trailer:trailer.value!=="none",parkBehind:trailer.value==="park"};
  }
  function sketchStart(s,frame,flagged,reservations){
    const map=field("sketch"),ctx=map.getContext("2d"),k=map.width/26;
    ctx.setTransform(k,0,0,k,map.width/2-k*s.x,map.height/2-k*s.y);
    ctx.fillStyle="#081622";ctx.fillRect(s.x-13,s.y-13,26,26);
    function shape(points,fill,stroke){
      ctx.beginPath();
      for(const [x,y] of points)ctx.lineTo(x,y);
      ctx.closePath();
      ctx.fillStyle=fill;ctx.fill();
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.16;ctx.stroke();}
    }
    function segment(a,b,color,width){
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    const {plane,roads,obstacles,markers}=environment;
    shape(poiAccess.box({x:0,y:0},0,plane.width,plane.depth),"#18354b","#9bbed0");
    for(const r of roads)for(const p of r.surface)shape(p,"#476174");
    for(const b of obstacles)shape(b.poly,"#8298a9","#a1b9ca");
    if(reservations?.length)for(const r of reservations)shape(r.poly,"#bd9248","#ffcf79");
    else for(const {o,kind} of markers)if(kind==="car"||kind==="trailer"){
      shape(poiAccess.box(o,o.yaw*Math.PI/180,1,1),"#ffce78");
    }
    const color=flagged?"#ff997c":"#77f7d3",t=s.yaw*Math.PI/180;
    if(frame){
      shape(frame.car,color+"80",color);
      if(frame.tow){
        if(!s.parkBehind)segment(s,frame.hitch,color,.2);
        segment(frame.hitch,frame.axle,color,.2);shape(frame.tow,color+"66",color);
      }
    }
    const tip=poiAccess.offset(s,t,2);
    segment(s,tip,"#fff",.3);
    shape([tip,poiAccess.offset(tip,t,-.8,.52),poiAccess.offset(tip,t,-.8,-.52)].map(p=>[p.x,p.y]),"#fff");
    ctx.beginPath();ctx.arc(s.x,s.y,.58,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
    ctx.lineWidth=.22;ctx.strokeStyle="#081622";ctx.stroke();
  }
  function clearance(saved,planned){
    const panel=field("clearance"),review=field("review"),title=field("check-title"),check=field("check");
    panel.hidden=true;
    if(!planner.assets||!planned||!survival())return;
    const plan=project.access,s=localStart(saved,plan);
    if(!s)return;
    panel.hidden=false;
    field("sketch").hidden=true;review.hidden=true;
    panel.classList.add("flagged");
    if(s.error||project.objects.length>2500||project.objects.filter(o=>o.asset===poiProject.street).length>200){
      if(s.error)launch.disabled=true;
      title.textContent=s.error?"Adjust path before launch":"Start unchecked";
      check.textContent=s.error||"Start estimates support up to 2,500 placements and 200 roads.";
      return;
    }
    environment??=poiAccess.environment(project,planner.assets);
    if(s.kind==="walk")footGrid??=poiAccess.walk(environment,plan.entry??s,plan.reserveSpawns?plan.profile:null);
    const {flags,ahead,frame,reservations,invalidOrigin}=poiAccess.inspectStart(environment,footGrid,s,plan.parkedProfile,true);
    const flagged=!!(flags.length||ahead);
    panel.classList.toggle("flagged",flagged);
    // Only stop launch for conditions the checkpoint writer rejects.
    if(invalidOrigin)launch.disabled=true;
    title.textContent=invalidOrigin?"Adjust start before launch":flags.length?"Check start":ahead?"Check first 2 m":"No flags in first 2 m";
    const setup=s.kind==="walk"?"On foot":car.value+(s.trailer?s.parkBehind?" + parked trailer":" + hitched trailer":"");
    const hint=invalidOrigin?"Aim into the POI or move away from the edge.":"Plan estimate only. Check actual vehicles and surroundings in game.";
    check.textContent=[setup,flags.join(" · ")||ahead,hint].filter(Boolean).join(" · ");
    field("sketch").hidden=false;
    sketchStart(s,frame,flagged,reservations);
    if(saved&&!s.parkBehind&&planner.canReview?.(project)){
      review.hidden=false;review.disabled=preparing;
      review.textContent=matchesSetup(saved)?"Review T"+(Number(startMenu.value)+1)+" in planner":"Compare this setup in planner";
    }
  }
  field("review").onclick=()=>{
    if(preparing||!selectedStart()||!planner.canReview?.(project))return;
    const saved=selectedStart(),setup=matchesSetup(saved)?undefined:localStart(saved,project.access);
    dialog.close();planner.review(Number(startMenu.value),setup);
  };
  function updateControls() {
    const saved=selectedStart();
    startMenu.disabled=preparing;
    const at=saved?Number(startMenu.value):-1;
    const next=log.next(at);
    field("next").hidden=next<0;
    field("next").disabled=preparing;
    field("next").textContent="Next to test · T"+(next+1);
    field("start-info").textContent=saved?(saved.kind==="drive"?"Rear axle":"On foot")+" at "+
      saved.x.toFixed(1)+", "+saved.y.toFixed(1)+" m · "+Math.round(saved.yaw)+"° · Check clearance before launching.\n"+
      (matchesSetup(saved)?log.rows[at].text:"Vehicle or trailer differs from the saved setup. The manual log applies to the saved setup."):
      log.rows.length?"Manual playtests · "+log.summary:"";
    heading.parentElement.hidden=!!saved;
    walkingStart.parentElement.hidden=field("walk-info").hidden=!!saved;
    const planned=project?.access && project.plane.width===45 && project.plane.depth===60 &&
      !project.stockTile && !project.holes?.length;
    const canStart=planned && project.access.route.length>1;
    const entry=planned && project.access.entry;
    walkingStart.disabled=preparing||!entry;
    if(!entry)walkingStart.checked=false;
    const coords=p=>p.x.toFixed(1)+", "+p.y.toFixed(1)+" m";
    field("walk-info").textContent=entry?"Start at "+coords(entry)+" facing "+
      (firstStop()?"the first stop at "+coords(firstStop()):project.access.goal?coords(project.access.goal):"the site center")+". Check for obstacles before launching.":
      "Use Drive & access → On foot → Set start on a 45 × 60 m desert plane and keep the plan.";
    for(const option of heading.options)if(option.value.startsWith("path"))option.disabled=!canStart;
    if(!canStart && heading.value.startsWith("path"))heading.value="toward";
    field("fly").hidden = survival();
    field("survival").hidden = !survival();
    field("foot-note").hidden=driving();
    field("rig").hidden=!driving();
    for (const control of [launch, field("close"), view, light, omit, mode, road, choose,car,heading,trailer]) control.disabled = preparing;
    if (!road.value) {
      road.disabled = true;
      if (survival()) launch.disabled = true;
    }
    if(trailerConflict())launch.disabled=true;
    if(driving() && !saved && !heading.value.startsWith("path") &&
       approaches.find(r=>String(r.slot)===road.value)?.anchor?.onFoot?.terrainEstimate)launch.disabled=true;
    clearance(saved,planned);
    launch.textContent = driving()?"Launch driving test":survival() ? "Launch survival" : "Launch preview";
  }
  mode.onchange = () => {
    const s=selectedStart();
    if(s&&mode.value!==(s.kind==="drive"?"drive":"survival"))startMenu.value="";
    message.textContent="";updateControls();showApproach();
  };
  startMenu.onchange=()=>{
    const s=selectedStart();
    if(s){
      mode.value=s.kind==="drive"?"drive":"survival";
      if(s.kind==="drive"){
        car.value=poiAccess.profiles[s.profile].name;
        trailer.value=s.trailer?"hitch":"none";
      }
    }
    mode.onchange();
  };
  field("next").onclick=()=>{
    const next=log.next(selectedStart()?Number(startMenu.value):-1);
    if(next<0)return;
    startMenu.value=String(next);startMenu.onchange();
  };
  choose.onclick = async () => {
    preparing = true;
    updateControls();
    message.textContent = "Reading road approaches…";
    try {
      const result = await api.choose_test_save();
      message.textContent = "";
      if (result.cancelled) return;
      if (result.error) throw new Error(result.error);
      choose.textContent = "Change save · " + result.name;
      hasTrailer=!!result.hasTrailer;
      approaches = result.roads;
      road.replaceChildren(...approaches.map(row => new Option("#" + row.slot + " · " + row.road + " · ~" + row.distance + " m"+
        (row.anchor?.onFoot?.terrainEstimate?" · Terrain estimate":""), row.slot)));
      showApproach();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      preparing = false;
      updateControls();
    }
  };

  function startWatch(review) {
    open.disabled = true;
    open.textContent = "Preview running";
    window.dispatchEvent(new CustomEvent("poi-preview", {detail:{running:true}}));
    setTimeout(watch, 1400,review);
  }
  window.addEventListener("poi-checkpoint-started", ()=>startWatch());
  async function watch(review) {
    let text;
    try {
      const result = await api.inspection_status();
      if (result.running) {
        setTimeout(watch, 1400,review);
        return;
      }
      text = result.report ? "Game test ended with an error. Local report · "+result.report :
        result.exitCode ? "Game preview exited with code " + result.exitCode + "." : "Game preview closed. Test progress discarded.";
    } catch (error) {
      text = error.message;
      review=undefined;
    }
    status(text);
    window.dispatchEvent(new CustomEvent("poi-preview", {detail:{running:false,message:text,review}}));
    open.disabled = false;
    open.textContent = "Test in Game";
  }

  open.hidden = false;
  open.onclick = () => chooseArea("Test area", (copy,center) => {
    const prior=selectedStart();
    project = copy;
    environment=footGrid=null;
    const starts=poiSculpt.eligible(project)?project.access?.starts??[]:[];
    testSite=starts.length?poiAccess.testSite(project):null;
    log=poiAccess.testProgress(testSite,starts);
    field("start-tools").hidden=!starts.length;
    startMenu.replaceChildren(new Option("Use regular test settings",""),
      ...starts.map((s,i)=>new Option("T"+(i+1)+" · "+s.name+" · "+(s.kind==="drive"?poiAccess.profiles[s.profile].name:"On foot")+" · "+log.rows[i].label,String(i))));
    const same=starts.findIndex(s=>JSON.stringify(s)===JSON.stringify(prior));
    if(same>=0){startMenu.value=String(same);startMenu.onchange();}
    const id = primary()?.id;
    target = project.objects.find(o => o.id === id);
    camera = getCamera();
    if (camera) { camera.x -= center.x; camera.y -= center.y; }
    field("project").textContent = project.name + " · " + project.objects.length + " placements";
    const selected = view.querySelector('[value="selection"]');
    selected.disabled = !target;
    view.querySelector('[value="camera"]').disabled = !camera;
    if (view.selectedOptions[0].disabled) view.value = "overview";
    omit.checked = false;
    report.replaceChildren();
    message.textContent = "";
    updateControls();
    showApproach();
    dialog.showModal();
  });
  field("close").onclick = () => dialog.close();
  dialog.addEventListener("cancel", event => { if (preparing) event.preventDefault(); });
  launch.onclick = async () => {
    preparing = true;
    updateControls();
    report.replaceChildren();
    message.textContent = "Building the map and preparing a temporary game copy…";
    try {
      const result = await api.test_in_game(project, {
        view:view.value, light:light.value, omitUnsupported:omit.checked, target:target ?? null, camera,
        survival:survival(), slot:Number(road.value),driving:driving(),vehicle:car.value,
        walkingStart:mode.value==="survival"&&!selectedStart()&&walkingStart.checked,
        testStart:selectedStart()?Number(startMenu.value):null,
        direction:heading.value,parkTrailer:trailer.value==="park",hitchTrailer:trailer.value==="hitch"
      });
      if (result.error) throw new Error(result.error);
      const map = result.maps[0];
      if (map.error) {
        message.textContent = map.error;
        if (map.unsupported?.length) report.append(placementIssues(map.unsupported, dialog, focus));
        return;
      }
      dialog.close();
      const skipped = map.unsupported?.length || 0;
      const pose=selectedStart();
      startWatch(!skipped&&pose&&matchesSetup(pose)&&result.testStart===Number(startMenu.value)?
        {project,index:result.testStart,key:poiAccess.testKey(testSite,pose)}:undefined);
      const where = result.road ? " · " + result.road + (result.testStart!=null?" · T"+(result.testStart+1)+" · ":result.walkingStart?" · Walking start · ":result.vehicle&&result.distance===0?" · On path · ":" · ~" + result.distance + " m away · ") +
        window.poiSpawnSummary(result) : "";
      status("Launching " + map.name + (result.vehicle?" · "+result.vehicle:"") + where + (skipped ? " · " + skipped + " skipped" : "") + " · Alt+F4 closes the game preview");
    } catch (error) {
      message.textContent = error.message;
    } finally {
      preparing = false;
      updateControls();
    }
  };
};

window.setupPoiExport = function (request, chooseArea, useExport, focus, {session,assets,native,folder,downloadProject}) {
  const $=id=>document.getElementById("pak-export-"+id);
  const open=document.getElementById("export-pak"),dialog=$("dialog"),report=$("report"),status=$("status");
  const plan=poiExportPlan;
  const options=()=>({omitUnsupported:$("omit").checked,preserveSlots:$("preserve").checked});
  const analysis=new WeakMap();
  const make=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  const button=(label,fn,cls)=>{
    const b=make("button",label,cls);b.type="button";b.onclick=fn;return b;
  };
  let projects=[],current,selected,owner,originalName,busy=false,result=null,failure="";
  const scan=p=>{
    if(!analysis.has(p))analysis.set(p,plan.analyze(p,assets));
    return analysis.get(p);
  };
  const mapFor=p=>result?.maps.find(m=>m.sourceIndex===projects.indexOf(p));
  const slotOrder=()=>result?result.maps.map(m=>projects[m.sourceIndex]):projects;
  const review=p=>plan.review(p,projects,scan(p),mapFor(p));
  const slot=p=>mapFor(p)?.slot??"Slot pending";
  const verified=()=>!!result?.verified;
  const nameError=()=>projects.find(p=>plan.nameProblem(p,projects));
  const label=(p,i)=>p.name.trim()||"Unnamed POI "+(i+1);

  function controls(){
    dialog.setAttribute("aria-busy",String(busy));
    for(const el of dialog.querySelectorAll("button,input"))el.disabled=busy;
    $("check").disabled=busy||!!nameError();
    $("write").disabled=busy||!result?.ready||!result?.sha256;
    $("write").hidden=verified();
    $("find").hidden=!verified();
    $("folder").hidden=!verified()||!folder;
    $("current").hidden=projects.includes(current);
    $("save").disabled=busy||!!nameError();
    $("copy").disabled=busy||!selected.name.trim();
    $("add").disabled=busy||projects.length>=77;
    $("current").disabled=busy||projects.length>=77;
    $("check").classList.toggle("accent",!result?.ready);
    $("check").textContent=verified()?"Recheck":"Check export";
    const step=verified()?2:result||failure?1:0;
    [...$("steps").children].forEach((li,i)=>{
      if(i===step)li.setAttribute("aria-current","step");else li.removeAttribute("aria-current");
    });
  }
  function message(text,tone=""){
    status.textContent=text;status.dataset.tone=tone;
  }
  function summary(){
    const err=nameError();
    if(err)return message(plan.nameProblem(err,projects),"bad");
    if(failure)return message(failure,"bad");
    if(!result)return message("Check export to resolve slots, game files and the active controller.");
    const blocked=result.maps.filter(m=>m.error).length;
    if(blocked)return message(blocked+" blocked · Select a flagged project to review it, then check again.","bad");
    const omitted=result.maps.reduce((n,m)=>n+(m.unsupported?.length||0),0);
    const count=projects.length+" POI"+(projects.length===1?"":"s");
    const state=verified()?(native?"Saved and verified":"Verified · download started"):"Ready to export";
    message(state+" · "+count+" · "+plan.bytes(result.sizeBytes)+(omitted?" · "+omitted+" omitted":""),
      omitted?"warn":"good");
  }
  function invalidate(){
    result=null;failure="";
    render();
  }
  function renderList(){
    $("total").textContent=projects.length+" / 77";
    $("projects").replaceChildren(...projects.map((p,i)=>{
      const row=make("li"),reviewed=review(p),map=mapFor(p);
      const pick=button("",()=>{selected=p;render();},"pak-pick");
      pick.setAttribute("aria-pressed",String(p===selected));
      const state=reviewed.blocked?"Blocked":reviewed.omitted?reviewed.omitted+" omitted":
        reviewed.warningCount?reviewed.warningCount+" to review":map?"Ready":p.objects.length+" placed";
      pick.dataset.tone=reviewed.blocked?"bad":reviewed.issues.length?"warn":map?"good":"";
      pick.append(make("strong",label(p,i)),make("small",
        [map?.slot??"POI "+(i+1),p===current?"Current":"",state].filter(Boolean).join(" · ")));
      row.append(pick);
      function action(symbol,title,run){
        const b=button(symbol,()=>{run();invalidate();},"pak-row-action");
        b.title=title;b.setAttribute("aria-label",title+" · "+label(p,i));row.append(b);
      }
      function move(to){
        projects.splice(i,1);projects.splice(to,0,p);selected=p;
      }
      if(i>0)action("↑","Move up",()=>move(i-1));
      if(i<projects.length-1)action("↓","Move down",()=>move(i+1));
      if(projects.length>1)action("×","Remove from lineup",()=>{
        projects.splice(i,1);
        if(p===selected)selected=projects[Math.min(i,projects.length-1)];
      });
      return row;
    }));
    $("projects").querySelector('[aria-pressed="true"]')?.scrollIntoView({block:"nearest"});
  }
  function showIssues(p,data,r){
    for(const text of r.blocks)report.append(make("p",text,"pak-error"));
    if(!r.issues.length){
      if(!r.blocked)report.append(make("p",mapFor(p)?"No placement issues reported.":"No local placement warnings. Run Check export to verify compatibility.","pak-ok"));
      return;
    }
    report.append(make("h4","Placement review · "+r.issues.length));
    report.append(make("small",p===current?"Select a placement to return to the editor. The lineup stays here.":"Save a project copy to edit it separately. Use Replace from file to bring it back under the same name."));
    const list=make("div",null,"pak-issues");
    let offset=0;
    function more(){
      for(const issue of r.issues.slice(offset,offset+40)){
        const object=data.byId.get(issue.id);
        const row=object&&p===current?button("",()=>{dialog.close();focus(issue.id);}):make("div");
        row.dataset.tone=issue.level==="Blocked"?"bad":"warn";
        row.append(make("strong",issue.level+" · "+(data.labels.get(issue.id)??"Placement")),make("span",issue.message));
        if(object)row.title="X "+object.x.toFixed(2)+" · Y "+object.y.toFixed(2)+" · Z "+object.z.toFixed(2)+" m";
        list.append(row);
      }
      offset+=40;
      if(offset<r.issues.length){
        const next=button("Show more · "+(r.issues.length-offset)+" left",()=>{next.remove();more();});
        list.append(next);
      }
    }
    more();report.append(list);
  }
  function renderDetail(){
    const p=selected,data=scan(p),r=review(p),map=mapFor(p);
    $("section").textContent=verified()?"Install & test":"Project review";
    $("slot").textContent=slot(p)+(map?.preserved?" · kept":"");
    $("name").value=p.name;
    $("name").parentElement.hidden=verified();
    $("tools").hidden=verified()||p===current;
    report.replaceChildren();
    if(verified()){
      const box=make("div",null,"pak-success");
      box.append(make("strong",native?"Verified PAK saved":"Verified before download"),make("code",result.path));
      const steps=make("ol");
      for(const text of [
        "Close the game. Back up any previous Creator PAK outside the Paks folder.",
        "Copy "+result.filename+" into UnderTheSandREDUX/Content/Paks beside the stock PAK. Keep the exact filename.",
        "Start a new world for natural placement, or choose Find POIs in a Save for "+p.name+" ("+map.slot+"). Select a road to create a playtest ZIP or edit a save copy."
      ])steps.append(make("li",text));
      box.append(steps);report.append(box);
    }else{
      const preview=make("div",null,"pak-preview"),canvas=make("canvas");
      canvas.width=250;canvas.height=310;
      canvas.setAttribute("aria-label","Site plan of "+p.name+" with spawners in mint and flagged objects in amber or red");
      plan.sitePlan(canvas,p,assets,r.issues);
      const info=make("div"),spawns=data.spawns.counts;
      info.append(make("strong",data.terrain+" · "+p.plane.width+" × "+p.plane.depth+" m"));
      const stats=make("div",null,"pak-stats");
      for(const [n,text] of [[p.objects.length,"Placements"],[data.roads,"Roads"],[data.spawns.rows.length,"Spawners"]]){
        const stat=make("div");stat.append(make("strong",n),make("small",text));stats.append(stat);
      }
      info.append(stats);
      const types=poiSpawn.keys.filter(k=>spawns[k]).map(k=>poiSpawn.names[k]+" "+spawns[k]);
      if(types.length)info.append(make("small",types.join(" · ")));
      if(data.hidden||data.locked)info.append(make("small","Included in checks · "+data.hidden+" hidden · "+data.locked+" locked"));
      info.append(make("small",p===current?"Current editor snapshot · changes to this name affect only the PAK and saved lineup.":"Saved snapshot · the source file stays unchanged."));
      preview.append(canvas,info);report.append(preview);
    }
    if(map?.meshes!=null){
      const counts=make("div",null,"pak-counts");
      counts.append(make("strong",map.slot+" · "+map.name),
        make("span",map.meshes+" meshes"+(map.roads?" including road panels":"")+" · "+map.spawners+" new spawners · "+map.retained+" original actors kept"));
      report.append(counts);
    }
    if(result){
      report.append(make("small","Controller · "+result.controller));
      if(result.sha256){
        const detail=make("details"),digest=make("code",result.sha256);
        detail.append(make("summary","SHA-256 · "+plan.bytes(result.sizeBytes)),digest);
        report.append(detail);
      }
    }
    showIssues(p,data,r);
    report.parentElement.scrollTop=0;
  }
  function render(){
    const policy=!$("preserve").checked?"New order from PLACE_23. Existing saves may point to different POIs.":
      result?.preserved?result.preserved+" installed IDs kept by name. New projects follow in lineup order.":
      result?.installed?"No named slots found. Match the original order for older saves.":
      result?"No installed Creator PAK detected. Slots start at PLACE_23.":"Match existing POIs by name. Include every installed project.";
    $("policy").textContent=policy+(native?"":" Checks use only the PAKs you selected.");
    $("omit-note").textContent=$("omit").checked?"Unsupported placements will be skipped. Review omissions before writing.":"Unsupported placements block export. Hidden and locked objects are included.";
    renderList();renderDetail();summary();controls();
  }

  async function run(check){
    if(busy||nameError()||(!check&&(!result?.ready||verified())))return;
    busy=true;
    const opts=options();
    if(!check)opts.expectedSha256=result.sha256;
    controls();
    message(check?"Checking maps, slots and game files…":"Building and verifying the PAK…");
    try{
      const response=await request(projects,opts,check);
      if(response.error)throw new Error(response.error);
      if(response.cancelled){message("Export cancelled. The checked lineup is still ready.");return;}
      if(!check&&response.ready&&(!response.verified||response.sha256!==opts.expectedSha256||!response.path))
        throw new Error("The PAK could not be verified. Check export again.");
      result=response;failure="";
      if(verified())window.dispatchEvent(new Event("poi-export-ready"));
      const first=result.maps.find(m=>m.error)??result.maps.find(m=>m.unsupported?.length);
      if(first&&!verified())selected=projects[first.sourceIndex];
      render();
    }catch(error){
      result=null;failure=error.message;render();
    }finally{busy=false;controls();}
  }

  function download(name,content,type){
    const url=URL.createObjectURL(new Blob([content],{type}));
    const link=make("a");link.href=url;link.download=name;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function saveReport(){
    const state=verified()?"Verified export":result?.ready?"Checked, ready to write":result||failure?"Blocked":"Local review only";
    const lines=["Baron's POI Creator · "+document.querySelector(".app-version").textContent,
      new Date().toISOString(),state,plan.filename,
      $("policy").textContent,$("omit-note").textContent];
    if(failure)lines.push(failure);
    if(result)lines.push("Controller · "+result.controller);
    if(result?.sha256)lines.push(result.sizeBytes+" bytes","SHA-256 "+result.sha256);
    for(const p of slotOrder()){
      const r=review(p),map=mapFor(p),data=scan(p);
      lines.push("",slot(p)+" · "+p.name,data.terrain+" · "+p.objects.length+" placements · "+data.hidden+" hidden · "+data.locked+" locked");
      if(map?.meshes!=null)lines.push(map.meshes+" meshes · "+map.roads+" roads · "+map.spawners+" new spawners · "+map.retained+" retained actors");
      for(const b of r.blocks)lines.push("Blocked · "+b);
      for(const issue of r.issues){
        const o=data.byId.get(issue.id);
        lines.push([issue.level,data.labels.get(issue.id),issue.message,
          o&&[o.x,o.y,o.z].join(", ")+" m",o?.asset].filter(Boolean).join(" · "));
      }
    }
    if(verified())lines.push("","Close the game. Back up the old PAK outside Paks, then copy the verified file into UnderTheSandREDUX/Content/Paks.");
    download("POI-export-report.txt",lines.join("\r\n"),"text/plain;charset=utf-8");
  }
  async function importFiles(files,mode){
    if(busy||!files.length)return;
    if(mode==="files"&&projects.length+files.length>77)return message("A PAK can contain up to 77 projects.","bad");
    busy=true;controls();message("Reading local projects…");
    try{
      const added=[];
      for(const file of files){
        try{
          const text=(await file.text()).replace(/^\uFEFF/,"");
          if(mode==="lineup")added.push(...plan.parseBundle(text));
          else added.push(poiProject.parse(text));
        }catch(error){throw new Error(file.name+" · "+error.message);}
      }
      if(mode==="revision"){
        if(selected.name.trim())added[0].name=selected.name;
        projects[projects.indexOf(selected)]=added[0];
      }else if(mode==="lineup"){
        projects=added;
        $("omit").checked=false;
        $("preserve").checked=true;
      }else projects.push(...added);
      selected=added[0];invalidate();
    }catch(error){message(error.message,"bad");}
    finally{busy=false;controls();}
  }

  open.onclick=()=>chooseArea("Review area",project=>{
    const same=owner===session(),previous=current;
    owner=session();
    current=structuredClone(project);
    const index=same?projects.indexOf(previous):-1;
    if(!same){
      projects=[current];$("preserve").checked=true;
    }else if(index>=0){
      if(previous.name!==originalName)current.name=previous.name;
      projects[index]=current;
    }
    originalName=project.name;
    selected=projects.includes(current)?current:projects[0];
    $("omit").checked=false;
    dialog.showModal();
    invalidate();
  });
  open.hidden=false;
  $("name").oninput=()=>{
    selected.name=$("name").value;
    invalidate();
  };
  $("add").onclick=()=>$("files").click();
  $("load").onclick=()=>$("lineup").click();
  $("current").onclick=()=>{projects.push(current);selected=current;invalidate();};
  $("copy").onclick=()=>downloadProject(selected);
  $("replace").onclick=()=>$("revision").click();
  for(const id of ["files","lineup","revision"])$(id).onchange=()=>{
    const files=Array.from($(id).files);$(id).value="";
    return importFiles(files,id);
  };
  dialog.ondragover=e=>{
    if(!e.dataTransfer.types.includes("Files"))return;
    e.preventDefault();e.dataTransfer.dropEffect=busy?"none":"copy";
  };
  dialog.ondrop=e=>{e.preventDefault();void importFiles(Array.from(e.dataTransfer.files),"files");};
  $("save").onclick=()=>download("POI-lineup.uts-lineup.json",JSON.stringify(plan.bundle(slotOrder()),null,2),"application/json");
  $("receipt").onclick=saveReport;
  $("omit").onchange=$("preserve").onchange=invalidate;
  $("check").onclick=()=>run(true);
  $("write").onclick=()=>run(false);
  $("close").onclick=()=>dialog.close();
  $("find").onclick=()=>{
    if(!verified())return;
    dialog.close();useExport(mapFor(selected).slot);
  };
  $("folder").onclick=async()=>{
    try{
      const response=await folder();
      if(response.error)throw new Error(response.error);
    }catch(error){message(error.message,"bad");}
  };
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
};
