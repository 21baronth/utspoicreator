(()=>{

const search=document.querySelector("#search");
const bridge=window.poiWorkshopProject;

if(!bridge||!search||!document.querySelector('#map3d')||document.querySelector('#bcWorkshop'))return;

const host=document.createElement('div');host.id='bcWorkshop';search.after(host);

const root=host.attachShadow({mode:'open'});

root.innerHTML=`<style>

:host{display:block;color:#eef4f3;font:13px system-ui}*{box-sizing:border-box}button,select,input{color:inherit;background:#26373b;border:1px solid #485b60;padding:7px;border-radius:6px;font:inherit;min-width:0}button{cursor:pointer}button:hover,button.on,.main{background:#ffc477;color:#162225}button:disabled{opacity:.4}nav{display:flex;gap:4px;align-items:center;flex-wrap:wrap}nav b{flex:1}dialog{color:#edf4f0;background:#162327;border:1px solid #556669;border-radius:12px;padding:14px;width:96vw;height:94vh;max-width:none;max-height:none}dialog[open]{display:grid;grid-template-rows:auto 1fr auto;gap:10px}dialog::backdrop{background:#071219dd}main{display:grid;grid-template-columns:210px 1fr 218px;min-height:0;gap:12px}aside{display:flex;flex-direction:column;gap:7px;min-height:0;overflow:auto}section{min-width:0;min-height:0}canvas{width:100%;height:100%;background:#0d191d;touch-action:none;border-radius:7px}#lib{display:grid;grid-template-columns:repeat(2,1fr);gap:4px;overflow:auto}#lib button{font-size:11px;overflow-wrap:anywhere}img{display:block;width:100%;height:62px;object-fit:contain;pointer-events:none}#scene{overflow:auto;min-height:110px}#scene button{display:block;width:100%;text-align:left}small,footer{color:#bfcecf;line-height:1.5}#fields{display:grid;grid-template-columns:1fr 1fr;gap:6px}label input{width:100%}#intro{padding:8px 0}#launch{flex:1}#bar{padding:5px 0}

#bar button{color:var(--arch-ink,inherit);background:var(--arch-field,#26373b);border-color:var(--arch-rule,#485b60)}
#bar button:is(:hover,.on,.main){background:var(--arch-highlight,#ffc477);color:var(--arch-accent,#162225)}
#bar button.main{border-color:var(--arch-accent,#485b60)}
#bar #grid,#bar #fit{display:var(--arch-hide-repeated,inline-block)}
</style><nav id="bar"><button id="launch" class="main">Workshop</button><button id="grid">Grid</button><button id="fit">Fit</button><button id="modded-native" aria-pressed="false">Modded</button></nav>

<dialog><nav><b>Bell Crossing / Workshop</b><button id="load">Load saved project</button><input hidden type="file" accept=".json" id="file"><button id="undo">Undo</button><button id="redo">Redo</button><button id="all">Fit map</button><button id="save">Export copy</button><button class="main" id="apply">Apply edits</button><button id="close">Close</button></nav>

<main><aside><b>Asset library</b><button id="modOnly">Modded</button><input id="query" type="search" placeholder="Search all assets"><small>Drag onto map or click to place.</small><div id="lib"></div></aside><section><canvas tabindex="0"></canvas></section>

<aside><b id="title">Selection</b><nav><button id="focus">Focus</button><button id="dup">Duplicate</button><button id="lock">Lock</button><button id="del">Delete</button></nav><nav><button id="ax">Align X</button><button id="ay">Align Y</button><button id="rot">90°</button></nav>

<label>Move step <select id="step"><option value=".01">1 cm</option><option value=".1">10 cm</option><option selected value=".25">25 cm</option><option value="1">1 m</option></select></label><div id="fields"></div>

<small>Red / green move · Blue lifts · Gold rotates · White scales uniformly. Shift-click to select several. Right-drag to pan. Wheel to zoom.</small><input id="filter" placeholder="Find in scene"><div id="scene"></div></aside></main>

<footer id="msg"></footer></dialog>`;

const $=id=>root.getElementById(id),dlg=root.querySelector('dialog'),cv=root.querySelector('canvas'),g=cv.getContext('2d');

const style=document.createElement('style');style.textContent='body.bcGrid button.asset{display:inline-flex!important;flex-direction:column!important;width:48%!important;vertical-align:top;align-items:center;min-height:118px;height:auto!important;white-space:normal!important}body.bcGrid button.asset .asset-preview{width:100%!important;height:74px!important;display:block!important}body.bcGrid button.asset .poiThumb{object-fit:contain!important}body.bcGrid button.asset span{overflow-wrap:anywhere}';document.head.append(style);

$('grid').onclick=()=>$('grid').classList.toggle('on',document.body.classList.toggle('bcGrid'));

$('fit').onclick=()=>document.querySelector('#fit')?.click();

const assets=new Map(window.stockCatalog.assets.map(asset=>[asset.id,asset]));
const catalog=new Map([...assets].map(([id,a])=>[id,[id,a.name,
  ...(a.bounds?.slice(0,2).map(([lo,hi])=>(hi-lo)/100) ?? [2,2])]]));
const pictures=window.poiWorkshopPictures ?? {},redirects=window.poiWorkshopRedirects ?? {};
let base=null;
const modded=$("modded-native");
if (![...assets.values()].some(asset => asset.source === "Modded")) {
  modded.hidden = true;
  $("modOnly").hidden = true;
}
const moddedActive=()=>search.value.trim().toLowerCase()==="modded";
search.addEventListener("input",()=>modded.setAttribute("aria-pressed",String(moddedActive())));
modded.onclick=()=>{
  const active=moddedActive();
  if (!active) [...document.querySelectorAll("#tabs button")].find(button=>button.textContent==="Props")?.click();
  search.value=active ? "" : "Modded";
  search.dispatchEvent(new Event("input",{bubbles:true}));
};

let doc=null,sel=[],locks=new Set(),past=[],future=[],gesture,handles=[],cx=0,cy=0,z=1,dirty=false,clipboard=[],last;

const objs=()=>doc?.objects||[],name=o=>catalog.get(o.asset)?.[1]||String(o.asset).split('/').pop(),active=()=>sel.at(-1),step=()=>+$('step').value,snap=n=>Math.round(n/step())*step(),msg=s=>$('msg').textContent=s;

const wp=(x,y)=>[(x-cx)/z,(y-cy)/z],screen=o=>[cx+o.x*z,cy+o.y*z],dims=o=>{let a=catalog.get(o.asset);return [(o.width||a?.[2]||2)*(o.scale||1),(o.length||a?.[3]||2)*(o.scale||1)]};

function fit(o){

 if(!doc)return;let [w,h]=o?dims(o):[doc.plane.width,doc.plane.depth];

 z=Math.min(130,cv.width/(w+1),cv.height/(h+1))*(o?.6:.9);cx=cv.width/2-(o?.x||0)*z;cy=cv.height/2-(o?.y||0)*z;draw()

}

function resize(){cv.width=cv.clientWidth;cv.height=cv.clientHeight;fit();draw()}

new ResizeObserver(resize).observe(cv);

function loadProject(project, current) {
  doc=project;
  base=current ? JSON.stringify(project) : null;
  sel=[];locks.clear();past=[];future=[];dirty=false;clipboard=[];last=null;
  fit();refresh();
  msg(project.name+" · "+project.objects.length+" objects");
}
$('launch').onclick=()=>{
  dlg.showModal();
  if(!loaded){library();loaded=true}
  if(!dirty)loadProject(bridge.snapshot(),true);
  resize();
};
$('apply').onclick=()=>{
  try {
    bridge.apply(doc,base);
    dirty=false;
    dlg.close();
  } catch(error) {msg(error.message)}
};

$('close').onclick=()=>dlg.close();$('all').onclick=()=>fit();$('focus').onclick=()=>fit(active());

$('load').onclick=()=>{if(!dirty||confirm('Discard unexported Workshop changes?'))$('file').click()};

$('file').onchange=async()=>{

 try{
 const file=$('file').files[0];
 if(file)loadProject(poiProject.parse(await file.text()),false);
 }catch(e){msg(e.message)}$('file').value=''

};

$('save').onclick=()=>{if(!doc)return;let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.download=String(doc.name||'Scene').replace(/[^a-z0-9_-]/gi,'_')+'-Workshop.uts-poi.json';root.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);if(base===null)dirty=false;msg('Workshop copy downloaded.')};

function state(){return JSON.stringify([objs(),[...locks]])}

function checkpoint(before=state()){past.push(before);if(past.length>35)past.shift();future=[];dirty=true}

function restore(a,b){if(!a.length)return;b.push(state());let [os,l]=JSON.parse(a.pop());doc.objects=os;locks=new Set(l);sel=[];refresh()}

$('undo').onclick=()=>restore(past,future);$('redo').onclick=()=>restore(future,past);

function button(parent,text,fn){let b=document.createElement('button');b.textContent=text;b.onclick=fn;parent.append(b);return b}

function library(){

 let q=$('query').value.trim().toLowerCase();$('lib').replaceChildren();

 for(let [id,n] of catalog.values()){if(q==='modded'?!id.startsWith('/Game/Modded/'):!n.toLowerCase().includes(q))continue;

 let b=button($('lib'),n,()=>place(id,wp(cv.width/2,cv.height/2)));b.draggable=true;b.ondragstart=e=>e.dataTransfer.setData('text/plain',id);

 let data=pictures[id]||pictures[redirects[id]];if(data){let img=new Image();img.loading='lazy';img.src='data:image/png;base64,'+data;img.alt='';b.prepend(img)}

 }}

$('query').oninput=library;$('modOnly').onclick=()=>{$('query').value=$('query').value==='Modded'?'':'Modded';library()};let loaded=false;dlg.addEventListener('toggle',()=>{if(dlg.open&&!loaded){library();loaded=true}});

function uuid(){return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{let n=crypto.getRandomValues(new Uint8Array(1))[0]&15;return (c==='x'?n:(n&3)|8).toString(16)})}

function place(id,[x,y]){if(!doc||!catalog.has(id))return;checkpoint();let o={id:uuid(),asset:id,x:snap(x),y:snap(y),z:bridge.height(doc.stockTile,snap(x),snap(y)),yaw:0,scale:1};objs().push(o);sel=[o];refresh()}

cv.ondragover=e=>e.preventDefault();cv.ondrop=e=>{e.preventDefault();place(e.dataTransfer.getData('text/plain'),wp(e.offsetX,e.offsetY))};

function editable(){return sel.length&&!sel.some(o=>locks.has(o.id))}

function mutate(fn){if(!editable())return;checkpoint();sel.forEach(fn);refresh()}

$('lock').onclick=()=>{let lock=editable();for(let o of sel)lock?locks.add(o.id):locks.delete(o.id);refresh()};

$('del').onclick=()=>{if(!editable())return;checkpoint();doc.objects=objs().filter(o=>!sel.includes(o));sel=[];refresh()};

$('rot').onclick=()=>mutate(o=>o.yaw=((o.yaw||0)+90)%360);

for(let k of ['x','y'])$('a'+k).onclick=()=>mutate(o=>o[k]=active()[k]);

function copy(list,pos){if(!doc||!list.length)return;checkpoint();let b=list.at(-1);sel=list.map(o=>({...o,id:uuid(),x:o.x+(pos?snap(pos[0])-b.x:Math.max(1,step())),y:o.y+(pos?snap(pos[1])-b.y:0)}));objs().push(...sel);refresh()}

$('dup').onclick=()=>copy(sel);

for(let k of ['x','y','z','yaw','scale','pitch']){

 let l=document.createElement('label');l.textContent=k.toUpperCase();let i=document.createElement('input');i.type='number';i.step='any';i.id='v'+k;l.append(i);$('fields').append(l);

 i.onchange=()=>{let v=i.valueAsNumber;if(!Number.isFinite(v)||k==='scale'&&v<=0)return refresh();mutate(o=>o[k]=v)}

}

function choose(o,shift){sel=!o?[]:shift?sel.includes(o)?sel.filter(x=>x!==o):[...sel,o]:[o];refresh()}

function scene(){

 let q=$('filter').value.toLowerCase();$('scene').replaceChildren();

 for(let o of objs()){if(!name(o).toLowerCase().includes(q))continue;let b=button($('scene'),(locks.has(o.id)?'🔒 ':'')+name(o),e=>choose(o,e.shiftKey));b.classList.toggle('on',sel.includes(o));b.ondblclick=()=>fit(o)}

}

$('filter').oninput=scene;

function refresh(){

 $('save').disabled=!doc;$('apply').disabled=!doc||base===null||!dirty;$('undo').disabled=!past.length;$('redo').disabled=!future.length;

 $('title').textContent=sel.length===1?name(active()):sel.length+' selected';

 for(let k of ['lock','dup','focus'])$(k).disabled=!sel.length;

 for(let k of ['del','rot','ax','ay'])$(k).disabled=!editable()||(k.startsWith('a')&&sel.length<2);

 $('lock').textContent=sel.length&&!editable()?'Unlock':'Lock';

 for(let i of $('fields').querySelectorAll('input')){let k=i.id.slice(1);i.disabled=sel.length!==1||!editable();i.value=sel.length===1?+(active()[k]??(k==='scale'?1:0)).toFixed(4):''}

 scene();draw()

}



function draw(){

 handles=[];g.clearRect(0,0,cv.width,cv.height);if(!doc){g.fillStyle='#f2cd96';g.font='16px system-ui';g.fillText('Load a saved Bell Crossing project to start',24,48);return}

 let w=doc.plane.width*z,h=doc.plane.depth*z;

 g.fillStyle='#907353';g.fillRect(cx-w/2,cy-h/2,w,h);

 let unit=10**Math.ceil(Math.log10(28/z))*z;g.strokeStyle='#fff2';g.beginPath();

 for(let x=cx%unit;x<cv.width;x+=unit){g.moveTo(x,0);g.lineTo(x,cv.height)}

 for(let y=cy%unit;y<cv.height;y+=unit){g.moveTo(0,y);g.lineTo(cv.width,y)}g.stroke();

 for(let o of objs()){

 let [x,y]=screen(o),[a,b]=dims(o).map(n=>Math.max(4,n*z));

 g.save();g.translate(x,y);g.rotate((o.yaw||0)*Math.PI/180);g.fillStyle=o.roadType?'#464444':'#c8d7c2';g.fillRect(-a/2,-b/2,a,b);

 g.strokeStyle=sel.includes(o)?'#ffcd68':locks.has(o.id)?'#ff9090':'#273439';g.lineWidth=sel.includes(o)?3:1;g.strokeRect(-a/2,-b/2,a,b);g.restore()

 }

 if(sel.length===1&&editable()){

 let o=active(),[x,y]=screen(o),[a,b]=dims(o).map(n=>Math.min(150,Math.max(44,n*z/2+16)));

 for(let [k,u,v,c] of [['X',a,0,'#ff7777'],['Y',0,b,'#83eda2'],['Z',0,-b,'#80caff'],['↻',-a,0,'#ffc477'],['S',a,b,'white']]){

 handles.push({k,x:x+u,y:y+v});g.strokeStyle=c;g.beginPath();g.moveTo(x,y);g.lineTo(x+u,y+v);g.stroke();g.fillStyle=c;g.fillRect(x+u-10,y+v-10,20,20);g.fillStyle='#102126';g.font='bold 13px system-ui';g.fillText(k,x+u-5,y+v+5)

 }}

 if(gesture?.k==='box'){g.strokeStyle='#abeaff';g.strokeRect(gesture.x,gesture.y,gesture.dx,gesture.dy)}

}

cv.oncontextmenu=e=>e.preventDefault();

cv.onpointerdown=e=>{

 if(!doc||gesture)return;cv.focus();cv.setPointerCapture(e.pointerId);

 let x=e.offsetX,y=e.offsetY,h=handles.find(t=>Math.hypot(x-t.x,y-t.y)<13),k=e.button?'pan':h?.k;

 if(!k){

 let hit=objs().findLast(o=>{let [u,v]=screen(o),[a,b]=dims(o),r=(o.yaw||0)*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return Math.abs((x-u)*c+(y-v)*s)<=Math.max(4,a*z/2)&&Math.abs((y-v)*c-(x-u)*s)<=Math.max(4,b*z/2)});

 if(hit&&e.shiftKey)return choose(hit,true);

 if(!hit||!sel.includes(hit))choose(hit,false);

 k=hit?'move':'box'

 }

 if(!['box','pan'].includes(k)&&!editable())return;

 gesture={x,y,cx,cy,k,dx:0,dy:0,before:state(),orig:sel.map(o=>({...o}))}

};

cv.onpointermove=e=>{

 last=wp(e.offsetX,e.offsetY);let t=gesture;if(!t)return;

 let dx=t.dx=e.offsetX-t.x,dy=t.dy=e.offsetY-t.y;

 if(!t.changed&&Math.hypot(dx,dy)<3)return;t.changed=true;

 if(t.k==='pan'){cx=t.cx+dx;cy=t.cy+dy}

 else if(t.k!=='box')sel.forEach((o,i)=>{

 let a=t.orig[i],[x,y]=screen(a);

 if(['X','move'].includes(t.k))o.x=a.x+snap(dx/z);

 if(['Y','move'].includes(t.k))o.y=a.y+snap(dy/z);

 if(t.k==='Z')o.z=(a.z||0)+snap(-dy/z);

 if(t.k==='S')o.scale=Math.max(.01,Math.round((a.scale||1)*100*Math.hypot(e.offsetX-x,e.offsetY-y)/Math.max(1,Math.hypot(t.x-x,t.y-y)))/100);

 if(t.k==='↻'){let r=(Math.atan2(e.offsetY-y,e.offsetX-x)-Math.atan2(t.y-y,t.x-x))*180/Math.PI,q=e.shiftKey?45:1;o.yaw=Math.round(((a.yaw||0)+r)/q)*q}

 });

 draw()

};

cv.onpointerup=()=>{

 let t=gesture;gesture=null;if(!t?.changed)return;

 if(t.k==='box')sel=objs().filter(o=>{let [x,y]=screen(o);return (x-t.x)*(x-t.x-t.dx)<=0&&(y-t.y)*(y-t.y-t.dy)<=0});

 else if(t.k!=='pan')checkpoint(t.before);refresh()

};

function cancel(){if(!gesture)return;sel.forEach((o,i)=>{if(gesture.orig[i]){for(let k of Object.keys(o))delete o[k];Object.assign(o,gesture.orig[i])}});gesture=null;refresh()}

cv.onpointercancel=cancel;

cv.onwheel=e=>{e.preventDefault();if(gesture)return;let [x,y]=wp(e.offsetX,e.offsetY);z=Math.min(300,Math.max(.02,z*(e.deltaY>0?.85:1.18)));cx=e.offsetX-x*z;cy=e.offsetY-y*z;draw()};

window.addEventListener('keydown',e=>{

 if(!dlg.open){

 if(e.target.matches('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return;

 if(e.altKey&&!e.ctrlKey){let id=({w:'launch',g:'grid',f:'fit'})[e.key.toLowerCase()];if(id){e.preventDefault();$(id).click()}}

 return

 }e.stopImmediatePropagation();if(root.activeElement?.matches('input,select'))return;

 let k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;

 if(gesture){e.preventDefault();if(k==='escape')cancel();return}

 let id=ctrl?({z:e.shiftKey?'redo':'undo',d:'dup',s:'save'})[k]:({f:'focus',r:'rot',k:'lock',delete:'del',home:'all'})[k];

 if(id){e.preventDefault();$(id).click();return}

 if(ctrl&&k==='c'){clipboard=structuredClone(sel);e.preventDefault()}

 if(ctrl&&k==='v'){copy(clipboard,last);e.preventDefault()}

 let axis=({arrowup:['y',-1],arrowdown:['y',1],arrowleft:['x',-1],arrowright:['x',1],pageup:['z',1],pagedown:['z',-1]})[k];

 if(axis){e.preventDefault();mutate(o=>o[axis[0]]=(o[axis[0]]||0)+axis[1]*step()*(e.shiftKey?10:1))}

},true);

refresh()

})();
