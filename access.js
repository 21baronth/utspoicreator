// Local metre-based planning estimates. Nothing here changes game collision or spawn rules.
const poiAccess=(()=>{
  const DEG=Math.PI/180;
  // Wheel centers from Vehicle_Wheel_FL/RL. Body envelopes, clearance and
  // low-speed steering radii are conservative estimates, not physics data.
  const profile=(name,front,rear,track,tow,length,width,height,radius,clearance)=>({
    name,front,rear,track,tow,length,width,height,radius,clearance,base:Math.round((front+rear)*100)/100
  });
  const profiles={
    pickup: profile("Pickup",1.72,1.39,1.88,2.81,5.35,2.14,2.12,6.2,.22),
    wrangel:profile("Wrangel",1.31,1.16,1.94,2.18,4.2,2.2,2.1,4.9,.23),
    cobra:  profile("Cobra",1.33,1.09,1.4,1.98,3.95,1.75,1.55,4.6,.15),
    farmer: profile("Farmer",1.90,1.40,1.64,2.87,5.5,2.04,2.12,6.3,.21),
    varan:  profile("Varan",2.02,1.64,2.03,3.13,5.95,2.32,2.6,6.8,.17),
    sparrow:profile("Sparrow",1.77,1.51,1.82,3.04,5.9,2.12,2.15,6.3,.17),
    hamster:profile("Hamster",1.51,2.10,1.90,3.30,5.9,2.18,2.48,6.8,.16),
    bear:   profile("Bear",2.38,1.35,2.32,2.84,6.65,2.68,2.85,7.5,.32)
  };
  const trailer={length:3.65,width:2.46,height:1.85,base:3.5,clearance:.18};
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
  const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t));
  const offset=(p,t,x,y=0)=>({x:p.x+x*Math.cos(t)-y*Math.sin(t),y:p.y+x*Math.sin(t)+y*Math.cos(t)});
  const box=(p,t,l,w)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
    const q=offset(p,t,i*l/2,j*w/2);return [q.x,q.y];
  });
  const inside=(plane,x,y)=>Math.abs(x)<=plane.width/2+1e-6 && Math.abs(y)<=plane.depth/2+1e-6;
  function project(p,a,b){
    const dx=b.x-a.x,dy=b.y-a.y;
    const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    return {x:a.x+dx*t,y:a.y+dy*t,z:a.z+(b.z-a.z)*t};
  }
  function lines(o){
    const ends=poiRoads.ends(o);
    if(ends.length>2)return ends.map(p=>[o,p]);
    return [poiRoads.strips(o)[0].rows.map(([x,y])=>poiRoads.world(o,x,y))];
  }
  function roadMap(o,ground){
    const paths=lines(o),segments=[],ends=poiRoads.ends(o);
    for(const path of paths)for(let i=1;i<path.length;i++)segments.push([path[i-1],path[i]]);
    function nearest(p){
      let best=Infinity,point,segment;
      for(let i=0;i<segments.length;i++){
        const [a,b]=segments[i];
        const q=project(p,a,b),d=distance(p,q);
        if(d<best){best=d;point=q;segment=i;}
      }
      if(o.drape)point.z=ground(point);
      return {...point,d:best,o,segment};
    }
    const surface=poiRoads.strips(o).map(s=>poiRoads.polygon(s).map(([x,y])=>{
      const p=poiRoads.world(o,x,y);return [p.x,p.y];
    }));
    if(o.drape)for(const p of ends)p.z=ground(p);
    const spans=surface.map(bounds);
    // Use the rendered outlines rather than a line with round end caps. A
    // driveway can finish at the side of a street without reaching its center.
    function covers(p,margin=0){
      return surface.some((poly,i)=>{
        const b=spans[i];
        if(p.x<b.left-margin||p.x>b.right+margin||p.y<b.top-margin||p.y>b.bottom+margin)return false;
        let inside=false;
        for(let j=0,k=poly.length-1;j<poly.length;k=j++){
          const [x,y]=poly[k],[u,v]=poly[j];
          if((y>p.y)!==(v>p.y)&&p.x<x+(p.y-y)*(u-x)/(v-y))inside=!inside;
          const dx=u-x,dy=v-y,t=clamp(((p.x-x)*dx+(p.y-y)*dy)/(dx*dx+dy*dy||1),0,1);
          if((p.x-x-t*dx)**2+(p.y-y-t*dy)**2<=margin*margin+1e-10)return true;
        }
        return inside;
      });
    }
    return {o,surface,ends,paths,segments,nearest,covers,...bounds(surface.flat())};
  }
  function bounds(poly){
    const x=poly.map(p=>p[0]),y=poly.map(p=>p[1]);
    return {left:Math.min(...x),right:Math.max(...x),top:Math.min(...y),bottom:Math.max(...y)};
  }
  const intersects=(a,b)=>a.right>b.left && b.right>a.left && a.bottom>b.top && b.bottom>a.top;
  // A large site needs tens of thousands of height samples. Only test the
  // nearby pavement outlines, preserving scene order and exact edge checks.
  function roadHeight(roads,ground){
    const raised=roads.filter(r=>!r.o.drape);
    if(!raised.length)return ground;
    const cells=new Map(),large=[],bin=x=>Math.floor(x/8);
    for(const r of raised){
      const x0=bin(r.left-.001),x1=bin(r.right+.001),y0=bin(r.top-.001),y1=bin(r.bottom+.001);
      if((x1-x0+1)*(y1-y0+1)>1024){large.push(r);continue;}
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
        const k=x+y*65536;
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(r);
      }
    }
    const top=(list,p,z)=>{
      if(list)for(const r of list)if(r.covers(p))z=Math.max(z,r.nearest(p).z);
      return z;
    };
    return p=>top(cells.get(bin(p.x)+bin(p.y)*65536),p,top(large,p,ground(p)));
  }
  function environment(scene,assets){
    const {plane}=scene,tile=poiSculpt.tile(scene);
    const ground=p=>poiStock.height(tile,p.x,p.y)??0;
    const holes=new Set(scene.holes??tile?.holes??[]);
    const hole=p=>holes.size>0 && inside(plane,p.x,p.y) &&
      holes.has(Math.floor(p.x+plane.width/2)+plane.width*Math.floor(p.y+plane.depth/2));
    const roads=[],obstacles=[],markers=[],unknown=[];
    for(const o of scene.objects){
      if(o.asset===poiProject.street){roads.push(roadMap(o,ground));continue;}
      const a=assets.get(o.asset),kind=poiSpawn.kind(o.asset);
      if(kind){markers.push({o,kind});continue;}
      if(!a?.bounds){unknown.push(o);continue;}
      if(a.category==="Spawn points")continue;
      const [[x0,x1],[y0,y1],[z0,z1]]=poiProject.placementBounds(a.bounds,o).map(pair=>pair.map(v=>v/100));
      const t=o.yaw*DEG, center=offset(o,t,(x0+x1)/2,(y0+y1)/2),w=x1-x0,h=y1-y0;
      const poly=box(center,t,w,h);
      obstacles.push({o,poly,t,center,w,h,...bounds(poly),name:a.name,building:a.category==="Buildings",low:o.z+z0,high:o.z+z1});
    }
    const closest=p=>{
      let best;
      for(const r of roads){const q=r.nearest(p);if(!best||q.d<best.d)best=q;}
      return best;
    };
    const height=roadHeight(roads,ground);
    const overlap=(poly,low,high)=>{
      const rect=bounds(poly);
      return obstacles.find(b=>b.low<high && b.high>low && intersects(rect,b) && poiGenerator.overlaps(poly,b.poly));
    };
    return {scene,plane,tile,ground,roads,obstacles,markers,unknown,closest,height,hole,overlap};
  }
  // Crossings count only if the two surfaces meet at a compatible elevation.
  function crossing(a,b,c,d){
    const x=b.x-a.x,y=b.y-a.y,u=d.x-c.x,v=d.y-c.y,den=x*v-y*u;
    if(Math.abs(den)<1e-7)return;
    const t=((c.x-a.x)*v-(c.y-a.y)*u)/den,s=((c.x-a.x)*y-(c.y-a.y)*x)/den;
    if(t>=0&&t<=1&&s>=0&&s<=1)return {x:a.x+x*t,y:a.y+y*t};
  }
  function network(env){
    const {plane,roads,tile}=env,issues=[],entries=[],edges=roads.map(()=>new Set());
    const gap=p=>Math.min(plane.width/2-Math.abs(p.x),plane.depth/2-Math.abs(p.y));
    const add=(r,p,message)=>issues.push({id:r.o.id,p,message});
    const joined=new Set(),joins=[];
    for(const [i,r] of roads.entries()){
      const {o}=r;
      const {above,below}=poiRoads.clearance(o,tile);
      if(!o.drape && (below>.1 || above>.2))add(r,o,"Roadbed mismatch · "+(below>.1?below.toFixed(2)+" m buried":above.toFixed(2)+" m above ground"));
      if(Math.abs(o.grade??0)>12)add(r,o,"Steep approach · "+Math.abs(o.grade).toFixed(1)+"%");
      for(const p of r.ends){
        if(gap(p)<=.45 && gap(p)>=-.45)entries.push({i,p});
        const b=env.overlap(box(p,0,.04,.04),p.z+.12,p.z+2);
        if(b)add(r,p,"Road ends inside "+b.name);
      }
      for(let j=0;j<i;j++){
        const s=roads[j];let step=null;
        if(r.right+.121<s.left||s.right+.121<r.left||r.bottom+.121<s.top||s.bottom+.121<r.top)continue;
        const meet=(p,target)=>{
          if(!target.covers(p,.12))return;
          const q=target.nearest(p);
          const delta=Math.abs(p.z-q.z);
          if(delta>.18){step={p,delta};return;}
          edges[i].add(j);edges[j].add(i);
          joins.push(target===s?[i,p,j,q]:[j,p,i,q]);
          joined.add(p);
        };
        for(const p of r.ends)meet(p,s);
        for(const p of s.ends)meet(p,r);
        // A bend can touch the same road at one end and cross it again.
        for(const [a,b] of r.segments)for(const [c,d] of s.segments){
          const p=crossing(a,b,c,d);
          if(p)meet(r.nearest(p),s);
        }
        if(step)add(r,step.p,"Height step at join · "+step.delta.toFixed(2)+" m");
      }
    }
    const seen=new Set(),components=[];
    for(const [i,r] of roads.entries()){
      if(!seen.has(i)){
        const component=new Set([i]);
        for(const k of component){seen.add(k);for(const next of edges[k])component.add(next);}
        components.push(component);
        if(!entries.some(e=>component.has(e.i)))add(r,r.ends[0],"No road end reaches the boundary · check access across sand");
      }
      for(const p of r.ends)if(!joined.has(p)&&gap(p)>.45){
        const near=roads.some(s=>s!==r && s.covers(p,1.5));
        if(near)add(r,p,"Loose road end · check the gap or snap the join");
      }
    }
    if(components.length>1)for(const group of components){
      const r=roads[group.values().next().value];
      add(r,r.o,"Separate road network · "+group.size+" segment"+(group.size===1?"":"s"));
    }
    return {entries,issues,components,joins};
  }
  function snapRoad(env,p,net){
    let best;
    for(const road of env.roads){
      if(!road.covers(p,.65))continue;
      const q=road.nearest(p);
      if(!inside(env.plane,q.x,q.y))continue;
      if(!best||q.d<best.d-1e-6||Math.abs(q.d-best.d)<=1e-6&&q.z>best.z)best=q;
    }
    // Avoid introducing a near-zero last leg (and a false tight turn)
    // when clicking a junction at normal plan zoom.
    if(best&&net){
      const projection=best,i=env.roads.findIndex(r=>r.o===best.o);
      let nearest=.18;
      for(const [a,u,b,v] of net.joins){
        const join=i===a?u:i===b?v:null;
        if(!join||!inside(env.plane,join.x,join.y))continue;
        const d=distance(projection,join);
        if(d<nearest){nearest=d;best=env.roads[i].nearest(join);}
      }
    }
    return best;
  }
  // Split each centerline at snapped points, junctions and valid pavement
  // joins. Separate IDs prevent bridges and roads below them from connecting.
  function byRoad(env,net,from,to){
    const {roads,plane}=env;
    // Preserve the selected surface when the projection lands under a bridge.
    const resolve=p=>p.o&&roads.some(r=>r.o===p.o)?p:snapRoad(env,p,net);
    const a=resolve(from),b=resolve(to);
    if(!a||!b)return {error:"Choose two points on the road surface."};
    if(distance(a,b)<.1)return {error:"Choose a different destination on the road."};
    const nodes=[],links=[],keys=new Map();
    const node=(i,p)=>{
      const key=i+"/"+Math.round(p.x*10000)+"/"+Math.round(p.y*10000);
      if(!keys.has(key)){
        const z=roads[i].o.drape?env.ground(p):p.z;
        keys.set(key,nodes.length);nodes.push({x:p.x,y:p.y,z,i});links.push(new Set());
      }
      return keys.get(key);
    };
    const connect=(u,v)=>{
      if(u===v||![u,v].every(k=>inside(plane,nodes[k].x,nodes[k].y)))return;
      links[u].add(v);links[v].add(u);
    };
    const cuts=roads.map((r,i)=>r.segments.map(([p,q])=>new Set([node(i,p),node(i,q)])));
    const attach=(i,p)=>{
      const q=roads[i].nearest(p),k=node(i,q);
      cuts[i][q.segment].add(k);
      return k;
    };
    const start=attach(roads.findIndex(r=>r.o===a.o),a);
    const end=attach(roads.findIndex(r=>r.o===b.o),b);
    for(const [i,p,j,q] of net.joins)connect(attach(i,p),attach(j,q));
    for(const segments of cuts)for(const set of segments){
      const ids=[...set],p=nodes[ids[0]];
      ids.sort((u,v)=>distance(p,nodes[u])-distance(p,nodes[v]));
      for(let k=1;k<ids.length;k++)connect(ids[k-1],ids[k]);
    }
    const cost=new Float64Array(nodes.length).fill(Infinity);
    const prev=new Int32Array(nodes.length).fill(-1),queue=frontier(cost);
    cost[start]=0;queue.update(start);
    while(queue.size()){
      const i=queue.take();
      if(i===end)break;
      const p=nodes[i];
      for(const j of links[i]){
        const q=nodes[j],candidate=cost[i]+Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
        if(candidate>=cost[j]-1e-8)continue;
        cost[j]=candidate;prev[j]=i;queue.update(j);
      }
    }
    if(prev[end]===-1)return {error:"No continuous road here. Check for gaps, height steps or a join outside the site."};
    const path=[],used=new Set();
    for(let i=end;i>=0;i=prev[i]){
      const p=nodes[i];used.add(p.i);
      if(path.length&&distance(path.at(-1),p)<.025)continue;
      while(path.length>1){
        const u=path.at(-2),v=path.at(-1);
        if(Math.abs(wrap(angle(u,v)-angle(v,p)))>.001)break;
        path.pop();
      }
      path.push({x:p.x,y:p.y});
    }
    if(path.length>100)return {error:"This route needs more than 100 points. Try a shorter stretch of road."};
    return {points:path.reverse(),roads:used.size};
  }
  // Round each corner with a tangent arc. Neighbouring turns share the
  // available straight in proportion to their tangent lengths. A midpoint
  // added for editing must not reduce the radius of an existing turn.
  function route(points,model){
    const path=[],warnings=[],stations=[],knots=[];
    for(const [i,p] of points.entries()){
      if(knots.length&&distance(knots.at(-1).p,p)<.02)continue;
      while(knots.length>1){
        const a=knots.at(-2).p,b=knots.at(-1).p;
        if(Math.abs(wrap(angle(b,p)-angle(a,b)))>1e-6)break;
        knots.pop();
      }
      knots.push({p,i,tangent:0});
    }
    if(knots.length<2)return {path,warnings,stations};
    for(let i=1;i<knots.length-1;i++){
      const k=knots[i];
      k.heading=angle(knots[i-1].p,k.p);
      k.delta=wrap(angle(k.p,knots[i+1].p)-k.heading);
      if(Math.abs(k.delta)<.01||Math.abs(k.delta)>Math.PI-.005)continue;
      k.tangent=model.radius*Math.tan(Math.abs(k.delta)/2);
      k.scale=1;
    }
    for(let i=1;i<knots.length;i++){
      const a=knots[i-1],b=knots[i],total=a.tangent+b.tangent;
      if(!total)continue;
      const scale=distance(a.p,b.p)/total;
      for(const k of [a,b])if(k.tangent)k.scale=Math.min(k.scale,scale);
    }
    const append=(p,heading)=>{
      const prev=path.at(-1);
      const length=prev?distance(prev,p):0;
      if(prev&&length<.0001)return;
      path.push({x:p.x,y:p.y,heading,s:(prev?.s??0)+length});
    };
    const line=p=>{
      const a=path.at(-1),d=distance(a,p),t=angle(a,p);
      const n=Math.min(500,Math.ceil(d/.28));
      for(let j=1;j<=n;j++)append(offset(a,t,d*j/n),t);
    };
    append(knots[0].p,angle(knots[0].p,knots[1].p));
    stations[0]={index:0};
    for(const k of knots.slice(1,-1)){
      const {p,i,heading:t,delta}=k;
      if(!k.tangent){
        line(p);
        const index=path.length-1;
        stations[i]={index,delta};
        if(Math.abs(delta)>Math.PI-.005)
          warnings.push({p,index,message:"U-turn · add waypoints for a turning loop"});
        continue;
      }
      const radius=model.radius*k.scale;
      const first=offset(p,t,-k.scale*k.tangent),center=offset(first,t,0,Math.sign(delta)*radius);
      line(first);
      const start=path.length-1;
      const n=Math.ceil(Math.abs(delta)*Math.max(12,radius/.25));
      for(let j=1;j<=n;j++){
        const h=t+delta*j/n;
        append(offset(center,h,0,-Math.sign(delta)*radius),h);
      }
      const index=Math.round((start+path.length-1)/2);
      stations[i]={index,start,end:path.length-1,delta,radius};
      if(radius<model.radius-.01)warnings.push({p,index,message:"Tight turn · "+radius.toFixed(1)+" m radius, allow "+model.radius.toFixed(1)+" m"});
    }
    line(knots.at(-1).p);
    stations[points.length-1]={index:path.length-1};
    // Restore skipped collinear waypoints in traversal order, even on loops.
    for(let i=1;i<points.length-1;i++){
      if(stations[i])continue;
      let end=i+1;
      while(!stations[end])end++;
      let index=stations[i-1].index;
      for(let j=index+1;j<=stations[end].index;j++)
        if(distance(path[j],points[i])<distance(path[index],points[i]))index=j;
      stations[i]={index};
    }
    return {path,warnings,stations};
  }
  function parkedVehicles(env,profile){
    const rows=[];
    if(profile)for(const {o,kind} of env.markers){
      if(!["car","trailer"].includes(kind)||Math.abs(o.z-env.height(o))>1.8)continue;
      const m=kind==="car"?profiles[profile]:trailer,t=o.yaw*DEG;
      rows.push({o,kind,m,t,poly:box(o,t,m.length,m.width)});
    }
    return rows;
  }
  function drive(env,plan,parkBehind=false){
    const model=profiles[plan.profile],{path,warnings,stations}=route(plan.route,model);
    const issues=warnings.slice(),seen=new Set(),frames=[];
    const reservations=parkedVehicles(env,plan.parkedProfile);
    const parked=plan.parkedProfile?reservations:env.markers.filter(m=>m.kind==="car"||m.kind==="trailer");
    let last,heading=path[0]?.heading;
    for(const p of path){
      const frame={p,issues:[]};
      function check(center,t,m,part){
        const poly=box(center,t,m.length,m.width),base=m.base/2;
        const issue=(message,id)=>{
          const text=part+" · "+message;
          if(!frame.issues.includes(text))frame.issues.push(text);
          const key=text+"|"+(id??"");
          if(!seen.has(key)){issues.push({p:center,id,message:text,index:frames.length});seen.add(key);}
        };
        if(poly.some(([x,y])=>!inside(env.plane,x,y)))issue("Over the site edge");
        const rear=env.height(offset(center,t,-base)),front=env.height(offset(center,t,base));
        const mid=(rear+front)/2,slope=(front-rear)/m.base;
        const data={z:rear,grade:slope*100,cross:0,clearance:Infinity};
        if(m===model)frame.vehicle=data;
        else frame.trailer=data;
        if(Math.abs(slope)>.20)issue("Steep pitch");
        for(const u of [-m.length/2,-base,0,base,m.length/2]){
          const l=offset(center,t,u,-m.width*.4),r=offset(center,t,u,m.width*.4);
          const a=env.height(l),b=env.height(r),c=offset(center,t,u);
          const cross=(b-a)*100/(m.width*.8);
          if(Math.abs(cross)>Math.abs(data.cross))data.cross=cross;
          if(Math.abs(cross)>23)issue("Side slope");
          data.clearance=Math.min(data.clearance,mid+slope*u+m.clearance-Math.max(env.height(c),(a+b)/2));
          if(data.clearance<0)issue("Grounding risk");
          if(env.hole(l)||env.hole(r)||env.hole(c))issue("Terrain opening");
        }
        const hit=env.overlap(poly,mid+m.clearance,mid+m.height);
        if(hit)issue("Footprint crosses "+hit.name,hit.o.id);
        for(const {o,kind,poly:standing} of parked){
          if(Math.abs(mid-o.z)>1.8||Math.abs(o.x-center.x)>8||Math.abs(o.y-center.y)>8)continue;
          if(standing){
            if(poiGenerator.overlaps(poly,standing))issue("Overlaps parked "+(kind==="car"?profiles[plan.parkedProfile].name:"trailer"),o.id);
            continue;
          }
          const pos=offset({x:0,y:0},-t,o.x-center.x,o.y-center.y);
          if(Math.hypot(Math.max(0,Math.abs(pos.x)-m.length/2),Math.max(0,Math.abs(pos.y)-m.width/2))<1)
            issue("May conflict with "+kind+" spawn",o.id);
        }
        return poly;
      }
      const center=offset(p,p.heading,model.base/2);
      frame.nose=offset(p,p.heading,model.base);
      frame.car=check(center,p.heading,model,model.name);
      if(plan.trailer&&(!parkBehind||!frames.length)){
        // The F6 detached trailer stays at its initial location. Its tongue
        // is 7 m behind the vehicle origin, not behind the rear axle.
        const hitch=offset(p,p.heading,model.rear-(parkBehind?7:model.tow));
        if(last)heading=angle(last,hitch);
        last=offset(hitch,heading,-trailer.base);
        frame.tow=check(offset(last,heading,.28),heading,trailer,"Trailer");
        frame.hitch=hitch;frame.axle=last;frame.towHeading=heading;
        frame.hitchAngle=wrap(heading-p.heading)/DEG;
        if(Math.abs(frame.hitchAngle)>65){
          frame.issues.push("Trailer · Hitch angle above 65°");
          if(!seen.has("hitch")){issues.push({p,message:frame.issues.at(-1),index:frames.length});seen.add("hitch");}
        }
      }
      frames.push(frame);
    }
    for(const w of warnings)frames[w.index].issues.push(w.message);
    // Keep the same rear-axle waypoints when comparing models. Their body
    // centers differ, so even a nominally large enough bay may be overshot.
    if(frames.length&&plan.parking?.length){
      const last=frames.at(-1),center=offset(last.p,last.p.heading,model.base/2);
      for(const [i,row] of plan.parking.entries()){
        const t=-(row.yaw+row.angle)*DEG;
        for(const [j,bay] of lot(row).bays.entries()){
          const local=(x,y)=>offset({x:0,y:0},t,x-bay.p.x,y-bay.p.y);
          const insideBay=({x,y})=>Math.abs(x)<=row.depth/2+1e-5&&Math.abs(y)<=row.width/2+1e-5;
          if(!insideBay(local(center.x,center.y)))continue;
          const flag=message=>{
            message+=" · row "+(i+1)+", bay "+(j+1);
            last.issues.push(message);issues.push({index:frames.length-1,p:center,message});
          };
          const extendsPast=poly=>poly.some(([x,y])=>!insideBay(local(x,y)));
          if(extendsPast(last.car))flag(model.name+" extends outside the bay");
          if(last.tow&&extendsPast(last.tow))flag("Trailer extends outside the bay");
        }
      }
    }
    return {frames,issues,stations,reservations,length:path.at(-1)?.s??0};
  }
  // Keep only the comparison metrics between runs. A long route can
  // produce thousands of wheel samples for each vehicle and trailer.
  function driveStats(simulation){
    if(!simulation.frames.length)return null;
    let clearance=Infinity,hitch=0,grade=0,first=-1,flagged=0;
    for(const [i,f] of simulation.frames.entries()){
      clearance=Math.min(clearance,f.vehicle.clearance,f.trailer?.clearance??Infinity);
      hitch=Math.max(hitch,Math.abs(f.hitchAngle??0));
      grade=Math.max(grade,Math.abs(f.vehicle.grade),Math.abs(f.trailer?.grade??0));
      if(f.issues.length){
        if(first<0)first=i;
        flagged++;
      }
    }
    const problem=simulation.frames[first];
    return {clearance,hitch,grade,first,flagged,total:simulation.frames.length,
      distance:problem?.p.s,message:problem?.issues[0]};
  }
  function samples(drive){
    const rows=["distance_m,rear_x_m,rear_y_m,rear_z_m,heading_deg,grade_pct,cross_slope_pct,clearance_m,hitch_deg,trailer_grade_pct,trailer_clearance_m,flags"];
    for(const {p,vehicle:v,hitchAngle,trailer:t,issues} of drive.frames){
      rows.push([p.s,p.x,p.y,v.z,p.heading/DEG,v.grade,v.cross,v.clearance,hitchAngle,t?.grade,t?.clearance]
        .map(n=>n==null?"":n.toFixed(3)).join(",")+",\""+issues.join(" | ").replaceAll('"','""')+"\"");
    }
    return rows.join("\r\n")+"\r\n";
  }
  // Indexed minimum heap shared by the road and pedestrian searches.
  function frontier(cost){
    const heap=new Int32Array(cost.length),index=new Int32Array(cost.length).fill(-1);
    let length=0;
    function place(k,i){heap[k]=i;index[i]=k;}
    function update(i){
      let k=index[i]<0?length++:index[i];
      while(k>0){
        const parent=(k-1)>>1;
        if(cost[heap[parent]]<=cost[i])break;
        place(k,heap[parent]);k=parent;
      }
      place(k,i);
    }
    function take(){
      const first=heap[0],i=heap[--length];
      index[first]=-2;
      if(length===0)return first;
      let k=0;
      while(k*2+1<length){
        let child=k*2+1;
        if(child+1<length&&cost[heap[child+1]]<cost[heap[child]])child++;
        if(cost[i]<=cost[heap[child]])break;
        place(k,heap[child]);k=child;
      }
      place(k,i);return first;
    }
    return {take,update,index,size:()=>length};
  }
  // One weighted search serves all destinations. Permit diagonals only if
  // both side cells and both alternative steps are accessible.
  function walkingField(w,h,dx,dy,blocked,z,start,prev,steep,end=-1){
    const cost=new Float64Array(w*h).fill(Infinity);
    const {take,update,index,size}=frontier(cost);
    let reachable=0;
    const diagonal=Math.hypot(dx,dy);
    const step=(a,b,run)=>Math.abs(z[b]-z[a])<=Math.max(.20,.65*run);
    const safe=(i,j,x,y)=>{
      if(blocked[j])return false;
      if(!x||!y)return step(i,j,x?dx:dy);
      const a=i+x,b=i+y*w;
      return !blocked[a]&&!blocked[b]&&step(i,j,diagonal)&&step(i,a,dx)&&step(a,j,dy)&&step(i,b,dy)&&step(b,j,dx);
    };
    if(start>=0){prev[start]=start;cost[start]=0;update(start);}
    while(size()){
      const i=take(),u=i%w;
      reachable++;
      if(i===end)break;
      for(let y=i<w?0:-1;y<=(i>=w*(h-1)?0:1);y++){
        for(let x=u===0?0:-1;x<=(u===w-1?0:1);x++){
          const j=i+x+y*w;
          if(index[j]===-2||!safe(i,j,x,y))continue;
          const run=x&&y?diagonal:x?dx:dy,rise=Math.abs(z[j]-z[i]);
          // Charge extra for a climb or descent. On level ground cost is distance.
          const candidate=cost[i]+Math.hypot(run,rise)+1.5*rise;
          if(candidate>=cost[j]-1e-9)continue;
          cost[j]=candidate;prev[j]=i;update(j);
          if(steep)steep[j]=rise>run*.25?1:0;
        }
      }
    }
    return {reachable,cost,safe};
  }
  function walkingStats(path){
    let length=0,ascent=0,descent=0,maxGrade=0;
    for(let i=1;i<path.length;i++){
      const d=distance(path[i],path[i-1]),dz=path[i].z-path[i-1].z;
      length+=Math.hypot(d,dz);
      if(dz>0)ascent+=dz;else descent-=dz;
      if(d>0)maxGrade=Math.max(maxGrade,Math.abs(dz)*100/d);
    }
    return {length,ascent,descent,maxGrade};
  }
  // Route in visit order. A broken leg must never become a straight line
  // through an obstruction, even after the user moves an object or edits terrain.
  function walkTour(walk,stops=[],goal=null){
    const legs=[],path=[];
    let from=walk.start,total=0;
    for(const [i,p] of (goal?[...stops,goal]:stops).entries()){
      const end=i<stops.length&&walk.blocked[walk.at(p.x,p.y)]?-1:walk.approach(p);
      const leg=walk.between(from,end),name=i===stops.length?"Destination":"Stop "+(i+1);
      if(!leg.length)return {legs,path,blocked:{name,p},length:total};
      for(let j=path.length?1:0;j<leg.length;j++)path.push(leg[j]);
      const stats=walkingStats(leg);
      total+=stats.length;
      legs.push({name,p,stats,stop:i<stops.length,at:total,index:path.length-1,near:!!walk.blocked[walk.at(p.x,p.y)]});
      from=end;
    }
    return {legs,path,blocked:null,length:total};
  }
  function visitNearby(walk,from,targets,stops=[],goal){
    const seen=new Set([walk.start,...stops.map(p=>walk.approach(p))]);
    if(goal)seen.add(walk.approach(goal));
    const choices=[];
    for(const {p,radius,label} of targets){
      const i=walk.approach(p,radius);
      if(i<0||seen.has(i))continue;
      seen.add(i);choices.push({...walk.point(i),label});
    }
    const added=[];
    while(choices.length&&added.length+stops.length<12){
      let best=0;
      for(let i=1;i<choices.length;i++)if(distance(from,choices[i])<distance(from,choices[best]))best=i;
      [from]=choices.splice(best,1);
      added.push(from);
    }
    return added;
  }
  // Choose the least-cost stop order on the walking grid. Keep the start
  // and final destination fixed, and only offer a change if the replay
  // itself is shorter after smoothing the new legs.
  function shortenWalk(walk,stops,goal){
    const n=stops.length;
    if(n<2||n>12)return;
    const original=walkTour(walk,stops,goal);
    if(original.blocked)return;
    const nodes=stops.map(p=>walk.approach(p)),finish=goal?walk.approach(goal):-1;
    const costs=[...nodes,walk.start].map(a=>{
      const field=walk.costFrom(a);
      return [...nodes,finish].map(b=>b<0?0:field[b]);
    });
    const full=(1<<n)-1,best=new Float64Array((full+1)*n).fill(Infinity);
    const prev=new Int8Array(best.length).fill(-1);
    for(let j=0;j<n;j++)best[(1<<j)*n+j]=costs[n][j];
    for(let mask=1;mask<full;mask++)for(let i=0;i<n;i++){
      if(!(mask&(1<<i)))continue;
      const d=best[mask*n+i];
      for(let j=0;j<n;j++){
        if(mask&(1<<j))continue;
        const k=(mask|1<<j)*n+j,c=d+costs[i][j];
        if(c<best[k]){best[k]=c;prev[k]=i;}
      }
    }
    let last=0,total=Infinity;
    for(let j=0;j<n;j++){
      const d=best[full*n+j]+costs[j][n];
      if(d<total){last=j;total=d;}
    }
    if(!Number.isFinite(total))return;
    const order=[];
    for(let mask=full;mask;){
      order.push(stops[last]);
      const parent=prev[mask*n+last];
      mask^=1<<last;last=parent;
    }
    order.reverse();
    const updated=walkTour(walk,order,goal);
    if(!updated.blocked&&updated.length<original.length-.1)
      return {order,saved:original.length-updated.length};
  }
  function tourStarts(tour,existing=[]){
    const starts=[];
    for(const [i,leg] of tour.legs.entries()){
      if(!leg.stop)continue;
      const {path}=tour,p=path[leg.index];
      let j=leg.index;
      while(j<path.length-1&&distance(p,path[j])<.75)j++;
      const behind=j===leg.index;
      if(behind)while(j&&distance(p,path[j])<.75)j--;
      const yaw=(behind?angle(path[j],p):angle(p,path[j]))/DEG;
      if([...existing,...starts].some(s=>s.kind==="walk"&&distance(s,p)<.05&&Math.abs(wrap(s.yaw*DEG-yaw*DEG))<.01))continue;
      const name=("Walk "+(i+1)+(leg.p.label?" · "+leg.p.label:"")).slice(0,40);
      starts.push({kind:"walk",name,x:p.x,y:p.y,yaw});
    }
    return starts;
  }
  function walkSamples(tour){
    const lines=["distance_m,x_m,y_m,height_m,grade_pct,visit"];
    let d=0,j=0;
    for(const [i,p] of tour.path.entries()){
      const a=tour.path[i-1]??p,run=distance(a,p),dz=p.z-a.z;
      d+=Math.hypot(run,dz);
      const visits=[];
      while(tour.legs[j]?.index===i)visits.push(tour.legs[j++].name);
      lines.push([d,p.x,p.y,p.z,run?100*dz/run:0].map(n=>n.toFixed(3)).join(",")+","+visits.join(" + "));
    }
    return lines.join("\r\n")+"\r\n";
  }
  // Slice building previews at shin and shoulder height so doors remain passable.
  // Props and buildings lacking preview geometry use their oriented bounds.
  function walk(env,entry,reserve=null){
    const {plane,obstacles,markers}=env,issues=[];
    const cell=Math.max(.32,plane.width/240,plane.depth/240);
    const w=Math.ceil(plane.width/cell),h=Math.ceil(plane.depth/cell);
    const dx=plane.width/w,dy=plane.depth/h,count=w*h;
    const at=(x,y)=>clamp(Math.floor(x/dx+w/2),0,w-1)+w*clamp(Math.floor(y/dy+h/2),0,h-1);
    const point=i=>({x:(i%w+.5-w/2)*dx,y:(Math.floor(i/w)+.5-h/2)*dy});
    const blocked=new Uint8Array(count),heights=new Float32Array(count);
    const prev=new Int32Array(count).fill(-1),steep=new Uint8Array(count);
    const each=(rect,fn)=>{
      const a=at(rect.left,rect.top),b=at(rect.right,rect.bottom);
      for(let y=Math.floor(a/w);y<=Math.floor(b/w);y++)
        for(let x=a%w;x<=b%w;x++)fn(y*w+x);
    };
    for(let i=0;i<count;i++){
      const p=point(i);
      heights[i]=env.height(p);
      if(env.hole(p))blocked[i]=1;
    }
    function stroke(a,b){
      const n=Math.min(1024,Math.max(1,Math.ceil(distance(a,b)/(.5*cell))));
      for(let i=0;i<=n;i++){
        const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n;
        if(!inside(plane,x,y))continue;
        const k=at(x,y);
        if(Math.abs(heights[k]-a.ground)>.65)continue;
        blocked[k]=1;
        each({left:x-.25,right:x+.25,top:y-.25,bottom:y+.25},j=>{
          if(distance(point(j),{x,y})<.26)blocked[j]=1;
        });
      }
    }
    let budget=180000,estimated=0;
    for(const b of obstacles){
      const {o}=b,mesh=b.building && poiProject.previewGeometry(o.asset);
      if(mesh && mesh.triangles.length && mesh.triangles.length<=budget){
        budget-=mesh.triangles.length;
        const scale=poiProject.scaleOf(o),m=poiProject.tiltMatrix(o.pitch,o.roll);
        const points=mesh.points.map(p=>{
          const [x,y,z]=poiProject.transform(m,p.map((v,i)=>v*scale[i]));
          return {...offset(o,b.t,x,y),z:o.z+z};
        });
        for(const [i,j,k] of mesh.triangles){
          const tri=[points[i],points[j],points[k]];
          if(!tri.every(Boolean))continue;
          const g=env.ground(tri[0]);
          for(const level of [g+.42,g+1.45]){
            const cuts=[];
            for(let m=0;m<3;m++){
              const a=tri[m],q=tri[(m+1)%3];
              if((a.z<level)===(q.z<level))continue;
              const t=(level-a.z)/(q.z-a.z);
              cuts.push({x:a.x+t*(q.x-a.x),y:a.y+t*(q.y-a.y),ground:g});
            }
            if(cuts.length===2)stroke(...cuts);
          }
        }
      }else{
        if(b.building)estimated++;
        each({left:b.left-.25,top:b.top-.25,right:b.right+.25,bottom:b.bottom+.25},i=>{
          if(b.low>heights[i]+1.78 || b.high<heights[i]+.23)return;
          const p=point(i),q=offset({x:0,y:0},-b.t,p.x-b.center.x,p.y-b.center.y);
          if(Math.abs(q.x)<b.w/2+.24 && Math.abs(q.y)<b.h/2+.24)blocked[i]=1;
        });
      }
    }
    // Optional worst-case pedestrian check. Alternative spawn sites may
    // not all fill in game. Keep the road clearance field independent.
    const reservations=parkedVehicles(env,reserve),roadBlocks=reserve?blocked.slice():blocked;
    for(const {o,m,t} of reservations){
      each(bounds(box(o,t,m.length+.5,m.width+.5)),i=>{
        const p=point(i),q=offset({x:0,y:0},-t,p.x-o.x,p.y-o.y);
        if(Math.abs(q.x)<m.length/2+.24&&Math.abs(q.y)<m.width/2+.24)blocked[i]=1;
      });
    }
    function nearest(p,r,accept){
      let best=-1,d=r;
      each({left:p.x-r,right:p.x+r,top:p.y-r,bottom:p.y+r},i=>{
        const sep=distance(point(i),p);
        if(sep<=d && accept(i)){best=i;d=sep;}
      });
      return best;
    }
    const start=nearest(entry,Math.max(.75,cell),i=>!blocked[i]);
    if(start<0||blocked[at(entry.x,entry.y)])issues.push({p:entry,message:"Walking start is obstructed · move it to open ground"});
    const {reachable,cost,safe}=walkingField(w,h,dx,dy,blocked,heights,start,prev,steep);
    const approach=(p,r=Math.max(cell,.6))=>{
      if(!inside(plane,p.x,p.y))return -1;
      const target=at(p.x,p.y);
      // A clear but isolated destination must not snap through a wall.
      if(!blocked[target])return prev[target]>=0?target:-1;
      return nearest(p,r,j=>prev[j]>=0);
    };
    // Remove grid zigzags only when a straight walk crosses safe cells.
    // Compare exact boundary times in grid units, including corner ties.
    function shortcut(a,b,dist){
      const x=b%w-a%w,y=Math.floor(b/w)-Math.floor(a/w);
      const sx=Math.sign(x),sy=Math.sign(y),nx=Math.abs(x),ny=Math.abs(y);
      let i=a,climb=0;
      for(let u=0,v=0;u<nx||v<ny;){
        const d=(2*u+1)*ny-(2*v+1)*nx;
        const du=d<=0?sx:0,dv=d>=0?sy:0,j=i+du+dv*w;
        if(!safe(i,j,du,dv))return false;
        climb+=Math.abs(heights[i]-heights[j]);
        u+=Math.abs(du);v+=Math.abs(dv);i=j;
      }
      return Math.hypot(x*dx,y*dy,climb)+1.5*climb<=dist[b]-dist[a]+.001;
    }
    const segments=new Map();
    function between(from,end){
      if(from<0||end<0||prev[from]<0||prev[end]<0)return [];
      const key=from*count+end;
      if(segments.has(key))return segments.get(key);
      const via=from===start?prev:new Int32Array(count).fill(-1);
      const dist=from===start?cost:walkingField(w,h,dx,dy,blocked,heights,from,via,null,end).cost;
      if(via[end]<0)return [];
      let i=end;
      const vertex=i=>({...point(i),z:heights[i]});
      const chain=[i];
      while(via[i]!==i){i=via[i];chain.push(i);}
      chain.reverse();
      const path=[vertex(chain[0])];
      for(let a=0;a<chain.length-1;){
        let b=a+1,limit=chain.length-1;
        while(b<limit){
          const c=Math.min(limit,a+2*(b-a));
          if(shortcut(chain[a],chain[c],dist))b=c;
          else{limit=c-1;break;}
        }
        while(b<limit){
          const c=Math.ceil((b+limit)/2);
          if(shortcut(chain[a],chain[c],dist))b=c;else limit=c-1;
        }
        const from=path.at(-1),to=vertex(chain[b]);
        if(b>a+1){
          const n=Math.ceil(distance(from,to)/Math.min(dx,dy));
          for(let k=1;k<n;k++){
            const q={x:from.x+(to.x-from.x)*k/n,y:from.y+(to.y-from.y)*k/n};
            path.push({...q,z:env.height(q)});
          }
        }
        path.push(to);a=b;
      }
      if(segments.size>=32)segments.delete(segments.keys().next().value);
      segments.set(key,path);
      return path;
    }
    const trace=(p,r)=>between(start,approach(p,r));
    const targets=[];
    for(const {o,kind} of markers){
      const radius=kind==="loot"?1.1:reserve&&kind==="car"?Math.max(1.7,profiles[reserve].width/2+.7):
        reserve&&kind==="trailer"?2:1.7,cellIndex=approach(o,radius);
      const height=o.z-env.ground(o);
      const uncertain=height>2.1||height<-.4;
      const ok=cellIndex>=0&&!uncertain;
      if(!ok)issues.push({id:o.id,p:o,message:poiSpawn.names[kind]+(uncertain?" · check access on another level":" · no walking approach found")});
      targets.push({o,kind,ok,radius,uncertain});
    }
    const doors=[];
    for(const b of obstacles.filter(b=>b.building)){
      let best,near=Infinity,entrance=false;
      for(let side=0;side<4;side++){
        const [x,y]=b.poly[side],[u,v]=b.poly[(side+1)%4],n=clamp(Math.ceil(Math.hypot(x-u,y-v)),2,64);
        for(let j=1;j<n;j++){
          const p={x:x+(u-x)*j/n,y:y+(v-y)*j/n};
          const idx=nearest(p,.7,i=>prev[i]>=0);
          if(idx<0)continue;
          const t=angle(p,b.center),outer=offset(p,t,-.75),inner=offset(p,t,.75);
          const through=[outer,p,inner].every(q=>prev[at(q.x,q.y)]>=0);
          const d=cost[idx];
          if(through&&!entrance||through===entrance&&d<near){
            best=point(idx);near=d;entrance=through;
          }
        }
      }
      if(best)doors.push({p:best,o:b.o,entrance});
      else issues.push({id:b.o.id,p:b.o,message:"No reachable perimeter · "+b.name});
    }
    const costFrom=i=>i===start?cost:walkingField(w,h,dx,dy,blocked,heights,i,new Int32Array(count),null).cost;
    return {w,h,dx,dy,point,at,prev,blocked,roadBlocks,reservations,reserve,heights,steep,targets,issues,doors,estimated,trace,between,costFrom,start,
      reachable,approach,safe,open:count-blocked.reduce((a,b)=>a+b,0)};
  }
  // Erode reachable ground by the half-width of a vehicle to find narrow
  // approaches. A full steering maneuver still needs a swept path check.
  function corridors(walk,model){
    const {w,h,dx,dy,roadBlocks:blocked=walk.blocked,at}=walk;
    const cost=new Float32Array(w*h).fill(Infinity),reachable=new Uint8Array(w*h);
    const radius=model.width/2+.1,diag=Math.hypot(dx,dy);
    for(let i=0;i<cost.length;i++){
      if(blocked[i]){cost[i]=0;continue;}
      if(i%w)cost[i]=Math.min(cost[i],cost[i-1]+dx);
      if(i>=w){
        cost[i]=Math.min(cost[i],cost[i-w]+dy);
        if(i%w)cost[i]=Math.min(cost[i],cost[i-w-1]+diag);
        if(i%w<w-1)cost[i]=Math.min(cost[i],cost[i-w+1]+diag);
      }
    }
    const queue=[];
    for(let i=cost.length-1;i>=0;i--){
      if(i%w<w-1)cost[i]=Math.min(cost[i],cost[i+1]+dx);
      if(i<cost.length-w){
        cost[i]=Math.min(cost[i],cost[i+w]+dy);
        if(i%w)cost[i]=Math.min(cost[i],cost[i+w-1]+diag);
        if(i%w<w-1)cost[i]=Math.min(cost[i],cost[i+w+1]+diag);
      }
      if(cost[i]>=radius && (i<w||i>=cost.length-w||!(i%w)||i%w===w-1)){
        reachable[i]=1;queue.push(i);
      }
    }
    for(let k=0;k<queue.length;k++){
      const i=queue[k];
      for(const j of [i%w?i-1:-1,i%w<w-1?i+1:-1,i-w,i+w]){
        if(j<0||j>=cost.length||reachable[j]||cost[j]<radius)continue;
        const run=Math.abs(i-j)===1?dx:dy;
        if(Math.abs(walk.heights[i]-walk.heights[j])>run*.3)continue;
        reachable[j]=1;queue.push(j);
      }
    }
    return {reachable,clear:p=>!!reachable[at(p.x,p.y)]};
  }
  // A row's heading follows the curb. Positive bay angles turn away from the aisle.
  function lot(row){
    const t=row.yaw*DEG,theta=row.angle*DEG;
    const stride=row.angle===0?row.depth:row.width/Math.sin(theta);
    const length=(row.count-1)*stride+row.depth*Math.cos(theta)+row.width*Math.sin(theta);
    const width=row.depth*Math.sin(theta)+row.width*Math.cos(theta);
    const bays=Array.from({length:row.count},(_,i)=>{
      const p=offset(row,t,(i-(row.count-1)/2)*stride);
      // Leave room for a pedestrian in front of the painted edge.
      const aisle=offset(p,t,row.angle?-row.depth*Math.cos(theta)/2:0,-width/2-.65);
      return {p,aisle,poly:box(p,t+theta,row.depth,row.width)};
    });
    const access=offset(row,t,0,-width/2);
    return {bays,access,length,width,poly:box(row,t,length,width)};
  }
  function bayMarkers(env,row,bay){
    const t=-(row.yaw+row.angle)*DEG,z=env.height(bay.p);
    return env.markers.filter(({o,kind})=>{
      if((kind!=="car"&&kind!=="trailer")||Math.abs(o.z-z)>1.8)return false;
      const q=offset({x:0,y:0},t,o.x-bay.p.x,o.y-bay.p.y);
      return Math.abs(q.x)<=row.depth/2+1e-6&&Math.abs(q.y)<=row.width/2+1e-6;
    });
  }
  function bayInfo(env,row,bay,profile,walk,lanes){
    const m=profiles[profile],z=env.height(bay.p);
    const side=(row.width-m.width)/2,end=(row.depth-m.length)/2;
    const markers=bayMarkers(env,row,bay),notes=[];
    if(side<.25-1e-6||end<.15-1e-6)notes.push(side<0||end<0?"Too small for "+m.name:"Tight fit for "+m.name);
    const obstruction=env.overlap(bay.poly,z+m.clearance,z+m.height);
    if(obstruction)notes.push("Crosses "+obstruction.name);
    if(env.hole(bay.p)||bay.poly.some(([x,y])=>env.hole({x,y})))notes.push("Terrain opening");
    if(!lanes.clear(bay.p))notes.push("No clear vehicle approach from the edge");
    const p=bay.aisle;
    const open=inside(env.plane,p.x,p.y)&&!walk.blocked[walk.at(p.x,p.y)];
    if(!open)notes.push("No clear aisle point");
    else if(walk.approach(p)<0)notes.push("Aisle isolated from walking start");
    if(markers.length>1)notes.push("Multiple vehicle markers");
    // Facing the aisle lets a solo vehicle pull out directly. A parallel
    // space keeps the row heading. Saved driving poses use the rear axle.
    const t=(row.yaw+row.angle+(row.angle?180:0))*DEG;
    const exit={...offset(bay.p,t,-m.base/2),yaw:wrap(t)/DEG,kind:"drive",profile,trailer:false};
    return {side,end,markers,notes,exit,open};
  }
  // A bay denotes the body center. Drive points denote the rear axle.
  // Add an approach on the bay axis and let the swept check flag tight turns.
  function finishBay(points,row,index,model,plane){
    const bay=lot(row).bays[index],heading=(row.yaw+row.angle)*DEG;
    const end=offset(bay.p,heading,-model.base/2);
    const last=points.at(-1),result=points.slice();
    const run=last?(end.x-last.x)*Math.cos(heading)+(end.y-last.y)*Math.sin(heading):model.radius+2;
    if(run<.1)return {error:"Start on the aisle side of this bay or undo the last point."};
    const corner=offset(end,heading,-run);
    if(!last||distance(last,corner)>.02)result.push(corner);
    result.push(end);
    if(result.length>100)return {error:"Remove a point first. A route can have up to 100 points."};
    if(result.some(p=>!inside(plane,p.x,p.y)))return {error:"Plot an approach inside the site and closer to the bay."};
    return {points:result};
  }
  // Join a road entrance to the aisle side of a bay. Try the bay axis at
  // crossings as well as nearby road projections for an unpaved approach.
  function bayConnections(env,bay,t,m){
    const end=offset(bay.p,t,-m.base/2),limit=24,far=offset(end,t,-limit);
    const aim=offset(end,t,-m.radius-.75),near=offset(end,t,-2);
    const choices=[];
    for(const [i,r] of env.roads.entries()){
      const consider=q=>{
        if(!inside(env.plane,q.x,q.y))return;
        const local=offset({x:0,y:0},-t,q.x-end.x,q.y-end.y);
        const side=Math.abs(local.y),run=-local.x;
        if(run<.2||run+side>limit+.001)return;
        const cost=run+side*2+(side>.02?Math.max(0,m.radius-run)*2:0);
        choices.push({q,i,cost});
      };
      for(const [a,b] of r.segments){
        const hit=crossing(a,b,end,far);
        if(hit)consider(r.nearest(hit));
      }
      consider(r.nearest(aim));consider(r.nearest(near));
    }
    return choices.sort((a,b)=>a.cost-b.cost);
  }
  // The first point of a road lies on the site boundary. Advance the rear
  // axle enough to make room for a stationary rig, including its trailer.
  function insetApproach(points,m,towing){
    let remaining=towing?m.tow-m.rear+trailer.base-.28+trailer.length/2+.85:Math.max(3,(m.length-m.base)/2+1);
    const start=angle(points[0],points[1]);
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],length=distance(a,b);
      // Never hide a turn at the entrance by starting beyond it.
      if(Math.abs(wrap(angle(a,b)-start))>Math.PI/8)return;
      if(length>remaining+.1)return [offset(a,angle(a,b),remaining),...points.slice(i)];
      remaining=Math.max(0,remaining-length);
    }
  }
  function approachStart(env,gate){
    const r=env.roads[gate.i],p=r.nearest(gate.p);
    if(inside(env.plane,p.x,p.y))return p;
    const [a,b]=r.segments[p.segment],q=distance(a,p)<distance(b,p)?b:a;
    const v=r.nearest(offset(p,angle(p,q),Math.min(1,distance(p,q))));
    if(inside(env.plane,v.x,v.y))return v;
  }
  function approachScore(env,plan,points,gate,index){
    const sim=drive(env,{...plan,route:points}),stats=driveStats(sim);
    if(!stats||sim.length<3)return;
    // Estimate centreline road coverage from evenly spaced sample indices.
    let covered=0,n=0;
    const stride=Math.max(1,Math.ceil(sim.frames.length/180));
    for(let i=0;i<sim.frames.length;i+=stride){
      const p=sim.frames[i].p;n++;
      if(env.roads.some(r=>p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom&&r.covers(p)))covered++;
    }
    const offRoad=sim.length*(1-covered/n);
    const hazards=sim.issues.filter(issue=>!/extends outside the bay/.test(issue.message)).length;
    return {points,gate,index,stats,offRoad,hazards,length:sim.length,
      cost:sim.length+offRoad*1.5+stats.flagged*.5};
  }
  const orderApproaches=(a,b)=>Number(!!a.stats.flagged)-Number(!!b.stats.flagged)||
    a.hazards-b.hazards||a.stats.flagged-b.stats.flagged||a.cost-b.cost||a.gate-b.gate||a.index-b.index;
  // Yield between candidates so a large search can be cancelled. Keep only
  // the best polyline per entrance and bay, never all the swept polygons.
  function* bayApproaches(env,net,plan,row,index,wholeRow=false){
    const m=profiles[plan.profile],t=(row.yaw+row.angle)*DEG;
    const gates=net.entries.map((gate,i)=>({gate,number:i+1,from:approachStart(env,gate)}))
      .filter(g=>g.from).sort((a,b)=>distance(a.from,row)-distance(b.from,row)).slice(0,6);
    if(!gates.length)return {error:"No road entrance at the site edge. Extend a road to the boundary or plot a path manually."};
    const results=[],bays=lot(row).bays;
    let tried=0,skipped=0;
    for(const [j,bay] of bays.entries()){
      if(!wholeRow&&j!==index)continue;
      if(wholeRow&&bayMarkers(env,row,bay).length){skipped++;continue;}
      const choices=bayConnections(env,bay,t,m);
      for(const {gate,number,from} of gates){
        const component=net.components.find(c=>c.has(gate.i));
        const taken=new Set(),seen=new Set();
        let best;
        for(const {i,q} of choices){
          if(!component.has(i)||taken.has(i))continue;
          if(taken.size>=4)break;
          taken.add(i);
          yield {tried,index:j,gate:number};
          const path=byRoad(env,net,from,q);
          if(!path.points)continue;
          const road=insetApproach(path.points,m,plan.trailer);
          if(!road)continue;
          const finish=finishBay(road,row,j,m,env.plane);
          if(!finish.points)continue;
          const points=[];
          for(const p of finish.points){
            while(points.length>1&&Math.abs(wrap(angle(points.at(-2),points.at(-1))-angle(points.at(-1),p)))<.0001)
              points.pop();
            points.push(p);
          }
          const key=points.map(p=>p.x.toFixed(3)+","+p.y.toFixed(3)).join("/");
          if(seen.has(key))continue;
          seen.add(key);tried++;
          const result=approachScore(env,plan,points,number,j);
          if(result&&(!best||orderApproaches(result,best)<0))best=result;
        }
        if(best)results.push(best);
      }
    }
    if(!results.length)return {error:skipped===bays.length?
      "Every bay has a vehicle marker. Select one bay to check it individually.":
      "No usable road approach found. Check connectivity and leave room behind the bay, or plot a path manually."};
    return {results:results.sort(orderApproaches),tried,skipped,gates:gates.length};
  }
  function parking(env,row,options={}){
    const {bays,length,width,poly,access}=lot(row),problems=[],notes=[],roads=[],markers=[];
    const z=env.ground(row),level=options.level;
    const make=(p,yaw,length,width,z,grade=0)=>({asset:poiProject.street,x:p.x,y:p.y,z,yaw,scale:1,length,width,
      roadType:options.surface??"town",roadShape:"straight",grade});
    const pad=make(row,row.yaw,length,width,z);
    if(poly.some(([x,y])=>!inside(env.plane,x,y)))problems.push("Move the entire row inside the plane.");
    if((level||options.driveway)&&!poiSculpt.eligible(env.scene))problems.push("Leveling needs an open 45 × 60 m desert plane.");
    const hit=env.overlap(poly,z+.12,z+2.1);
    if(hit)problems.push("Row crosses "+hit.name+".");
    if(options.pave)roads.push(pad);
    if(options.driveway){
      const q=env.closest(access);
      const match=q && env.roads.find(r=>r.o===q.o);
      if(!q||match.covers(access,.5))problems.push("Leave at least 0.5 m between the aisle and road edge.");
      else{
        // Stop at the pavement edge to keep the new panel off the center stripe.
        const heading=angle(access,q);
        let lo=0,hi=q.d;
        for(let j=0;j<16;j++){
          const mid=(lo+hi)/2;
          if(match.covers(offset(access,heading,mid)))hi=mid;
          else lo=mid;
        }
        Object.assign(q,offset(access,heading,hi),{d:hi});
        q.z=match.nearest(q).z;
        const end=level?z:env.ground(access),grade=(q.z-end)*100/q.d;
        if(Math.abs(grade)>30)problems.push("Driveway exceeds 30% grade.");
        else{
          const r=make({x:(q.x+access.x)/2,y:(q.y+access.y)/2},angle(access,q)/DEG,q.d,3.6,(q.z+end)/2,grade);
          const shape=box(r,r.yaw*DEG,r.length,r.width);
          if(shape.some(([x,y])=>!inside(env.plane,x,y)))problems.push("Driveway extends outside the plane.");
          const obstacle=env.overlap(shape,Math.min(q.z,end)+.15,Math.max(q.z,end)+2);
          if(obstacle)problems.push("Driveway crosses "+obstacle.name+".");
          const reverse=offset({x:0,y:0},-row.yaw*DEG,q.x-row.x,q.y-row.y);
          if(reverse.y> -width/2+.01)problems.push("Aisle faces away from the road. Rotate the row.");
          if(Math.abs(grade)>12)notes.push("Steep driveway · "+Math.abs(grade).toFixed(1)+"%");
          roads.push(r);
        }
      }
    }
    const choices=options.markers??[options.marker],markerBays=[];
    for(const [i,bay] of bays.entries()){
      const k=choices[i];
      if(!k)continue;
      if(k!=="car"&&k!=="trailer"){problems.push("Invalid marker in bay "+(i+1)+".");continue;}
      const p=bay.p;
      const m={asset:poiSpawn.ids[k],x:p.x,y:p.y,z:level||options.pave?z:env.height(p),yaw:row.yaw+row.angle,scale:1};
      const conflict=env.markers.map(({o})=>poiSpawn.conflict(m,o)).find(Boolean);
      if(bayMarkers(env,row,bay).length)problems.push("Bay "+(i+1)+" already has a vehicle marker.");
      else if(conflict)problems.push("Bay "+(i+1)+" needs "+conflict.limit+" m from the nearby "+poiSpawn.names[poiSpawn.kind(conflict.other.asset)].toLowerCase()+" marker.");
      const nearby=markers.findIndex(o=>poiSpawn.conflict(m,o));
      if(nearby!==-1)problems.push("Bays "+markerBays[nearby]+" and "+(i+1)+" need 4.5 m between car and trailer.");
      if(env.hole(p))problems.push("Bay "+(i+1)+" has a terrain opening.");
      markers.push(m);markerBays.push(i+1);
    }
    let grid=env.scene.sculpt,cut=0,fill=0;
    if(!problems.length && (level||options.driveway)&&!options.skipSurvey){
      for(const r of [...(level?[pad]:[]),...(options.driveway?[roads.at(-1)]:[])]){
        const delta=r.grade*r.length/200;
        const result=poiGrading.survey({...env.scene,sculpt:grid},r,new Map()).calculate(r.z-delta,r.z+delta,.55,1.6);
        grid=result.grid;cut+=result.cut;fill+=result.fill;
        if(result.fixed)notes.push("Border stays at zero. Check the transition.");
      }
    }
    if(!level&&poly.some(([x,y])=>Math.abs(env.ground({x,y})-z)>.18))notes.push("Uneven row · consider Level pad.");
    if(env.markers.some(({o,kind})=>["car","trailer"].includes(kind) &&
         !bays.some(b=>distance(b.p,o)<=.5)&&bays.some(b=>distance(b.p,o)<4.5)))
      notes.push("Within 4.5 m of a vehicle marker. Check the aisle.");
    return {bays,poly,access,problems,notes,roads,markers,grid,cut,fill};
  }
  // Try both sides of each centerline. Keep the search bounded for large
  // projects and run the terrain survey only on the chosen preview.
  function findParking(env,template,options,reserved,walk,lanes,near,selected){
    const {width,length}=lot({...template,x:0,y:0,yaw:0});
    const candidates=[],results=[],taken=reserved.map(r=>lot(r).poly);
    const target=near??{x:0,y:0},insideSite=p=>inside(env.plane,p.x,p.y);
    const roads=env.roads.map(r=>({...r,panels:r.surface.flatMap(poly=>{
      const n=poly.length;
      return Array.from({length:n/2-1},(_,i)=>[poly[i],poly[i+1],poly[n-2-i],poly[n-1-i]]);
    })}));
    for(const r of roads)for(const [a,b] of r.segments){
      const d=distance(a,b),t=angle(a,b);
      if(d<.01)continue;
      const n=Math.min(40,Math.max(1,Math.ceil(d/3)));
      for(let i=0;i<n;i++){
        const p=offset(a,t,d*(i+.5)/n);
        if(!insideSite(p))continue;
        for(const side of [1,-1])for(const gap of [6,3,9]){
          const yaw=wrap(t+(side<0?Math.PI:0)),q=offset(p,t,0,side*(r.o.width/2+width/2+gap));
          const x=Math.abs(Math.cos(yaw))*length/2+Math.abs(Math.sin(yaw))*width/2;
          const y=Math.abs(Math.cos(yaw))*width/2+Math.abs(Math.sin(yaw))*length/2;
          if(!inside(env.plane,Math.abs(q.x)+x,Math.abs(q.y)+y))continue;
          candidates.push({row:{...template,x:q.x,y:q.y,yaw:yaw/DEG},road:r.o,gap,
            score:distance(q,target)+Math.abs(gap-6)*1.5+(selected===r.o?0:8)});
        }
      }
    }
    candidates.sort((a,b)=>a.score-b.score);
    for(const {row,road,gap,score} of candidates.slice(0,1200)){
      if(results.some(hit=>distance(hit.row,row)<2.5))continue;
      const {poly,bays,access}=lot(row);
      const rect=bounds(poly);
      if(roads.some(r=>intersects(rect,r)&&r.panels.some(p=>poiGenerator.overlaps(p,poly))))continue;
      if(taken.some(p=>poiGenerator.overlaps(poly,p)))continue;
      if(bays.some(b=>!insideSite(b.aisle)||!lanes.clear(b.p)||walk.approach(b.aisle)<0||
         walk.blocked[walk.at(b.aisle.x,b.aisle.y)]||bayMarkers(env,row,b).length))continue;
      const q=env.closest(access);
      if(q?.o!==road)continue;
      const z=env.ground(row),aisle=box(offset(access,angle(access,q),gap/2),angle(access,q),gap,3.6);
      if(env.overlap(aisle,Math.min(z,q.z)+.15,Math.max(z,q.z)+2.3)||taken.some(p=>poiGenerator.overlaps(aisle,p)))continue;
      const check=parking(env,row,{...options,skipSurvey:true});
      if(check.problems.length)continue;
      const uneven=Math.max(...poly.map(([x,y])=>Math.abs(env.ground({x,y})-z)));
      results.push({row,score:score+uneven*15+Math.abs(z-q.z)*6+check.notes.length*5});
      if(results.length>=32)break;
    }
    return results.sort((a,b)=>a.score-b.score).slice(0,12).map(r=>r.row);
  }
  // Compare a manual test with the physical site and pose it was recorded
  // against. A name, a layer lock or an editor-only path does not move a prop.
  function testSite(scene){
    const text=JSON.stringify([scene.plane,scene.stockTile,scene.holes,scene.sculpt,scene.objects],
      (key,value)=>key==="hidden"||key==="locked"?undefined:value);
    let n=2166136261;
    for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619);
    return text.length.toString(36)+"-"+(n>>>0).toString(36);
  }
  const testKey=(site,s)=>[site,s.kind,s.x,s.y,s.yaw,s.kind==="drive"?s.profile:"",Number(s.kind==="drive"&&s.trailer)].join("/");
  function testResult(site,s){
    const test=s.test,recorded=test?.outcome;
    const stale=!!recorded&&test.key!==testKey(site,s);
    const outcome=stale?"retest":recorded??"pending";
    const label={passed:"Passed",issue:"Needs work",pending:"Not tested",retest:"Retest"}[outcome];
    const note=test?.note??"";
    const detail=stale?"Changed since "+(recorded==="passed"?"pass":"issue")+" on "+test.date:
      recorded?test.date+" UTC":"";
    return {outcome,label,note,detail,text:[label,detail,note].filter(Boolean).join(" · ")};
  }
  function testProgress(site,starts=[]){
    const counts={passed:0,issue:0,pending:0,retest:0};
    const rows=starts.map(s=>testResult(site,s));
    for(const row of rows)counts[row.outcome]++;
    const summary=[counts.passed+" / "+rows.length+" passed",counts.issue?counts.issue+(counts.issue===1?" needs work":" need work"):"",
      counts.retest?counts.retest+" to retest":"",counts.pending?counts.pending+" untested":""].filter(Boolean).join(" · ");
    function next(i){
      for(let j=1;j<rows.length+(i<0?1:0);j++){
        const k=(i+j)%rows.length;
        if(rows[k].outcome!=="passed")return k;
      }
      return -1;
    }
    return {counts,rows,summary,next};
  }
  function inspectStart(env,walk,s,parkedProfile,departure=false){
    const flags=[],t=s.yaw*DEG;
    if(!inside(env.plane,s.x,s.y))flags.push("Start outside the site");
    if(s.kind==="walk"){
      let k=walk.at(s.x,s.y);
      if(walk.blocked[k])flags.push("Walking point is obstructed");
      if(Math.abs(env.ground(s)-env.height(s))>.3)flags.push("Pavement height differs from spawn terrain");
      if(departure&&!flags.length){
        for(let i=1;i<=16;i++){
          const p=offset(s,t,i/8),j=walk.at(p.x,p.y);
          if(!inside(env.plane,p.x,p.y))return {flags,ahead:"Site edge",reservations:walk.reservations};
          if(j===k)continue;
          if(!walk.safe(k,j,j%walk.w-k%walk.w,Math.floor(j/walk.w)-Math.floor(k/walk.w)))
            return {flags,ahead:walk.blocked[j]?"Walking path is obstructed":"High step or tight corner",reservations:walk.reservations};
          k=j;
        }
      }
      return {flags,reservations:walk.reservations};
    }
    const model=profiles[s.profile];
    const center=offset(s,t,model.rear);
    const preview=drive(env,{profile:s.profile,trailer:s.trailer,parkedProfile,route:[s,offset(s,t,departure?2:.1)]},s.parkBehind);
    flags.push(...preview.frames[0].issues);
    const invalidOrigin=Math.abs(center.x)>env.plane.width/2||Math.abs(center.y)>env.plane.depth/2;
    if(invalidOrigin)flags.unshift("Vehicle origin outside the site");
    if(Math.abs(env.ground(center)-env.height(center))>model.clearance)flags.push("Pavement height differs from spawn terrain");
    const ahead=departure&&!flags.length?preview.frames.find(f=>f.issues.length)?.issues[0]:undefined;
    return {flags,frame:preview.frames[0],ahead,reservations:preview.reservations,invalidOrigin};
  }
  function checkStart(env,walk,s,parkedProfile,departure=false){
    const {flags,ahead}=inspectStart(env,walk,s,parkedProfile,departure);
    return ahead?["First 2 m · "+ahead]:flags;
  }
  function nearbyStarts(env,walk,s,parkedProfile){
    const options=[],onFoot=s.kind==="walk",t=s.yaw*DEG;
    const connected=onFoot&&walk.start>=0;
    const preferRoad=!onFoot&&env.roads.some(r=>r.covers(s));
    // Sample in rings, checking the original heading first. Avoid replacing
    // one blocked spawn with another that cannot move straight ahead.
    for(let ring=1;ring<=20;ring++){
      const radius=ring/2,count=ring<=4?8:16;
      const points=Array.from({length:count},(_,i)=>{
        const p=offset(s,t+2*Math.PI*i/count,radius);
        const x=Number(p.x.toFixed(3)),y=Number(p.y.toFixed(3));
        return {x,y,road:preferRoad&&env.roads.some(r=>r.covers({x,y}))};
      });
      if(preferRoad)points.sort((a,b)=>Number(b.road)-Number(a.road));
      for(const {x,y,road} of points){
        const p={...s,x,y};
        if(!inside(env.plane,x,y)||options.some(q=>distance(p,q)<(onFoot?.8:1.25)))continue;
        if(connected&&walk.prev[walk.at(x,y)]<0)continue;
        if(!onFoot&&checkStart(env,walk,p,parkedProfile).length)continue;
        const {flags,ahead,frame}=inspectStart(env,walk,p,parkedProfile,true);
        if(flags.length||ahead)continue;
        options.push({x,y,frame,road});
        if(options.length===5)return options;
      }
    }
    return options;
  }
  function startSetups(env,starts,index,parkedProfile){
    const s=starts[index],options=[];
    if(s.kind!=="drive")return options;
    for(const [profile,model] of Object.entries(profiles))for(const trailer of [false,true]){
      const title=model.name+(trailer?" + trailer":" solo");
      const pose={name:"T"+(index+1)+" · "+title,kind:"drive",profile,trailer,x:s.x,y:s.y,yaw:s.yaw};
      const existing=starts.findIndex(p=>testKey("",p)===testKey("",pose));
      const flags=checkStart(env,null,pose,parkedProfile,true);
      options.push({pose,title,existing,flags});
    }
    return options;
  }
  function testCsv(env,walk,plan){
    const site=testSite(env.scene);
    const lines=["Start,Name,Mode,Vehicle,Trailer,X (m),Y (m),Heading (deg),Start and first 2 m,Manual result,Last recorded result,Date (UTC),Note"];
    const quote=value=>{
      if(typeof value==="number")return value;
      // Keep project-supplied text literal in spreadsheet programs.
      const text=String(value??"").replace(/^([\s\uFEFF]*[=+@-])/,"'$1");
      return '"'+text.replaceAll('"','""')+'"';
    };
    for(const [i,s] of (plan.starts??[]).entries()){
      const result=testResult(site,s),drive=s.kind==="drive";
      const checks=checkStart(env,walk,s,plan.parkedProfile,true);
      lines.push(["T"+(i+1),s.name,drive?"Drive":"On foot",drive?profiles[s.profile].name:"",
        drive?s.trailer?"Hitched":"Solo":"",s.x,s.y,s.yaw,checks.join(" | ")||"No flags",result.label,
        s.test?.outcome==="passed"?"Passed":s.test?.outcome==="issue"?"Needs work":"",s.test?.date,result.note].map(quote).join(","));
    }
    return lines.join("\r\n")+"\r\n";
  }
  function guide(plan,tile,streets){
    const ground=p=>poiStock.height(tile,p.x,p.y)??0;
    const height=roadHeight(streets.map(o=>roadMap(o,ground)),ground);
    const lift=p=>({...p,z:height(p)+.06});
    const {path}=route(plan.route,profiles[plan.profile]);
    const step=Math.max(1,Math.ceil(path.length/2000));
    return {
      points:path.filter((p,i)=>i%step===0||i===path.length-1).map(lift),
      entry:plan.entry&&lift(plan.entry),goal:plan.goal&&lift(plan.goal),
      walkStops:(plan.walkStops??[]).map(lift),
      starts:(plan.starts??[]).map(lift),
      bays:plan.parking.flatMap(row=>lot(row).bays.map(b=>b.poly.map(([x,y])=>lift({x,y}))))
    };
  }
  function defaults(){
    return {profile:"pickup",trailer:false,route:[],entry:null,parking:[]};
  }
  return {environment,network,snapRoad,byRoad,walk,walkingStats,walkTour,visitNearby,shortenWalk,tourStarts,walkSamples,corridors,route,drive,driveStats,parking,lot,bayMarkers,bayInfo,findParking,profiles,defaults,inside,box,offset,distance,angle,guide,samples,finishBay,bayApproaches,checkStart,inspectStart,nearbyStarts,startSetups,testCsv,testSite,testKey,testResult,testProgress};
})();
