// Architect rearranges the editor's real controls so every workspace shares the same actions.
function setupArchitect(redraw) {
  const $=id=>document.getElementById(id);
  const body=document.body, main=document.querySelector("main");
  const enabled=()=>body.dataset.layout==="architect";
  const read=(key,fallback)=>{
    try { return localStorage.getItem("poi-architect-"+key) ?? fallback; }
    catch { return fallback; }
  };
  const write=(key,value)=>{
    try { localStorage.setItem("poi-architect-"+key,String(value)); } catch {}
  };
  const tabs=[...$("arch-tabs").querySelectorAll("[data-tools]")];
  const openings=$("terrain-open").textContent;
  const palette=$("arch-palette"), query=$("arch-query"), results=$("arch-results");
  for (const button of $("arch-empty").querySelectorAll("[data-action]")) {
    button.onclick=()=>$(button.dataset.action).click();
  }
  const icons={
    "arch-library":"M3 4h18v16H3z M10 4v16 M6 8h1 M6 12h1",
    "toggle-scene":"M3 4h18v16H3z M14 4v16 M17 8h1 M17 12h1",
    "arch-focus":"M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
    "arch-search":"M17 17l4 4 M18 11a7 7 0 1 1-14 0 7 7 0 1 1 14 0",
    undo:"M9 5 3 11l6 6 M3 11h11q6 0 7 7",
    redo:"M15 5l6 6-6 6 M21 11H10q-6 0-7 7",
    save:"M3 3h14l4 4v14H3z M7 3v6h9V3 M7 21v-7h10v7",
    "export-pak":"M12 16V3 M6 9l6-6 6 6 M3 15v6h18v-6",
    fit:"M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6 M8 8h8v8H8z",
    build:"M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10",
    roads:"M8 3 3 21 M16 3l5 18 M12 4v3 M12 11v3 M12 18v3",
    terrain:"M2 19l7-14 5 10 3-6 5 10z M6 11l3 2 3-2",
    draft:"M3 16 16 3l5 5L8 21z M7 12l3 3 M10 9l2 2 M13 6l3 3",
    view:"M2 12q10-15 20 0-10 15-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1 1 M18 18l1 1 M5 19l1-1 M18 6l1-1",
    moon:"M20 16A9 9 0 0 1 8 4a9 9 0 1 0 12 12Z"
  };
  function icon(key) {
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");
    svg.classList.add("arch");
    const path=document.createElementNS(svg.namespaceURI,"path");
    path.setAttribute("d",icons[key]);
    svg.append(path);
    return svg;
  }
  for (const key of ["arch-library","arch-search","toggle-scene","arch-focus","undo","redo","save","export-pak","fit"])
    $(key).prepend(icon(key));
  for (const tab of tabs) tab.prepend(icon(tab.dataset.tools));
  $("toggle-scene").title="Toggle scene and properties";
  function theme(light) {
    body.dataset.theme=light?"light":"dark";
    const control=$("arch-theme");
    control.replaceChildren(icon(light?"moon":"sun"));
    control.title=light?"Switch to Workshop Dark":"Switch to Architect Light";
    control.setAttribute("aria-label",control.title);
    redraw();
  }
  $("arch-theme").onclick=()=>{
    theme(body.dataset.theme!=="light");
    write("theme",body.dataset.theme);
  };

  // Store the preferred width separately from the width available on a smaller monitor.
  const panels=["library","scene"].map((name,i)=>{
    const def=i?278:272;
    return {name,def,divider:$(name+"-split"),button:$(i?"toggle-scene":"arch-library"),
      size:Number(read(name+"-width",def))||def,closed:read(name+"-closed","false")==="true"};
  });
  let compactPanel=panels.find(p=>p.name===read("compact","library"))||panels[0];
  function closed(p) {
    return p.closed || (main.clientWidth<920 && p!==compactPanel && !compactPanel.closed);
  }
  function position() {
    if (!enabled()) return;
    const available=main.clientWidth;
    const min=222;
    const count=panels.filter(p=>!closed(p)).length;
    const max=Math.max(min,Math.min(460,Math.floor((available-478)/Math.max(1,count))));
    for (const p of panels) {
      const width=Math.min(max,Math.max(min,p.size));
      const collapsed=closed(p);
      main.style.setProperty("--"+p.name+"-width",collapsed?"0px":width+"px");
      main.style.setProperty("--"+p.name+"-gutter",collapsed?"0px":"6px");
      p.divider.setAttribute("aria-valuemin",min);
      p.divider.setAttribute("aria-valuemax",max);
      p.divider.setAttribute("aria-valuenow",width);
      p.button.setAttribute("aria-pressed",String(!collapsed));
      p.button.setAttribute("aria-expanded",String(!collapsed));
      body.classList.toggle(p.name+"-closed",collapsed);
    }
  }
  function toggle(p) {
    p.closed=!closed(p);
    if (!p.closed && main.clientWidth<920) {
      compactPanel=p;
      write("compact",p.name);
    }
    write(p.name+"-closed",p.closed);
    position();
  }
  $("arch-library").onclick=()=>toggle(panels[0]);
  for (const [i,p] of panels.entries()) {
    const el=p.divider, sign=i?-1:1;
    function size(value) {
      p.size=Math.min(+el.getAttribute("aria-valuemax"),Math.max(+el.getAttribute("aria-valuemin"),value));
      position();
    }
    let anchor;
    el.onpointerdown=e=>{
      if (e.button!==0) return;
      el.setPointerCapture(e.pointerId);
      anchor=e.clientX-sign*Number(el.getAttribute("aria-valuenow"));
    };
    el.onpointermove=e=>{
      if (el.hasPointerCapture(e.pointerId)) size(sign*(e.clientX-anchor));
    };
    el.onlostpointercapture=()=>{ if (enabled()) write(p.name+"-width",p.size); };
    el.ondblclick=()=>{p.size=p.def;position();write(p.name+"-width",p.size);};
    el.onkeydown=e=>{
      if (!["ArrowLeft","ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      size(Number(el.getAttribute("aria-valuenow"))+sign*(e.key==="ArrowRight"?12:-12));
      write(p.name+"-width",p.size);
    };
  }
  window.addEventListener("resize",position);
  function focus(on) {
    body.classList.toggle("arch-focused",on);
    if (on) $("project-menu").open=false;
    (on?$("arch-restore"):$("arch-focus")).focus({preventScroll:true});
  }
  $("arch-focus").onclick=()=>focus(true);
  $("arch-restore").onclick=()=>focus(false);
  function tools(name) {
    for (const tab of tabs) {
      const selected=tab.dataset.tools===name;
      tab.setAttribute("aria-pressed",String(selected));
      $(tab.dataset.tools+"-tools").hidden=!selected;
    }
  }
  for (const tab of tabs) tab.onclick=()=>tools(tab.dataset.tools);
  const homes=new Map();
  function move(control,parent) {
    const marker=document.createComment(control.id||"toolbar");
    control.before(marker);
    homes.set(control,marker);
    parent.append(control);
  }
  function attach() {
    const menu=$("project-menu").querySelector("div");
    const bar=document.querySelector(".view-tools");
    for (const id of ["generate-open","recover"]) move($(id),menu);
    for (const id of ["walk","arch-focus","toggle-scene"]) move($(id),bar);
    move($("issues"),document.querySelector("footer"));
    for (const id of ["construct","magnet","surface","line","interior","prefabs","regen"]) move($(id),$("build-tools"));
    move(document.querySelector(".road-tools"),$("roads-tools"));
    for (const id of ["sculpt-open","terrain-open","work-floor"]) move($(id),$("terrain-tools"));
    move($("cutaway"),$("view-tools"));
    move($("view-appearance"),$("view-tools"));
    $("terrain-open").textContent="Openings";
    tools("build");
    position();
    theme(read("theme","dark")==="light");
  }
  function detach() {
    if (!homes.size) return;
    for (const [control,marker] of homes) marker.replaceWith(control);
    homes.clear();
    $("terrain-open").textContent=openings;
    body.classList.remove("library-closed","arch-focused","scene-closed");
    $("toggle-scene").removeAttribute("aria-expanded");
    delete body.dataset.theme;
  }

  const actions=["new","open","save","undo","redo","generate-open","stock-open","poi-open",
    "inspect-game","export-pak","world-open","save-pois-open","recover","issues","spawn-report","access-open","fit","view-toggle","walk",
    "construct","magnet","surface","line","interior","prefabs","regen","street","sculpt-open","terrain-open",
    "view-mirror","view-textures","cutaway","all","group","ungroup","hide","reveal","lock",
    "arch-library","toggle-scene","arch-focus","arch-theme","measure","limits","align-guides","conflicts","markers","route-guide"];
  const aliases={street:"Draw road", "terrain-open":"Terrain openings","view-toggle":"Switch 3D / top view",
    "access-open":"Drive · Playability report, walkability, parking and driveways",
    "route-guide":"Show saved route and parking bays",
    "spawn-report":"Spawn report · Spawner inspector and loot rules",limits:"Show export bounds",markers:"Show spawner icons","align-guides":"Alignment guides",conflicts:"Highlight overlaps",
    "arch-library":"Toggle asset library","toggle-scene":"Toggle scene and properties",
    "arch-focus":"Focus viewport","all":"Select all visible objects"};
  let matches=[],index=0;
  function highlight(i) {
    if (!matches.length) { query.removeAttribute("aria-activedescendant"); return; }
    index=(i+matches.length)%matches.length;
    for (const [k,row] of [...results.children].entries()) row.setAttribute("aria-selected",String(index===k));
    const row=results.children[index];
    query.setAttribute("aria-activedescendant",row.id);
    row.scrollIntoView({block:"nearest"});
  }
  function run(command) {
    if (!command) return;
    palette.close();
    const button=$(command.id);
    const group=button.closest("#arch-tools > div");
    if (group) tools(group.id.replace("-tools",""));
    button.click();
  }
  function filter() {
    const words=query.value.toLowerCase().trim().split(/\s+/);
    matches=[];
    results.replaceChildren();
    for (const id of actions) {
      const el=$(id);
      if (el.disabled || el.closest("[hidden]:not(#arch-tools > div)")) continue;
      const label=id==="arch-theme"?el.title:aliases[id]||el.textContent;
      const key=el.getAttribute("aria-keyshortcuts")?.split(" ")[0]?.replace("Control","Ctrl")||"";
      const text=[label,el.textContent,id,key,el.title,el.closest("#arch-tools > div")?.id].join(" ").toLowerCase();
      if (!words.every(word=>text.includes(word))) continue;
      const item={id,label};
      const option=document.createElement("button");
      option.id="command-"+id;
      option.tabIndex=-1;
      option.setAttribute("role","option");
      option.textContent=label;
      if (key) {
        const shortcut=document.createElement("kbd");
        shortcut.textContent=key;
        option.append(shortcut);
      }
      option.onclick=()=>run(item);
      results.append(option);
      matches.push(item);
    }
    if (!matches.length) results.textContent="No matching commands";
    highlight(0);
  }
  query.oninput=filter;
  query.onkeydown=e=>{
    if (e.isComposing) return;
    if (e.key==="Enter") {e.preventDefault();run(matches[index]);}
    if (["ArrowUp","ArrowDown"].includes(e.key)) {e.preventDefault();highlight(index+(e.key==="ArrowDown"?1:-1));}
  };
  palette.onclick=e=>{
    const r=palette.getBoundingClientRect();
    if (e.target===palette && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom))
      palette.close();
  };
  $("arch-search").onclick=()=>{
    $("project-menu").open=false;
    query.value="";
    palette.showModal();
    filter();
    query.focus();
  };
  function shortcut(e) {
    if (!enabled()) return false;
    const focused=body.classList.contains("arch-focused");
    if (e.key==="Escape" && focused) focus(false);
    else if (e.shiftKey && e.code==="Space" && !e.ctrlKey && !e.metaKey && !e.altKey &&
      !e.target.closest("input,textarea,select,[contenteditable=true]")) {
      if (!e.repeat) focus(!focused);
    } else if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="k" && !e.altKey && !focused && !body.classList.contains("walking")) {
      if (!e.repeat) $("arch-search").click();
    } else return false;
    e.preventDefault();
    return true;
  }
  return {attach,detach,shortcut,toggleScene:()=>toggle(panels[1])};
}
