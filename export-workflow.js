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

window.setupInspection = function (api, chooseArea, primary, focus, status, getCamera) {
  const open = document.getElementById("inspect-game");
  const dialog = document.getElementById("inspection");
  const field = name => document.getElementById("inspection-" + name);
  const launch = field("launch"), message = field("message"), view = field("view");
  const omit = field("omit"), light = field("light"), report = field("report");
  const mode = field("mode"), road = field("road"), choose = field("choose");
  let approaches = [];
  function showApproach() {
    const row = approaches.find(r => String(r.slot) === road.value);
    field("approach").hidden = !row;
    if (!row) return;
    field("approach").textContent = "Road #" + row.slot + " · " + row.place + " → " + project.name +
      " · " + poiSaveRoute.coords(row.anchor) + ". Start on foot " + row.distance +
      " m away, facing the POI. " + (row.driving == null ? "No connected driving route." :
        "From the saved position by road · " + poiSaveRoute.meters(row.driving) + ".");
  }
  road.onchange = showApproach;
  let preparing = false, project, target, camera;
  const survival = () => mode.value === "survival";
  function updateControls() {
    field("fly").hidden = survival();
    field("survival").hidden = !survival();
    for (const control of [launch, field("close"), view, light, omit, mode, road, choose]) control.disabled = preparing;
    if (!road.value) {
      road.disabled = true;
      if (survival()) launch.disabled = true;
    }
    launch.textContent = survival() ? "Launch survival" : "Launch preview";
  }
  mode.onchange = () => { message.textContent = ""; updateControls(); };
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
      approaches = result.roads;
      road.replaceChildren(...approaches.map(row => new Option("#" + row.slot + " · " + row.road + " · ~" + row.distance + " m", row.slot)));
      showApproach();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      preparing = false;
      updateControls();
    }
  };

  function startWatch() {
    open.disabled = true;
    open.textContent = "Preview running";
    window.dispatchEvent(new CustomEvent("poi-preview", {detail:{running:true}}));
    setTimeout(watch, 1400);
  }
  window.addEventListener("poi-checkpoint-started", startWatch);
  async function watch() {
    let text;
    try {
      const result = await api.inspection_status();
      if (result.running) {
        setTimeout(watch, 1400);
        return;
      }
      text = result.exitCode ? "Game preview exited with code " + result.exitCode + "." : "Game preview closed. Test progress discarded.";
    } catch (error) {
      text = error.message;
    }
    status(text);
    window.dispatchEvent(new CustomEvent("poi-preview", {detail:{running:false,message:text}}));
    open.disabled = false;
    open.textContent = "Test in Game";
  }

  open.hidden = false;
  open.onclick = () => chooseArea("Test area", (copy,center) => {
    project = copy;
    showApproach();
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
        survival:survival(), slot:Number(road.value)
      });
      if (result.error) throw new Error(result.error);
      const map = result.maps[0];
      if (map.error) {
        message.textContent = map.error;
        if (map.unsupported?.length) report.append(placementIssues(map.unsupported, dialog, focus));
        return;
      }
      dialog.close();
      startWatch();
      const skipped = map.unsupported?.length || 0;
      const where = result.road ? " · " + result.road + " · ~" + result.distance + " m away · " +
        window.poiSpawnSummary(result) : "";
      status("Launching " + map.name + where + (skipped ? " · " + skipped + " skipped" : "") + " · Alt+F4 closes the game preview");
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
