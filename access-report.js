// Offline field report. Project strings are text nodes, links target local
// numeric IDs and the site plan is embedded. No editor scripts or game files.
const poiAccessReport=(()=>{
  const css=`*{box-sizing:border-box}
:root{--navy:#142d41;--line:#c4c7c1;--cream:#fffcf4;--rust:#903c20;--teal:#116c63;--muted:#4d6270}
body{margin:0;background:#eae7dc;color:var(--navy);font:15px/1.5 "Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1130px;margin:auto;padding:clamp(12px,3vw,38px)}
header{border-top:5px solid var(--navy);padding-top:15px}
.stamp,h3{letter-spacing:.12em;font-size:12px;font-weight:700;text-transform:uppercase;color:var(--rust)}
h1,h2{font:normal clamp(2.1em,5vw,3.7em)/1.07 Cambria,Georgia,serif;margin:.3em 0;overflow-wrap:anywhere}
h2{font-size:1.85em;margin:0 0 .5em}h3{margin:1.5em 0 .5em}
p{margin:.45em 0 .75em}
nav{display:flex;flex-wrap:wrap;gap:6px 20px;padding:12px 0;border-block:1px solid #8897a0;margin:20px 0}
a{color:#185975;text-underline-offset:3px;font-weight:600}
section{margin:18px 0;background:var(--cream);padding:clamp(12px,2.2vw,26px);border-top:2px solid var(--navy);scroll-margin-top:12px}
small,footer,.note{color:var(--muted);font-size:13px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin:16px 0}
.stats div{background:#e2ece8;padding:12px;border-left:3px solid var(--teal);color:#394e57;font-size:13px}
.stats strong{display:block;font-size:21px;color:var(--navy)}
.summary{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(305px,1fr);gap:20px;align-items:start}
.scores div{display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--line);padding:8px 0}
.scores b{color:var(--teal);white-space:nowrap}
.review,.scores b.review{color:var(--rust);font-weight:650}
#starts td:last-child{white-space:pre-line}
.notice{background:#fce8ce;color:#703619;padding:.65em 1em;border-left:3px solid var(--rust)}
table{width:100%;border-collapse:collapse;font-size:14px;text-align:left}
tr{break-inside:avoid}
th,td{padding:8px 9px;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere}
th{color:#fff;background:var(--navy);font-weight:600;font-size:13px}
tbody tr:nth-child(2n){background:#f2f1ea}
tr:target{background:#fce0aa!important;outline:2px solid #a25530}
tr:target,.pin{scroll-margin-block:32vh}
.site{position:relative;background:#11283c;isolation:isolate}
.site img{display:block;width:100%;height:auto}
.site svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.pin{position:absolute;display:grid;place-items:center;transform:translate(-50%,-50%);padding:2px 5px;min-width:21px;min-height:21px;border-radius:11px;font:bold 11px/1 "Segoe UI",Arial,sans-serif;color:#142d41;border:1px solid #142d41;background:#ffb65e;text-decoration:none}
.pin:target,.pin:focus,.pin:hover{z-index:3;outline:3px solid white;box-shadow:0 0 0 8px #ec602dba;background:white;color:#142d41}
.pin:target{scale:1.1;transform-origin:top left}
.pin.crowded:not(:target){display:none}
.pin.start{background:#dec0ff}.pin.step{background:#91e6d0}
.controls{display:flex;flex-wrap:wrap;gap:8px 15px;font-size:13px;margin-bottom:9px}
.controls input{accent-color:#15586e;vertical-align:middle}
.figure:has(#drive-layer:not(:checked)) .drive:not(:target),.figure:has(#walk-layer:not(:checked)) .walk:not(:target),
.figure:has(#starts-layer:not(:checked)) .start:not(:target),.figure:has(#issues-layer:not(:checked)) .issue:not(:target){display:none}
.chart{width:100%;height:auto;display:block;margin:14px 0}
footer{border-top:1px solid #8999a3;padding-top:12px}
@media screen and (max-width:850px){
.summary{grid-template-columns:minmax(0,1fr)}
thead{display:none}tbody,table,tr{display:block}
td{display:grid;grid-template-columns:minmax(80px,29%) minmax(0,1fr);gap:12px;border:none;padding:4px 6px}
td:before{content:attr(data-label);font-weight:600;color:var(--muted)}
tr{padding:7px 0;border-top:1px solid var(--line)}
.pin{font-size:10px;padding:2px;min-width:17px;min-height:17px}
}
@media print{
@page{size:auto;margin:13mm}
*{print-color-adjust:exact;-webkit-print-color-adjust:exact}
body,section{background:white;font-size:10pt}
main,section{padding:0}section{padding-top:6px;margin:12px 0}
nav,.controls,.screen{display:none}h1{font-size:28pt}h2{font-size:16pt}
table,td,th,small,footer,.note{font-size:9pt;line-height:1.35}
td,th{padding:3px 4px}
p{margin:.3em 0 .5em}
footer{break-before:avoid;padding-top:6px}
footer a{display:none}
section:last-of-type{break-after:avoid}
.summary{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:12px}
.figure,.stats,.chart,.summary,section{break-inside:avoid}
section{orphans:3;widows:3}
th{overflow-wrap:normal}
h2,h3,thead{break-after:avoid}thead{display:table-header-group}
.pin{font-size:7pt;min-width:14px;min-height:14px;padding:1px 3px}
a{color:inherit;text-decoration:none}
}`;
  function advice(group,item){
    const message=item.message;
    if(/tight turn|u-turn/i.test(message))return "Move adjacent waypoints farther apart or add a turning loop.";
    if(/grounding|pitch|side slope/i.test(message))return "Scrub the height chart, then grade the change in slope.";
    if(/hitch angle/i.test(message))return "Widen the turn and check the trailer track.";
    if(/extends outside the bay/i.test(message))return "Lengthen the bay or stop earlier. Check the trailer separately.";
    if(/too small for|tight fit for/i.test(message))return "Allow 25 cm on each side and 15 cm at each end. Check marker positions after resizing.";
    if(/footprint crosses/i.test(message))return "Move the obstacle or shift the nearby waypoints. Check clearance on both sides.";
    if(/overlaps parked/i.test(message))return "Leave room beside the occupied space. Check the same turn with a smaller parked vehicle.";
    if(/aisle isolated|no clear aisle/i.test(message))return "Check the arrow side of the row and leave a clear path to the walking start.";
    if(/another level/i.test(message))return "Compare the marker height with the floor. Test access to upper and lower levels in game.";
    if(/over the site edge/i.test(message))return "Move the path inward by at least the body overhang.";
    if(/terrain opening/i.test(message))return "Keep the wheel tracks and the walking path away from the opening.";
    if(/spawn|marker/i.test(message)&&group==="Vehicle path")return "Allow room for a parked vehicle and check the occupied approach.";
    if(/height step|loose road|separate road|network/i.test(message))return "Inspect the join in Roads. Match the ends and their heights.";
    if(item.testIndex!=null)return "Preview this start and check its position and heading before F6.";
    if(item.bay!=null)return "Check this bay in Drive, then adjust the row or its aisle.";
    return ({
      "Roads":"Check the surface at the highlighted point and trace the connection.",
      "Vehicle path":"Inspect the flagged distance in Drive and adjust nearby waypoints.",
      "Walking access":"Check the walking route from the intended entry and inspect the opening in game.",
      "Parking rows":"Inspect the row size, facing direction and surrounding clearance.",
      "Spawn points":"Review marker spacing and eligibility in the spawner inspector.",
      "Terrain & support":"Inspect object height and terrain support at the marked position.",
      "Export layout":"Review this placement in Check export before building the PAK."
    })[group]??"Review the position in the editor.";
  }
  function create({env,plan,groups,drive,walk,trip,entry,goal,comparison,version,base,coords,waypointNote,bayDescription,formatStart,lanes}){
    const A=poiAccess,doc=document.implementation.createHTMLDocument("");
    const {plane,scene}=env,vehicle=A.profiles[plan.profile].name;
    const configuration=vehicle+(plan.trailer?" + trailer":" solo");
    doc.documentElement.lang="en";
    doc.title=scene.name+" · Playability report";
    function add(parent,tag,text,attrs={}){
      const el=doc.createElement(tag);
      if(text!=null)el.textContent=text;
      for(const [key,v] of Object.entries(attrs))el.setAttribute(key,v);
      parent.append(el);return el;
    }
    function svg(parent,tag,attrs){
      const n=doc.createElementNS("http://www.w3.org/2000/svg",tag);
      for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
      parent.append(n);return n;
    }
    doc.head.prepend(add(doc.head,"meta",null,{charset:"utf-8"}));
    add(doc.head,"meta",null,{"http-equiv":"Content-Security-Policy",content:"default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"});
    add(doc.head,"meta",null,{name:"viewport",content:"width=device-width, initial-scale=1"});
    add(doc.head,"style",css);
    const main=add(doc.body,"main"),head=add(main,"header",null,{id:"top"});
    add(head,"div","Baron’s POI Creator    /    Under the Sand    /    "+version,{class:"stamp"});
    add(head,"h1",scene.name);
    add(head,"p","Playability report   ·   "+plane.width+" × "+plane.depth+" m   ·   "+scene.objects.length+
      " placements   ·   "+new Date().toISOString().slice(0,10)+" UTC");
    const nav=add(main,"nav",null,{"aria-label":"Report sections"});
    function section(id,name){
      add(nav,"a",name,{href:"#"+id});
      const s=add(main,"section",null,{id});add(s,"h2",name);return s;
    }
    function metrics(s,items){
      const strip=add(s,"div",null,{class:"stats"});
      for(const [label,data] of items){
        const cell=add(strip,"div");
        add(cell,"strong",data);cell.append(label);
      }
    }
    const metres=n=>n.toFixed(1)+" m",percent=n=>n.toFixed(1)+"%";
    function table(s,headers,rows){
      const t=add(s,"table"),h=add(add(t,"thead"),"tr"),body=add(t,"tbody");
      for(const name of headers)add(h,"th",name,{scope:"col"});
      for(const row of rows){
        const tr=add(body,"tr");
        if(row.id)tr.id=row.id;
        row.forEach((value,i)=>{
          const td=add(tr,"td",null,{"data-label":headers[i]});
          if(value?.nodeType)td.append(value);else td.textContent=value;
        });
      }
    }
    const overview=section("overview","Site plan"),summary=add(overview,"div",null,{class:"summary"});
    const figure=add(summary,"div",null,{class:"figure"}),toggles=add(figure,"div",null,{class:"controls"});
    const map=add(figure,"div",null,{class:"site"});
    add(map,"img",null,{alt:"Top-down site plan, +X right and +Y down",src:base.image});
    const {w,h,k}=base;
    const X=p=>w/2+p.x*k,Y=p=>h/2+p.y*k;
    const lines=svg(map,"svg",{viewBox:"0 0 "+w+" "+h,"aria-hidden":"true"});
    function layer(id,label){
      const el=add(toggles,"label");
      add(el,"input",null,{type:"checkbox",checked:"",id:id+"-layer"});el.append(" "+label);
    }
    function path(points,cls,color,dash="none"){
      if(!points.length)return;
      const step=Math.max(1,Math.ceil(points.length/3000));
      const d=points.filter((p,i)=>i%step===0||i===points.length-1).map(p=>X(p).toFixed(2)+","+Y(p).toFixed(2)).join(" ");
      svg(lines,"polyline",{points:d,class:cls,stroke:color,"stroke-dasharray":dash,fill:"none","stroke-width":3.4,"stroke-linejoin":"round"});
    }
    // Keep the pin links distinct when a waypoint, a saved start and a
    // warning share the same location. Leaders point to the actual position.
    const used=[];
    function pin(p,text,cls,id,target,title){
      if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||X(p)<0||Y(p)<0||X(p)>w||Y(p)>h)return;
      const x=X(p),y=Y(p);
      let pos=null;
      if(used.length<100)for(let ring=0;ring<=3&&!pos;ring++){
        const n=ring?ring*6:1;
        for(let j=0;j<n;j++){
          const t=j*2*Math.PI/n,u=x+ring*48*Math.cos(t),v=y+ring*42*Math.sin(t);
          if(u<24||v<20||u>w-24||v>h-20||used.some(a=>Math.abs(a.u-u)<46&&Math.abs(a.v-v)<39))continue;
          pos={u,v};break;
        }
      }
      if(pos){
        used.push(pos);
        if(pos.u!==x||pos.v!==y){
          const color=cls==="issue"?"#ffb65e":cls==="start"?"#dec0ff":"#91e6d0";
          svg(lines,"line",{x1:x,y1:y,x2:pos.u,y2:pos.v,class:cls,stroke:color,"stroke-width":2});
          svg(lines,"circle",{cx:x,cy:y,r:3,class:cls,fill:color});
        }
      }else cls+=" crowded";
      const attrs={class:"pin "+cls,id,title,style:"left:"+(100*(pos?.u??x)/w).toFixed(3)+"%;top:"+(100*(pos?.v??y)/h).toFixed(3)+"%"};
      if(target)attrs.href="#"+target;
      add(map,target?"a":"span",text,attrs);
    }
    function ref(id,text){
      const el=doc.createElement("a");el.setAttribute("href","#"+id);el.textContent=text;return el;
    }
    function located(id,text){return doc.getElementById(id)?ref(id,text):text;}
    if(drive.frames.length){
      layer("drive","Drive");path(drive.frames.map(f=>f.p),"drive","#f6fcff");
      if(plan.trailer)path(drive.frames.filter(f=>f.axle).map(f=>f.axle),"drive","#f4b357","7 5");
      pin(plan.route[0],"A","drive step","drive-a","driving","Drive start");
      pin(plan.route.at(-1),"B","drive step","drive-b","driving","Drive end");
    }
    if(trip.path.length||plan.walkStops?.length||goal||plan.entry){
      layer("walk","Walk");path(trip.path,"walk","#82f4ce","7 4");
      pin(entry,"S","walk step","walk-s","walking","Walking start");
      (plan.walkStops??[]).forEach((p,i)=>pin(p,"W"+(i+1),"walk step","walk-"+i,"walking",p.label||"Walking stop "+(i+1)));
      if(goal&&A.distance(entry,goal)>.1)pin(goal,"D","walk step","walk-d","walking","Walking destination");
    }
    if(plan.starts?.length){
      layer("starts","Test starts");
      plan.starts.forEach((s,i)=>pin(s,"T"+(i+1),"start","test-"+i,"start-"+i,s.name));
    }
    const issues=groups.flatMap(group=>group.items.map(item=>({group,item})));
    if(issues.some(r=>r.item.p))layer("issues","Findings");
    issues.forEach(({item},i)=>pin(item.p,i+1,"issue","pin-"+i,"issue-"+i,item.message));
    add(figure,"p","+X right · +Y down · metres. White shows the rear axle, amber the trailer and mint the walking route.",{class:"note"});
    add(figure,"p","C car   ·   T trailer   ·   V vending   ·   ◆ loot   ·   × buried secret   ·   T1… saved starts",{class:"note"});
    const score=add(summary,"div",null,{class:"scores"});
    const scored=groups.filter(g=>g.score!=null);
    add(score,"h3",issues.length+" findings   /   "+scored.length+" categories checked");
    for(const g of groups){
      const line=add(score,"div");
      add(line,"span",g.name);
      add(line,"b",g.score==null?"No samples":g.score+"% · "+g.items.length+(g.items.length===1?" flag":" flags"),{class:g.items.length?"review":""});
    }
    add(score,"p","Scores estimate how many checks passed. A road or walking route can still be obstructed in game. Verify the PAK with Check export and test in F6.",{class:"note"});
    add(score,"p","Select a numbered pin to read the finding. Choose its number to return to the map. Print from the browser to save a PDF.",{class:"note screen"});
    if(map.querySelector(".crowded"))add(score,"p","Some pins are hidden in crowded areas. Follow the links in Findings to reveal them.",{class:"notice"});
    const flags=section("findings","Findings");
    if(!issues.length)add(flags,"p","No findings in the sampled categories.");
    else table(flags,["Map","Category","What to check","Position","Suggested action"],issues.map(({group,item},i)=>{
      const at=item.index==null?"":metres(drive.frames[item.index].p.s)+" along path · ";
      const row=[located("pin-"+i,String(i+1)),group.name,at+item.message,item.p?coords(item.p):"Site",advice(group.name,item)];
      row.id="issue-"+i;return row;
    }));
    const run=section("driving","Driving");
    add(run,"p",configuration+" · "+plan.route.length+" waypoints");
    if(plan.parkedProfile)add(run,"p","Driving checks include "+drive.reservations.length+" parked vehicles at ground-level markers. Car spawns use "+
      A.profiles[plan.parkedProfile].name+" dimensions. Actual spawns vary.",{class:"note"});
    const stats=A.driveStats(drive);
    if(stats){
      metrics(run,[["Path length",metres(drive.length)],["Minimum clearance",Math.floor(stats.clearance*100+1e-6)+" cm"],
        ["Peak grade",percent(stats.grade)],["Flagged samples",stats.flagged+" / "+stats.total],
        ...(plan.trailer?[["Peak hitch angle",stats.hitch.toFixed(1)+"°"]]:[])]);
      const graph=svg(run,"svg",{class:"chart",viewBox:"0 0 800 110",role:"img","aria-label":"Ground height at the rear axle by distance"});
      svg(graph,"rect",{width:800,height:110,fill:"#12293e"});
      const x=f=>16+f.p.s/Math.max(.001,drive.length)*768,y=f=>61-60*(f.vehicle.z-(drive.high+drive.low)/2)/Math.max(.4,drive.high-drive.low);
      const line=[],stride=Math.max(1,Math.ceil(drive.frames.length/2000));
      const warningColumns=new Set();
      drive.frames.forEach((f,i)=>{
        if(!(i%stride)||i===drive.frames.length-1)line.push(x(f).toFixed(1)+","+y(f).toFixed(1));
        if(f.issues.length)warningColumns.add(Math.round(x(f)));
      });
      svg(graph,"polyline",{points:line.join(" "),stroke:"#7de2c2",fill:"none","stroke-width":2});
      for(const col of warningColumns)svg(graph,"rect",{x:col,y:99,width:3,height:6,fill:"#ff9372"});
      svg(graph,"text",{x:16,y:21,fill:"#ffffff","font-size":14}).textContent="Ground at rear axle   "+metres(drive.low)+" to "+metres(drive.high)+"     /     Coral marks warnings";
      table(run,["Waypoint","Position","Turn-in or arrival"],plan.route.map((p,i)=>[i+1,coords(p),waypointNote(i)]));
    }else add(run,"p","Plot a path in Drive to check clearance and turns.",{class:"notice"});
    if(comparison?.complete){
      add(run,"h3","Same waypoints · solo and towing");
      table(run,["Vehicle","Flagged","Clearance","Peak grade","Hitch","First warning"],comparison.rows.map(r=>{
        const s=r.stats;
        return [A.profiles[r.profile].name+(r.trailer?" + trailer":" solo"),s.flagged+" / "+s.total,
          Math.floor(s.clearance*100+1e-6)+" cm",percent(s.grade),r.trailer?s.hitch.toFixed(1)+"°":"—",
          s.flagged?metres(s.distance)+" · "+s.message:"Clear at sampled points"];
      }));
    }else if(stats)add(run,"p","Choose Add all 16 vehicle setups in Report to compare vehicles on this path.",{class:"note"});

    const foot=section("walking","On foot");
    add(foot,"p","Start "+coords(entry)+(goal?"  ·  Destination "+coords(goal):""));
    if(plan.reserveSpawns)add(foot,"p","Walking calculations reserve space for "+walk.reservations.length+
      " possible parked vehicles, using "+vehicle+" dimensions at car spawns.",{class:"note"});
    if(trip.path.length){
      const s=A.walkingStats(trip.path);
      metrics(foot,[[trip.blocked?"Partial distance":"Distance",metres(s.length)],["Climb",metres(s.ascent)],["Descent",metres(s.descent)],["Peak grade",percent(s.maxGrade)]]);
      table(foot,["Stop","Position","Leg","Total","Peak grade"],trip.legs.map((leg,i)=>[
        located(leg.stop?"walk-"+i:"walk-d",leg.name+(leg.p.label?" · "+leg.p.label:"")),
        coords(leg.p)+(leg.near?" · nearby clear ground":""),metres(leg.stats.length),metres(leg.at),percent(leg.stats.maxGrade)]));
    }
    if(trip.blocked)add(foot,"p","No ground route to "+trip.blocked.name+" at "+coords(trip.blocked.p)+". Remaining legs omitted.",{class:"notice"});
    if(walk.doors.length){
      add(foot,"h3","Reachable building edges");
      add(foot,"p","A possible opening needs an in-game check. A reachable perimeter alone does not establish indoor access.",{class:"note"});
      table(foot,["Building","Approach","Ground check"],walk.doors.map(d=>[
        coords(d.o),coords(d.p),d.entrance?"Possible opening":"Perimeter only"]));
    }
    if(plan.parking.length){
      const parking=section("parking","Parking");
      add(parking,"p","Bay dimensions and approaches for "+vehicle+". Marker checks use the current placements.");
      for(const [i,row] of plan.parking.entries()){
        add(parking,"h3","Row "+(i+1)+"   /   "+row.width+" × "+row.depth+" m   /   "+row.angle+"°");
        table(parking,["Bay","Centre","Aisle","Checks"],A.lot(row).bays.map((bay,j)=>[
          j+1,coords(bay.p),coords(bay.aisle),bayDescription(A.bayInfo(env,row,bay,plan.profile,walk,lanes))]));
      }
    }
    if(plan.starts?.length){
      const starts=section("starts","F6 test starts");
      add(starts,"p","In the Windows editor, keep the plan, press F6 and select the matching start. Check the surroundings in the private test before moving.");
      const log=A.testProgress(A.testSite(scene),plan.starts);
      add(starts,"h3","Manual playtests · "+log.summary);
      add(starts,"p","Recorded results are independent of the layout checks. Retest means the site or start changed after the recorded run.",{class:"note"});
      table(starts,["Map","Name","Setup, position and heading","Layout checks","Manual result and note"],plan.starts.map((s,i)=>{
        const row=[located("test-"+i,"T"+(i+1)),s.name,formatStart(s),A.checkStart(env,walk,s,plan.parkedProfile,true).join(" · ")||"No flags in first 2 m",log.rows[i].text];
        row.id="start-"+i;return row;
      }));
    }
    if(walk.targets.length){
      const spawns=section("spawns","Spawn points");
      add(spawns,"p","Ground access is estimated from the walking start. Actual spawns depend on the game and save.");
      table(spawns,["Marker","Position","Walk within","On foot","Vehicle approach"],walk.targets.map(({o,kind,radius,ok,uncertain})=>[
        poiSpawn.names[kind],coords(o),metres(radius),ok?"Reachable":uncertain?"Check elevation":"No approach",
        ["car","trailer"].includes(kind)?lanes.clear(o)?"Clear":"Check width or obstacles":"—"]));
    }
    const footer=add(main,"footer");
    footer.append("Distances use local coordinates in metres. Driving checks model a swept body and sampled ground. Confirm suspension, doors, spawns and collisions in game. ");
    footer.append(ref("top","Back to top"));
    return "<!doctype html>\n"+doc.documentElement.outerHTML;
  }
  return {create,advice};
})();
