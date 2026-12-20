(()=>{
 const q=s=>document.querySelector(s),map=q('#map3d');
 const controls=window.poiHandleController;
 if(!map||!controls||q('#bcNative3D'))return;
 const host=document.createElement('div');host.id='bcNative3D';
 host.style.cssText='position:fixed;pointer-events:none;z-index:1000;overflow:hidden';
 const root=host.attachShadow({mode:'open'});document.body.append(host);
 root.innerHTML=`<style>
 :host{font:12px system-ui;color:#fff}button{pointer-events:auto;touch-action:none;user-select:none;cursor:grab;box-sizing:border-box;font:bold 13px system-ui;color:#101918;background:var(--c,#fff);border:1px solid #111b;box-shadow:0 1px 5px #0008;border-radius:7px;position:absolute;width:28px;height:28px;transform:translate(-50%,-50%);padding:0}
 button:hover{outline:2px solid white}button:active{cursor:grabbing}button:focus-visible{outline:2px solid white}
 #tool{position:absolute;left:12px;top:12px;display:flex;align-items:center;gap:6px}
 #tool button{position:static;transform:none;width:auto;height:30px;padding:0 10px;background:#1a2425eb;color:#fff;cursor:pointer}
 #tool button[aria-pressed=true]{background:var(--hot,#efbb73);color:var(--on-hot,#182326)}
 #status{color:#fff;background:#111d20e8;padding:6px 9px;border-radius:5px;font:12px system-ui;max-width:46vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #pivot{position:absolute;width:0;height:0}
 .arm{position:absolute;height:3px;transform-origin:left center;box-shadow:0 0 2px #000;top:-1.5px}
 #center{width:22px;height:22px;border-radius:50%;cursor:move;background:radial-gradient(circle at 35% 30%,#fff,#bbd9d5 36%,#4d7077 72%,#142428);border:2px solid white;box-shadow:0 0 0 2px #172127,0 2px 6px #0009}
 #center:active{cursor:grabbing;outline:3px solid #ffbe60}
 [hidden]{display:none!important}
 </style><div id="tool"><button id="switch" aria-pressed="true">3D handles</button><span id="status"></span></div><div id="pivot" hidden><button id="center" title="Drag selection on the XY plane · Shift for fine movement" aria-label="Move selection on XY plane"></button></div>`;
 const get=id=>root.getElementById(id),pivot=get('pivot'),status=get('status'),toggle=get('switch');

 const defs=[
   ["x","X","#ff8077",62,0,"View X / right"],
   ["y","Y","#7ce3a2",0,62,"View Y / toward camera"],
   ["z","Z","#7dbaff",0,-62,"Z / elevation"],
   ["yaw","↻","#ffce66",-54,-31,"Rotate yaw"],
   ["scale","S","#fff",47,47,"Uniform scale"]
 ];
 let enabled=true,drag=null;
 function sync(){
   const r=map.getBoundingClientRect();
   host.hidden=map.hidden || !r.width || !r.height || document.body.classList.contains("walking") || document.body.classList.contains("ruler-on") ||
     !!q("dialog[open]") || !!q("#bcWorkshop")?.shadowRoot?.querySelector("dialog[open]");
   if(host.hidden)return;
   Object.assign(host.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
   const anchor=enabled && controls.anchor();
   const [x,y]=anchor ? anchor.screen : [-1,-1];
   const visible=anchor && x>=0 && x<=r.width && y>=0 && y<=r.height;
   pivot.hidden=!visible && !drag;
   status.hidden=!enabled;
   if(!drag) status.textContent=visible ? anchor.name+" · Drag sphere to move · Shift for fine control" : "Select an object";
   const tool=get("tool");
   tool.style.left=document.body.dataset.layout==="canvas" ? "120px" : "12px";
   tool.style.top=visible && y<120 && x<tool.offsetLeft+tool.offsetWidth+80 ? "auto" : "12px";
   tool.style.bottom=tool.style.top==="auto" ? "42px" : "auto";
   if(!anchor)return;
   const label=anchor.elevation ? "Move selection horizontally and vertically in this elevation" : "Move selection on XY plane";
   get("center").title=label+" · Shift for fine movement";
   get("center").setAttribute("aria-label",label);
   pivot.style.left=x+"px";
   pivot.style.top=y+"px";
   get("scale").hidden=get("armscale").hidden=!anchor.scale;
 }
 controls.sync=sync;
 toggle.onclick=()=>{
   enabled=!enabled;
   toggle.setAttribute("aria-pressed",String(enabled));
   sync();
 };
 function begin(e,key,ux,uy){
   if(e.button!==0 || drag)return;
   e.preventDefault();
   e.stopPropagation();
   const r=map.getBoundingClientRect();
   if(!controls.begin(key,e.clientX-r.left,e.clientY-r.top))return;
   drag={id:e.pointerId,key,button:e.currentTarget,ux,uy,x:e.clientX,y:e.clientY};
   drag.button.setPointerCapture(e.pointerId);
 }
 function move(e){
   const t=drag;
   if(!t || e.pointerId!==t.id)return;
   const dx=e.clientX-t.x,dy=e.clientY-t.y;
   if(!t.started && Math.hypot(dx,dy)<2)return;
   t.started=true;
   const fine=e.shiftKey,dist=dx*t.ux+dy*t.uy;
   const step=fine ? .01 : Number(q("#snap").value)||.01;
   let delta=Math.round(dist*(fine ? .0025 : .04)/step)*step;
   if(t.key==="yaw"){
     const angle=e.ctrlKey ? 15 : 1;
     delta=Math.round(dx*(fine ? .1 : 1)/angle)*angle;
   }
   if(t.key==="scale")delta=dist*(fine ? .001 : .01);
   const r=map.getBoundingClientRect();
   const label=controls.move(e.clientX-r.left,e.clientY-r.top,delta,fine);
   if(label)status.textContent=label+" · Esc cancels";
 }
 function end(cancel){
   const t=drag;
   if(!t)return;
   drag=null;
   if(t.button.hasPointerCapture(t.id))t.button.releasePointerCapture(t.id);
   controls.end(cancel);
   sync();
 }
 function bind(button,key,x=0,y=0){
   button.onpointerdown=e=>begin(e,key,x,y);
   button.onpointermove=move;
   button.onpointerup=e=>{if(drag?.id===e.pointerId){move(e);end(false)}};
   button.onpointercancel=button.onlostpointercapture=e=>{if(drag?.id===e.pointerId)end(true)};
 }
 for(const [key,label,color,x,y,name] of defs){
   const len=Math.hypot(x,y),line=document.createElement("span"),b=document.createElement("button");
   line.className="arm";
   line.id="arm"+key;
   line.style.cssText="background:"+color+";width:"+len+"px;transform:rotate("+Math.atan2(y,x)+"rad)";
   b.id=key;b.textContent=label;
   b.style.cssText="--c:"+color+";left:"+x+"px;top:"+y+"px";
   b.title=name+(key==="yaw" ? " · Drag horizontally · Ctrl snaps to 15°" : " · Drag along the arm");
   b.setAttribute("aria-label",name);
   pivot.insertBefore(line,get("center"));
   pivot.append(b);
   bind(b,key,x/len,y/len);
 }
 bind(get("center"),"center");
 window.addEventListener("keydown",e=>{
   if(drag && e.key==="Escape"){
     e.preventDefault();
     e.stopImmediatePropagation();
     end(true);
   }
 },true);
 window.addEventListener("blur",()=>end(true));
 map.addEventListener("webglcontextlost",()=>end(true));
 new ResizeObserver(sync).observe(map);
 const observer=new MutationObserver(sync);
 observer.observe(map,{attributes:true,attributeFilter:["hidden"]});
 for (const dialog of [...document.querySelectorAll("dialog"),q("#bcWorkshop")?.shadowRoot?.querySelector("dialog")])
   if(dialog)observer.observe(dialog,{attributes:true,attributeFilter:["open"]});
 document.addEventListener("scroll",sync,true);
 window.addEventListener("resize",sync);
 sync();
})();
