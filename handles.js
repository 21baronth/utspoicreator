(()=>{
 const q=s=>document.querySelector(s),map=q('#map3d');
 if(!map||q('#bcNative3D'))return;
 const host=document.createElement('div');host.id='bcNative3D';
 host.style.cssText='position:fixed;pointer-events:none;z-index:1000;overflow:hidden';
 const root=host.attachShadow({mode:'open'});document.body.append(host);
 root.innerHTML=`<style>
 :host{font:12px system-ui;color:#fff}button{pointer-events:auto;touch-action:none;user-select:none;cursor:grab;box-sizing:border-box;font:bold 13px system-ui;color:#101918;background:var(--c,#fff);border:1px solid #111b;box-shadow:0 1px 5px #0008;border-radius:7px;position:absolute;width:28px;height:28px;transform:translate(-50%,-50%);padding:0}
 button:hover{outline:2px solid white}button:active{cursor:grabbing}button:focus-visible{outline:2px solid white}
 #tool{position:absolute;left:12px;top:12px;display:flex;align-items:center;gap:6px}
 #tool button{position:static;transform:none;width:auto;height:30px;padding:0 10px;background:#1a2425eb;color:#fff;cursor:pointer}
 #tool button[aria-pressed=true]{background:#efbb73;color:#182326}
 #status{color:#fff;background:#111d20e8;padding:6px 9px;border-radius:5px;font:12px system-ui;max-width:46vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #pivot{position:absolute;width:0;height:0}
 .arm{position:absolute;height:3px;transform-origin:left center;box-shadow:0 0 2px #000;top:-1.5px}
 #center{width:18px;height:18px;border-radius:50%;cursor:move;background:#16282bee;color:white;border:2px solid white}
 [hidden]{display:none!important}
 </style><div id="tool"><button id="switch" aria-pressed="true">3D handles</button><span id="status"></span></div><div id="pivot" hidden><button id="center" title="Reposition handles only" aria-label="Move handle pad">·</button></div>`;
 const get=id=>root.getElementById(id),pivot=get('pivot'),status=get('status'),toggle=get('switch');
 const defs=[
 ['x','X','#ff8077',62,0,/^x\s*\(m\)/i,'Move X'],
 ['y','Y','#7ce3a2',-46,43,/^y\s*\(m\)/i,'Move Y'],
 ['z','Z','#7dbaff',0,-62,/^z\s*\(m\)/i,'Elevation'],
 ['yaw','↻','#ffce66',-54,-31,/^yaw\b/i,'Rotate yaw'],
 ['scale','S','#fff',47,47,/^scale$/i,'Uniform scale']];
 let enabled=true,pos=null,drag=null,rect,fields={},lastClick=null;
 const selected=()=>q('button.object[aria-pressed="true"]');
 const label=()=>q('#details h2')?.textContent||'Selection';
 function find(){
 const found={};
 for(let i of document.querySelectorAll('#details label input[type=number]')){
 if(i.disabled||i.readOnly||!Number.isFinite(i.valueAsNumber))continue;
 const d=defs.find(a=>a[5].test(i.closest('label').textContent.trim()));
 if(d)found[d[0]]=i
 }
 return found
 }
 function locate(x,y){
 if(!rect)return;
 pos=[Math.max(76,Math.min(rect.width-82,x)),Math.max(126,Math.min(rect.height-92,y))];
 pivot.style.left=pos[0]+'px';pivot.style.top=pos[1]+'px'
 }
 function sync(){
 let r=map.getBoundingClientRect();
 host.hidden=document.body.classList.contains("walking")||map.hidden||!r.width||!r.height||q('#view-toggle')?.getAttribute('aria-pressed')==='false'||!!q('dialog[open]');
 if(host.hidden)return;
 rect=r;
 get("tool").style.left=document.body.dataset.layout==="canvas"?"120px":"12px";
 Object.assign(host.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
 if(drag)return;
 fields=find();let valid=!!(fields.x&&fields.y);
 pivot.hidden=!enabled||!valid;status.hidden=!enabled;
 status.textContent=valid?label()+' · Drag an axis · Shift for fine movement':'Select an object';
 for(let [k] of defs){get(k).hidden=get('arm'+k).hidden=!fields[k]}
 locate(...(pos||[r.width-105,r.height/2]))
 }
 toggle.onclick=()=>{enabled=!enabled;toggle.setAttribute('aria-pressed',enabled);sync()};
 function begin(e,key,ux,uy){
 if(e.button!==0||drag)return;
 e.preventDefault();e.stopPropagation();
 let i=find()[key];if(key!=='center'&&!i)return;
 const b=e.currentTarget;b.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,key,i,b,ux,uy,x:e.clientX,y:e.clientY,pos,initial:i?.valueAsNumber,value:i?.valueAsNumber,sel:selected(),name:label()};
 }
 function move(e){
 if(!drag||drag.id!==e.pointerId)return;
 let t=drag,dx=e.clientX-t.x,dy=e.clientY-t.y;
 if(t.key==='center'){locate(t.pos[0]+dx,t.pos[1]+dy);return}
 let dist=dx*t.ux+dy*t.uy;
 let fine=e.shiftKey,grid=Number(q('#snap')?.value)||0;
 let unit=fine?.01:grid||.01,delta=Math.round(dist*(fine?.0025:.04)/unit)*unit;
 if(t.key==='yaw')delta=Math.round(dx*(fine?.1:1)/(e.ctrlKey?15:1))*(e.ctrlKey?15:1);
 if(t.key==='scale')delta=dist*(fine?.001:.01);
 const min=t.i.min===''?-Infinity:+t.i.min,max=t.i.max===''?Infinity:+t.i.max;
 t.value=Math.max(min,Math.min(max,+(t.initial+delta).toFixed(5)));
 status.textContent=t.key.toUpperCase()+'  '+t.value+(t.key==='yaw'?'°':t.key==='scale'?'×':' m')+' · Release to apply · Esc cancels';
 }
 function end(cancel){
 const t=drag;if(!t)return;drag=null;
 if(t.b.hasPointerCapture(t.id))t.b.releasePointerCapture(t.id);
 if(t.key==='center'){if(cancel)locate(...t.pos);return}
 if(!cancel&&t.value!==t.initial&&t.sel===selected()&&t.i===find()[t.key]&&t.i.valueAsNumber===t.initial&&label()===t.name){
 t.i.value=String(t.value);
 t.i.dispatchEvent(new Event('input',{bubbles:true}));
 if(t.i.isConnected)t.i.dispatchEvent(new Event('change',{bubbles:true}));
 }
 sync()
 }
 function bind(b,k,x=0,y=0){
 b.onpointerdown=e=>begin(e,k,x,y);b.onpointermove=move;
 b.onpointerup=e=>{if(drag?.id===e.pointerId){move(e);end(false)}};
 b.onpointercancel=b.onlostpointercapture=()=>{if(drag?.b===b)end(true)}
 }
 for(let [k,s,c,x,y,re,name] of defs){
 const len=Math.hypot(x,y),line=document.createElement('span'),b=document.createElement('button');
 line.className='arm';line.id='arm'+k;line.style.cssText='background:'+c+';width:'+len+'px;transform:rotate('+Math.atan2(y,x)+'rad)';
 b.id=k;b.textContent=s;b.style.cssText='--c:'+c+';left:'+x+'px;top:'+y+'px';
 b.title=name+(k==='yaw'?' · Drag horizontally · Ctrl snaps to 15°':' · Drag along the arm');b.setAttribute('aria-label',name);
 pivot.insertBefore(line,get('center'));pivot.append(b);bind(b,k,x/len,y/len)
 }
 bind(get('center'),'center');
 map.addEventListener('pointerdown',e=>{lastClick=e.button===0?[e.clientX,e.clientY]:null},true);
 map.addEventListener('pointerup',e=>{
 if(lastClick&&Math.hypot(e.clientX-lastClick[0],e.clientY-lastClick[1])<5){
 const r=map.getBoundingClientRect();sync();locate(e.clientX-r.left,e.clientY-r.top);requestAnimationFrame(sync)}
 lastClick=null
 },true);
 window.addEventListener('keydown',e=>{if(drag&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end(true)}},true);
 window.addEventListener('blur',()=>end(true));
 new ResizeObserver(sync).observe(map);
 const observer=new MutationObserver(()=>requestAnimationFrame(sync));
 observer.observe(q('#details')?.parentElement||map.parentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed','disabled']});
 observer.observe(map,{attributes:true,attributeFilter:['hidden','style','class']});
 document.addEventListener('scroll',sync,true);window.addEventListener('resize',sync);setInterval(sync,500);sync();
})();
