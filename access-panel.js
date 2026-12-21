function setupAccessPanel(api){
  const A=poiAccess,$=id=>document.getElementById("access-"+id),dialog=$("dialog"),canvas=$("map");
  const ctx=canvas.getContext("2d"),buttons=[...$("tabs").querySelectorAll("button")];
  const node=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
  const modes=["report","drive","walk","park"];
  let env,plan,net,walk,drive,park,issues,groups,mode,entry,goal,walkingPath,settingStart,analysis,lanes;
  let zoom,pan,drag,focus,animation=0,origin,anchor,dirty,selectedGroup,history,future;
  let editing=null,stroll=null,pose=null,targets=[],walkStats,routeNote="";
  let picking=null,waypoint=0;
  let approaches=null;
  let tour=null,stopIndex=0,lastOrder=null;
  let comparison=null,compareTimer,reportBatch=false;
  let testSite,suggestions,variants;
  const startMoves=new WeakMap();
  let outside=false;
  let findings=[],page=0;
  const pageSize=25;
  const screen=$("3d"),view=$("view");
  let renderer,replay,look,orbit,progress=0;
  function resetLook(){
    const driver=pose?!outside:!!stroll||view.value==="driver";
    look={driver,range:1,yaw:driver?0:-.42,pitch:driver?0:.39};
  }
  function syncView(){
    const show=!!pose||!!stroll||view.value!=="plan"&&mode==="drive"&&drive.frames.length;
    $("preview").textContent=pose?"Map":"Preview";
    $("orbit").hidden=!pose||plan.starts?.[startNumber()]?.kind!=="drive";
    $("orbit").textContent=outside?"Driver view":"Orbit vehicle";
    $("match-view").hidden=!pose||outside;
    $("move-help").hidden=!!pose;
    if(mode==="report")$("key").textContent=pose?
      outside?"Drag to orbit · Wheel to zoom · Fit resets the camera":
      "Drag to look around · Use view heading turns this start · Fit resets the view":
      "Click a gold dot to inspect a finding or a road to trace it. Wheel to zoom · drag to pan.";
    view.hidden=mode!=="drive"||!!approaches;
    view.disabled=!drive.frames.length||!!picking;
    dialog.classList.toggle("routing",!!picking);
    dialog.classList.toggle("approaching",!!approaches);
    $("approaches").hidden=!approaches;
    $("save").disabled=!dirty||!!picking||!!approaches||mode==="park"&&!!anchor;
    $("png").disabled=!!picking||!!approaches;
    $("download").disabled=!!picking||!!approaches||mode==="report"&&reportBatch&&!comparison?.complete;
    $("route").setAttribute("aria-pressed",String(!!picking));
    $("route").textContent=picking?"Cancel route":"Route by road";
    $("routing").hidden=!picking;
    if(!show)view.value="plan";
    canvas.hidden=!!show;screen.hidden=!show;
    $("plan-help").hidden=!!show;$("3d-help").hidden=!show;
    if(mode==="walk"&&!$("lanes").checked){
      $("key").textContent=stroll?"Drag to look around · Gold path · Mint destination · Map to edit":
        "Green · reachable    /    Amber · slope    /    Red · blocked    /    Gray · isolated    /    Blue · access";
    }
    if(mode==="drive"){
      $("key").textContent=approaches?"A · rear axle at start    /    B · bay center    /    Coral · check path    /    Esc to cancel":
        picking?"White · snapped point    /    Gold · start    /    Mint · connected roads    /    Esc to cancel":
        show?"Drag to look around · "+(look.driver?"":"Wheel to zoom · ")+"Fit resets the camera · Return to Plan to edit":
        "Mint · vehicle    /    Gold · trailer    /    Coral · check clearance    /    White · path";
    }
    $("png").textContent=show?"Save view":"Save map";
    $("png").title=show?"Save the current 3D frame as a PNG":"Save a full-site plan with measurements and checks";
  }
  view.onchange=()=>{
    resetLook();syncView();draw();
  };
  function drawReplay(){
    try{
      renderer??=createPoi3D(screen,api.assets,draw);
      if(!renderer)throw new Error("WebGL 2 unavailable");
      if(!stroll&&!pose)replay??=poiAccessReplay.create(env,plan,drive);
      const frame=pose?pose(look):stroll?stroll.sample(+$("steps").value,look):replay.sample(+$("slider").value,look,progress);
      if(pose&&!outside){
        const [x,y]=frame.camera.forward;
        const yaw=Number((Math.atan2(y,x)*180/Math.PI).toFixed(2));
        $("match-view").textContent="Use heading "+yaw+"°";
        $("match-view").disabled=Math.abs(Math.sin(look.yaw/2))<.00005;
      }
      renderer.draw(env.scene,null,null,{minutes:820,textures:true,replay:frame});
    }catch(error){
      console.warn("3D drive preview",error);
      stop();pose=stroll=null;view.value="plan";syncView();
      setStatus("Could not render the 3D preview. The plan is still available.");
      draw();
    }
  }
  screen.onpointerdown=e=>{
    if(e.button!==0)return;
    screen.setPointerCapture(e.pointerId);orbit={x:e.clientX,y:e.clientY};
  };
  screen.onpointermove=e=>{
    if(!orbit||!screen.hasPointerCapture(e.pointerId))return;
    look.yaw+=(e.clientX-orbit.x)*.007;
    const change=(e.clientY-orbit.y)*.006;
    look.pitch=look.driver?Math.min(.7,Math.max(-.7,look.pitch+change)):Math.min(1.39,Math.max(.08,look.pitch+change));
    orbit={x:e.clientX,y:e.clientY};draw();
  };
  screen.onlostpointercapture=()=>{orbit=null;};
  screen.onwheel=e=>{
    if(look.driver)return;
    e.preventDefault();look.range=Math.min(3,Math.max(.45,look.range*Math.exp(e.deltaY*.001)));
    draw();
  };
  const model=()=>A.profiles[plan.profile];
  for(const [key,value] of Object.entries(A.profiles)){
    $("car").add(new Option(value.name,key));
    $("parked").add(new Option(value.name+" at car spawns",key));
  }
  const setStatus=text=>$("status").textContent=text;
  const coord=n=>Math.abs(n)<.05?"0.0":n.toFixed(1);
  const coords=p=>coord(p.x)+", "+coord(p.y)+" m";
  const countText=(n,label)=>n+" "+label+(n===1?"":"s");
  const scoreText=g=>g.score+"%  ·  "+countText(g.items.length,"flag");
  const idPoint=id=>env.scene.objects.find(o=>o.id===id);
  const inspection=document.getElementById("inspect-game");
  function open(which){
    clearApproaches();
    if(!api.available())return api.status("Finish sculpting, interior or walk mode first.");
    const scene=api.scene();
    if(Math.max(scene.plane.width,scene.plane.depth)>250 || scene.objects.filter(o=>o.asset===poiProject.street).length>200 ||
       scene.objects.length>2500)return api.status("Use a smaller area for Drive & access · up to 250 m, 200 roads and 2,500 placements.");
    plan=structuredClone(scene.access??A.defaults());
    testSite=A.testSite(scene);
    history=[];future=[];drag=null;outside=false;editing=stroll=pose=picking=tour=null;waypoint=stopIndex=0;
    $("tour").open=false;
    lastOrder=null;
    $("waypoints").open=$("compare").open=false;
    comparison=null;view.value="plan";resetLook();
    env=A.environment(scene,api.assets);net=A.network(env);
    origin=api.primary();
    entry=plan.entry??net.entries[0]?.p??{x:0,y:-scene.plane.depth/2+.3};
    $("reserve").checked=!!plan.reserveSpawns;
    walk=A.walk(env,entry,plan.reserveSpawns?plan.profile:null);
    anchor=null;focus=null;goal=plan.goal??null;walkingPath=[];routeNote="";dirty=false;settingStart=false;selectedGroup=null;
    $("name").textContent=scene.name+"  ·  "+scene.plane.width+" × "+scene.plane.depth+" m";
    $("car").value=plan.profile;$("trailer").checked=plan.trailer;
    $("parked").value=plan.parkedProfile??"";
    $("traffic").hidden=!env.markers.some(m=>["car","trailer"].includes(m.kind));
    for(const id of ["level","pave","driveway"])$(id).checked=false;
    clearChoices();
    $("bay-tools").open=$("bay-markers").open=false;
    $("bay").replaceChildren();
    $("lanes").checked=false;
    $("starts").open=false;
    $("start-list").replaceChildren();
    $("run").hidden=$("foot-test").hidden=$("test").hidden=inspection.hidden||inspection.disabled||!poiSculpt.eligible(scene);
    for(const id of ["level","driveway"])$(id).disabled=!poiSculpt.eligible(scene);
    analysis=poiExportPlan.analyze(scene,api.assets);
    issues=analysis.blocks.length?poiEdit.validate(scene,api.assets):analysis.notes;
    resetDrive();zoom=1;pan={x:0,y:0};
    dialog.showModal();choose(which);
  }
  $("open").onclick=()=>open("report");
  $("drive").onclick=()=>open("drive");
  // Returning from a named F6 run only offers the matching start. No
  // result is inferred from the game process or written automatically.
  const back=$("return");
  window.addEventListener("poi-preview",event=>{
    if(dialog.open&&env){
      const unavailable=event.detail.running||inspection.hidden||!poiSculpt.eligible(env.scene);
      $("run").hidden=$("foot-test").hidden=$("test").hidden=unavailable;
    }
    back.hidden=true;back.onclick=null;
    const run=event.detail.review;
    if(!run||run.project!==api.scene())return;
    const matches=()=>{
      const scene=api.scene(),s=scene.access?.starts?.[run.index];
      return run.project===scene&&s&&A.testKey(A.testSite(scene),s)===run.key;
    };
    if(!matches())return;
    back.hidden=false;back.textContent="Log T"+(run.index+1)+" result";
    back.onclick=()=>{
      if(!matches()){
        back.hidden=true;back.onclick=null;
        return api.status("The test site or start changed. Review the current plan before testing again.");
      }
      open("report");
      if(!dialog.open)return;
      refreshStarts(run.index);$("starts").open=true;
      $("locate").click();
      $("log").scrollIntoView({block:"center"});$("result").focus({preventScroll:true});
      back.hidden=true;back.onclick=null;
    };
  });
  function leave(){
    if(dirty&&!confirm("Discard the changes to this access plan? Choose Cancel to return and keep the plan."))return;
    dialog.close();
  }
  $("close").onclick=leave;
  dialog.oncancel=e=>{
    e.preventDefault();
    if(approaches)return cancelApproaches();
    if(variants)return $("close-variants").click();
    if(suggestions)return $("cancel-position").click();
    if(drag?.start){drag=null;canvas.style.cursor="";draw();return;}
    if(picking)endPicking();else leave();
  };
  dialog.onclose=()=>{
    if(dialog.open)return;
    clearSuggestions();
    clearApproaches();
    stop();renderer?.clearPreview();clearTimeout(compareTimer);comparison=null;
    env=replay=stroll=pose=drive=walk=groups=analysis=net=tour=null;
  };
  $("save").onclick=()=>{
    if(!dirty)return;
    dialog.close();api.save(plan);
  };
  $("test").onclick=()=>{
    if(!drive.frames.length||inspection.hidden||inspection.disabled)return;
    dialog.close();
    if(dirty)api.save(plan);
    inspection.click();
    const field=name=>document.getElementById("inspection-"+name);
    field("start").value="";
    field("mode").value="drive";field("car").value=model().name;
    field("tow").value=plan.trailer?"hitch":"none";
    field("heading").value="path";field("mode").onchange();
  };
  $("foot-test").onclick=()=>{
    if(!plan.entry||inspection.hidden||inspection.disabled)return;
    dialog.close();
    if(dirty)api.save(plan);
    inspection.click();
    const field=name=>document.getElementById("inspection-"+name);
    field("start").value="";
    field("mode").value="survival";field("walking-start").checked=true;field("mode").onchange();
  };
  const startNumber=()=>Number($("start-list").value);
  const positionKeys=["x","y","yaw"];
  const startValue=(s,key)=>Number(s[key].toFixed(key==="yaw"?2:3));
  const formatStart=s=>(s.kind==="walk"?"On foot":A.profiles[s.profile].name+(s.trailer?" + trailer":""))+
    " · "+coords(s)+" · "+Math.round(s.yaw)+"°";
  function refreshStarts(index=startNumber()){
    clearSuggestions();
    const list=plan.starts??[];
    $("mark").disabled=!drive.frames.length||list.length>=24;
    $("mark-walk").disabled=!!$("lanes").checked||list.length>=24||walk.start<0;
    $("starts").hidden=!list.length||mode==="park";
    if(!list.length){$("starts").open=false;return;}
    index=Math.max(0,Math.min(index,list.length-1));
    refreshLog(index);
    const s=list[index],flags=A.checkStart(env,walk,s,plan.parkedProfile,true);
    $("start-name").value=s.name;
    for(const key of positionKeys){
      const input=$("start-"+key);
      const max=key==="yaw"?360:env.plane[key==="x"?"width":"depth"]/2;
      input.min=-max;input.max=max;input.value=startValue(s,key);
    }
    $("undo-start").hidden=!startMoves.get(s)?.length;
    $("start-note").textContent=[formatStart(s),s.kind==="drive"?"Rear axle":"",flags.join(" · ")||"No flags at start or 2 m ahead",s.trailer?"A hitched trailer starts straight behind the vehicle.":""].filter(Boolean).join(" · ");
    $("start-note").classList.toggle("flagged",!!flags.length);
    $("find-start").disabled=false;
    $("setups").hidden=s.kind!=="drive";$("setups").disabled=false;
    $("rename").disabled=true;
  }
  function refreshLog(index){
    const list=plan.starts,log=A.testProgress(testSite,list),current=log.rows[index];
    $("start-count").textContent="Test starts · "+list.length+" / 24 · "+log.counts.passed+" passed";
    $("start-list").replaceChildren(...list.map((s,i)=>new Option("T"+(i+1)+" · "+s.name+" · "+log.rows[i].label,String(i))));
    $("start-list").value=String(index);
    $("log-count").textContent=log.summary;
    $("result").value=$("result").dataset.value=current.outcome;
    $("log-date").textContent=current.detail;
    $("log-note").value=current.note;
    $("next-test").disabled=log.next(index)<0;
  }
  $("result").onchange=()=>{
    const index=startNumber(),s=plan.starts[index],outcome=$("result").value;
    const test=s.test?.note?{note:s.test.note}:{};
    if(outcome==="pending"){
      if(test.note)s.test=test;else delete s.test;
    }else if(outcome==="passed"||outcome==="issue"){
      s.test={...test,outcome,key:A.testKey(testSite,s),date:new Date().toISOString().slice(0,10)};
    }
    change();refreshLog(index);
  };
  $("log-note").oninput=()=>{
    const s=plan.starts[startNumber()];
    const note=$("log-note").value.replace(/[\x00-\x09\x0b-\x1f]/g," ").slice(0,240);
    if(note)(s.test??={}).note=note;
    else if(s.test?.outcome)delete s.test.note;
    else delete s.test;
    change();
  };
  $("next-test").onclick=()=>{
    const i=A.testProgress(testSite,plan.starts).next(startNumber());
    if(i<0)return;
    $("start-list").value=String(i);$("start-list").onchange();
    if(!pose)$("locate").click();
  };
  function markStart(){
    if((plan.starts?.length??0)>=24)return;
    let s;
    if(mode==="drive"){
      const frame=drive.frames[+$("slider").value];if(!frame)return;
      const {x,y,s:d,heading}=frame.p;
      s={kind:"drive",name:model().name+" · "+d.toFixed(1)+" m",profile:plan.profile,trailer:plan.trailer,
        x,y,yaw:Math.atan2(Math.sin(heading),Math.cos(heading))*180/Math.PI};
    }else{
      let {x,y}=entry,t=plan.walkStops?.[0]||goal||{x:0,y:0},yaw=A.angle(entry,t);
      if(stroll){
        const {eye,forward}=stroll.sample(+$("steps").value,look).camera;
        [x,y]=eye;yaw=Math.atan2(forward[1],forward[0]);
      }
      if(walk.blocked[walk.at(x,y)])return setStatus("Choose a walking point on open ground.");
      s={kind:"walk",name:"Walk · "+coords({x,y}),x,y,yaw:yaw*180/Math.PI};
    }
    addStart(s);
  }
  function addStart(s){
    if(!A.inside(env.plane,s.x,s.y))return setStatus("Choose a position inside the site.");
    if((plan.starts?.length??0)>=24)return setStatus("Remove a test start before adding another.");
    stop();
    (plan.starts??=[]).push(s);change();refreshStarts(plan.starts.length-1);
    $("starts").open=true;summarize();draw();
    $("starts").scrollIntoView({block:"nearest"});
    $("start-name").focus({preventScroll:true});$("start-name").select();
    if(mode==="drive")inspectBay();
  }
  $("mark").onclick=$("mark-walk").onclick=markStart;
  function showPose(){
    const s=plan.starts[startNumber()];
    if(s.kind!=="drive"||!pose)outside=false;
    pose=poiAccessReplay.startView(env,s,walk.reservations,plan.parkedProfile);
    resetLook();syncView();draw();
  }
  $("orbit").onclick=()=>{outside=!outside;resetLook();syncView();draw();};
  $("match-view").onclick=()=>{
    if(!pose||outside)return;
    const [x,y]=pose(look).camera.forward;
    applyStart({yaw:Number((Math.atan2(y,x)*180/Math.PI).toFixed(2))});
  };
  function hidePose(){
    if(!pose)return;
    pose=null;syncView();draw();
  }
  $("starts").ontoggle=()=>{if(!$("starts").open){clearSuggestions();hidePose();}draw();};
  $("preview").onclick=()=>{
    if(pose)return hidePose();
    choose("report");showPose();$("starts").scrollIntoView({block:"nearest"});
  };
  $("start-list").onchange=()=>{focus=null;refreshStarts();if(pose)showPose();else draw();};
  function startEdits(){
    const s=plan.starts[startNumber()],edits={};
    const name=$("start-name").value.trim();
    if(!name||/[\u0000-\u001f]/.test(name))return;
    if(name!==s.name)edits.name=name;
    for(const key of positionKeys){
      const input=$("start-"+key);
      if(!input.value||!input.validity.valid)return;
      if(Number(input.value)!==startValue(s,key))edits[key]=Number(input.value);
    }
    return Object.keys(edits).length?edits:null;
  }
  for(const key of ["name",...positionKeys]){
    const input=$("start-"+key);
    input.oninput=()=>{
      if(suggestions||variants){clearSuggestions();draw();}
      const edits=startEdits();
      $("rename").disabled=!edits;$("setups").disabled=$("find-start").disabled=edits!==null;
    };
    input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();$("rename").click();}};
  }
  function applyStart(edits,undo=false){
    if(!edits)return;
    const s=plan.starts[startNumber()];
    if(!undo&&positionKeys.some(k=>edits[k]!=null&&edits[k]!==s[k])){
      const moves=startMoves.get(s)??[];
      moves.push({x:s.x,y:s.y,yaw:s.yaw});if(moves.length>50)moves.shift();
      startMoves.set(s,moves);
    }
    Object.assign(s,edits);
    change();refreshStarts();summarize();if(pose)showPose();else draw();
    if(mode==="drive")inspectBay();
  }
  $("rename").onclick=()=>applyStart(startEdits());
  $("undo-start").onclick=()=>applyStart(startMoves.get(plan.starts[startNumber()])?.pop(),true);
  $("remove").onclick=()=>{
    hidePose();
    const i=startNumber();plan.starts.splice(i,1);focus=null;
    if(!plan.starts.length)delete plan.starts;
    change();refreshStarts(i);summarize();draw();
    if(mode==="drive")inspectBay();
  };
  $("locate").onclick=()=>{
    const i=startNumber(),p=plan.starts[i];
    choose("report");refreshStarts(i);focus={p};
    pan={x:-p.x,y:-p.y};zoom=Math.max(1.6,zoom);draw();
    $("starts").scrollIntoView({block:"nearest"});
  };
  function clearSuggestions(){
    suggestions=variants=null;
    $("variants").hidden=true;
    $("setups").hidden=plan?.starts?.[startNumber()]?.kind!=="drive";
    $("start-alternatives").hidden=true;
    $("find-start").hidden=false;
  }
  const choice=$("start-choice");
  $("find-start").onclick=()=>{
    $("locate").click();
    const s=plan.starts[startNumber()];
    const options=A.nearbyStarts(env,walk,s,plan.parkedProfile);
    suggestions={s,options};
    $("setups").hidden=true;
    $("start-alternatives").hidden=false;
    $("find-start").hidden=true;
    choice.hidden=$("use-position").hidden=!options.length;
    $("start-hint").textContent=options.length?
      "Mint preview · No flags here or in the first 2 m straight ahead. Heading stays the same.":
      "No clear sample within 10 m. Try a new heading or move the start by hand.";
    choice.replaceChildren(...options.map((q,i)=>new Option((i+1)+" · "+A.distance(q,s).toFixed(1)+" m away · "+coords(q)+(q.road?" · Road":""),i)));
    if(options.length)choice.onchange();
    $("start-alternatives").scrollIntoView({block:"nearest"});
    (options.length?choice:$("cancel-position")).focus({preventScroll:true});
  };
  choice.onchange=()=>{
    if(!suggestions)return;
    const {s,options}=suggestions,q=options[choice.selectedIndex];
    suggestions.candidate=q;
    const {k,w,h}=transform();
    zoom=Math.min(5,Math.min(w,h)*zoom/(k*(A.distance(q,s)+22)));
    pan={x:-(s.x+q.x)/2,y:-(s.y+q.y)/2};draw();
  };
  $("cancel-position").onclick=()=>{clearSuggestions();draw();$("find-start").focus();};
  $("use-position").onclick=()=>{
    if(!suggestions?.candidate||suggestions.s!==plan.starts[startNumber()])return;
    const {x,y}=suggestions.candidate;
    applyStart({x,y});$("locate").click();
    $("undo-start").focus();
  };
  const variant=$("variant");
  function compareStart(setup){
    const index=startNumber();
    $("locate").click();
    const options=A.startSetups(env,plan.starts,index,plan.parkedProfile);
    if(!options.length)return;
    variants={options};
    const {k,w,h}=transform();
    zoom=Math.min(5,Math.min(w,h)*zoom/(k*22));
    $("setups").hidden=$("find-start").hidden=true;
    $("variants").hidden=false;
    $("variant-count").textContent=options.filter(o=>!o.flags.length).length+" / "+options.length+" without flags · Same rear axle and heading";
    variant.replaceChildren(...options.map(({title,existing,flags},i)=>new Option(
      title+" · "+(flags.length?"Check":"No flags")+(existing>=0?" · T"+(existing+1):""),i)));
    const target=setup??plan.starts[index];
    variant.selectedIndex=options.findIndex(({pose})=>pose.profile===target.profile&&pose.trailer===target.trailer);
    if(variant.selectedIndex<0)variant.selectedIndex=0;
    variant.onchange();
    $("variants").scrollIntoView({block:"nearest"});variant.focus({preventScroll:true});
  }
  $("setups").onclick=()=>compareStart();
  variant.onchange=()=>{
    if(!variants)return;
    const {flags,existing,title}=variants.selected=variants.options[variant.selectedIndex];
    const full=existing<0&&plan.starts.length>=24;
    const action=$("add-variant");
    action.textContent=existing>=0?"Open T"+(existing+1):"Add as new start";
    action.disabled=full;
    const check=$("variant-check");
    check.textContent=[title,flags.join(" · ")||"No flags in first 2 m",
      existing>=0?A.testResult(testSite,plan.starts[existing]).text:full?"All 24 starts are in use.":"A new start keeps a separate log."].join(" · ");
    check.classList.toggle("flagged",!!flags.length);
    draw();
  };
  $("close-variants").onclick=()=>{clearSuggestions();draw();$("setups").focus();};
  $("add-variant").onclick=()=>{
    if(!variants?.selected)return;
    const {existing,pose:s}=variants.selected;
    if(existing>=0){refreshStarts(existing);$("locate").click();return;}
    addStart(s);
    focus={p:s};draw();
  };
  $("run").onclick=()=>{
    if(inspection.hidden||inspection.disabled)return;
    const i=startNumber();
    dialog.close();if(dirty)api.save(plan);
    inspection.click();
    const start=document.getElementById("inspection-start");
    start.value=String(i);start.onchange();
  };
  function change(){
    dirty=true;$("save").disabled=false;
    setStatus("Unsaved plan · Keep plan, then save your project. Outlines and paths stay in the editor.");
  }
  function choose(next){
    clearApproaches();
    if(editing&&next!=="park")editRow(null);
    if(picking)endPicking();
    pose=stroll=null;
    stop();mode=next;focus=null;selectedGroup=null;
    $("query").value="";page=0;
    $("elevation").hidden=mode!=="drive"||!drive.frames.length;
    for(const b of buttons)b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
    for(const m of modes)$(m==="report"?m:m+"-tools").hidden=m!==mode;
    $("save").disabled=!dirty;
    dialog.querySelector(".access-panel").scrollTop=0;
    if(mode==="park")parking();
    if(mode==="walk"){populateTargets();walkSummary();}
    if(mode==="drive"){
      $("finish").hidden=!plan.parking.length;
      const previous=$("bay").value;
      $("bay").replaceChildren();
      plan.parking.forEach((row,i)=>A.lot(row).bays.forEach((bay,j)=>{
        const markers=A.bayMarkers(env,row,bay);
        const busy=markers.map(m=>poiSpawn.names[m.kind]).join(" + ");
        $("bay").add(new Option("Row "+(i+1)+" · Bay "+(j+1)+(busy?" · "+busy:""),i+","+j));
      }));
      if(previous)$("bay").value=previous;
      if($("bay").selectedIndex<0)$("bay").selectedIndex=0;
      inspectBay();
      readout();
    }
    $("key").textContent={
      report:"Click a gold dot to inspect a finding or a road to trace it. Wheel to zoom · drag to pan.",
      drive:"Mint · vehicle    /    Gold · trailer    /    Coral · check clearance    /    White · path",
      walk:$("lanes").checked?"Mint · wide enough from the edge    /    Red · blocked    /    Gray · too narrow or steep":
        "Green · reachable    /    Amber · slope    /    Red · blocked    /    Gray · isolated    /    Blue · access",
      park:"Gold · proposed bays    /    Mint · saved bays    /    Arrow · aisle side"
    }[mode];
    if(!dirty)setStatus("Plan estimate · Includes hidden and locked placements. Test the result in game.");
    refreshStarts();syncView();summarize();draw();
    refreshComparison();
  }
  for(const b of buttons)b.onclick=()=>choose(b.dataset.mode);
  function checks(){
    const roads=net.issues.slice(),terrain=[],exportChecks=analysis.blocks.map(message=>({message})),parkingIssues=[];
    for(const issue of issues){
      const p=idPoint(issue.id);
      if(!p)continue;
      const record={...issue,p};
      if(/Road crosses building|Isolated road/.test(issue.message))roads.push(record);
      if(/opening|height|terrain|support|above ground|buried|grade/i.test(issue.message))terrain.push(record);
      if(/Missing asset|extends outside|unsupported|project.only|outside the plane/i.test(issue.message)||issue.level==="Error")exportChecks.push(record);
    }
    for(const {o} of env.roads)if(o.drape&&env.tile)exportChecks.push({id:o.id,p:o,message:"Terrain-following road · verify support in Check export"});
    for(const [i,row] of plan.parking.entries()){
      const r=A.parking(env,row);
      for(const message of [...r.notes,...r.problems])parkingIssues.push({row:i,p:row,message:"Row "+(i+1)+" · "+message});
      for(const [j,bay] of r.bays.entries()){
        const info=A.bayInfo(env,row,bay,plan.profile,walk,lanes);
        if(info.notes.length)parkingIssues.push({row:i,bay:j,p:bay.p,
          message:"Row "+(i+1)+" · Bay "+(j+1)+" · "+info.notes.join(" · ")});
      }
    }
    const spawn=analysis.spawns.rows;
    const spawns=spawn.flatMap(r=>r.issues.map(message=>({p:r.o,id:r.o.id,message})));
    for(const {o,kind} of env.markers)if(["car","trailer"].includes(kind)&&!lanes.clear(o))
      spawns.push({p:o,id:o.id,message:poiSpawn.names[kind]+" · narrow or blocked vehicle approach"});
    const objectCount=env.scene.objects.length;
    const group=(name,total,items,failed,tab)=>({name,total,items,tab,
      score:total?Math.min(items.length?99:100,Math.max(0,Math.round(100*(total-Math.max(failed,items.length?1:0))/total))):null});
    const unique=items=>new Set(items.map(i=>i.id)).size;
    const footChecks=walk.issues.slice();
    const startChecks=(plan.starts??[]).flatMap((s,i)=>A.checkStart(env,walk,s,plan.parkedProfile,true)
      .map(message=>({testIndex:i,p:s,message:"T"+(i+1)+" · "+s.name+" · "+message})));
    if(plan.goal&&walk.approach(plan.goal)<0)footChecks.push({p:plan.goal,message:"No walking route to the pinned destination"});
    for(const [i,p] of (plan.walkStops??[]).entries()){
      if(walk.blocked[walk.at(p.x,p.y)]||walk.approach(p)<0)
        footChecks.push({p,message:"Walking stop "+(i+1)+" is blocked or isolated"});
    }
    return [
      group("Roads",env.roads.length,roads,unique(roads),"drive"),
      group("Vehicle path",drive.frames.length,drive.issues,drive.frames.filter(f=>f.issues.length).length+drive.issues.filter(i=>i.index==null).length,"drive"),
      group("Walking access",walk.targets.length+env.obstacles.filter(b=>b.building).length+1+Number(!!plan.goal)+(plan.walkStops?.length??0),footChecks,
        new Set(footChecks.map(i=>i.id??i.message)).size,"walk"),
      group("Parking rows",plan.parking.length,parkingIssues,new Set(parkingIssues.map(i=>i.row)).size,"park"),
      group("Spawn points",spawn.length,spawns,unique(spawns),"walk"),
      group("Terrain & support",objectCount,terrain,unique(terrain),"walk"),
      group("Export layout",objectCount+1,exportChecks,analysis.blocks.length?objectCount+1:unique(exportChecks),"report"),
      ...(plan.starts?.length?[group("Test starts",plan.starts.length,startChecks,new Set(startChecks.map(r=>r.testIndex)).size,"report")]:[])
    ];
  }
  function summarize(){
    groups=checks();
    if(!groups[selectedGroup])selectedGroup=null;
    const wrap=$("summary");wrap.replaceChildren();
    const scores=groups.map(g=>g.score).filter(v=>v!=null);
    const total=groups.reduce((n,g)=>n+g.items.length,0);
    const avg=scores.length?Math.min(total?99:100,Math.round(scores.reduce((a,b)=>a+b,0)/scores.length)):0;
    wrap.append(node("strong",avg+"% estimated · "+scores.length+" of "+groups.length+" categories · "+countText(total,"finding")));
    groups.forEach((g,i)=>{
      const button=node("button",g.name);
      button.append(node("strong",g.score===null?(["drive","park"].includes(g.tab)?"Plan →":"No samples"):scoreText(g)));
      button.title=g.total+" samples or placements checked";
      if(g.items.length)button.dataset.review="";
      button.onclick=()=>{
        if(!g.items.length&&g.tab!=="report"){choose(g.tab);return;}
        selectedGroup=selectedGroup===i?null:i;focus=null;page=0;$("query").value="";summarize();draw();
        if(g.items.length)$("review").scrollIntoView({block:"nearest"});
      };
      button.setAttribute("aria-pressed",String(selectedGroup===i));
      wrap.append(button);
    });
    filterFindings();
  }
  function filterFindings(){
    const show=mode==="report"?groups.filter((_,i)=>selectedGroup===null||selectedGroup===i):
      groups.filter(g=>g.tab===mode);
    const terms=$("query").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const all=show.flatMap(g=>g.items.map(item=>({item,group:g.name})));
    findings=terms.length?all.filter(({group,item})=>{
      const text=[group,item.message,item.p?coords(item.p):""].join(" ").toLowerCase();
      return terms.every(term=>text.includes(term));
    }):all;
    $("review").hidden=!all.length&&!terms.length;
    showFindings();
  }
  $("query").oninput=()=>{focus=null;page=0;filterFindings();draw();};
  $("back").onclick=()=>{page--;showFindings();};
  $("more").onclick=()=>{page++;showFindings();};
  function showFindings(){
    const list=$("findings"),n=findings.length;
    list.replaceChildren();
    page=Math.max(0,Math.min(page,Math.ceil(n/pageSize)-1));
    const first=page*pageSize,end=Math.min(n,first+pageSize);
    $("back").hidden=$("more").hidden=n<=pageSize;
    $("back").disabled=!page;$("more").disabled=end===n;
    $("count-findings").textContent=n>pageSize?(first+1)+"–"+end+" of "+n:countText(n,"finding");
    if(!n&&$("query").value.trim())list.append(node("small","No matches. Clear the search or try another term."));
    else if(!n && mode!=="park")list.append(node("small",mode==="drive"&&!drive.frames.length?
      "Plot two or more points to check a vehicle path.":"No findings for these checks."));
    for(const {item,group} of findings.slice(first,end)){
      const b=node("button",item.message);
      b.className="finding";
      b.title=group+(item.p?" · "+coords(item.p):"");
      b.onclick=()=>{
        stop();hidePose();focus=item;
        if(item.testIndex!=null){refreshStarts(item.testIndex);$("starts").open=true;}
        for(const row of list.querySelectorAll("button"))row.classList.toggle("selected",b===row);
        if(item.p){
          pan={x:-item.p.x,y:-item.p.y};zoom=Math.max(1.55,zoom);
          if(mode==="walk"){goal=item.p;routeNote="";$("target").value="";settingStart=false;walkSummary();}
        }
        if(mode==="drive"&&item.index!=null){$("slider").value=item.index;readout();}
        $("tip")?.remove();
        const note=node("div","");note.id="access-tip";note.className="finding-note";
        note.append(node("small",b.title+" · "+poiAccessReport.advice(group,item)));
        b.after(note);
        if(item.bay!=null&&!editing){
          const check=node("button","Check this bay in Drive →");
          check.onclick=()=>reviewBay(item.row,item.bay);
          note.append(check);
        }else if(mode==="report"&&item.index!=null){
          const check=node("button","Inspect "+drive.frames[item.index].p.s.toFixed(1)+" m in Drive →");
          check.onclick=()=>{choose("drive");seek(item.index);};
          note.append(check);
        }
        if(mode==="report"&&item.row!=null){
          const row=plan.parking[item.row],fit=baySize(row);
          const grow=fit.width>row.width||fit.depth>row.depth;
          const button=node("button",grow?"Preview "+fit.width+" × "+fit.depth+" m bays →":"Edit this row →");
          button.onclick=()=>{
            choose("park");
            pan={x:-row.x,y:-row.y};zoom=1.55;
            editRow(row);
            if(grow){$("width").value=fit.width;$("depth").value=fit.depth;parking();}
          };
          note.append(button);
        }
        if(mode==="report"&&item.p&&["Walking access","Spawn points"].includes(group)){
          const check=node("button","Check approach on foot →");
          check.onclick=()=>{
            $("lanes").checked=false;goal=item.p;routeNote="";settingStart=false;
            choose("walk");$("target").value="";
          };
          note.append(check);
        }
        if(item.id && idPoint(item.id)){
          const edit=node("button","Select in editor →");
          edit.onclick=()=>{leave();if(!dialog.open)api.focus(idPoint(item.id));};
          note.append(edit);
        }
        const action=note.querySelector("button");
        if(action)action.id="access-focus";
        note.scrollIntoView({block:"nearest"});
        draw();
      };
      list.append(b);
    }
  }
  function pickFinding(p){
    const radius=10/transform().k;
    let nearest=radius,idx=-1;
    for(const [i,{item}] of findings.entries()){
      if(!item.p)continue;
      const d=A.distance(item.p,p);
      if(d<nearest){nearest=d;idx=i;}
    }
    if(idx<0)return false;
    const current=findings.findIndex(r=>r.item===focus);
    if(current>=0&&focus.p&&A.distance(focus.p,p)<=nearest+.01){
      const next=findings.findIndex(({item},i)=>i>current&&item.p&&A.distance(item.p,p)<=nearest+.01);
      if(next>=0)idx=next;
    }
    page=Math.floor(idx/pageSize);showFindings();
    const button=$("findings").querySelectorAll(".finding")[idx%pageSize];
    button.click();button.scrollIntoView({block:"center"});
    return true;
  }
  function download(blob,name){
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);
    a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  $("csv").onclick=()=>download(new Blob([A.samples(drive)],{type:"text/csv;charset=utf-8"}),"POI-drive-"+plan.profile+".csv");
  $("log-csv").onclick=()=>download(new Blob(["\uFEFF",A.testCsv(env,walk,plan)],{type:"text/csv;charset=utf-8"}),"POI-test-starts.csv");
  function turnName(s){
    const degrees=Math.round(Math.abs(s.delta??0)*180/Math.PI);
    if(!degrees)return "Straight";
    if(!s.radius&&degrees===180)return "U-turn";
    return (s.delta>0?"Right ":"Left ")+degrees+"°";
  }
  function waypointNote(i){
    const s=drive.stations[i];
    if(!s)return "Add the next waypoint to measure this path.";
    const at=drive.frames[s.start??s.index].p.s.toFixed(1)+" m";
    const note=i===0?"Start":i===plan.route.length-1?"Finish":turnName(s);
    return at+" · "+note+(s.radius?" · "+s.radius.toFixed(1)+" m radius":"");
  }
  function turnCue(index){
    const s=drive.stations.find(s=>Math.abs(s.delta)>=Math.PI/18&&(s.end??s.index)>=index);
    const remaining=drive.frames[s?(s.start??s.index):drive.frames.length-1].p.s-drive.frames[index].p.s;
    const label=s?turnName(s):"Finish";
    return label+(remaining>0?" in "+remaining.toFixed(1)+" m":s?.radius?" · "+s.radius.toFixed(1)+" m radius":"");
  }
  $("html").onclick=()=>{
    stop();
    const w=710,h=660,k=Math.min((w-48)/env.plane.width,(h-48)/env.plane.depth);
    const sheet=document.createElement("canvas");sheet.width=2*w;sheet.height=2*h;
    const g=sheet.getContext("2d");
    g.scale(2,2);g.fillStyle="#11283c";g.fillRect(0,0,w,h);
    render(g,w,h,k,w/2,h/2,true);
    const base={w,h,k,image:sheet.toDataURL("image/png")};
    const page=poiAccessReport.create({env,plan,groups,drive,walk,trip:A.walkTour(walk,plan.walkStops,goal),entry,goal,
      comparison,version:document.querySelector(".app-version").textContent,base,coords,waypointNote,bayDescription,formatStart,lanes});
    download(new Blob([page],{type:"text/html;charset=utf-8"}),"POI-playability.html");
  };
  $("download").onclick=()=>{
    const lines=[env.scene.name+" · Drive & access", "Layout estimates only. Check the PAK and test in game.",
      model().name+(plan.trailer?" + trailer":"")+" · "+drive.length.toFixed(1)+" m", "Walking start "+coords(entry)];
    if(plan.parkedProfile)lines.push("Driving check · "+trafficNote());
    if(plan.reserveSpawns)lines.push("Pedestrian check · "+walk.reservations.length+
      " possible parked vehicles · "+model().name+" size at car spawns · actual spawns vary");
    if(goal||plan.walkStops?.length){
      const trip=A.walkTour(walk,plan.walkStops,goal);
      if(goal)lines.push("Walking destination "+coords(goal));
      if(trip.path.length)lines.push((trip.blocked?"Partial route · ":"")+describeWalk(A.walkingStats(trip.path)));
      for(const leg of trip.legs)lines.push(leg.name+(leg.p.label?" · "+leg.p.label:"")+" · "+coords(leg.p)+
        " · "+leg.stats.length.toFixed(1)+" m leg · "+leg.at.toFixed(1)+" m total"+(leg.near?" · nearby clear ground":""));
      if(trip.blocked)lines.push("No ground route to "+trip.blocked.name+" at "+coords(trip.blocked.p)+". Remaining legs omitted.");
    }
    if(plan.goal)lines.push("Pinned destination "+coords(plan.goal));
    if(plan.starts?.length){
      const log=A.testProgress(testSite,plan.starts);
      lines.push("","Manual playtests · "+log.summary);
      for(const [i,s] of plan.starts.entries())lines.push("T"+(i+1)+" · "+s.name+" · "+formatStart(s),
        "  "+log.rows[i].text.replaceAll("\n","\n  "));
    }
    for(const g of groups){
      lines.push("",g.name+" · "+(g.score===null?"Not checked":g.score+"%")+" · "+g.total+" checks");
      for(const hit of g.items){
        const at=hit.index==null?"":drive.frames[hit.index].p.s.toFixed(1)+" m · ";
        lines.push("- "+at+hit.message+(hit.p?"  ("+coords(hit.p)+")":""));
      }
    }
    if(plan.route.length)lines.push("","Rear-axle path · Distance from start to each turn-in point",
      ...plan.route.map((p,i)=>(i+1)+". "+waypointNote(i)+" · waypoint "+coords(p)));
    if(plan.parking.length)lines.push("","Parking · "+model().name+" · bay centers and aisle points");
    for(const [i,row] of plan.parking.entries()){
      lines.push("Row "+(i+1)+" · "+row.count+" × "+row.width+" m wide, "+row.depth+" m long · "+row.angle+"°");
      for(const [j,bay] of A.lot(row).bays.entries()){
        const info=A.bayInfo(env,row,bay,plan.profile,walk,lanes);
        lines.push("  Bay "+(j+1)+" · "+coords(bay.p)+" · aisle "+coords(bay.aisle)+" · "+bayDescription(info));
      }
    }
    if(comparison?.complete)lines.push("","Vehicle comparison · same waypoints",
      ...comparison.rows.map(r=>r.button.title));
    download(new Blob([lines.join("\n")],{type:"text/plain"}),"POI-playability.txt");
  };
  function stop(){
    cancelAnimationFrame(animation);animation=0;progress=0;$("play").textContent="Play";
    $("stroll-play").textContent=stroll?"Walk":"Walk in 3D";
  }
  $("compare").ontoggle=refreshComparison;
  $("include").onclick=()=>{reportBatch=!reportBatch;refreshComparison();};
  function comparisonState(){
    const complete=!!comparison?.complete,pending=reportBatch&&!complete&&mode==="report";
    $("include").hidden=!drive.frames.length;
    $("include").disabled=complete;
    $("include").textContent=complete?"All 16 vehicle setups included":pending?
      "Checking "+((comparison?.done??0)+1)+" of 16 · Cancel":"Add all 16 vehicle setups";
    $("html").disabled=pending;$("download").disabled=pending||!!picking||!!approaches;
  }
  function refreshComparison(){
    clearTimeout(compareTimer);
    if(comparison?.route!==plan.route){
      comparison=null;$("comparisons").replaceChildren();$("progress").textContent="";
    }
    if(!dialog.open||!drive){reportBatch=false;return;}
    if(mode!=="report"||!drive.frames.length)reportBatch=false;
    comparisonState();
    if(!drive.frames.length||picking||approaches||(!reportBatch&&(mode!=="drive"||!$("compare").open)))return;
    if(!comparison){
      const grid=$("comparisons"),rows=[];
      grid.replaceChildren(...["Vehicle","Solo","Towing"].map(t=>node("strong",t)));
      for(const [profile,m] of Object.entries(A.profiles)){
        grid.append(node("span",m.name));
        for(const trailer of [false,true]){
          const button=node("button","…");button.disabled=true;
          grid.append(button);rows.push({profile,trailer,button});
        }
      }
      comparison={route:plan.route,rows,done:0};
    }
    const batch=comparison;
    for(const r of batch.rows)r.button.setAttribute("aria-pressed",String(r.profile===plan.profile&&r.trailer===plan.trailer));
    function next(){
      if(batch!==comparison||!dialog.open)return;
      batch.complete=batch.done===batch.rows.length;
      comparisonState();
      $("progress").textContent=batch.complete?"All 16 results included in Save report.":
        "Checking "+(batch.done+1)+" of "+batch.rows.length+"…";
      if(batch.complete)return;
      // Yield between models so a path change or closing the panel can cancel.
      compareTimer=setTimeout(()=>{
        const r=batch.rows[batch.done++],{profile,trailer,button}=r;
        const sim=profile===plan.profile&&trailer===plan.trailer?drive:A.drive(env,{...plan,profile,trailer});
        const stats=A.driveStats(sim);
        r.stats=stats;
        const cm=Math.floor(stats.clearance*100+1e-6)+" cm";
        const name=A.profiles[profile].name+(trailer?" + trailer":" solo");
        button.title=name+" · "+stats.flagged+"/"+stats.total+" samples flagged · "+cm+" minimum clearance · "+
          stats.grade.toFixed(1)+"% peak grade"+(trailer?" · "+stats.hitch.toFixed(1)+"° max hitch":"")+
          (stats.flagged?" · "+stats.distance.toFixed(1)+" m · "+stats.message:"");
        button.textContent=stats.flagged?"Check "+stats.distance.toFixed(1)+" m":"Clear · "+cm;
        button.setAttribute("aria-label",button.title);
        if(stats.flagged)button.dataset.review="";
        button.disabled=false;
        button.onclick=()=>{
          if(profile!==plan.profile||trailer!==plan.trailer){
            $("car").value=plan.profile=profile;
            $("trailer").checked=plan.trailer=trailer;pathChange();
          }
          seek(Math.max(0,stats.first));setStatus(button.title);
        };
        next();
      },0);
    }
    next();
  }
  const trafficNote=()=>countText(drive.reservations.length,"possible parked vehicle")+" · "+A.profiles[plan.parkedProfile].name+
    " at car spawns and small trailers at trailer spawns. Gold in 3D. Actual spawns vary.";
  function resetDrive(){
    stop();
    if(picking)endPicking();
    replay=null;
    drive=A.drive(env,plan);
    $("traffic-note").hidden=!plan.parkedProfile||$("traffic").hidden;
    $("traffic-note").textContent=plan.parkedProfile?trafficNote():"";
    syncView();
    drive.low=Infinity;drive.high=-Infinity;
    for(const f of drive.frames){
      drive.low=Math.min(drive.low,f.vehicle.z);
      drive.high=Math.max(drive.high,f.vehicle.z);
    }
    drive.alerts=drive.frames.flatMap((f,i)=>f.issues.some(s=>!drive.frames[i-1]?.issues.includes(s))?[i]:[]);
    $("elevation").hidden=mode!=="drive"||!drive.frames.length;
    $("next").disabled=!drive.alerts.length;
    $("csv").disabled=!drive.frames.length;
    $("compare").hidden=!drive.frames.length;
    refreshComparison();
    if(plan.reserveSpawns&&plan.profile!==walk.reserve){
      walk=A.walk(env,entry,plan.profile);
      refreshStarts();
    }
    lanes=A.corridors(walk,model());
    if(mode==="drive"&&dialog.open)inspectBay();
    $("slider").max=Math.max(0,drive.frames.length-1);$("slider").value=0;
    $("test").disabled=$("slider").disabled=$("play").disabled=$("reverse").disabled=!drive.frames.length;
    $("clear").disabled=!plan.route.length;
    $("mark").disabled=!drive.frames.length||(plan.starts?.length??0)>=24;
    $("pop").disabled=!history.length;
    $("redo").disabled=!future.length;
    $("follow").disabled=!env.roads.length;
    $("route").disabled=!env.roads.length;
    updateWaypoints();
    const m=model();
    $("dimensions").textContent=m.length+" × "+m.width+" m · "+m.base+" m wheelbase · "+m.radius+" m radius · "+Math.round(m.clearance*100)+" cm clearance"+(plan.trailer?" · 3.5 m hitch to axle":"");
    readout();
  }
  function readout(){
    const frame=drive.frames[+$("slider").value];
    $("cue").hidden=!frame;
    if(frame)$("cue").textContent=turnCue(+$("slider").value);
    const metrics=frame?frame.vehicle.grade.toFixed(1)+"% grade · "+Math.round(frame.vehicle.clearance*100)+" cm clearance"+
      (frame.trailer?" · "+Math.abs(Math.round(frame.hitchAngle))+"° hitch":""):"";
    $("readout").textContent=frame?frame.p.s.toFixed(1)+" / "+drive.length.toFixed(1)+" m · "+metrics+" · "+(frame.issues.join(" · ")||"Clear at this sample"):
      plan.route.length?"Click the next point":"Click a start or trace a road";
  }
  const graph=$("elevation");
  function drawElevation(){
    if(graph.hidden||!drive.frames.length)return;
    const w=graph.clientWidth,h=graph.clientHeight,d=window.devicePixelRatio||1;
    if(!w||!h)return;
    if(graph.width!==Math.round(w*d)||graph.height!==Math.round(h*d)){
      graph.width=Math.round(w*d);graph.height=Math.round(h*d);
    }
    const g=graph.getContext("2d"),current=drive.frames[+$("slider").value];
    g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
    const x=f=>14+f.p.s*(w-28)/drive.length;
    const y=f=>(h+12)/2-(h-36)*(f.vehicle.z-(drive.low+drive.high)/2)/Math.max(.4,drive.high-drive.low);
    // Place steering cues at their actual turn-in distance. Suppress
    // overlapping labels on tightly spaced bends and compact windows.
    let lastX=-Infinity;
    g.font="bold 11px Segoe UI";g.textAlign="center";
    for(const s of drive.stations){
      if(!(Math.abs(s.delta)>=Math.PI/18))continue;
      const left=x(drive.frames[s.start??s.index]),right=x(drive.frames[s.end??s.index]);
      g.fillStyle="#7eb8ed24";g.fillRect(left,19,Math.max(1,right-left),h-26);
      if(left-lastX<32||h<64)continue;
      g.fillStyle="#cee7fe";g.fillText(turnName(s).split(" ")[0],left,31);
      lastX=left;
    }
    g.textAlign="left";
    g.lineWidth=2;g.strokeStyle="#83e9ce";g.beginPath();
    for(const f of drive.frames)g.lineTo(x(f),y(f));
    g.stroke();g.lineTo(w-14,h-7);g.lineTo(14,h-7);g.fillStyle="#62dbba25";g.fill();
    g.fillStyle="#ff9078";
    for(const [i,f] of drive.frames.entries())if(f.issues.length)
      g.fillRect(x(f)-1,h-7,Math.max(3,x(drive.frames[i+1]??f)-x(f)+1),5);
    g.fillStyle="#ffde8f";g.fillRect(x(current)-.8,20,1.6,h-21);
    g.beginPath();g.arc(x(current),y(current),4,0,Math.PI*2);g.fill();
    g.font="12px Segoe UI";g.fillStyle="#e3edf8";
    g.fillText("Ground at rear axle   "+current.vehicle.z.toFixed(2)+" m",14,15);
    if(w>355){
      g.textAlign="right";g.fillText("Range   "+drive.low.toFixed(2)+" to "+drive.high.toFixed(2)+" m",w-14,15);g.textAlign="left";
    }
  }
  function seek(i){
    stop();focus=null;$("slider").value=i;readout();draw();
  }
  $("next").onclick=()=>seek(drive.alerts.find(i=>i>+$("slider").value)??drive.alerts[0]);
  function chartIndex(e){
    const r=graph.getBoundingClientRect(),s=(e.clientX-r.left-14)*drive.length/(r.width-28);
    let lo=0,hi=drive.frames.length-1;
    while(lo<hi){
      const i=(lo+hi)>>1;
      if(s>(drive.frames[i].p.s+drive.frames[i+1].p.s)/2)lo=i+1;else hi=i;
    }
    return lo;
  }
  graph.onpointerdown=e=>{if(e.button===0){graph.setPointerCapture(e.pointerId);seek(chartIndex(e));}};
  graph.onpointermove=e=>{
    const i=chartIndex(e),frame=drive.frames[i];
    if(!frame)return;
    if(graph.hasPointerCapture(e.pointerId))return seek(i);
    graph.title=frame.p.s.toFixed(1)+" m · "+turnCue(i)+" · "+frame.vehicle.grade.toFixed(1)+"% grade"+
      (frame.issues.length?"\n"+frame.issues.join("\n"):"");
  };
  function pathChange(){
    change();resetDrive();focus=null;draw();summarize();
  }
  $("car").onchange=()=>{plan.profile=$("car").value;pathChange();};
  $("trailer").onchange=()=>{plan.trailer=$("trailer").checked;pathChange();};
  $("parked").onchange=()=>{
    if($("parked").value)plan.parkedProfile=$("parked").value;
    else delete plan.parkedProfile;
    comparison=null;pathChange();refreshStarts();
  };
  function replaceRoute(points){
    if(JSON.stringify(points)===JSON.stringify(plan.route))return;
    history.push(plan.route);if(history.length>80)history.shift();
    future.length=0;plan.route=points;pathChange();
  }
  function updateWaypoints(){
    const points=plan.route;
    waypoint=Math.max(0,Math.min(points.length-1,waypoint));
    $("waypoints").hidden=!points.length;
    if(!points.length)return;
    $("waypoint-count").textContent="Edit waypoints · "+points.length+" / 100";
    $("waypoint").replaceChildren(...points.map((p,i)=>new Option((i+1)+" · "+coords(p),String(i))));
    $("waypoint").value=String(waypoint);
    $("point-note").textContent=waypointNote(waypoint);
    const p=points[waypoint];
    for(const axis of ["x","y"]){
      const input=$("point-"+axis),bound=env.plane[axis==="x"?"width":"depth"]/2;
      input.min=-bound;input.max=bound;input.value=+p[axis].toFixed(5);
    }
    $("insert").disabled=points.length===100||!points[waypoint+1]||A.distance(p,points[waypoint+1])<.20;
    $("snap-point").disabled=!env.roads.length;
  }
  function selectPoint(i){
    waypoint=i;updateWaypoints();
    seek(drive.stations[waypoint]?.index??0);
  }
  function putPoint(index,p,insert=false){
    if(insert&&plan.route.length>=100)return setStatus("Maximum 100 points. Remove a point first.");
    if(!A.inside(env.plane,p.x,p.y)||plan.route.some((q,i)=>(i===index-1||i===index+(insert?0:1))&&A.distance(q,p)<.1-1e-7)){
      setStatus("Place the point inside the plane and at least 10 cm from its neighbors.");draw();return;
    }
    const points=plan.route.slice();
    points.splice(index,insert?0:1,{x:p.x,y:p.y});
    waypoint=index;replaceRoute(points);selectPoint(index);
  }
  $("waypoints").ontoggle=()=>{if(dialog.open&&mode==="drive")draw();};
  $("waypoint").onchange=()=>selectPoint(+$("waypoint").value);
  $("move-point").onclick=()=>{
    const x=$("point-x"),y=$("point-y");
    if(!x.value||!y.value||!x.validity.valid||!y.validity.valid)return setStatus("Enter X and Y inside the site.");
    putPoint(waypoint,{x:+x.value,y:+y.value});
  };
  $("snap-point").onclick=()=>{
    const q=env.closest(plan.route[waypoint]);
    if(q)putPoint(waypoint,q);
  };
  $("insert").onclick=()=>{
    const a=plan.route[waypoint],b=plan.route[waypoint+1];
    putPoint(waypoint+1,{x:(a.x+b.x)/2,y:(a.y+b.y)/2},true);
  };
  $("delete-point").onclick=()=>{
    replaceRoute(plan.route.filter((_,i)=>i!==waypoint));selectPoint(waypoint);
  };
  function insertNear(p){
    if(plan.route.length<2)return setStatus("Plot two points before inserting a waypoint.");
    let at=1,best=Infinity;
    for(let i=1;i<plan.route.length;i++){
      const a=plan.route[i-1],b=plan.route[i],x=b.x-a.x,y=b.y-a.y;
      const t=Math.min(1,Math.max(0,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));
      const d=A.distance(p,{x:a.x+x*t,y:a.y+y*t});
      if(d<best){best=d;at=i;}
    }
    putPoint(at,p,true);
  }
  function endPicking(){
    picking=null;
    syncView();draw();refreshComparison();
  }
  $("route").onclick=()=>{
    if(picking)return endPicking();
    stop();clearTimeout(compareTimer);focus=null;view.value="plan";picking={};
    $("routing").textContent="1 / 2  ·  Click a road for the start. Esc cancels without changing your path.";
    syncView();draw();
  };
  function pickRoad(p){
    const q=A.snapRoad(env,p,net);
    if(!q){$("routing").textContent="Click on pavement to choose the "+(picking.start?"destination.":"start.");return;}
    if(!picking.start){
      picking.start=q;
      const i=env.roads.findIndex(r=>r.o===q.o);
      picking.connected=net.components.find(group=>group.has(i));
      $("routing").textContent="2 / 2  ·  Start at "+coords(q)+". Click a connected road in mint for the destination.";
      draw();return;
    }
    const result=A.byRoad(env,net,picking.start,q);
    if(result.error){$("routing").textContent=result.error+" Try again or press Esc.";return;}
    endPicking();replaceRoute(result.points);selectPoint(0);
    setStatus("Routed along "+countText(result.roads,"road piece")+". Check turns and obstacles. Keep plan to save.");
  }
  $("pop").onclick=()=>{if(history.length){future.push(plan.route);plan.route=history.pop();pathChange();}};
  $("redo").onclick=()=>{if(future.length){history.push(plan.route);plan.route=future.pop();pathChange();}};
  $("clear").onclick=()=>replaceRoute([]);
  $("reverse").onclick=()=>{
    waypoint=plan.route.length-1-waypoint;
    replaceRoute([...plan.route].reverse());
    if($("waypoints").open)selectPoint(waypoint);
  };
  function currentBay(){
    if(!$("bay").value)return;
    const [i,j]=$("bay").value.split(",").map(Number);
    const row=plan.parking[i],bay=A.lot(row).bays[j];
    return {i,j,row,bay,info:A.bayInfo(env,row,bay,plan.profile,walk,lanes)};
  }
  function bayDescription(info){
    const room=(n,key)=>Math.round(Math.abs(n)*100)+" cm "+(n<0?"overhang":"clear")+" "+key;
    return [info.markers.map(m=>poiSpawn.names[m.kind]+" marker").join(" + ")||"No vehicle marker",
      room(info.side,"each side"),room(info.end,"each end"),...info.notes].join(" · ");
  }
  function reviewBay(i,j){
    view.value="plan";choose("drive");
    $("bay").value=i+","+j;
    const {bay}=currentBay();
    pan={x:-bay.p.x,y:-bay.p.y};zoom=Math.max(1.55,zoom);
    $("bay-tools").open=true;inspectBay();draw();
    $("finish").scrollIntoView({block:"nearest"});
    $("bay").focus({preventScroll:true});
  }
  function existingExit(exit){
    return (plan.starts??[]).findIndex(s=>s.kind==="drive"&&s.profile===exit.profile&&!s.trailer&&
      A.distance(s,exit)<.01&&Math.abs((s.yaw-exit.yaw+540)%360-180)<.01);
  }
  function inspectBay(){
    const selected=currentBay();if(!selected)return;
    const {bay,info}=selected;
    $("bay-check").textContent=model().name+" · "+bayDescription(info);
    const risks=A.checkStart(env,walk,info.exit,plan.parkedProfile);
    const saved=existingExit(info.exit);
    const reason=info.markers.length?"Choose a bay without a vehicle marker.":
      info.side<0||info.end<0?"Select a vehicle that fits.":
      saved<0&&(plan.starts?.length??0)>=24?"Remove a test start first.":risks[0];
    $("bay-exit").disabled=saved<0&&!!reason;
    $("bay-exit").textContent=saved<0?"Mark drive out":"Show T"+(saved+1);
    $("bay-walk").disabled=!info.open;
    $("bay-guidance").textContent=(reason||(saved<0?"Save a solo start in this bay for F6.":"Drive out saved as T"+(saved+1)+"."))+
      (info.open?" Walk from aisle moves the walking start to "+coords(bay.aisle)+".":" The aisle is obstructed or outside the site.");
  }
  $("bay").onchange=()=>{inspectBay();draw();};
  function clearApproaches(){
    if(!approaches)return;
    clearTimeout(approaches.timer);
    ({zoom,pan}=approaches);
    approaches=null;
  }
  function cancelApproaches(){
    const {button,priorView}=approaches;
    clearApproaches();view.value=priorView;
    syncView();draw();refreshComparison();
    button.focus();
  }
  function previewApproach(){
    const s=approaches.choice=approaches.results[+$("approach-list").value];
    const sim=approaches.sim=A.drive(env,{...plan,route:s.points});
    const {stats}=s,first=sim.frames[0].p;
    const start=approaches.start={name:"Approach "+s.gate+" · Row "+(approaches.i+1)+" · Bay "+(s.index+1),
      x:first.x,y:first.y,yaw:first.heading*180/Math.PI,kind:"drive",profile:plan.profile,trailer:plan.trailer};
    const duplicate=plan.starts?.findIndex(p=>p.kind==="drive"&&p.profile===start.profile&&p.trailer===start.trailer&&
      A.distance(start,p)<.01&&Math.abs((start.yaw-p.yaw+900)%360-180)<.01)??-1;
    approaches.duplicate=duplicate;
    const canMark=duplicate>=0||(plan.starts?.length??0)<24&&!sim.frames[0].issues.length;
    $("approach-mark").disabled=!canMark;
    $("approach-mark").textContent=duplicate>=0?"Use path & show T"+(duplicate+1):"Use path & mark start";
    $("approach-mark").title=canMark?"Use this path with a saved test start":sim.frames[0].issues.length?
      "Check the start position before marking it.":"Remove a test start to make room.";
    const wrap=$("approach-stats");wrap.replaceChildren();
    for(const [name,value] of [["Start",coords(start)],["Drive",s.length.toFixed(1)+" m"],
      ["Off road (approx.)",s.offRoad.toFixed(1)+" m"],["Minimum clearance",Math.floor(stats.clearance*100+1e-6)+" cm"],
      ["Peak grade",stats.grade.toFixed(1)+"%"],...(plan.trailer?[["Peak hitch",stats.hitch.toFixed(1)+"°"]]:[]),
      ["Flagged samples",stats.flagged+" / "+stats.total]]){
      const line=node("div",name);line.append(node("b",value));wrap.append(line);
    }
    const note=$("approach-note");
    note.toggleAttribute("data-warning",!!stats.flagged);
    note.textContent=stats.flagged?"First warning at "+stats.distance.toFixed(1)+" m · "+stats.message:
      "No warnings at sampled positions. Check the full turn in F6.";
    approaches.alerts=sim.frames.flatMap((f,i)=>f.issues.some(s=>!sim.frames[i-1]?.issues.includes(s))?[i]:[]);
    $("approach-next").disabled=!approaches.alerts.length;
    $("approach-slider").max=sim.frames.length-1;
    $("approach-slider").value=stats.first<0?sim.frames.length-1:stats.first;
    inspectApproach();
  }
  function inspectApproach(){
    const f=approaches.sim.frames[+$("approach-slider").value];
    $("approach-point").textContent=[f.p.s.toFixed(1)+" m",coords(f.p),
      Math.floor(Math.min(f.vehicle.clearance,f.trailer?.clearance??Infinity)*100+1e-6)+" cm clearance",
      ...f.issues].join(" · ");
    draw();
  }
  $("approach-slider").oninput=inspectApproach;
  $("approach-next").onclick=()=>{
    const input=$("approach-slider"),alerts=approaches.alerts;
    input.value=alerts.find(i=>i>+input.value)??alerts[0];inspectApproach();
  };
  function findApproaches(wholeRow){
    const {i,j,row}=currentBay();
    const button=wholeRow?$("find-row"):$("find-bay");
    const batch=approaches={i,zoom,pan,button,priorView:view.value};
    const search=A.bayApproaches(env,net,plan,row,j,wholeRow);
    stop();clearTimeout(compareTimer);view.value="plan";zoom=1;pan={x:0,y:0};focus=null;
    $("approach-title").textContent=model().name+(plan.trailer?" + trailer":"")+" · Row "+(i+1)+
      (wholeRow?" · Unmarked bays":" · Bay "+(j+1))+
      (plan.parkedProfile?" · Parked "+A.profiles[plan.parkedProfile].name:"");
    const message=$("approach-status"),select=$("approach-list");
    message.textContent="Checking road entrances…";
    $("approach-options").hidden=true;
    select.replaceChildren();syncView();draw();
    dialog.querySelector(".access-panel").scrollTop=0;
    $("approach-cancel").focus({preventScroll:true});
    function step(){
      if(batch!==approaches||!dialog.open)return;
      const until=performance.now()+14;
      let part;
      do{part=search.next();}while(!part.done&&performance.now()<until);
      const s=part.value;
      if(!part.done){
        message.textContent="Checking entry "+s.gate+" to bay "+(s.index+1)+" · "+s.tried+" paths tested";
        batch.timer=setTimeout(step,0);return;
      }
      if(s.error){message.textContent=s.error;return;}
      batch.results=s.results;
      message.textContent=countText(s.tried,"path")+" checked · "+countText(s.gates,"entrance")+
        (s.skipped?" · "+s.skipped+" marked "+(s.skipped===1?"bay":"bays")+" skipped":"")+
        ". Routes without warnings come first. Shorter paths on pavement rank higher.";
      for(const [n,path] of s.results.entries()){
        const label="Entry "+path.gate+" → Bay "+(path.index+1)+" · "+path.length.toFixed(1)+" m · "+
          (path.stats.flagged?"Check":"Clear");
        select.add(new Option(label,String(n)));
      }
      $("approach-options").hidden=false;previewApproach();select.focus({preventScroll:true});
    }
    batch.timer=setTimeout(step,0);
  }
  function useApproach(mark){
    const {choice:s,start,duplicate,i}=approaches;
    clearApproaches();view.value="plan";syncView();
    zoom=1;pan={x:0,y:0};waypoint=0;$("bay").value=i+","+s.index;
    replaceRoute(s.points);inspectBay();seek(Math.max(0,s.stats.first));refreshComparison();
    if(mark){
      if(duplicate>=0){refreshStarts(duplicate);$("starts").open=true;draw();$("starts").scrollIntoView({block:"nearest"});}
      else addStart(start);
    }
    setStatus("Entry "+s.gate+" to row "+(i+1)+", bay "+(s.index+1)+" · "+
      (s.stats.flagged?"First warning selected. ":"")+"Keep plan to save.");
  }
  $("find-bay").onclick=()=>findApproaches(false);
  $("find-row").onclick=()=>findApproaches(true);
  $("approach-list").onchange=previewApproach;
  $("approach-use").onclick=()=>useApproach(false);
  $("approach-mark").onclick=()=>useApproach(true);
  $("approach-cancel").onclick=cancelApproaches;
  $("bay-tools").ontoggle=()=>{if(dialog.open&&mode==="drive")draw();};
  $("bay-exit").onclick=()=>{
    const {i,j,info}=currentBay();
    const saved=existingExit(info.exit);
    if(saved>=0){
      refreshStarts(saved);$("starts").open=true;
      $("starts").scrollIntoView({block:"nearest"});draw();return;
    }
    addStart({...info.exit,name:"Exit row "+(i+1)+" · Bay "+(j+1)+" · "+model().name});
  };
  $("bay-walk").onclick=()=>{
    const {bay}=currentBay();
    $("lanes").checked=false;goal=plan.goal??null;routeNote="";
    choose("walk");setEntry(bay.aisle);
  };
  $("arrive").onclick=()=>{
    const [i,j]=$("bay").value.split(",").map(Number);
    const {error,points}=A.finishBay(plan.route,plan.parking[i],j,model(),env.plane);
    if(error)return setStatus(error);
    replaceRoute(points);selectPoint(points.length-1);
  };
  dialog.addEventListener("keydown",e=>{
    if(e.target.matches("input[type=number],#access-start-name,#access-query,#access-log-note"))return;
    if(mode!=="drive"||!(e.ctrlKey||e.metaKey)||!["z","y"].includes(e.key.toLowerCase()))return;
    e.preventDefault();
    if(approaches)return cancelApproaches();
    if(picking)return endPicking();
    $(e.key.toLowerCase()==="y"||e.shiftKey?"redo":"pop").click();
  });
  $("slider").oninput=()=>seek(+$("slider").value);
  $("play").onclick=()=>{
    if(animation){stop();return;}
    const slider=$("slider"),last=drive.frames.length-1;
    if(+slider.value===last)slider.value=0;
    let s=drive.frames[+slider.value].p.s,previous=performance.now();
    focus=null;
    $("play").textContent="Pause";
    function tick(now){
      let i=+slider.value;
      s+=Math.min(250,Math.max(0,now-previous))*Number($("speed").value)/1000;
      previous=now;
      while(i<last&&drive.frames[i+1].p.s<=s){
        i++;
        if($("pause").checked&&drive.alerts.includes(i))return seek(i);
      }
      progress=i===last?0:(s-drive.frames[i].p.s)/(drive.frames[i+1].p.s-drive.frames[i].p.s);
      slider.value=i;readout();draw();
      if(i<last)animation=requestAnimationFrame(tick);else stop();
    }
    animation=requestAnimationFrame(tick);
  };
  $("follow").onclick=()=>{
    const first=env.roads.find(r=>r.o===origin)??env.roads[0];
    const chain=r=>r.ends.length>2?r.ends.slice(0,2):
      r.paths[0].map(p=>r.o.drape?{...p,z:env.ground(p)}:p);
    const points=chain(first).slice(),seen=new Set([first]);
    for(let j=0;j<2;j++){
      while(points.length<100){
        const p=points.at(-1);
        const matches=env.roads.filter(r=>!seen.has(r)&&r.ends.length===2&&r.ends.some(q=>
          A.distance(p,q)<=.12&&Math.abs(p.z-q.z)<=.18));
        if(matches.length!==1)break;
        const r=matches[0],path=chain(r).slice();seen.add(r);
        if(A.distance(p,path[0])>.12)path.reverse();
        points.push(...path.slice(1));
      }
      points.reverse();
    }
    const inside=p=>A.inside(env.plane,p.x,p.y);
    const usable=points.slice(points.findIndex(inside),points.findLastIndex(inside)+1);
    if(usable.some(p=>!inside(p)))
      return setStatus("The road leaves and reenters the site. Choose Route by road for a shorter section.");
    if(usable.length<2)return setStatus("No complete segment inside the site. Plot two points manually.");
    waypoint=0;
    replaceRoute(usable.slice(0,100).map(({x,y})=>({x,y})));
    if(usable.length>100)setStatus("Trace limited to 100 points. Check the final waypoint.");
  };
  function populateTargets(){
    const list=$("target");targets=[];
    list.replaceChildren(new Option("Choose a destination or click the map",""));
    const add=(name,p,note="",radius,type)=>{
      targets.push({p,note,radius,type,label:name.replace(/[\x00-\x1f]/g," ").trim().slice(0,60)});
      list.add(new Option(name+" · "+coords(p),String(targets.length-1)));
    };
    if(plan.goal)add("Pinned destination",plan.goal);
    for(const d of walk.doors){
      const name=api.assets.get(d.o.asset)?.name??"Building";
      add(name+(d.entrance?" · opening":" · edge"),d.p,d.entrance?"Check this possible entrance in game.":"Reachable exterior edge only.",undefined,"door");
    }
    for(const {o,kind,ok,uncertain,radius} of walk.targets){
      add(poiSpawn.names[kind]+(ok?"":" · check"),o,uncertain?"Check this marker on another level.":"",radius,ok?"spawn":undefined);
    }
    plan.parking.forEach((row,i)=>A.lot(row).bays.forEach((b,j)=>{
      if(A.inside(env.plane,b.aisle.x,b.aisle.y))add("Row "+(i+1)+" · Bay "+(j+1)+" aisle",b.aisle,"",0,"bay");
    }));
  }
  function describeWalk({length,ascent,descent,maxGrade}){
    return length.toFixed(1)+" m walking route · "+ascent.toFixed(1)+" m up · "+descent.toFixed(1)+" m down · "+
      Math.round(maxGrade)+"% peak grade.";
  }
  function updateStops(){
    const stops=plan.walkStops??[],count=stops.length;
    stopIndex=Math.max(0,Math.min(count-1,stopIndex));
    const list=$("stops");
    list.hidden=$("stop-tools").hidden=!count;
    $("tour-count").textContent="Walking stops · "+count+" / 12";
    list.replaceChildren(...stops.map((p,i)=>{
      const span=tour.legs[i];
      return new Option((i+1)+" · "+(p.label||coords(p))+" · "+(span?span.at.toFixed(1)+" m":"No route"),String(i));
    }));
    list.value=String(stopIndex);
    $("earlier").disabled=!stopIndex;$("later").disabled=stopIndex>=count-1;
    $("visit-add").disabled=count>=12||walk.start<0;
    $("add-stop").disabled=count>=12||!goal||!!tour.blocked||!tour.legs.at(-1)?.stats.length;
    $("loop").disabled=!count||tour.blocked&&tour.legs.length<count||!A.inside(env.plane,entry.x,entry.y)||
      !!goal&&!!plan.goal&&A.distance(goal,entry)<.01&&A.distance(plan.goal,entry)<.01;
    $("walk-csv").disabled=walkingPath.length<2||!!tour.blocked;
    $("leg-tools").hidden=!count;
    $("next-stop").disabled=!tour.length;
    $("order").disabled=count<2||!!tour.blocked;
    $("undo-order").hidden=!lastOrder;
    $("batch").disabled=!count||!!tour.blocked||!tour.length;
  }
  function keepStops(stops,index=0,undo=null){
    lastOrder=undo;
    if(stops.length){
      plan.walkStops=stops;
      if(!plan.entry&&walk.start>=0){
        const p=walk.point(walk.start);
        entry=plan.entry={x:p.x,y:p.y};
      }
    }else delete plan.walkStops;
    stopIndex=index;focus=null;
    routeNote="";settingStart=false;
    change();populateTargets();walkSummary();summarize();draw();
  }
  $("add-stop").onclick=()=>{
    const stops=plan.walkStops??[];
    const {x,y}=walkingPath.at(-1),p={x,y};
    const option=$("target").value;
    if(option!==""&&targets[+option]?.type)p.label=targets[+option].label;
    if(plan.goal&&A.distance(goal,plan.goal)<.01)delete plan.goal;
    goal=plan.goal??null;
    $("tour").open=true;
    keepStops([...stops,p],stops.length);
  };
  $("visit-add").onclick=()=>{
    const stops=plan.walkStops??[];
    const nearby=A.visitNearby(walk,stops.at(-1)??entry,targets.filter(t=>t.type===$("visit").value),stops,goal);
    if(!nearby.length)return setStatus("No more reachable points in this group. Choose another group or add a stop on the map.");
    keepStops([...stops,...nearby],stops.length);
    setStatus("Added "+countText(nearby.length,"walking stop")+". Review the order and keep the plan.");
  };
  $("tour").ontoggle=()=>{if(dialog.open&&mode==="walk")draw();};
  $("stops").onchange=()=>{
    stopIndex=+$("stops").value;updateStops();
    if(stroll&&tour.legs[stopIndex])seekLeg(tour.legs[stopIndex]);
    else{
      const p=plan.walkStops[stopIndex];
      if(zoom>1)pan={x:-p.x,y:-p.y};
      draw();
    }
  };
  function shiftStop(direction){
    const stops=plan.walkStops.slice();
    const [p]=stops.splice(stopIndex,1);
    if(direction)stops.splice(stopIndex+direction,0,p);
    keepStops(stops,stopIndex+direction);
  }
  $("earlier").onclick=()=>shiftStop(-1);
  $("later").onclick=()=>shiftStop(1);
  $("remove-stop").onclick=()=>shiftStop(0);
  $("remove-stops").onclick=()=>keepStops([]);
  $("order").onclick=()=>{
    const stops=plan.walkStops;
    const result=A.shortenWalk(walk,stops,goal);
    if(!result)return setStatus("No shorter order found for these stops.");
    keepStops(result.order,result.order.indexOf(stops[stopIndex]),{stops,index:stopIndex});
    setStatus("Saved "+result.saved.toFixed(1)+" m. The start and destination stayed in place.");
  };
  $("undo-order").onclick=()=>keepStops(lastOrder.stops,lastOrder.index);
  $("batch").onclick=()=>{
    const count=plan.starts?.length??0,added=A.tourStarts(tour,plan.starts);
    if(!added.length)return setStatus("These positions and headings are already saved.");
    if(count+added.length>24)return setStatus("Room for "+(24-count)+" more test starts. Free "+
      (count+added.length-24)+" slots first or mark individual positions in 3D.");
    stop();(plan.starts??=[]).push(...added);change();refreshStarts(count);
    $("starts").open=true;summarize();draw();
    $("starts").scrollIntoView({block:"nearest"});
    setStatus("Saved "+countText(added.length,"walking test start")+". These positions stay fixed if you change the route.");
  };
  $("loop").onclick=()=>{
    goal=plan.goal={x:entry.x,y:entry.y};
    keepStops(plan.walkStops,stopIndex);
  };
  $("walk-csv").onclick=()=>download(new Blob([A.walkSamples(tour)],{type:"text/csv;charset=utf-8"}),"POI-walk.csv");
  function legReadout(){
    const d=+$("steps").value;
    const next=tour.legs.find(s=>s.at>=d-.01)??tour.legs.at(-1);
    if(!next)return;
    const remaining=next.at-d;
    $("leg-note").textContent=d.toFixed(1)+" / "+tour.length.toFixed(1)+" m · "+next.name+
      (next.p.label?" · "+next.p.label:"")+(remaining>.01?" in "+remaining.toFixed(1)+" m":" · arrived");
  }
  function seekLeg(leg){
    stop();startStroll();
    $("steps").value=leg.at;
    const i=tour.legs.indexOf(leg);
    if(i<(plan.walkStops?.length??0)){stopIndex=i;updateStops();}
    draw();
  }
  $("next-stop").onclick=()=>{
    const d=+$("steps").value;
    seekLeg(tour.legs.find(s=>s.at>d+.01)??tour.legs[0]);
  };
  function walkSummary(){
    stop();stroll=null;syncView();
    $("mark-walk").disabled=$("lanes").checked||walk.start<0||(plan.starts?.length??0)>=24;
    $("stroll-play").textContent="Walk in 3D";$("steps").value=0;
    $("reserve").parentElement.hidden=$("target").hidden=$("goals").hidden=$("tour").hidden=$("lanes").checked;
    $("reserved").hidden=!plan.reserveSpawns||$("lanes").checked;
    $("reserved").textContent=countText(walk.reservations.length,"possible parked vehicle")+" · "+
      model().name+" size at car spawns. All sites count here. The game may only fill some.";
    $("stroll").hidden=true;
    $("foot-test").disabled=!plan.entry||walk.start<0||$("lanes").checked||!!walk.blocked[walk.at(entry.x,entry.y)];
    $("foot-test").title=$("foot-test").disabled?"Set a walking start on clear ground.":"Launch F6 setup using this walking start.";
    if($("lanes").checked){
      $("walk-result").textContent=model().name+" · "+model().width+" m wide plus 10 cm each side. Tests width and slopes up to 30% from the site boundary. Check turns with Drive.";
      $("destination").disabled=$("start").disabled=$("reset").disabled=true;return;
    }
    $("destination").disabled=$("start").disabled=$("reset").disabled=false;
    tour=A.walkTour(walk,plan.walkStops,goal);
    walkingPath=tour.path;
    $("start").setAttribute("aria-pressed",String(settingStart));
    $("destination").setAttribute("aria-pressed",String(!settingStart));
    walkStats=A.walkingStats(walkingPath);
    $("stroll").hidden=walkingPath.length<2||settingStart;
    $("steps").max=walkStats.length;
    $("overhead").disabled=true;
    $("clear-goal").disabled=!goal&&!plan.goal;
    const pinned=goal&&plan.goal&&A.distance(goal,plan.goal)<.001;
    $("pin").disabled=!goal||!!pinned||!A.inside(env.plane,goal.x,goal.y);
    $("pin").textContent=pinned?"Pinned":"Pin destination";
    $("swap").disabled=!!tour.blocked||walkingPath.length<2||!A.inside(env.plane,entry.x,entry.y);
    updateStops();
    const detail=walkingPath.length?describeWalk(walkStats):"No route to that location.";
    const approach=goal&&walkingPath.length&&walk.blocked[walk.at(goal.x,goal.y)]?"Ends on nearby clear ground. ":"";
    const saved=plan.goal&&!pinned?"Pinned at "+coords(plan.goal)+". ":"";
    const message=tour.blocked?"Cannot reach "+tour.blocked.name+". "+(walkingPath.length>1?"Partial route · "+detail+" ":""):
      tour.legs.length?detail+" "+approach+routeNote+" ":"Click a destination. ";
    $("walk-result").textContent=saved+(settingStart?"Click a walking start. ":message)+
      Math.round(100*walk.reachable/(walk.open||1))+"% of open cells reachable · "+countText(walk.estimated,"building")+" using bounds.";
  }
  $("target").onchange=()=>{
    const item=targets[Number($("target").value)];
    if(!item||$("target").value==="")return;
    settingStart=false;focus=null;routeNote=item.note;
    goal=item.p;
    if(item.radius&&walk.blocked[walk.at(goal.x,goal.y)]){
      const i=walk.approach(goal,item.radius);
      if(i>=0){goal=walk.point(i);routeNote+=" Nearby clear ground.";}
    }
    walkSummary();draw();
  };
  $("pin").onclick=()=>{
    plan.goal={x:goal.x,y:goal.y};change();populateTargets();walkSummary();summarize();draw();
  };
  $("clear-goal").onclick=()=>{
    if(plan.goal){delete plan.goal;change();}
    goal=null;routeNote="";focus=null;populateTargets();walkSummary();summarize();draw();
  };
  $("swap").onclick=()=>{
    lastOrder=null;
    const end=walkingPath.at(-1);
    if(plan.walkStops){
      if(!goal)plan.walkStops.pop();
      plan.walkStops.reverse();
      if(!plan.walkStops.length)delete plan.walkStops;
    }
    goal=plan.goal={x:entry.x,y:entry.y};routeNote="";
    setEntry({x:end.x,y:end.y});
  };
  function startStroll(){
    if(stroll)return;
    stroll=poiAccessReplay.walkthrough(env,walkingPath,tour.legs,walk.reservations);
    $("overhead").disabled=false;
    resetLook();syncView();
  }
  $("stroll-play").onclick=()=>{
    if(animation){stop();return;}
    startStroll();let previous=performance.now(),d=+$("steps").value;
    if(d>=stroll.total-.01)d=0;
    let next=0;
    while(next<tour.legs.length&&tour.legs[next].at<=d+.01)next++;
    $("stroll-play").textContent="Pause";
    function advance(now){
      d+=Math.max(0,Math.min(200,now-previous))*.00155;previous=now;
      while(next<tour.legs.length&&d>=tour.legs[next].at){
        const reached=tour.legs[next++];
        if($("stop-pause").checked){seekLeg(reached);return;}
      }
      $("steps").value=d;draw();
      if(stroll&&d<stroll.total)animation=requestAnimationFrame(advance);else stop();
    }
    animation=requestAnimationFrame(advance);
  };
  $("steps").oninput=()=>{startStroll();stop();draw();};
  $("overhead").onclick=()=>{walkSummary();draw();};
  $("start").onclick=()=>{settingStart=true;walkSummary();};
  $("lanes").onchange=()=>choose("walk");
  $("destination").onclick=()=>{settingStart=false;walkSummary();};
  $("reserve").onchange=()=>{
    if($("reserve").checked)plan.reserveSpawns=true;
    else delete plan.reserveSpawns;
    setEntry(plan.entry);
  };
  function setEntry(p){
    plan.entry=p;entry=p??net.entries[0]?.p??{x:0,y:-env.plane.depth/2+.3};
    settingStart=false;walk=A.walk(env,entry,plan.reserveSpawns?plan.profile:null);
    lanes=A.corridors(walk,model());
    refreshStarts();
    populateTargets();walkSummary();change();summarize();draw();
  }
  $("reset").onclick=()=>setEntry(null);
  const markerFields=[$("marker")];
  for(let i=2;i<=12;i++){
    const label=node("label","Bay "+i);
    const select=$("marker").cloneNode(true);select.id="access-marker-"+i;
    label.append(select);$("marker-grid").append(label);markerFields.push(select);
  }
  function clearChoices(){
    for(const select of markerFields)select.value="";
  }
  function markerChoices(count){
    const choices=[];
    for(const [i,select] of markerFields.entries()){
      select.parentElement.hidden=i>=count;
      if(i<count)choices.push(select.value);
      else if(count>0)select.value="";
    }
    $("marker-count").textContent="Bay spawners · "+choices.filter(Boolean).length+" new";
    $("pair").disabled=count<2;
    $("fill-cars").disabled=!count;
    return choices;
  }
  $("unmark").onclick=()=>{clearChoices();parking();};
  $("fill-cars").onclick=()=>{
    for(const select of markerFields)if(!select.parentElement.hidden)select.value="car";
    parking();
  };
  $("pair").onclick=()=>{
    clearChoices();$("marker").value="car";
    markerFields[+$("count").value-1].value="trailer";parking();
  };
  function baySize(row={}){
    const roundUp=n=>Math.ceil(n*10-1e-6)/10;
    return {width:Math.max(row.width??0,roundUp(model().width+.5)),depth:Math.max(row.depth??0,roundUp(model().length+.3))};
  }
  $("size").onclick=()=>{
    const size=baySize();
    $("width").value=size.width.toFixed(1);
    $("depth").value=size.depth.toFixed(1);
    parking();
  };
  function editRow(row){
    editing=row;
    anchor=row?{x:row.x,y:row.y}:null;
    if(row)for(const key of ["count","angle","width","depth","yaw"])$(key).value=row[key];
    for(const id of ["level","pave","driveway"])$(id).checked=false;
    clearChoices();
    parking();
    dialog.querySelector(".access-panel").scrollTop=0;
  }
  $("cancel-row").onclick=()=>editRow(null);
  let spaces=[],space=0;
  const dimensions=()=>Object.fromEntries(["count","angle","width","depth","yaw"].map(k=>[k,+$(k).value]));
  const parkOptions=()=>({level:$("level").checked,pave:$("pave").checked,driveway:$("driveway").checked,
    markers:markerFields.slice(0,+$("count").value).map(s=>s.value)});
  function previewSpace(index){
    space=index;
    const row=spaces[index];
    $("spaces").hidden=false;
    $("next-space").hidden=spaces.length<2;
    if(!row){
      $("spaces").textContent="No matching space found. Try fewer bays or check marker spacing. You can still place the row manually.";
      return;
    }
    anchor={x:row.x,y:row.y};
    $("spaces").textContent=(index+1)+" / "+spaces.length+" · Center "+coords(row)+". Check the approach before adding.";
    $("yaw").value=Number(row.yaw.toFixed(5));
    if(zoom>1)pan={x:-row.x,y:-row.y};
    parking(true);
  }
  $("find-space").onclick=()=>{
    spaces=A.findParking(env,dimensions(),parkOptions(),plan.parking,walk,lanes,anchor,origin);
    previewSpace(0);
  };
  $("next-space").onclick=()=>previewSpace((space+1)%spaces.length);
  function parking(keepSuggestions){
    if(keepSuggestions!==true){
      spaces=[];$("next-space").hidden=$("spaces").hidden=true;
    }
    const enabled=anchor && (editing||plan.parking.length<60);
    for(const id of ["level","driveway"])$(id).disabled=!!editing||!poiSculpt.eligible(env.scene);
    $("pave").disabled=!!editing;
    $("size").textContent="Fit "+model().name;
    $("cancel-row").hidden=!anchor;
    $("cancel-row").textContent=editing?"Cancel edit":"Clear preview";
    const count=$("count").validity.valid?+$("count").value:0;
    const markers=markerChoices(count);
    $("place").textContent=editing?(markers.some(Boolean)?"Keep row & add markers":"Keep edited outline"):"Add parking row";
    $("save").disabled=!!anchor||!dirty;
    const valid=[...$("park-tools").querySelectorAll("input[type=number]")].every(el=>el.value!==""&&el.validity.valid);
    $("find-space").disabled=!valid||!!editing||!env.roads.length||plan.parking.length>=60;
    $("find-space").title=env.roads.length?"Search both sides of roads near the current point":"Place a road before searching for parking";
    park=null;
    if(enabled&&valid){
      const row={...anchor,...dimensions()};
      park={row,...A.parking(env,row,parkOptions())};
      if(row.width<model().width+.5-1e-6||row.depth<model().length+.3-1e-6)
        park.notes.push("Tight fit for "+model().name+". Try Fit "+model().name+".");
      if(park.bays.some(b=>!lanes.clear(b.p)))park.notes.push("Check access from the boundary for "+model().name+".");
      if(plan.parking.some(other=>other!==editing&&poiGenerator.overlaps(park.poly,A.lot(other).poly)))park.problems.push("Overlaps a reserved row.");
      if(park.markers.some(o=>!api.assets.has(o.asset)))park.problems.push("Spawner unavailable in this game library.");
      $("estimate").textContent=[...park.problems,...park.notes,
        editing?"Editing row "+(plan.parking.indexOf(editing)+1)+". Existing placements stay put. Changing tabs cancels this preview.":
        park.problems.length?"":park.cut.toFixed(1)+" m³ cut · "+park.fill.toFixed(1)+" m³ fill · "+countText(park.roads.length,"road piece"),
        park.markers.length?" · "+countText(park.markers.length,"new marker"):""].filter(Boolean).join(" ");
    }else $("estimate").textContent=!valid?"Check bay dimensions.":anchor?"Limit of 60 rows reached.":"Click the plan to preview a row.";
    $("place").disabled=!park||park.problems.length>0;
    $("face").disabled=!anchor||!env.roads.length;
    const rows=$("rows");rows.replaceChildren();
    if(plan.parking.length)rows.append(node("small","Edit or remove an outline. Road panels, terrain, markers and drive points stay in place."));
    plan.parking.forEach((row,i)=>{
      const line=node("div","");line.className="access-row";
      const edit=node("button","Edit row "+(i+1)+" · "+row.count+(row.count===1?" bay":" bays"));
      edit.title=coords(row);
      edit.onclick=()=>editRow(row);
      const check=node("button","Check bays");
      check.setAttribute("aria-label","Check bays in row "+(i+1));
      check.onclick=()=>reviewBay(i,0);
      const remove=node("button","Remove");
      remove.setAttribute("aria-label","Remove outline "+(i+1));
      remove.onclick=()=>{
        plan.parking.splice(i,1);comparison=null;
        change();resetDrive();parking();summarize();
      };
      check.disabled=edit.disabled=remove.disabled=!!editing;
      line.append(edit,check,remove);rows.append(line);
    });
    draw();
  }
  $("park-tools").oninput=parking;
  $("turn").onclick=()=>{$("yaw").value=(+$("yaw").value+90)%360;parking();};
  $("face").onclick=()=>{
    $("yaw").value=Math.round((A.angle(anchor,env.closest(anchor))*180/Math.PI+90)*10)/10;
    parking();
  };
  $("place").onclick=()=>{
    parking();if($("place").disabled)return;
    if(editing){
      plan.parking[plan.parking.indexOf(editing)]=park.row;
      dialog.close();api.save(plan,park.markers.length?{...park,editing:true}:undefined);return;
    }
    plan.parking.push(park.row);dialog.close();api.save(plan,park);
  };
  function transform(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const k=Math.max(.1,Math.min((w-32)/env.plane.width,(h-32)/env.plane.depth))*zoom;
    return {w,h,k,x:w/2+k*pan.x,y:h/2+k*pan.y};
  }
  function where(e){
    const {x,y,k}=transform(),r=canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left-x)/k,y:(e.clientY-r.top-y)/k};
  }
  function click(p,insert=false){
    if(approaches)return;
    if(mode==="report"&&pickFinding(p))return;
    if(!A.inside(env.plane,p.x,p.y))return;
    const pt={x:Math.round(p.x*1000)/1000,y:Math.round(p.y*1000)/1000};
    if(!A.inside(env.plane,pt.x,pt.y))return;
    focus=null;
    if(mode==="drive"){
      if(picking)return pickRoad(pt);
      if(insert)return insertNear(pt);
      if(plan.route.length>=100)return setStatus("Maximum 100 points. Remove a point first.");
      if(plan.route.length&&A.distance(pt,plan.route.at(-1))<.1)return;
      waypoint=plan.route.length;
      replaceRoute([...plan.route,pt]);
    }else if(mode==="walk"){
      if($("lanes").checked)return;
      if(settingStart)setEntry(pt);
      else{goal=pt;routeNote="";$("target").value="";walkSummary();draw();}
    }else if(mode==="park"){anchor=pt;parking();}
    else{
      const road=env.closest(pt);
      if(road&&road.d<=road.o.width/2){
        origin=road.o;choose("drive");$("follow").click();
      }
    }
  }
  function nearbyPoint(p){
    if(mode!=="drive"||picking||approaches)return -1;
    let best=10/transform().k,idx=-1;
    plan.route.forEach((q,i)=>{const d=A.distance(p,q);if(d<best){best=d;idx=i;}});
    return idx;
  }
  canvas.oncontextmenu=e=>{
    e.preventDefault();
    if(approaches)return cancelApproaches();
    if(drag?.start){drag=null;canvas.style.cursor="";draw();return;}
    if(picking)return endPicking();
    const idx=nearbyPoint(where(e));
    if(idx>=0)replaceRoute(plan.route.filter((p,i)=>i!==idx));
  };
  const startTip=(s,k)=>A.offset(s,s.yaw*Math.PI/180,38/k);
  function startHandle(p){
    if(mode!=="report"||!$("starts").open)return;
    const s=plan.starts?.[startNumber()];
    if(!s)return;
    const {k}=transform();
    if(A.distance(s,p)*k<13)return {s,grab:p};
    if(A.distance(startTip(s,k),p)*k<11)return {s,aim:true};
  }
  function draggedStart({s,aim,grab},p){
    if(aim){
      if(A.distance(s,p)*transform().k<8)return;
      return {yaw:Number((A.angle(s,p)*180/Math.PI).toFixed(2))};
    }
    const x=Number((s.x+p.x-grab.x).toFixed(3)),y=Number((s.y+p.y-grab.y).toFixed(3));
    if(A.inside(env.plane,x,y))return {x,y};
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    const p=where(e);
    drag={x:e.clientX,y:e.clientY,pan:{...pan},idx:nearbyPoint(p),insert:e.shiftKey,start:startHandle(p)};
    if(drag.idx>=0)stop();
  };
  canvas.onpointermove=e=>{
    if(picking&&!drag){picking.hover=A.snapRoad(env,where(e),net);draw();return;}
    if(!drag){canvas.style.cursor=startHandle(where(e))?"grab":"";return;}
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<4)return;
    drag.moved=true;
    if(drag.start){
      if(suggestions||variants)clearSuggestions();
      drag.edits=draggedStart(drag.start,where(e));canvas.style.cursor=drag.edits?"grabbing":"not-allowed";
      draw();return;
    }
    if(drag.idx>=0){drag.point=where(e);draw();return;}
    const {k}=transform();
    pan={x:drag.pan.x+dx/k,y:drag.pan.y+dy/k};draw();
  };
  canvas.onpointerup=e=>{
    const current=drag;drag=null;canvas.style.cursor="";if(!current)return;
    const p=where(e);
    if(current.start&&current.moved){
      const edits=draggedStart(current.start,p);
      if(!edits||current.start.s!==plan.starts?.[startNumber()])return draw();
      focus=null;return applyStart(edits);
    }
    if(current.idx<0){if(!current.moved)click(p,current.insert);return;}
    if(!current.moved)return selectPoint(current.idx);
    putPoint(current.idx,p);
  };
  canvas.onpointercancel=()=>{drag=null;canvas.style.cursor="";draw();};
  canvas.onwheel=e=>{
    e.preventDefault();if(drag?.start)return;
    const p=where(e);
    zoom=Math.max(.5,Math.min(12,zoom*Math.exp(-e.deltaY*.001)));
    const q=where(e);pan.x+=q.x-p.x;pan.y+=q.y-p.y;draw();
  };
  $("fit").onclick=()=>{
    if(screen.hidden){zoom=1;pan={x:0,y:0};}else resetLook();
    draw();
  };
  function draw(){
    if(!dialog.open||!env)return;
    if(mode==="walk"&&!$("stroll").hidden)legReadout();
    if(!approaches)drawElevation();
    if(!screen.hidden)return drawReplay();
    const {w,h,k,x,y}=transform(),dpr=window.devicePixelRatio||1;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    render(ctx,w,h,k,x,y);
  }
  function render(ctx,w,h,k,x,y,baseOnly=false){
    ctx.lineJoin="round";ctx.lineCap="round";
    const X=u=>x+k*u,Y=v=>y+k*v,plane=env.plane;
    function poly(points,color,fill,width=1,close=true){
      if(!points?.length)return;
      ctx.beginPath();
      for(const p of points)ctx.lineTo(X(p.x??p[0]),Y(p.y??p[1]));
      if(close)ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(color){ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();}
    }
    const line=(points,color,width=1)=>poly(points,color,null,width,false);
    function dot(p,r,fill,stroke,text){
      ctx.beginPath();ctx.arc(X(p.x),Y(p.y),r,0,Math.PI*2);
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.6;ctx.stroke();}
      if(text){ctx.font="bold 11px Segoe UI";ctx.fillStyle="#102237";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(text,X(p.x),Y(p.y));}
    }
    const border=A.box({x:0,y:0},0,plane.width,plane.depth);
    poly(border,null,"#152e43");
    const step=k>65?1:k<6?10:5;
    for(let i=0;i<2;i++){
      const a=(i?plane.depth:plane.width)/2,b=(i?plane.width:plane.depth)/2;
      for(let n=Math.ceil(-a/step);n<=a/step;n++){
        const t=n*step;
        line(i?[[-b,t],[b,t]]:[[t,-b],[t,b]],n?"#223d51":"#345164");
      }
    }
    if(mode==="walk"){
      const cw=k*walk.dx,ch=k*walk.dy,vehicle=$("lanes").checked,blocks=vehicle?walk.roadBlocks:walk.blocked;
      for(let i=0;i<walk.prev.length;i++){
        const a=X(-plane.width/2)+(i%walk.w)*cw,b=Y(-plane.depth/2)+Math.floor(i/walk.w)*ch;
        if(a>w||b>h||a+cw<0||b+ch<0)continue;
        ctx.fillStyle=blocks[i]?"#873e41":vehicle?(lanes.reachable[i]?"#217e75":"#485664"):
          walk.prev[i]<0?"#485664":walk.steep[i]?"#98672f":"#176358";
        ctx.fillRect(a,b,cw+.5,ch+.5);
      }
    }
    for(const [i,r] of env.roads.entries()){
      const connected=picking?.connected?.has(i);
      for(const polyline of r.surface)poly(polyline,connected?"#93e9c6":"#8faabd",mode==="walk"?null:connected?"#24705f":"#415975");
      ctx.setLineDash([6,5]);
      for(const path of r.paths)line(path,"#afc4da");
      ctx.setLineDash([]);
    }
    for(const b of env.obstacles)poly(b.poly,b.building?"#e9d3b3":"#7393ac",mode==="walk"?null:b.building?"#776957":"#435366");
    poly(border,"#ffca7a",null,1.5);
    let selectedBay;
    for(const [i,row] of plan.parking.entries())for(const [j,bay] of A.lot(row).bays.entries()){
      if(row===editing)continue;
      const target=mode==="drive"&&(approaches?approaches.i===i&&approaches.choice?.index===j:$("bay").value===i+","+j);
      poly(bay.poly,target?"#ffe3a1":"#89edc8",target?"#ffce7335":"#66e6b626",target?2.3:1.6);
      if((mode==="drive"||mode==="park")&&k*row.width>=22)dot(bay.p,8,target?"#ffe3a1":"#90dccd","#123449",String(j+1));
      if(target&&$("bay-tools").open&&!picking)selectedBay=bay;
    }
    for(const e of net.entries)dot(e.p,4,"#7ad6ff");
    if(mode==="walk"&&!$("lanes").checked){
      for(const r of walk.reservations)poly(r.poly,"#ffcc82","#824431",1.4);
      for(const d of walk.doors)dot(d.p,5,d.entrance?"#60bfff":"#133048","#79cff8");
      line(walkingPath,"#f9e4a0",3);
      dot(entry,8,"#8ef3d9","#142431","S");
      if(goal&&A.distance(goal,entry)>.01)dot(goal,6,tour.blocked?"#f9897a":"#ffda82","#172a43");
    }
    if(mode==="drive"||mode==="report")for(const r of drive.reservations)
      poly(r.poly,"#ffcc82","#824431",1.4);
    for(const {o,kind} of env.markers){
      const [icon,color]=poiSpawn.icons[kind];
      if(mode==="park"&&["car","trailer"].includes(kind))dot(o,4.5*k,null,"#ffc67e94");
      dot(o,7,color,"#132433",icon);
    }
    if(baseOnly)return;
    if(approaches){
      const {sim,choice,i}=approaches;
      if(sim){
        const frames=sim.frames,first=frames[0],last=frames.at(-1);
        const bay=A.lot(plan.parking[i]).bays[choice.index];
        const gate=net.entries[choice.gate-1].p;
        for(const f of frames){
          poly(f.car,null,f.issues.length?"#ff654233":"#75f4d216");
          if(f.tow)poly(f.tow,null,f.issues.length?"#ff654233":"#ffc36a13");
        }
        ctx.setLineDash([5,5]);line([gate,first.p],"#81cdf7",2.5);ctx.setLineDash([]);
        dot(gate,9,"#8bd6ff","#142431",String(choice.gate));
        line(frames.map(f=>f.p),"#e9fff9",2.5);
        if(first.tow)line(frames.map(f=>f.axle),"#ffc97a",2);
        const current=frames[+$("approach-slider").value];
        for(const f of new Set([first,last,current])){
          poly(f.car,"#b7ffea","#25967899",2);
          if(f.tow){line([f.axle,f.hitch],"#ffc97a",2);poly(f.tow,"#ffc97a","#e3914f70",2);}
        }
        for(const f of frames)if(f.issues.length)dot(f.p,3,"#ff8065");
        dot(first.p,10,"#9df4d6","#142431","A");dot(bay.p,10,"#ffdf88","#142431","B");
        if(current!==first&&current!==last)dot(current.p,6,"#ffffff","#142431");
        dot(current.p,14,null,current.issues.length?"#ff8569":"#ffffff");
      }
      return;
    }
    if(mode==="walk"&&!$("lanes").checked){
      for(const [i,p] of (plan.walkStops??[]).entries()){
        if(i===stopIndex&&$("tour").open)dot(p,12,null,"#ffffff");
        dot(p,8,i<tour.legs.length?"#ffda82":"#f9897a","#172a43",String(i+1));
      }
    }
    if(picking){
      if(picking.hover)dot(picking.hover,6,"#e7f7ff","#152c43");
      if(picking.start)dot(picking.start,9,"#ffdb7b","#142431","A");
    }else if(mode==="drive"){
      for(const f of drive.frames){
        poly(f.car,null,f.issues.length?"#ff70491f":"#6be7c10c");
        if(f.tow)poly(f.tow,null,f.issues.length?"#ff70491f":"#ffca6e0c");
      }
      line(drive.frames.map(f=>f.p),"#f7fbff",1.7);
      line(drive.frames.filter(f=>f.axle).map(f=>f.axle),"#f6bf69",1.5);
      if(selectedBay){
        line([selectedBay.p,selectedBay.aisle],"#ffe3a1",2);
        dot(selectedBay.aisle,8,"#ffe3a1","#123449","W");
      }
      for(const [i,p] of plan.route.entries())dot(p,i?3:6,"#f8f3eb","#142431");
      if($("waypoints").open&&plan.route[waypoint])dot(plan.route[waypoint],10,null,"#ffe086");
      if(drag?.point){
        const points=plan.route.map((p,i)=>i===drag.idx?drag.point:p);
        line(points,"#ffdf89",2);dot(drag.point,6,"#ffdf89");
      }
      const f=drive.frames[+$("slider").value];
      if(f){
        const wheels=(center,t,track)=>{
          for(const side of [-1,1]){
            const hub=A.offset(center,t,0,side*track/2);
            poly(A.box(hub,t,.69,.29),"#acb6bb","#111c25");
          }
        };
        if(f.tow){
          line([f.hitch,f.axle],"#ffd58d",3);poly(f.tow,"#ffe4a3","#ba883e",2);
          poly(A.box(f.axle,f.towHeading,2.65,1.85),"#ffe4a3","#735736",1);
          wheels(f.axle,f.towHeading,2.23);
        }
        poly(f.car,"#ebfff7",f.issues.length?"#dc7055":"#38b998",2);
        const nose=f.nose,t=f.p.heading;
        wheels(f.p,t,model().track);wheels(nose,t,model().track);
        const glass=A.offset(nose,t,-.48);
        poly(A.box(glass,t,.62,model().width*.7),"#16293a","#204763");
        poly([A.offset(nose,t,.49),A.offset(nose,t,.1,.39),A.offset(nose,t,.1,-.39)],null,"#fff8dd");
      }
    }
    if(mode==="park"&&park){
      const col=park.problems.length?"#ff937d":"#ffce75";
      for(const r of park.roads)poly(A.box(r,r.yaw*Math.PI/180,r.length,r.width),col,"#ffcc7028");
      for(const [i,b] of park.bays.entries()){
        poly(b.poly,col,"#ffc66e40",2);
        const kind=markerFields[i].value;
        if(kind){
          const [icon,color]=poiSpawn.icons[kind];
          dot(b.p,9,color,"#132433",icon);
          dot(b.p,4.5*k,null,"#ffc67e94");
        }else if(k*park.row.width>=19&&!A.bayMarkers(env,park.row,b).length)
          dot(b.p,8,col,"#132433",String(i+1));
      }
      const p=park.access,t=A.angle(park.row,p),q=A.offset(p,t,1.6);
      line([p,q],col,2);poly([q,A.offset(q,t,-.7,.45),A.offset(q,t,-.7,-.45)],null,col);
    }
    if(mode==="report")for(const {item} of findings)if(item.p)dot(item.p,5,"#ffb35d","#172b43");
    const pins=[...(plan.starts??[]).entries()];
    if($("starts").open&&pins[startNumber()])pins.push(...pins.splice(startNumber(),1));
    if(!picking&&(mode==="report"||mode!=="park"&&$("starts").open))for(const [i,s] of pins){
      const selected=$("starts").open&&i===startNumber();
      const active=selected&&mode==="report"&&ctx.canvas===canvas;
      const preview=active&&variants?.selected;
      const p=active&&drag?.start?.s===s?{...s,...drag.edits}:preview?preview.pose:s;
      const t=p.yaw*Math.PI/180,tip=active?startTip(p,k):A.offset(p,t,24/k);
      let color=selected?"#ffdf88":"#d4b8ff";
      if(active){
        const {frame,flags}=A.inspectStart(env,walk,p,plan.parkedProfile);
        if(preview)color=preview.flags.length?"#ff9479":"#79ffd8";
        else if(flags.length)color="#ff9479";
        if(frame){
          poly(frame.car,color,"#ffdf8826",2);
          if(frame.tow){
            line([frame.hitch,frame.axle],color,2);poly(frame.tow,color,"#ffdf8826",2);
          }
        }
        if(drag?.start?.s===s){
          const msg=drag.edits?[coords(p),Math.round(p.yaw)+"°",flags[0]].filter(Boolean).join(" · "):
            "Release to cancel · Keep the start on the site and the tip away from its center.";
          ctx.fillStyle="#11283ced";ctx.fillRect(8,8,w-16,30);
          ctx.font="bold 13px Segoe UI";ctx.fillStyle=color;ctx.textAlign="left";ctx.textBaseline="middle";
          ctx.fillText(msg,17,23,w-34);
        }
        dot(tip,8,"#142431",color);
      }
      line([p,tip],color,2.5);
      poly([tip,A.offset(tip,t,-7/k,4/k),A.offset(tip,t,-7/k,-4/k)],null,color);
      dot(p,selected?12:10,color,"#142431",String(i+1));
    }
    if(suggestions?.candidate&&ctx.canvas===canvas){
      const {s,candidate:q}=suggestions,{frame}=q,color="#79ffd8",t=s.yaw*Math.PI/180;
      ctx.setLineDash([5,4]);line([s,q],color,2);
      if(frame){
        poly(frame.car,color,"#79ffd833",2);
        if(frame.tow){line([frame.hitch,frame.axle],color,2);poly(frame.tow,color,"#79ffd833",2);}
      }
      ctx.setLineDash([]);
      const tip=A.offset(q,t,2);
      line([q,tip],color,3);
      poly([tip,A.offset(tip,t,-9/k,5/k),A.offset(tip,t,-9/k,-5/k)],null,color);
      dot(q,7,color,"#142431");
    }
    if(focus?.p&&!drag?.start)dot(focus.p,13,null,"#ff876c");
    ctx.fillStyle="#daebf7";ctx.font="12px Segoe UI";ctx.textAlign="left";ctx.textBaseline="bottom";
    const scale=[20,10,5,2,1,.5,.1].find(m=>k*m<115)??.1;
    ctx.fillRect(14,h-11,k*scale,2);ctx.fillText(scale+" m",14,h-15);
  }
  $("png").onclick=()=>{
    stop();
    if(!screen.hidden){
      drawReplay();
      const filename=pose?"POI-test-start.png":mode==="walk"?"POI-walking-view.png":"POI-vehicle-view.png";
      if(!screen.hidden)screen.toBlob(blob=>{
        if(blob)download(blob,filename);
        else setStatus("Could not save this 3D view.");
      },"image/png");
      return;
    }
    const sheet=document.createElement("canvas");
    sheet.width=2400;sheet.height=1800;
    const g=sheet.getContext("2d"),{plane,name}=env.scene;
    g.scale(2,2);
    const ink="#f0f4f7",muted="#b6cddd",gold="#ffce80",mint="#88ebce";
    function fill(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h);}
    function text(s,x,y,size,color=ink,bold=false,max=306){
      g.fillStyle=color;g.font=(bold?"600 ":"")+size+"px Segoe UI";
      g.textBaseline="alphabetic";g.textAlign="left";
      g.fillText(s,x,y,max);
    }
    const title={drive:"Vehicle path",report:"Playability report",walk:$("lanes").checked?"Vehicle clearance":"Walking access",park:"Parking layout"}[mode];
    fill(0,0,1200,900,"#0e2031");fill(0,0,1200,5,gold);
    text("BARON’S  POI  CREATOR     /     UNDER  THE  SAND",32,38,13,gold,true,640);
    text(name,30,79,32,ink,true,785);
    text(title,850,47,24,ink,true);
    text(plane.width+" × "+plane.depth+" m    /    +X right    /    +Y down",850,77,15,muted);
    fill(32,99,1136,1,"#35546a");
    g.save();g.translate(32,119);g.beginPath();g.rect(0,0,780,702);g.clip();
    const k=Math.min(728/plane.width,634/plane.depth);
    render(g,780,702,k,390,344);g.restore();
    fill(829,119,1,702,"#35546a");
    text("LAYOUT  CHECKS",850,144,14,gold,true);
    for(const [i,group] of groups.entries()){
      const y=181+i*(groups.length>7?32:37);
      text(group.name,850,y,16,ink,false,194);
      text(group.score==null?"No samples":scoreText(group),1050,y,14,group.items.length?gold:mint,true,115);
      fill(850,y+11,318,1,"#29465b");
    }
    const frame=drive.frames[+$("slider").value];
    text("TEST  SETUP",850,464,14,gold,true);
    text(model().name+(plan.trailer?" + trailer":""),850,501,23,ink,true);
    text(drive.length.toFixed(1)+" m drive   /   "+countText(plan.parking.reduce((s,r)=>s+r.count,0),"saved bay"),850,532,16,muted);
    text("Walk from "+coords(entry),850,558,16,muted);
    const details=mode==="drive"&&frame?[
      "Rear axle   "+coords(frame.p),"At "+frame.p.s.toFixed(1)+" m   /   "+frame.vehicle.grade.toFixed(1)+"% grade",
      Math.round(frame.vehicle.clearance*100)+" cm ground clearance",frame.issues[0]??"Clear at this sample"
    ]:mode==="walk"?[Math.round(100*walk.reachable/(walk.open||1))+"% of open cells reachable on foot",
      !$("lanes").checked&&goal?"Destination   "+coords(goal):"",
      !$("lanes").checked&&walkingPath.length?walkStats.length.toFixed(1)+" m   /   "+Math.round(walkStats.maxGrade)+"% peak grade":"",
      $("lanes").checked?"":tour.blocked?"Blocked · "+tour.blocked.name:plan.walkStops?.length?countText(plan.walkStops.length,"walking stop"):""]:mode==="park"&&park?[
      "Preview   "+countText(park.row.count,"bay")+" at "+park.row.angle+"°",park.row.width+" × "+park.row.depth+" m per bay",
      "Center   "+coords(park.row),park.problems[0]??"Preview excluded from scores"
    ]:[selectedGroup===null?"All checks":groups[selectedGroup].name,countText(groups.reduce((s,r)=>s+r.items.length,0),"finding")+" across the full site"];
    for(const [i,s] of details.entries())text(s,850,602+i*25,15,i===3?gold:ink);
    text("MAP  KEY",850,719,14,gold,true);
    const key=$("key").textContent;
    const legend=mode==="report"?["Gold dots · findings in view","Blue dots · boundary road ends"]:
      key.split(/\s*\/\s*/);
    for(const [i,s] of legend.entries())text(s,850,742+i*20,14,muted);
    fill(32,837,1136,1,"#35546a");
    text("Planning estimates   /   Verify actual clearance, access and spawning in game.",32,872,16,muted,false,1080);
    sheet.toBlob(blob=>{
      if(blob)download(blob,"POI-"+mode+"-map.png");
      else setStatus("Could not save the site map.");
    },"image/png");
  };
  const resize=new ResizeObserver(draw);
  resize.observe(canvas);resize.observe(screen);
  return {reviewStart(index,setup){
    open("report");
    if(!dialog.open)return;
    refreshStarts(index);$("starts").open=true;
    if(setup)compareStart(setup);
    else{$("locate").click();$("find-start").focus();}
  }};
}
