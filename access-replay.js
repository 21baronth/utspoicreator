// Simplified, metre-scale clearance models for the planner. No scene objects
// are created. Forward is local +X, right +Y, height +Z.
const poiAccessReplay=(()=>{
  const A=poiAccess,rad=Math.PI/180;
  const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
  const shape=(colors,flat=false)=>({points:[],faces:[],colors,flat});
  const palette=[[.19,.74,.64],[.12,.32,.33],[.95,.87,.67],[.10,.20,.26],
    [.94,.42,.18],[.12,.15,.16],[.96,.82,.43],[.95,.24,.15],[.68,.74,.72]];
  const parkedPalette=palette.slice();
  parkedPalette[0]=parkedPalette[4]=[.9,.64,.29];
  parkedPalette[1]=[.36,.23,.16];
  function quad(g,a,b,c,d,color){
    g.faces.push([a,b,c,color],[a,c,d,color]);
  }
  function block(g,x,y,z,l,w,h,color,inset=0,shift=0){
    const n=g.points.length;
    for(const top of [0,1])for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      g.points.push([x+sx*(l/2-top*inset)+top*shift,y+sy*(w/2-top*inset*.42),z+top*h]);
    }
    quad(g,n,n+1,n+2,n+3,color);quad(g,n+7,n+6,n+5,n+4,color);
    for(let j=0;j<4;j++){
      const a=n+j,b=n+(j+1)%4;
      quad(g,a,a+4,b+4,b,color);
    }
  }
  function tire(){
    const g=shape([[.075,.09,.10],[.22,.25,.25],[.78,.78,.70],[.96,.61,.20]]);
    const n=20;
    for(const side of [-1,1]){
      const start=g.points.length;
      for(const [width,radius] of [[0,1],[.40,1],[.5,.9],[.51,.56],[.55,.49],[.56,.20],[.62,.20],[.62,0]]){
        for(let i=0;i<n;i++)g.points.push([radius*Math.cos(2*Math.PI*i/n),width*side,radius*Math.sin(2*Math.PI*i/n)]);
      }
      for(let k=0;k<7;k++)for(let j=0;j<n;j++){
        const a=start+k*n+j,b=start+k*n+(j+1)%n;
        const color=k<3?0:k===3?1:k===4?(j%4===0?1:2):3;
        if(side===1)quad(g,a,b,b+n,a+n,color);else quad(g,a,a+n,b+n,b,color);
      }
    }
    return g;
  }
  function shadow(){
    const g=shape([[.025,.035,.046]],true);
    g.opacity=.42;
    g.points.push([0,0,0]);
    for(let j=0;j<28;j++){
      const a=j*Math.PI/14;
      g.points.push([Math.cos(a),Math.sin(a),0]);
      g.faces.push([0,j+1,(j+1)%28+1]);
    }
    return g;
  }
  function body(m,colors=palette){
    const g=shape(colors),hood=shape(colors);
    const {width:w,length:l,height:h,base}=m,x=base/2;
    const van=["Hamster","Varan"].includes(m.name),bed=["Pickup","Bear","Farmer"].includes(m.name);
    const start=bed?x-l*.18:x-l*(van?.43:.32),end=x+l*(van?.40:.245);
    const roof=(start+end)/2,cab=end-start,belt=h*.61;
    block(g,x,0,m.clearance,l*.93,w*.71,h*.22,1);
    block(g,x,0,h*.32,l*.985,w*.92,belt-h*.32,0,.036);
    block(g,roof,0,belt,cab,w*.87,h*.33,3,van?.10:.26,-.065);
    block(g,roof-.06,0,h*.94,cab-(van?.12:.39),w*.83,h*.06,2,.025);
    for(const side of [-1,1]){
      block(g,x,side*w*.46,belt-.065,l*.95,.026,.05,2);
      block(g,roof,side*w*.407,belt,.085,.052,h*.34,1);
      block(g,end-.27,side*w*.47,belt+.04,.18,w*.075,.12,1);
      block(g,x+l*.49,side*w*.31,h*.45,.06,w*.20,.15,6);
      block(g,x-l*.49,side*w*.34,h*.42,.065,w*.14,.21,7);
      block(g,x+side*(l/2-.06),0,h*.32,.12,w*.96,.115,8);
    }
    if(bed){
      const tail=x-l*.48;
      block(g,(start+tail)/2,0,belt,start-tail,w*.80,.012,1);
      for(const s of [-1,1])block(g,(start+tail)/2,s*w*.42,belt,start-tail,.075,.085,0);
    }
    block(g,x+l*.495,0,h*.415,.044,w*.39,h*.13,5);
    const length=x+l*.47-end;
    block(hood,end+length/2,0,belt-.01,length,w*.83,.04,0,.018);
    if(length>.25)for(const side of [-1,1]){
      block(hood,end+length/2,side*w*.31,belt+.0305,length*.96,.024,.009,1);
      block(hood,end+length/2,side*w*.29,belt+.0305,length*.96,.032,.008,2);
    }
    return {g,hood,seat:end-Math.min(.8,cab*.34)};
  }
  function trailer(colors=palette){
    const g=shape(colors);
    block(g,1.72,0,.39,3.55,.16,.14,1);
    block(g,.28,0,.56,3.63,1.98,.14,4);
    block(g,.28,0,.70,3.52,1.86,.03,5);
    for(const s of [-1,1]){
      block(g,.28,s*.965,.70,3.64,.085,.78,4);
      block(g,.28,s*.965,1.48,3.65,.11,.055,2);
      block(g,.28+s*1.77,0,.70,.08,1.88,.76,4);
      block(g,-1.545,s*.72,.65,.05,.25,.16,7);
      block(g,0,s*1.1,.81,1.15,.26,.065,8);
      for(const x of [-1.42,.28,1.98])block(g,x,s*1.01,.68,.065,.045,.82,8);
    }
    return g;
  }
  function tracks(env,drive,plan){
    const g=shape([[.54,1,.88],[1,.76,.34],[1,.33,.21],[.49,.78,1]],true);
    const vertex=p=>g.points.push([p.x,p.y,env.height(p)+.09]);
    for(const tow of plan.trailer?[false,true]:[false]){
      let last=null;
      for(const f of drive.frames){
        const p=tow?f.axle:f.p,t=tow?f.towHeading:p.heading;
        const i=g.points.length;
        vertex(A.offset(p,t,0,-.067));vertex(A.offset(p,t,0,.067));
        if(last!==null)quad(g,last,last+1,i+1,i,f.issues.length?2:tow?1:0);
        last=i;
      }
    }
    for(const row of plan.parking)for(const {poly} of A.lot(row).bays)for(let j=0;j<4;j++){
      const a={x:poly[j][0],y:poly[j][1]},b={x:poly[(j+1)%4][0],y:poly[(j+1)%4][1]};
      const t=A.angle(a,b),i=g.points.length;
      for(const p of [a,b])for(const s of [-1,1])vertex(A.offset(p,t,0,s*.045));
      quad(g,i,i+1,i+3,i+2,3);
    }
    return g;
  }
  function camera(eye,heading,pitch,verticalFov=43){
    const c=Math.cos(heading),s=Math.sin(heading),v=Math.sin(pitch),h=Math.cos(pitch);
    // Match the game's left-handed basis. Looking along +X, +Y is right.
    return {eye,verticalFov,right:[-s,c,0],up:[-c*v,-s*v,h],forward:[c*h,s*h,v]};
  }
  // Raise the chase camera over roofs and crests between the car and eye.
  // A ray against each rotated footprint gives its nearest obstructing edge.
  function sightline(env,center,z,yaw,range,pitch){
    const dx=-Math.cos(yaw),dy=-Math.sin(yaw);
    for(const b of env.obstacles){
      if(b.high<z||b.left>center.x+range||b.right<center.x-range||
          b.top>center.y+range||b.bottom<center.y-range)continue;
      const c=Math.cos(b.t),s=Math.sin(b.t),x=center.x-b.center.x,y=center.y-b.center.y;
      let enter=0,exit=range;
      for(const [p,d,span] of [[x*c+y*s,dx*c+dy*s,b.w/2+.38],[y*c-x*s,dy*c-dx*s,b.h/2+.38]]){
        if(Math.abs(d)<1e-7){if(Math.abs(p)>span)exit=-1;continue;}
        const u=(-span-p)/d,v=(span-p)/d;
        enter=Math.max(enter,Math.min(u,v));exit=Math.min(exit,Math.max(u,v));
      }
      if(enter>exit||exit<.2||b.low>z+range)continue;
      pitch=Math.max(pitch,Math.min(Math.atan2(b.high+.9-z,enter),Math.acos(enter/range)));
    }
    for(let d=1;d<range*Math.cos(pitch);d+=1){
      const rise=env.height({x:center.x+d*dx,y:center.y+d*dy})+.45-z;
      pitch=Math.max(pitch,Math.atan2(rise,d));
    }
    return Math.min(1.4,pitch);
  }
  function interpolate(a,b,t){
    if(!t||!b)return a;
    const lerp=(x,y)=>x+(y-x)*t;
    const point=(p,q)=>({x:lerp(p.x,q.x),y:lerp(p.y,q.y)});
    const p={...point(a.p,b.p),s:lerp(a.p.s,b.p.s),heading:a.p.heading+wrap(b.p.heading-a.p.heading)*t};
    const result={p,nose:point(a.nose,b.nose),vehicle:{grade:lerp(a.vehicle.grade,b.vehicle.grade)}};
    if(a.axle){
      result.axle=point(a.axle,b.axle);result.hitch=point(a.hitch,b.hitch);
      result.towHeading=a.towHeading+wrap(b.towHeading-a.towHeading)*t;
    }
    return result;
  }
  function create(env,plan,drive){
    const m=A.profiles[plan.profile],truck=body(m),wheel=tire(),tow=plan.trailer&&trailer();
    const strip=tracks(env,drive,plan),shade=shadow();
    const stationary=parkedParts(env,drive.reservations??[]);
    const frames=drive.frames;
    const wheels=m.height>2.7?.49:m.height<1.8?.32:.392;
    const centerOf=p=>A.offset(p,p.heading,tow?-.9:m.base/2);
    let angles=[],key;
    function clearance(index,options,range){
      const next=[options.range,options.yaw,options.pitch].join("/");
      if(key!==next){key=next;angles=[];}
      let pitch=options.pitch;
      // Anticipate walls and release the higher angle gradually after passing.
      for(let i=Math.max(0,index-16);i<=Math.min(frames.length-1,index+16);i++){
        if(angles[i]===undefined){
          const p=frames[i].p,center=centerOf(p);
          angles[i]=sightline(env,center,env.height(center)+m.height*.49,p.heading+options.yaw,range,options.pitch);
        }
        pitch=Math.max(pitch,angles[i]-Math.abs(index-i)*.067);
      }
      return pitch;
    }
    function sample(index,options,progress=0){
      const f=interpolate(frames[index],frames[index+1],progress);
      const before=frames[Math.max(0,index-1)],after=frames[Math.min(frames.length-1,index+1)];
      const {p}=f,t=p.heading;
      const parts=[{shape:strip,position:[0,0,0]}];
      const curvature=wrap(after.p.heading-before.p.heading)/Math.max(.001,after.p.s-before.p.s);
      const steer=Math.max(-.83,Math.min(.83,Math.atan(curvature*m.base)));
      const attitude=(z,slope)=>poiProject.tiltMatrix(Math.atan(z/100)/rad,-Math.atan(slope/100)/rad);
      const chassis=(origin,yaw,grade,track)=>{
        const z=env.height(origin)+.045;
        const cross=100*(env.height(A.offset(origin,yaw,0,track/2))-env.height(A.offset(origin,yaw,0,-track/2)))/track;
        return {position:[origin.x,origin.y,z],yaw,tilt:attitude(grade,cross)};
      };
      const car=chassis(p,t,f.vehicle.grade,m.track);
      const shadows=[];
      const contact=(center,yaw,grade,track,rx,ry)=>{
        const pose=chassis(center,yaw,grade,track);
        pose.position[2]+=.017;
        shadows.push({shape:shade,...pose,scale:[rx,ry,1]});
      };
      const axle=(a,yaw,track,r,turn=0)=>{
        for(const s of [-1,1]){
          const w=A.offset(a,yaw,0,s*track/2);
          contact(w,yaw,0,.26,r*.97,.25);
          parts.push({shape:wheel,position:[w.x,w.y,env.height(w)+r+.045],scale:[r,.26,r],
            yaw:yaw+turn,tilt:poiProject.tiltMatrix(-p.s/r/rad,0)});
        }
      };
      let view;
      if(options.driver){
        const eye=A.offset(p,t,truck.seat,-m.width*.19);
        const z=car.position[2]+m.height*.90+truck.seat*f.vehicle.grade/100;
        view=camera([eye.x,eye.y,z],t+options.yaw,Math.atan(f.vehicle.grade/100)-.085+options.pitch,59);
      }else{
        parts.push({shape:truck.g,...car});
        contact(A.offset(p,t,m.base/2),t,f.vehicle.grade,m.track,m.length*.52,m.width*.52);
        axle(p,t,m.track,wheels);axle(f.nose,t,m.track,wheels,steer);
        const center=centerOf(p);
        const yaw=t+options.yaw,range=options.range*(tow?15:10.5);
        const start=clearance(index,options,range);
        const pitch=progress&&frames[index+1]?start+progress*(clearance(index+1,options,range)-start):start;
        const eye=A.offset(center,yaw,-range*Math.cos(pitch));
        const z=env.height(center)+m.height*.49+range*Math.sin(pitch);
        const eyeZ=Math.max(z,env.height(eye)+.7);
        view=camera([eye.x,eye.y,eyeZ],yaw,Math.atan2(env.height(center)+m.height*.49-eyeZ,range*Math.cos(pitch)));
      }
      parts.push({shape:truck.hood,...car});
      if(tow){
        const grade=100*(env.height(f.hitch)-env.height(f.axle))/3.5;
        parts.push({shape:tow,...chassis(f.axle,f.towHeading,grade,2.23)});
        contact(A.offset(f.axle,f.towHeading,.28),f.towHeading,grade,2.23,1.91,1.14);
        axle(f.axle,f.towHeading,2.23,.37);
      }
      const parked=stationary(p);
      return {camera:view,parts:parts.concat(shadows,parked.parts),hiddenMarkers:parked.hiddenMarkers};
    }
    return {sample};
  }
  // Draw the same stationary vehicles used in the selected clearance check.
  // Ground the wheels at the local road height and share mesh geometry.
  function parkedParts(env,rows){
    if(!rows.length)return ()=>({parts:[]});
    const wheel=tire(),shade=shadow(),tow=trailer(parkedPalette);
    const panels=rows.find(r=>r.kind==="car");
    const car=panels&&body(panels.m,parkedPalette);
    const vehicles=rows.map(({o,m,t,kind})=>{
      const solo=kind==="car",track=solo?m.track:2.23;
      const rear=A.offset(o,t,solo?-m.base/2:-.28),front=A.offset(rear,t,m.base);
      const pitch=Math.atan2(env.height(front)-env.height(rear),m.base);
      const roll=Math.atan2(env.height(A.offset(rear,t,0,-track/2))-env.height(A.offset(rear,t,0,track/2)),track);
      const tilt=poiProject.tiltMatrix(pitch/rad,roll/rad);
      const pose={yaw:t,tilt,position:[rear.x,rear.y,env.height(rear)+.045]};
      const parts=[{shape:solo?car.g:tow,...pose},
        {shape:shade,position:[o.x,o.y,env.height(o)+.065],scale:[m.length*.52,m.width*.55,1],yaw:t,tilt}];
      if(solo)parts.push({shape:car.hood,...pose});
      const r=!solo?.37:m.height>2.7?.49:m.height<1.8?.32:.392;
      for(const a of solo?[rear,front]:[rear])for(const side of [-1,1]){
        const p=A.offset(a,t,0,side*track/2);
        parts.push({shape:wheel,yaw:t,position:[p.x,p.y,env.height(p)+r+.045],scale:[r,.26,r]});
      }
      return {o,parts};
    });
    return p=>{
      const near=vehicles.filter(({o})=>A.distance(p,o)<75)
        .sort((a,b)=>A.distance(a.o,p)-A.distance(b.o,p)).slice(0,32);
      return {parts:near.flatMap(v=>v.parts),hiddenMarkers:new Set(near.map(v=>v.o.id))};
    };
  }
  // Sample on the checked route, not a spline through corners. Looking
  // ahead smooths the view without moving the camera through a wall.
  function walkthrough(env,path,legs=[],reservations=[]){
    const parked=parkedParts(env,reservations);
    const length=new Float64Array(path.length);
    const g=shape([[1,.82,.33],[.34,.89,.83]],true);
    for(let i=0;i<path.length;i++){
      const p=path[i],previous=path[Math.max(0,i-1)],next=path[Math.min(path.length-1,i+1)];
      const t=A.angle(previous,next);
      if(i)length[i]=length[i-1]+Math.hypot(A.distance(previous,p),p.z-previous.z);
      for(const side of [-1,1]){
        const q=A.offset(p,t,0,.05*side);
        g.points.push([q.x,q.y,env.height(q)+.10]);
      }
      if(i)quad(g,2*i-2,2*i-1,2*i+1,2*i,0);
    }
    const end=path.at(-1),total=length.at(-1);
    const visits=legs.length?legs.map(l=>path[l.index]):[end];
    for(const stop of visits){
      for(let i=0;i<24;i++){
        const n=g.points.length;
        for(const k of [i,i+1])for(const r of [.25,.33]){
          const p=A.offset(stop,k*Math.PI/12,r);
          g.points.push([p.x,p.y,env.height(p)+.12]);
        }
        quad(g,n,n+1,n+3,n+2,1);
      }
    }
    function at(d){
      if(d<=0)return path[0];
      if(d>=total)return end;
      let lo=0,hi=path.length-1;
      while(lo+1<hi){
        const i=(lo+hi)>>1;
        if(length[i]>d)hi=i;else lo=i;
      }
      const t=(d-length[lo])/(length[hi]-length[lo]),a=path[lo],b=path[hi];
      return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:a.z+t*(b.z-a.z)};
    }
    function sample(d,look){
      const p=at(d),a=at(d-.65),b=at(d+.95);
      const pitch=Math.atan2(b.z-a.z,A.distance(a,b))-.15+look.pitch;
      const {parts,hiddenMarkers}=parked(p);
      return {camera:camera([p.x,p.y,p.z+1.65],A.angle(a,b)+look.yaw,pitch,59),hiddenMarkers,
        parts:[{shape:g,position:[0,0,0]},...parts]};
    }
    return {sample,total};
  }
  function startView(env,s,reservations=[],parkedProfile){
    const t=s.yaw*rad;
    if(s.kind==="walk"){
      const eye=[s.x,s.y,env.height(s)+1.65];
      const parked=parkedParts(env,reservations)(s);
      return look=>({camera:camera(eye,t+look.yaw,look.pitch-.1,59),...parked});
    }
    const settings={...A.defaults(),profile:s.profile,trailer:s.trailer,parkedProfile,route:[s,A.offset(s,t,.25)]};
    const preview=create(env,settings,A.drive(env,settings));
    return look=>{
      const frame=preview.sample(0,look);
      // The synthetic heading segment is only for aligning the preview.
      frame.parts=frame.parts.filter(part=>!part.shape.flat);
      return frame;
    };
  }
  return {create,walkthrough,startView};
})();
