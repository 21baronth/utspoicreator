// Presentation and commands. Preview choices are local to the dialog, never saved to a POI.
function setupSpawnInspector({scene,commit,jump,draw,canOpen,status}) {
  const {keys,kind,names,icons,tips,inspect,roll,conditions,rings,source,title,guaranteed,fmt}=poiSpawn;
  const $=id=>document.getElementById(id);
  const dialog=$("spawn-dialog"),open=$("spawn-report"),mode=$("spawn-mode"),loop=$("spawn-loop");
  const more=$("spawn-more"),search=$("spawn-search"),warnings=$("spawn-warnings");
  const list=$("spawn-rows"),select=$("spawn-select"),types=$("spawn-types");
  const make=(tag,text,cls)=>{
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  const button=(text,fn,cls)=>{
    const b=make("button",text,cls);b.type="button";b.onclick=fn;return b;
  };
  function badge(k){
    const b=make("span",icons[k][0],"spawn-badge");
    b.style.backgroundColor=icons[k][1];b.setAttribute("aria-hidden","true");return b;
  }
  const template=()=>poiStock.get(scene().stockTile??"/Game/_MAPS/_PLACES/PLACE_08");
  const table=()=>template()?.loot??{};
  function scan(){
    const s=scene(),tile=poiSculpt.tile(s),holes=new Set(poiTerrain.holes(s));
    const {width,depth}=s.plane;
    return inspect(s,table(),o=>{
      if(Math.abs(o.x)>width/2||Math.abs(o.y)>depth/2)return null;
      const col=Math.min(width-1,Math.floor(o.x+width/2)),row=Math.min(depth-1,Math.floor(o.y+depth/2));
      if(holes.has(row*width+col))return null;
      return tile?poiStock.height(tile,o.x,o.y):0;
    });
  }
  let report,filter="",page=60;
  const editable=r=>!r.o.hidden&&!r.o.locked;
  const tag=r=>names[r.k]+" #"+r.n;
  const flags=o=>[o.hidden?"Hidden":"",o.locked?"Locked":""].filter(Boolean).join(" · ");
  function update(result){
    const {rows,attention}=result;
    open.textContent="Spawn report · "+rows.length+(attention?"  /  "+attention+" to review":"");
    open.classList.toggle("has-warnings",!!attention);
  }
  function visit(rows){
    dialog.close();
    jump(rows.map(r=>r.o));
  }
  function render(){
    const {counts,rows,attention,always,ordinary}=report;
    const preview=mode.value==="preview",natural=mode.value==="new";
    const world=Math.max(0,Math.floor(loop.valueAsNumber||0));
    loop.disabled=preview;more.disabled=natural;
    const locked=!preview&&world<3&&counts.trailer>0;
    const loot=natural?always+" guaranteed · "+ordinary+" ordinary":roll(report,more.checked)+" of "+(always+ordinary)+" loot rolls · "+always+" guaranteed";
    const info=preview?"F6 Survival bypasses loop limits.":locked?"Trailer locked until loop 3.":
      counts.trailer?"One trailer per world.":"";
    const summary=$("spawn-summary");
    summary.replaceChildren(make("strong",loot),make("span",info));
    if(counts.car)summary.append(make("small","Car pool before discovery checks · "+poiSpawn.pool(mode.value,world).join(", ")));
    $("spawn-foot").textContent=natural?
      "New worlds roll ordinary loot, vending machines and secrets by chance. Spacing flags use the save editor’s rules as guidance.":
      "Estimate before matching saved items. Spacing uses 3D distances between markers. Existing objects, other POIs, buildings and terrain can change the result.";
    for(const b of types.children)b.setAttribute("aria-pressed",String(b.dataset.kind===filter));
    warnings.textContent="Needs review · "+attention;
    const query=search.value.trim().toLowerCase();
    const matches=rows.filter(r=>(!filter||r.k===filter) &&
      (warnings.getAttribute("aria-pressed")!=="true"||r.issues.length) &&
      [tag(r),r.item,flags(r.o),r.always?"always":"",...r.issues].join(" ").toLowerCase().includes(query));
    const shown=matches.filter(editable);
    select.disabled=!shown.length;
    select.textContent="Select editable · "+shown.length;
    select.onclick=()=>visit(shown);
    list.replaceChildren();
    for(const r of matches.slice(0,page)){
      const {o,k}=r,detail=k==="loot"?(r.always?"Always Spawn":"Ordinary roll"):conditions(k,mode.value,world);
      const row=button("",()=>visit([r]),"spawn-row");
      const main=make("span"),note=make("span");
      main.append(make("strong",tag(r)+(r.item?" · "+r.item:"")),make("small",
        [o.x,o.y,o.z].map(n=>n.toFixed(2)).join(" / ")+" m"+(flags(o)?" · "+flags(o):"")));
      note.append(make("span",detail));
      if(r.issues.length)note.append(make("small",r.issues.join(" · "),"spawn-warn"));
      row.append(badge(k),main,note,make("span","›"));
      row.title="Inspect "+tag(r)+" on the map";list.append(row);
    }
    if(page<matches.length)list.append(button("Show more · "+(matches.length-page)+" left",()=>{
      const top=list.scrollTop;page+=60;render();list.scrollTop=top;
    }));
    if(!matches.length)list.append(make("p",rows.length?"No markers match these filters.":"Choose Spawn points in the library and place a supported spawner to get started."));
  }
  function refresh(){list.scrollTop=0;page=60;render();}
  function show(){
    if(!canOpen())return status("Finish the current tool before opening the spawn report.");
    report=scan();update(report);filter="";search.value="";
    warnings.setAttribute("aria-pressed","false");
    const s=scene(),n=report.rows.length;
    const all=s.stockTile&&!poiProject.isStockPoi(s.stockTile)?"World tile · project only":
      s.plane.width!==45||s.plane.depth!==60?"Whole layout · export area may differ":"Whole POI";
    $("spawn-scope").textContent=s.name+"  /  "+all+"  /  "+n+" supported markers including hidden and locked";
    types.replaceChildren();
    for(const k of ["",...keys]){
      const b=button("",()=>{filter=k;refresh();});
      b.dataset.kind=k;
      if(k)b.append(badge(k));
      b.append(k?names[k]:"All",make("strong",k?report.counts[k]:n));types.append(b);
    }
    refresh();dialog.showModal();
  }
  open.onclick=show;
  $("spawn-close").onclick=()=>dialog.close();
  dialog.onclose=()=>{
    if(dialog.open)return;
    report=null;list.replaceChildren();select.onclick=null;
  };
  mode.onchange=more.onchange=render;
  loop.oninput=render;
  loop.onchange=()=>{loop.value=Math.max(0,Math.floor(loop.valueAsNumber||0));render();};
  search.oninput=refresh;
  warnings.onclick=()=>{warnings.setAttribute("aria-pressed",String(warnings.getAttribute("aria-pressed")!=="true"));refresh();};

  function lootControls(host,items){
    const catalog=table(),options=new Map(),mixed=items.length>1;
    const label=make("label","Loot · "+(template()?.name??"No template"));
    const picker=make("select");picker.id="spawn-item";
    const current=items[0].lootRef;
    for(const [ref,item] of Object.entries(catalog)){
      const name=title(item)+(item.always?" · always":"");
      if(!options.has(name)||Number(ref)===current)options.set(name,ref);
    }
    picker.add(new Option(items.some(o=>o.stockRef)?"Template defaults":"Automatic mix",""));
    for(const [name,ref] of [...options].sort(([a],[b])=>a.localeCompare(b)))picker.add(new Option(name,ref));
    if(items.some(o=>o.lootRef!==current)||current!=null&&!catalog[current]){
      const placeholder=new Option(mixed?"Different items":"Missing item #"+current,"-");
      placeholder.disabled=true;picker.add(placeholder);picker.value="-";
    }else picker.value=current==null?"":String(current);
    picker.onchange=()=>commit("Change loot",()=>{
      for(const o of items){
        if(picker.value)o.lootRef=Number(picker.value);else delete o.lootRef;
        delete o.alwaysSpawn;
      }
    });
    label.append(picker);host.append(label);
    const toggle=make("label",null,"spawn-check"),check=make("input");
    check.type="checkbox";check.id="spawn-always";
    check.checked=items.every(o=>guaranteed(o,catalog));
    check.indeterminate=!check.checked&&items.some(o=>guaranteed(o,catalog));
    check.onchange=()=>commit("Set Always Spawn",()=>items.forEach(o=>o.alwaysSpawn=check.checked));
    toggle.append(check,"Always Spawn"+(mixed?" · "+items.length+" markers":""));
    host.append(toggle);
    if(items.some(o=>o.alwaysSpawn!==undefined)){
      host.append(button("Restore template spawn rule",()=>commit("Restore spawn rule",()=>items.forEach(o=>delete o.alwaysSpawn)),"spawn-reset"));
    }
    if(!mixed&&items[0].stockRef&&!current&&catalog[source(items[0])])
      host.append(make("small","Original · "+title(catalog[source(items[0])])));
    picker.title="Changing an item restores its template spawn rule.";
  }
  let guides=true;
  function panel(host,items,report){
    if(!items.length||items.some(o=>!kind(o.asset)))return;
    const data=report??scan(),rows=items.map(o=>data.index.get(o.id)),first=rows[0],k=first.k;
    const same=rows.every(r=>r.k===k),single=rows.length===1,edit=rows.every(editable);
    const card=make("div",null,"spawn-inspector"),header=make("div",null,"spawn-heading");
    if(same)header.append(badge(k));
    header.append(make("strong",single?tag(first):items.length+" "+(same?names[k].toLowerCase()+" ":"")+"markers"));
    header.append(button("Report",show));
    card.append(header);
    if(same&&k==="loot"&&edit)lootControls(card,items);
    const details=make("div",null,"spawn-feedback");
    card.append(details);
    if(single&&rings[k]){
      const ctrl=make("div",null,"spawn-controls");
      const toggle=button("Clearance",()=>{
        guides=!guides;toggle.setAttribute("aria-pressed",String(guides));draw();
      },"arch");
      toggle.id="spawn-rings";toggle.setAttribute("aria-pressed",String(guides));ctrl.append(toggle);
      if(edit){
        const ground=button("Set on ground",()=>{
          const z=scan().index.get(first.o.id)?.ground;
          if(z==null)return status("No ground at this marker.");
          if(Math.abs(z-first.o.z)<.0005)return status("Marker is already on the ground.");
          commit("Set marker on ground",()=>first.o.z=+z.toFixed(3));
        });
        ground.id="spawn-ground";ctrl.append(ground);
      }
      card.append(ctrl);
    }
    if(same){
      const help=make("details");
      help.append(make("summary","Spawn rules & testing"),make("p",tips[k]),make("p",
        "Test with F6 Survival on Windows. For existing worlds, assign the road again with the matching PAK and save a copy. Flying camera only previews the layout."));
      card.append(help);
    }
    function feedback(state){
      const chosen=items.map(o=>state.index.get(o.id)),row=chosen[0];
      const alerts=chosen.filter(r=>r.issues.length);
      details.replaceChildren();
      if(alerts.length)details.append(make("strong",single?row.issues.join(" · "):alerts.length+" need review","spawn-warn"));
      if(single&&row.closest){
        const target=state.index.get(row.closest.other.id);
        details.append(button("Inspect "+tag(target)+" ›",()=>jump([target.o]),"spawn-link"));
      }
      if(single&&k==="loot"){
        if(!edit)details.append(make("span",row.item+" · "+(row.always?"Always Spawn":"Ordinary roll")));
        details.append(make("small",row.always?"Guaranteed roll · matching saved items stay in place.":"Ordinary roll · affected by More Items."));
      }
      if(single&&rings[k]){
        if(!alerts.length)details.append(make("strong","No spacing conflicts","spawn-ok"));
        details.append(make("small",rings[k].map(([r,name])=>name+" "+r+" m").join(" · ")));
        if(row.ground!=null)details.append(make("small","Height from ground "+fmt(row.o.z-row.ground)));
        details.append(make("span",({car:"One eligible car per world",trailer:"Loop 3+ · one trailer per world",vending:"Save copy · 3 units per clear spot",secret:"Place on sand with room to dig"})[k]));
      }
      if(!single&&same&&k==="loot")details.append(make("small",chosen.filter(r=>r.always).length+" guaranteed · changing loot restores template rules."));
      if(!edit)details.append(make("small","Show and unlock markers to edit them."));
    }
    feedback(data);
    host.append(card);
    return feedback;
  }
  return {scan,update,panel,guides:()=>guides};
}
