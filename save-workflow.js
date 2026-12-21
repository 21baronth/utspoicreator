window.setupPoiSave = function ({request, download, lastExport, native=false}) {
  const $ = id => document.getElementById("save-pois-"+id);
  const dialog=$("dialog"), map=$("map"), canvas=$("route-map"), foot=$("foot");
  const route=poiSaveRoute, {meters,coords}=route;
  const inputs={}, history=[];
  let survey, requestedRoad;
  let slots=[], names=new Map(), pending=new Map(), selected, preferredSlot, player, world;
  let busy=false, overview=false, hit, prepared, running=false;
  const title = id => names.get(id) ?? id;
  const assignments = queue => Array.from(queue, ([slot,place]) => ({slot,place}));
  const testQueue = () => pending.get(selected.slot)===map.value ? pending : route.assign(pending,selected.slot,map.value);
  const status = (text,tone="") => { $("status").textContent=text; $("status").dataset.tone=tone; };
  const make = (tag,text) => {
    const node=document.createElement(tag);
    if (text!=null) node.textContent=text;
    return node;
  };
  function controls() {
    dialog.setAttribute("aria-busy",String(busy));
    for (const el of dialog.querySelectorAll("button,select,input")) el.disabled=busy;
    const loaded=!!selected;
    $("empty").hidden=loaded;
    $("choices").hidden=!loaded;
    $("route").hidden=!!prepared;
    $("review").hidden=!prepared;
    $("prepare").hidden=$("download").hidden=!loaded || !!prepared;
    $("bundle").hidden=!prepared;
    $("launch").hidden=!prepared?.canLaunch;
    $("launch").disabled=busy || running;
    $("launch").textContent=running?"Test running":"Launch test";
    if (!loaded || busy) return;
    $("undo").disabled=!history.length;
    $("clear").disabled=!pending.size;
    $("assign").disabled=pending.get(selected.slot)===map.value;
    $("first").disabled=!route.nearest(slots,pending);
    foot.disabled=!selected.anchor?.onFoot;
    const plan=route.preview(slots,testQueue(),names);
    const conflict=pending.has(selected.slot) && pending.get(selected.slot)!==map.value;
    const warning=plan.duplicate ? "Duplicate POI IDs in the save. Routes are available, but changes cannot be applied safely." :
      conflict ? "Another POI is queued here. Replace that assignment or choose another road." :
      plan.missing.length ? "Test blocked. The selected PAK lacks "+plan.missing.join(", ")+". Choose a matching PAK or replace those assignments." : "";
    $("alert").hidden=!warning;
    $("alert").textContent=warning;
    $("prepare").disabled=!!warning;
    $("download").disabled=!pending.size || plan.duplicate;
    $("download").textContent="Save edited copy"+(pending.size?" ("+pending.size+")":"");
  }
  async function task(text,run) {
    if (busy) return;
    busy=true; controls(); status(text);
    try { await run(); }
    catch (error) { status(error.message,"error"); }
    finally { busy=false; controls(); }
  }
  function resetFilters() {
    $("search").value="";
    $("filter").value="all";
  }
  function showRoads(scroll=false) {
    const shown=slots.filter(r=>route.matches(r,$("filter").value,$("search").value,pending,title));
    $("count").textContent=shown.length+" / "+slots.length+" · nearest first";
    $("roads").replaceChildren(...shown.map(r=>{
      const button=make("button"), queued=pending.get(r.slot);
      button.setAttribute("aria-pressed",String(selected===r));
      const top=make("div");
      top.append(make("strong","#"+r.slot+" · "+r.road),make("span",meters(r.distance)));
      button.append(top,make("small",title(r.place)+(queued?" → "+title(queued):"")+(r.anchor?.onFoot?" · On foot":"")));
      button.onclick=()=>select(r);
      return button;
    }));
    if (!shown.length) $("roads").append(make("small","No matching roads. Choose Show selected to reset the filters."));
    if (scroll) $("roads").querySelector('[aria-pressed="true"]')?.scrollIntoView({block:"nearest"});
  }
  function draw() {
    hit=route.draw(canvas,slots,selected,player,overview,pending);
    $("overview").setAttribute("aria-pressed",String(overview));
    $("overview").textContent=overview?"Focus route":"All roads";
    $("legend").textContent=overview?"Select a numbered road · Blue stock · Mint custom · Purple queued":
      "Mint saved position · Gold road centers · White POI attachment when known";
  }
  function showQueue() {
    const plan=route.preview(slots,pending,names);
    const changes=[...pending,...[...plan.result].filter(([id,place])=>
      !pending.has(id) && slots.find(row=>row.slot===id).place!==place)];
    $("pending").replaceChildren(...changes.map(([id,place])=>{
      const r=slots.find(row=>row.slot===id);
      const item=make("li"), remove=make("button","Remove");
      item.append(make("span","#"+id+" · "+(r.place===place?"Refresh "+title(place):title(r.place)+" → "+title(place))),
        pending.has(id)?remove:make("small","Swap"));
      remove.onclick=()=>{ const next=new Map(pending); next.delete(id); change(next); };
      return item;
    }));
  }
  function select(row,reset=false) {
    selected=row;
    prepared=null;
    if (reset) resetFilters();
    const current=slots.find(r=>r.place===map.value);
    const staged=slots.find(r=>pending.get(r.slot)===map.value);
    $("current").textContent=(current?"Saved on #"+current.slot+" · "+current.road:"Unassigned in this save")+
      (staged?" · Queued on #"+staged.slot:"");
    $("road").textContent="Road #"+row.slot+" · "+row.road;
    const start=row.anchor?.onFoot;
    $("stats").replaceChildren(...[[meters(row.distance),"By road"],[row.route.length || "—","Road chunks"],
      [start?meters(start.distance):"—","On foot"]].map(([n,label])=>{
      const node=make("div"); node.append(make("strong",n),make("small",label)); return node;
    }));
    const same=row.place===map.value;
    const taken=pending.has(row.slot) && pending.get(row.slot)!==map.value;
    $("assign").textContent=taken?"Replace queued POI":same?"Refresh on this road":"Assign to selected slot";
    const change=same?"Refresh "+title(map.value):title(row.place)+" → "+title(map.value);
    $("location").textContent=change+" · "+(row.anchor?"POI near ":"Road center ")+coords(row.anchor??row)+". "+
      (row.approach??(row.distance==null?"No connected route from this save.":""));
    $("directions").hidden=!row.route.length;
    $("steps").replaceChildren(...row.route.map(step=>make("li",step.road+" · "+coords(step)+" · "+step.instruction+".")));
    if (!start) foot.checked=false;
    $("foot-note").textContent=start?(start.terrainEstimate?"Terrain estimate. Check for obstacles in game. ":"")+"Start about "+meters(start.distance)+" away, facing the POI. Use a world saved on foot. Vehicles stay behind.":
      "No reliable walking start here. Choose the On foot filter for compatible roads.";
    controls(); showRoads(true); showQueue(); draw();
    $("detail").scrollTop=0;
    status("Test "+title(map.value)+" on road #"+row.slot+" · "+pending.size+" queued for the edited copy.");
  }
  function change(next) {
    history.push(pending);
    if (history.length>50) history.shift();
    pending=next;
    select(selected);
  }
  function fill(random) {
    const placed=new Set([...route.preview(slots,pending,names).result.values()]);
    const todo=[...names.keys()].filter(id=>!placed.has(id));
    const roads=slots.filter(r=>route.stock(r) && !pending.has(r.slot) && (random || r.distance!=null));
    if (!todo.length || !roads.length) return status(todo.length?"No eligible stock roads.":"All POIs have assignments.");
    if (random) for (let i=roads.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [roads[i],roads[j]]=[roads[j],roads[i]];
    }
    const next=new Map(pending), count=Math.min(todo.length,roads.length);
    for (let i=0;i<count;i++) next.set(roads[i].slot,todo[i]);
    map.value=todo[0]; selected=roads[0]; resetFilters(); change(next);
    status("Queued "+count+" of "+todo.length+" remaining POIs. Review each road before saving.");
  }
  async function choose(kind,action,file) {
    await task("Reading game files…",async()=>{
      const input=file ?? await request(action,{});
      if (input.cancelled) return status("Selection cancelled.");
      if (kind==="pak" && action!=="use-export") preferredSlot=undefined;
      inputs[kind]=input;
      if(kind==="save")requestedRoad=undefined;
      survey=null;$("world").hidden=true;
      selected=prepared=null; pending.clear(); history.length=0;
      slots=[]; names.clear(); foot.checked=false; overview=false;
      $("directions").open=$("batch").open=false;
      $("files").textContent=[inputs.save?.name,inputs.pak?.name].filter(Boolean).join(" · ");
      controls();
      if (!inputs.save) return status("Choose a game save.");
      if (!inputs.pak) {
        const result=await request("inspect-world",{save:inputs.save});
        survey=result.atlas;
        if(survey){
          $("world").hidden=false;
          $("files").textContent+=" · "+survey.template+" · "+survey.chunks.length+" chunks";
          openWorld();
        }
        return status("Choose a custom PAK to plan assignments or playtest.");
      }
      const result=await request("inspect-save",inputs);
      survey=result.atlas;$("world").hidden=!survey;
      slots=result.slots; player=result.player; world=result.world;
      names=new Map(result.maps.map(r=>[r.slot,r.name]));
      map.replaceChildren(...result.maps.map(r=>new Option(r.name===r.slot?r.slot:r.name+" · "+r.slot,r.slot)));
      if (names.has(preferredSlot)) map.value=preferredSlot;
      preferredSlot=undefined;
      $("files").textContent+=" · "+world+" · "+slots.filter(r=>r.distance!=null).length+" connected";
      select(slots.find(row=>row.slot===requestedRoad)??route.destination(slots,pending,map.value),true);
      requestedRoad=undefined;
    });
  }
  $("folder").hidden=native;
  for (const [kind,id] of [["save","source"],["pak","pak"]]) {
    const input=$(id);
    $("choose-"+kind).onclick=async()=>{
      if(native)return choose(kind,"choose-"+kind);
      if(kind!=="save"||!window.showOpenFilePicker)return input.click();
      // Browsers can remember a user-picked folder, but cannot start from an arbitrary local path.
      try{
        const [handle]=await window.showOpenFilePicker({id:"uts-game-saves",multiple:false,
          types:[{description:"Game saves",accept:{"application/octet-stream":[".sav"]}}]});
        if(handle)return choose(kind,"choose-save",await handle.getFile());
      }catch(e){
        if(e.name!=="AbortError")input.click();
      }
    };
    input.onchange=()=>{
      const file=input.files[0]; input.value="";
      if (file) void choose(kind,"choose-"+kind,file);
    };
  }
  $("use-export").onclick=()=>choose("pak","use-export",native?null:lastExport());
  function openWorld(){
    if(!survey)return;
    poiWorldAtlas.open(survey,names,selected?.slot,id=>{
      const row=slots.find(r=>r.slot===id);
      if(row){
        if(names.has(row.place))map.value=row.place;
        select(row,true);
      }else{
        requestedRoad=id;
        status("Road #"+id+" selected. Choose the matching custom PAK to continue.");
        $("choose-pak").focus();
      }
    });
  }
  $("world").onclick=openWorld;
  const worldOpen=document.getElementById("world-open");
  worldOpen.hidden=false;
  worldOpen.onclick=()=>{
    if(!dialog.open)dialog.showModal();
    if(survey)openWorld();else $("choose-save").focus();
  };
  $("open").onclick=()=>dialog.showModal();
  $("open").hidden=false;
  $("close").onclick=()=>dialog.close();
  dialog.addEventListener("cancel",event=>{ if(busy) event.preventDefault(); });
  map.onchange=()=>select(route.destination(slots,pending,map.value),true);
  $("filter").onchange=$("search").oninput=()=>showRoads();
  $("reset").onclick=()=>{ resetFilters(); showRoads(true); };
  $("overview").onclick=()=>{ overview=!overview; draw(); };
  canvas.onclick=e=>{
    if (!overview || busy) return;
    const box=canvas.getBoundingClientRect();
    const row=hit((e.clientX-box.left)*canvas.width/2/box.width,(e.clientY-box.top)*canvas.height/2/box.height);
    if (row) select(row,true);
  };
  $("first").onclick=()=>select(route.nearest(slots,pending),true);
  $("assign").onclick=()=>change(testQueue());
  $("undo").onclick=()=>{ pending=history.pop(); select(selected); };
  $("clear").onclick=()=>change(new Map());
  $("nearby").onclick=()=>fill(false);
  $("random").onclick=()=>fill(true);
  $("print").onclick=()=>{
    const r=selected;
    const lines=[world+" · "+inputs.save.name,inputs.pak.name,"Planned route to "+title(map.value)+" ("+map.value+")",
      "Road #"+r.slot+" · "+r.road+" · "+meters(r.distance),$("location").textContent,
      ...Array.from($("steps").children,(el,i)=>(i+1)+". "+el.textContent)];
    const link=make("a");
    link.href=URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/plain;charset=utf-8"}));
    link.download=map.value+"-road-"+r.slot+".txt";
    document.body.append(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  function review(test) {
    prepared=test;
    const walking=!!test.walkDistance;
    route.draw($("test-map"),slots,selected,player,false,pending,walking);
    $("start").textContent=walking ? (selected.anchor.onFoot.terrainEstimate?"Terrain estimate · ":"")+"Start at "+coords(selected.anchor.onFoot)+" · facing the POI at "+
      coords(selected.anchor)+". The dotted line shows the direction. Vehicles stay at their saved positions." :
      selected.distance==null?"No connected route from your saved position. Choose an on-foot start or another road." :
      meters(selected.distance)+" by road from the saved position. "+(selected.approach??"");
    $("checkpoint").replaceChildren(make("strong",test.name+" · "+test.place),
      make("span","Road #"+test.slot+" · "+test.road+" · "+(test.walkDistance?"Start on foot · "+meters(test.walkDistance):"Start at saved position")),
      make("span",window.poiSpawnSummary(test)),make("small",inputs.save.name+" · "+poiExportPlan.bytes(test.size)+" · "+inputs.pak.name));
    $("changes").replaceChildren(make("h3","Road changes · "+test.changes.length),...test.changes.map(r=>{
      const line=make("div");
      line.append(make("strong","#"+r.slot+" · "+r.road),
        make("span",r.before===r.after?"Refresh "+title(r.after):title(r.before)+" → "+title(r.after)));
      return line;
    }));
    $("card").textContent=test.card;
    $("launch-note").textContent="The ZIP includes the PAK, checkpoint and directions. Back up your originals before installing. "+
      (test.canLaunch?"Launch test runs this checkpoint in a temporary game copy with only the exported PAK. Alt+F4 closes it and discards progress.":
        native?"For a temporary launch, use the last PAK exported in this editor session.":"");
    $("detail").scrollTop=0;
    status("Checkpoint ready. The original save is unchanged.","good");
  }
  $("back").onclick=()=>select(selected);
  $("prepare").onclick=()=>task("Preparing a separate checkpoint…",async()=>{
    const payload={place:map.value,assignments:assignments(testQueue()),onFoot:foot.checked};
    if (!native) Object.assign(payload,{pak:inputs.pak,saveName:inputs.save.name});
    const test=await request("prepare-test",payload);
    if (test.slot!==selected.slot || test.place!==map.value) throw new Error("Destination changed. Select the files again.");
    review(test);
  });
  $("download").onclick=()=>task("Preparing an edited save…",async()=>{
    const result=await request("edit-save",{assignments:assignments(pending),...(native?{}:{pak:inputs.pak})});
    if (result.cancelled) return status("Save cancelled. Queue retained.");
    const filename=inputs.save.name;
    if (download) download(result.bytes,filename.replace(/\.sav$/i,"")+".edited.sav");
    status((result.path?"Saved "+result.path:"Download started")+". "+window.poiSpawnSummary(result)+
      ". Close the game and back up "+filename+" before replacing it. Keep its original name and matching PAK.","good");
  });
  $("bundle").onclick=()=>task("Packaging the reviewed checkpoint…",async()=>{
    const result=await request("bundle",native?{}:{pak:inputs.pak});
    if (result.cancelled) return status("ZIP cancelled. Checkpoint retained.");
    const filename=inputs.save.name.replace(/\.sav$/i,"")+".playtest.zip";
    if (download) download(result.bytes,filename);
    status((result.path?"Saved "+result.path:"Download started · "+filename)+". See PLAYTEST.txt for installation and directions.","good");
  });
  $("launch").onclick=()=>task("Staging the verified export and checkpoint…",async()=>{
    const result=await request("launch-test",{});
    if (result.running) {
      status("Testing "+prepared.name+" · Alt+F4 ends the test. Progress is temporary.","good");
      window.dispatchEvent(new Event("poi-checkpoint-started"));
    }
  });
  window.addEventListener("poi-preview",event=>{
    running=event.detail.running;
    if (prepared && !running) status(event.detail.message);
    controls();
  });
  window.addEventListener("poi-export-ready",()=>{ $("use-export").hidden=false; });
  controls();
  return function useExport(slot) {
    preferredSlot=slot;
    $("use-export").hidden=false;
    if (!dialog.open) dialog.showModal();
    return $("use-export").onclick();
  };
};
