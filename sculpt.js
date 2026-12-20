// The native desert template is 3 x 4 components with 15 quads each.
(() => {
  const cache=new WeakMap(), W=46, H=61, zero=()=>Array(W*H).fill(0);
  const eligible=s=>!s.stockTile && !s.holes?.length && s.plane.width===45 && s.plane.depth===60;
  function tile(scene) {
    const grid=scene.sculpt;
    if (!grid) return poiStock.get(scene.stockTile);
    if (!cache.has(grid)) {
      const bytes=new Uint8Array(grid.length*2), data=new DataView(bytes.buffer);
      grid.forEach((v,i)=>data.setInt16(i*2,v,true));
      cache.set(grid,{width:45,depth:60,cols:W,rows:H,roads:[],anchors:[],meshes:[],
        name:"Sculpted desert",id:'sculpt-'+crypto.randomUUID(),heights:btoa(String.fromCharCode(...bytes)),
        zRange:[Math.min(...grid)/100,Math.max(...grid)/100]});
    }
    return cache.get(grid);
  }
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function paint(src,start,end,{mode,radius,power,target,edge,step=50}) {
    const out=src.slice(), dx=end.x-start.x,dy=end.y-start.y, n=dx*dx+dy*dy;
    for(let j=1;j<H-1;j++) for(let i=1;i<W-1;i++) {
      const k=j*W+i,x=i-22.5-start.x,y=j-30-start.y;
      const t=clamp((x*dx+y*dy)/(n||1),0,1);
      const r=mode==="pad" ? 1-edge+Math.hypot(x-clamp(x,Math.min(dx,0),Math.max(dx,0)),
        y-clamp(y,Math.min(dy,0),Math.max(dy,0)))/radius : Math.hypot(x-t*dx,y-t*dy)/radius;
      if(r>=1)continue;
      const a=clamp((1-r)/edge,0,1), weight=a*a*(3-2*a);
      const z=src[k],avg=(src[k-1]+src[k+1]+src[k-W]+src[k+W])/4;
      let delta;
      switch(mode) {
        case 'raise':delta=power;break;
        case 'lower':delta=-power;break;
        case 'pad':
        case 'flatten':delta=target-z;break;
        case 'terrace':delta=Math.round(z/step)*step-z;break;
        case 'restore':delta=-z;break;
        case 'smooth':delta=(avg-z)*Math.min(1,power/50);break;
        case 'erosion':{
          const diff=[-1,1,-W,W].map(d=>src[k+d]-z);
          delta=diff.reduce((sum,v)=>sum+Math.sign(v)*Math.max(0,Math.abs(v)-35),0)/5*Math.min(1,power/50);
          break;
        }
        case 'ramp':delta=start.z*100*(1-t)+target*t-z;break;
        default:throw Error('Unknown terrain brush');
      }
      out[k]=clamp(Math.round(z+weight*delta),-2000,2000);
    }
    return out;
  }
  function slopes(ctx,grid,x,y,scale){
    if(!grid)return;
    for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){
      const k=j*W+i,a=grid[k],b=grid[k+1],c=grid[k+W],d=grid[k+W+1];
      const grade=Math.max(Math.hypot(b-a,c-a),Math.hypot(c-d,b-d));
      if(grade<8)continue;
      ctx.fillStyle=grade<15?"#ffd16b66":grade<30?"#f583446e":"#f33858a1";
      ctx.fillRect(x+i*scale,y+j*scale,scale+.2,scale+.2);
    }
  }
  function install(api) {
    const $=id=>document.getElementById(id),bar=$('sculpt-bar'),toggle=$('sculpt-open');
    const overlay=$('sculpt-ring'),ctx=overlay.getContext('2d');
    let drag=null;
    const options=()=>({mode:$('brush').value,radius:+$('radius-m').value,
      power:+$('power-cm').value,target:Math.round(100*+$('target-m').value),edge:+$('falloff').value/100,
      step:Math.round(100*+$('terrace-m').value)});
    function sync(){
      const o=options();
      $('power-cm').parentElement.hidden=!['raise','lower','smooth','erosion'].includes(o.mode);
      $('target-m').parentElement.hidden=!['flatten','ramp','pad'].includes(o.mode);
      $('terrace-m').parentElement.hidden=o.mode!=='terrace';
      $('brush-tip').textContent=o.mode==='ramp'?'Drag from ground to target height.':
        o.mode==='pad'?'Drag opposite corners. Soft edge '+(o.edge*o.radius).toFixed(1)+' m.':
        o.mode==='terrace'?'Round terrain to the nearest step.':
        o.mode==='flatten'?'Click or drag to level. Shift-click samples height.':
        o.mode==='erosion'?'Soften steep banks.': 'Drag to paint. Ctrl+Z undoes a stroke.';
      for(const input of bar.querySelectorAll('input[type=range]'))input.nextElementSibling.value=input.value;
    }
    bar.oninput=bar.onchange=sync;sync();
    $('slope-map').onchange=()=>{
      $('slope-key').hidden=!$('slope-map').checked;
      if($('slope-map').checked && $('map').hidden)$('view-toggle').click();
      api.draw();
    };
    function clear(){ctx.clearRect(0,0,overlay.width,overlay.height)}
    function ring(p) {
      clear();if(!p)return;
      overlay.width=overlay.clientWidth;overlay.height=overlay.clientHeight;
      const opts=drag?.opts??options();
      const path=(points,dash=false)=>{
        ctx.beginPath();ctx.setLineDash(dash?[4,4]:[]);
        for(const [x,y] of points){
          const v=api.project(x,y);if(v)ctx.lineTo(...v);
        }
        ctx.lineWidth=4;ctx.strokeStyle='#332514aa';ctx.stroke();
        ctx.lineWidth=2;ctx.strokeStyle=dash?'#a2ffeb':'#ffcf74';ctx.stroke();
      };
      if(drag && opts.mode==='pad'){
        const a=drag.start;
        path([[a.x,a.y],[a.x,p.y],[p.x,p.y],[p.x,a.y],[a.x,a.y]]);
      }else{
        for(const r of [opts.radius,opts.radius*(1-opts.edge)])if(r>.05)
          path(Array.from({length:65},(_,i)=>[p.x+r*Math.cos(i*Math.PI/32),p.y+r*Math.sin(i*Math.PI/32)]),r!==opts.radius);
        if(drag && opts.mode==='ramp')path([[drag.start.x,drag.start.y],[p.x,p.y]],true);
      }
      const z=api.height(p),delta=(dx,dy)=>api.height({x:clamp(p.x+dx,-22.5,22.5),y:clamp(p.y+dy,-30,30)})-z;
      let text=z.toFixed(2)+' m · '+Math.hypot(delta(.5,0)-delta(-.5,0),delta(0,.5)-delta(0,-.5)).toFixed(0)+'% slope';
      if(drag){
        const dx=Math.abs(p.x-drag.start.x),dy=Math.abs(p.y-drag.start.y),run=Math.hypot(dx,dy);
        if(opts.mode==='pad')text+=' · '+dx.toFixed(1)+' × '+dy.toFixed(1)+' m';
        if(opts.mode==='ramp' && run>.05)text+=' · '+run.toFixed(1)+' m at '+((opts.target-drag.start.z*100)/run).toFixed(1)+'%';
      }
      $('brush-height').textContent=text;
    }
    function cancel(){
      if(drag){api.preview(null);drag=null}
      clear();
    }
    function close(){
      cancel();bar.hidden=true;toggle.setAttribute('aria-pressed','false');
      document.body.classList.remove('sculpting');api.draw();
    }
    toggle.onclick=()=>{
      if(!bar.hidden)return close();
      if(!eligible(api.scene()))return api.status('Sculpt needs a new 45 × 60 m plane without underground openings.');
      if(!api.ready())return api.status('Exit Walk or Interior and choose All levels before sculpting.');
      api.clearSelection();bar.hidden=false;toggle.setAttribute('aria-pressed','true');
      document.body.classList.add('sculpting');api.draw();api.status('Sculpt · outer edge stays at 0 m. Right-drag to orbit. Esc exits.');
    };
    $('sculpt-done').onclick=close;
    $('sculpt-reset').onclick=()=>{cancel();if(api.scene().sculpt)api.apply(zero(),$('follow-ground').checked,'Restore flat ground')};
    document.addEventListener('pointerdown',e=>{
      if(!bar.hidden && !bar.contains(e.target) && ![toggle,$('map'),$('map3d'),$('undo'),$('view-toggle'),$('fit')].includes(e.target))close();
    },true);
    document.addEventListener('keydown',e=>{
      if(bar.hidden)return;
      if(['Shift','Control','Meta'].includes(e.key))return;
      if(!drag && ['[',']'].includes(e.key) && !e.target.closest('input,select')){
        e.preventDefault();e.stopImmediatePropagation();
        const radius=$('radius-m');
        radius.value=+radius.value+(e.key==='['?-.5:.5);sync();clear();return;
      }
      if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();if(drag)cancel();else close()}
      else if(drag){e.stopImmediatePropagation();e.preventDefault()}
      else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z')clear();
      else if(!bar.contains(e.target))close();
    },true);
    for(const el of [$('map'),$('map3d')]){
      function point(e){
        const p=api.point(e.offsetX,e.offsetY);
        return p && Math.abs(p.x)<=22.5 && Math.abs(p.y)<=30 ? {...p,z:api.height(p)} : null;
      }
      function stroke(p){
        const d=drag, single=['ramp','pad'].includes(d.opts.mode);
        if(!single && d.last && Math.hypot(d.last.x-p.x,d.last.y-p.y)<Math.max(.4,d.opts.radius*.24))return;
        d.grid=paint(single?d.base:d.grid,single?d.start:(d.last||p),p,d.opts);
        d.last=p;api.preview(d.grid);
      }
      el.addEventListener('pointerdown',e=>{
        if(bar.hidden||e.button!==0)return;
        e.stopImmediatePropagation();e.preventDefault();
        if(!eligible(api.scene())||!api.ready())return close();
        const p=point(e);if(!p||drag)return;
        if(e.shiftKey){$('target-m').value=p.z.toFixed(2);api.status('Sampled '+p.z.toFixed(2)+' m for Flatten, Ramp and Level rectangle');return}
        if(options().mode==='terrace' && !$('terrace-m').reportValidity())return;
        if(!$('target-m').checkValidity()&&!$('target-m').parentElement.hidden)return $('target-m').reportValidity();
        const base=api.scene().sculpt||zero();
        drag={id:e.pointerId,base,grid:base,start:p,opts:options()};
        el.setPointerCapture(e.pointerId);
        if(!['ramp','pad'].includes(drag.opts.mode))stroke(p);
        ring(p);
      },true);
      el.addEventListener('pointermove',e=>{
        if(bar.hidden||(!drag&&e.buttons))return;
        e.stopImmediatePropagation();
        const p=point(e);if(drag&&drag.id===e.pointerId&&p)stroke(p);
        ring(p);
      },true);
      el.addEventListener('pointerup',e=>{
        if(!drag||drag.id!==e.pointerId)return;
        e.stopImmediatePropagation();
        const d=drag;
        if(!d.last && ['ramp','pad'].includes(d.opts.mode)){
          const end=point(e);
          if(end && Math.hypot(end.x-d.start.x,end.y-d.start.y)>.05)stroke(end);
        }
        drag=null;api.preview(null);
        if(d.grid.some((z,i)=>z!==d.base[i]))api.apply(d.grid,$('follow-ground').checked,'Sculpt · '+d.opts.mode);
        ring(point(e));
      },true);
      el.addEventListener('pointercancel',cancel);
      el.addEventListener('lostpointercapture',()=>{if(drag)cancel()});
      el.addEventListener('pointerleave',clear);
      el.addEventListener('wheel',clear);
    }
    return {close};
  }
  window.poiSculpt={install,tile,paint,eligible,slopes};
})();
