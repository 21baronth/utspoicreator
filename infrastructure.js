/* Seeded special sites and optional, independently editable map infrastructure.
   Distances are metres. All pieces are stock asset references from the local PAK. */
(() => {
  const gen=poiGenerator, street=poiProject.street, rad=Math.PI/180;
  const scenarios={
    nuclear:["Nuclear plant","Cooling towers, service halls, a transformer yard and maintenance buildings. The compound adapts to clear land."],
    underground:["Underground","A stair shelter or an underground section from a stock POI. Start with an empty 45 x 60 m plane."],
    networks:["Infrastructure only","Add power poles and rail to the current map without generating another settlement."]
  };
  const at=(x,y,yaw,a,b)=>[x+Math.cos(yaw)*a-Math.sin(yaw)*b,y+Math.sin(yaw)*a+Math.cos(yaw)*b];
  const box=(x,y,w,h)=>[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]];
  const range=poly=>[Math.min(...poly.map(p=>p[0])),Math.max(...poly.map(p=>p[0])),
    Math.min(...poly.map(p=>p[1])),Math.max(...poly.map(p=>p[1]))];
  function routes(objects,tile) {
    const lines=[];
    for (const o of objects) if(o.asset===street) {
      for (const strip of poiRoads.strips(o)) lines.push(strip.rows.map(([a,b])=>
        [...at(o.x,o.y,o.yaw*rad,a,b),strip.width/2]));
    }
    for(const road of tile?.roads||[]) lines.push(road.map(([x,y,,u,v])=>
      [(x+u)/2,(y+v)/2,Math.hypot(u-x,v-y)*.19]));
    return lines;
  }
  function site(options,objects,tile) {
    const {assets,scene}=options, {width:w,depth:h}=scene.plane;
    const names=new Map([...assets.values()].filter(a=>a.bounds).map(a=>[a.id.split(".").pop(),a]));
    const ground=(x,y)=>poiStock.height(tile,x,y)??0;
    const inside=poly=>poly.every(([x,y])=>Math.abs(x)<=w/2+.0001 && Math.abs(y)<=h/2+.0001);
    const buckets=new Map(), large=[];
    // Short local queries avoid rescanning a city for each track segment.
    function visit(poly,fn) {
      const [x,X,y,Y]=range(poly).map(n=>Math.floor(n/20));
      if ((X-x+1)*(Y-y+1)>1024) return false;
      for(let i=x;i<=X;i++) for(let j=y;j<=Y;j++) fn(i+","+j);
      return true;
    }
    function reserve(poly,direction) {
      const entry={poly,direction};
      if(!visit(poly,key=>{
        if(!buckets.has(key)) buckets.set(key,[]);
        buckets.get(key).push(entry);
      })) large.push(entry);
    }
    function free(poly,heading) {
      if(!inside(poly)) return false;
      const entries=new Set(large);
      if(!visit(poly,k=>{for(const entry of buckets.get(k)||[]) entries.add(entry);}))
        for(const bucket of buckets.values()) for(const e of bucket) entries.add(e);
      for(const e of entries) {
        // A rail line can cross a road, but cannot run along its carriageway.
        if (heading!=null && e.direction!=null && Math.abs(Math.cos(heading-e.direction))<.55) continue;
        if (gen.overlaps(poly,e.poly)) return false;
      }
      return true;
    }
    const all=[...scene.objects,...objects];
    const lines=routes(all,tile);
    for(const line of lines) for(let i=1;i<line.length;i++) {
      const [x,y,r]=line[i-1], [u,v,s]=line[i], t=Math.atan2(v-y,u-x);
      reserve([at(x,y,t,0,-r),at(u,v,t,0,-s),at(u,v,t,0,s),at(x,y,t,0,r)],t);
    }
    const existing=[];
    function occupy(o) {
      if(o.asset===street) return;
      const a=assets.get(o.asset);
      if(a?.category==="Spawn points" || o.z+(a?.bounds?.[2][1]??0)*o.scale/100 < ground(o.x,o.y)-1) return;
      if(/\.SM_Prop_Powerpole_\d+$/i.test(o.asset)) existing.push([o.x,o.y]);
      reserve(gen.footprint(o,assets,.35));
    }
    all.forEach(occupy);
    for(const [asset,x,y,z,yaw,scaleX,scaleY,scaleZ,pitch,roll] of tile?.meshes||[])
      occupy({asset,x,y,z,yaw,scale:1,scaleX,scaleY,scaleZ,pitch,roll});
    for(const n of scene.holes??tile?.holes??[]) reserve(box(n%w+.5-w/2,Math.floor(n/w)+.5-h/2,1.5,1.5));
    function centered(name,x,y,yaw=0,scale=1) {
      const a=names.get(name);
      if(!a) return null;
      const [[a0,a1],[b0,b1]]=a.bounds;
      const [u,v]=at(x,y,yaw*rad,-(a0+a1)*scale/200,-(b0+b1)*scale/200);
      return {asset:a.id,x:u,y:v,z:ground(u,v),yaw,scale};
    }
    function add(o,margin=.3) {
      if(!o || !inside([[o.x,o.y]]) || !free(gen.footprint(o,assets,margin))) return false;
      objects.push(o);occupy(o);return true;
    }
    return {w,h,names,ground,free,inside,lines,existing,centered,add,occupy,objects,assets};
  }

  function plant(s,next,dense,allowRail) {
    const {w,h,names,ground,free,centered,add}=s;
    if(!names.has("SM_Bld_Cooling_Tower_01") || !names.has("SM_Bld_Warehouse_01"))
      return "The stock cooling tower and warehouse are required.";
    const roll=next();
    for (const count of (dense ? [6,4,3,2,1] : [4,2,1])) {
      const cols=Math.min(3,count===4 ? 2 : count), rows=Math.ceil(count/cols);
      const W=cols*40+4, H=rows*40+26;
      for(const rotate of [(w>h)===(W<H),(w>h)!==(W<H)]) {
        const A=rotate?h:w,B=rotate?w:h;
        const scale=Math.min(1,(A-(allowRail?8:2))/W,(B-2)/H);
        if(scale<(count===1 ? .48 : .89)) continue;
        const sw=(rotate?H:W)*scale, sh=(rotate?W:H)*scale;
        for(let i=0;i<100;i++) {
          const x=(i?next()-.5:0)*(w-sw-1), y=(i?next()-.5:0)*(h-sh-1);
          const parcel=box(x,y,sw,sh);
          if(!free(parcel)) continue;
          const levels=[...parcel,[x,y]].map(p=>ground(...p));
          if(Math.max(...levels)-Math.min(...levels)>2.6) continue;
          const yaw=(rotate?90:0)+(roll<.5?180:0);
          const local=(a,b)=>at(x,y,yaw*rad,a*scale,b*scale);
          const piece=(key,a,b,angle=0)=>add(centered("SM_"+key,...local(a,b),yaw+angle,scale),.1);
          let towers=0;
          for(let j=0;j<rows;j++) for(let k=0;k<cols;k++) {
            const u=(k-(cols-1)/2)*40,v=-H/2+21+40*j;
            const variant=(j+k+(roll<.5?1:0))%2 && names.has("SM_Bld_Cooling_Tower_02")?"02":"01";
            if(piece("Bld_Cooling_Tower_"+variant,u,v)) towers++;
          }
          const yard=H/2;
          for(let k=0;k<cols;k++) {
            const a=(k-(cols-1)/2)*40;
            piece("Bld_Warehouse_01",a-10,yard-15,180);
            piece("Bld_Industrial_Small_01",a+6,yard-15,90);
            for (const b of [a+12,a+16]) piece("Prop_Transformer_0"+(next()<.5?1:2),b,yard-15);
            piece("Prop_Powerpole_01",a+17,yard-5);
            if(dense) {
              piece("Prop_Warehouse_Pallet_Stacked_01",a-16,yard-8);
              piece("Prop_Warehouse_Boxes_Stacked_02",a-13,yard-8);
              piece("Bld_Silo_Small_01",a+1,yard-5);
            }
          }
          // Leave gates at both ends of the access aisle.
          const fence=[...s.assets.values()].find(a=>a.source==="PolygonApocalypse" && a.id.endsWith(".SM_Prop_Fence_01"));
          if(fence && dense) {
            const panels=[];
            function fenceRun(length,makePoint,yawOffset,gate) {
              const count=Math.round((length-1.4)/3.94), step=(length-1.4)/count;
              for(let i=0;i<count;i++) {
                const d=(i+.5-count/2)*step;
                if(gate && Math.abs(d-yard+24)<4) continue;
                const [x,y]=local(...makePoint(d));
                const o={asset:fence.id,x,y,yaw:yaw+yawOffset,z:ground(x,y),scale,scaleY:step/((fence.bounds[1][1]-fence.bounds[1][0])/100)};
                if(free(gen.footprint(o,s.assets))) panels.push(o);
              }
            }
            for(const sign of [-1,1]) {
              fenceRun(W,d=>[d,sign*(H/2-.6)],90,false);
              fenceRun(H,d=>[sign*(W/2-.6),d],0,true);
            }
            // Neighbouring panels deliberately touch at their posts.
            s.objects.push(...panels);
            panels.forEach(s.occupy);
          }
          // The central access aisle is left clear of equipment.
          s.lines.push([[...local(-W/2+1,yard-24),0],[...local(W/2-1,yard-24),0]]);
          s.depot={x,y,sw,sh};
          return {towers,center:[x,y]};
        }
      }
    }
    return "No clear, reasonably level plant site. Try a larger plane or remove obstructions.";
  }

  function tracks(s,next,dense) {
    const asset=s.names.get("SM_Env_Train_Track_Rails_01");
    if(!asset) return {error:"Stock train track mesh is unavailable."};
    const {w,h,ground,free,inside}=s;
    const nominal=(asset.bounds[0][1]-asset.bounds[0][0])/100;
    let best=null;
    function segment(a,b) {
      const [x,y]=a,[u,v]=b, length=Math.hypot(u-x,v-y), heading=Math.atan2(v-y,u-x);
      const z=ground(u,v), start=ground(x,y), dz=z-start;
      if(length<.5 || Math.abs(dz)>length*.105 || Math.abs(ground((x+u)/2,(y+v)/2)-(z+start)/2)>.44) return;
      // Rail geometry runs from negative local X to the pivot. Pitch around
      // the far end and scale along the track only, retaining the gauge.
      const o={asset:asset.id,x:u,y:v,z:z-.075,yaw:heading/rad,pitch:Math.atan2(dz,length)/rad,
        scale:1,scaleX:Math.hypot(length,dz)/nominal,network:"rail"};
      if (inside([a,b]) && free(gen.footprint(o,s.assets,.05),heading)) return o;
    }
    for(const vertical of [h>=w,h<w]) {
      const length=(vertical?h:w)-1, width=vertical?w:h;
      if(length<10 || width<5) continue;
      const steps=Math.min(2600,Math.max(1,Math.round(length/nominal)));
      const extent=Math.min(length,steps*nominal*1.35);
      const shift=next()<.5 ? -1 : 1;
      const candidates=Math.min(46,Math.max(4,Math.floor(width/3)));
      const offsets=[];
      if(s.depot) {
        const {x,y,sw,sh}=s.depot;
        const mid=vertical?x:y, extent=(vertical?sw:sh)/2;
        for(const sign of [shift,-shift]) offsets.push(mid+sign*(extent+3.5));
      }
      for(let c=0;c<candidates;c++)
        offsets.push(shift*(c%2?-1:1)*(width/2-2.25)*(1-Math.floor(c/2)*2/candidates));
      for(const offset of offsets) {
        if(Math.abs(offset)>width/2-1.75) continue;
        const line=(i,d=0)=>vertical?[offset+d,extent*(i/steps-.5)]:[extent*(i/steps-.5),offset+d];
        let current=[], cost=0;
        for(let j=0;j<steps;j++) {
          const o=segment(line(j),line(j+1));
          if (!o) {current=[];cost=0;continue;}
          current.push(o);cost+=Math.abs(o.pitch)*.038;
          const score=(current.length-cost)*extent/steps;
          if(score>(best?.score??0)) {
            best={score,objects:current,end:current.length,line,start:j+1-current.length,
              length:extent/steps,side:offset<0?1:-1};
          }
        }
        if(best?.score>=extent*.998) break;
      }
    }
    if(!best || best.end*best.length<9) return {error:"No clear, gently graded rail corridor found."};
    const {objects,line,start,side}=best;
    const main=best.end;
    objects.length=main;
    let sidings=0;
    // Connect both ends of each passing loop to actual mainline joints.
    const loops=Math.min(dense?4:2,Math.floor(main/10));
    for(let j=0;j<loops;j++) {
      const middle=start+Math.floor((j+.5)*main/loops);
      const half=Math.min(10,Math.floor(main/(2*loops))-1);
      const from=middle-half, to=middle+half;
      for(const sign of [side,-side]) {
        const branch=[];
        const point=i=>line(i,sign*5.6*Math.min(1,(i-from)/3,(to-i)/3));
        for(let i=from;i<to;i++) {
          const o=segment(point(i),point(i+1));
          if(!o) break;
          branch.push(o);
        }
        if(branch.length===to-from) {objects.push(...branch);sidings++;break;}
      }
    }
    s.objects.push(...objects);
    objects.forEach(s.occupy);
    s.lines.push([[...line(start),2],[...line(start+main),2]]);
    return {track:objects.length,sidings,metres:Math.round(main*best.length)};
  }

  function powerNetwork(s,next,dense) {
    const {w,h,existing,ground,add}=s;
    // The two Powerpole_01 meshes have different crossarm axes. Only the
    // Apocalypse version has both crossarms for the stock four-wire span.
    const matched=[...s.assets.values()].find(a=>a.source==="PolygonApocalypse" &&
      a.id.endsWith(".SM_Prop_Powerpole_01") && a.bounds);
    const pole=matched ?? s.names.get("SM_Prop_Powerpole_01") ?? s.names.get("SM_Prop_Powerpole_03");
    if(!pole) return {error:"Stock power pole meshes are unavailable."};
    const wire=matched && s.names.get("SM_Prop_Powerpole_Line_01");
    const correction=pole.source==="PolygonMilitary" ? 90 : 0;
    function connect(a,b) {
      if(!wire || !a) return false;
      const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z, length=Math.hypot(dx,dy);
      const yaw=Math.atan2(dy,dx);
      if(length<4 || length>36 || Math.abs(dz)>length*.22 ||
          [a,b].some(o=>Math.cos(o.yaw*rad-yaw)<.99)) return false;
      // Leave room for the poles themselves at either end. Skip blocked
      // spans instead of cutting through a building, road bend or railway.
      const p=(u,v)=>at(a.x,a.y,yaw,u,v);
      if(!s.free([p(1.3,-1.2),p(length-1.3,-1.2),p(length-1.3,1.2),p(1.3,1.2)])) return false;
      for(let i=1;i<length/2;i++) {
        const t=2*i/length;
        if(ground(...p(length*t,0))>a.z+t*dz+1) return false;
      }
      // Account for the line mesh's offset pivot while pitching the span
      // between the two crossarms. Keep wire separation and sag unscaled.
      const [lo,hi]=wire.bounds[0].map(n=>n/100);
      const pitch=Math.atan2(dz,length), scaleX=Math.hypot(length,dz)/(hi-lo);
      const c=Math.cos(pitch),sn=Math.sin(pitch),height=5.8;
      const [x,y]=p(.15-lo*scaleX*c+height*sn,0);
      const z=a.z+height*(1-c)-lo*scaleX*sn;
      const span={asset:wire.id,x,y,z,yaw:yaw/rad,pitch:pitch/rad,scale:1,scaleX,network:"power-line"};
      if(!s.inside([[x,y]]) || !s.inside(gen.footprint(span,s.assets))) return false;
      s.objects.push(span);
      s.occupy(span);
      return true;
    }
    const spacing=Math.max(dense?16:25,Math.max(w,h)/450);
    const lines=s.lines.slice();
    if(!lines.length || (lines.length===1 && s.objects.some(o=>o.network==="rail"))) {
      const x=w/2-4,y=h/2-4;
      if(x>0 && y>0) {
        const corners=[[-x,-y,0],[x,-y,0],[x,y,0],[-x,y,0]];
        corners.forEach((p,i)=>lines.push([p,corners[(i+1)%4]]));
      }
    }
    let count=0,spans=0;
    for(const line of lines) {
      let distance=0;
      const pieces=[];
      for(let i=1;i<line.length;i++) {
        const [x,y,r]=line[i-1], [u,v,t]=line[i];
        const len=Math.hypot(u-x,v-y);
        if(len<.001) continue;
        pieces.push({x,y,r:Math.max(r,t),yaw:Math.atan2(v-y,u-x),start:distance,len});
        distance+=len;
      }
      if(distance<3) continue;
      const steps=Math.max(1,Math.round(distance/spacing));
      let side=next()>.5 ? 1:-1, j=0, previous=null;
      for(let i=0;i<steps && count<700;i++) {
        const d=distance*(i+.5)/steps;
        while(j+1<pieces.length && pieces[j+1].start<=d) j++;
        const {x,y,yaw,r,start,len}=pieces[j];
        let placed=null;
        // Slide along the same verge before switching sides at an obstacle.
        search: for(const sign of [side,-side]) for(const offset of [0,2,-2,4,-4]) {
          const pos=d-start+offset;
          if(pos<0 || pos>len) continue;
          const [u,v]=at(x,y,yaw,pos,(r+1.9)*sign);
          if(existing.some(([a,b])=>Math.hypot(a-u,b-v)<spacing*.62)) continue;
          const o={asset:pole.id,x:u,y:v,z:ground(u,v),yaw:yaw/rad+correction,scale:1,network:"power"};
          if(!add(o,.32)) continue;
          if(sign===side && connect(previous,o)) spans++;
          count++;side=sign;placed=o;break search;
        }
        previous=placed;
      }
    }
    return {count,spans};
  }

  function basement(options,next) {
    const {scene,assets}=options;
    if(scene.plane.width!==45 || scene.plane.depth!==60 || scene.objects.length || scene.sculpt || scene.stockTile || scene.holes?.length)
      return {error:"Start an empty 45 x 60 m plane for an underground entrance."};
    const template=options.entrance||"shelter";
    const name=template==="shelter"?"PLACE_07":template;
    const tile=poiStock.get("/Game/_MAPS/_PLACES/"+name);
    if(!tile?.holes?.length || !poiTerrain.templates.includes(name))
      return {error:"Reimport the game PAK to load underground terrain."};
    if(template!=="shelter") {
      // Keep stock transforms and references intact for functional ladder
      // volumes, doors and loot points. Strip away distant surface dressing.
      const cells=tile.holes.map(n=>[n%45-22,Math.floor(n/45)-29.5]);
      const objects=tile.placements.filter(o=>o.z<-.4 || /BP_Ladder_C/.test(o.asset) ||
        cells.some(([x,y])=>Math.hypot(o.x-x,o.y-y)<5)).map(o=>({...o}));
      return {tile,objects,notes:[name+" entrance",objects.length+" stock placements"]};
    }
    const objects=tile.placements.filter(o=>o.asset.endsWith(".SM_Env_Stairs_02")).map(o=>({...o}));
    const lookup=new Map([...assets.values()].map(a=>[a.id.split(".").pop(),a.id]));
    const floor=lookup.get("SM_Bld_Bunker_Concrete_Floor_01"),wall=lookup.get("SM_Bld_Bunker_Wall_Concrete_x1_01");
    if(!floor || !wall || objects.length!==2) return {error:"The bunker kit is unavailable."};
    const add=(asset,x,y,z,yaw=0,extra={})=>objects.push({asset,x,y,z,yaw,scale:1,...extra});
    // Two original stair flights descend west to -5 m. Extend the landing
    // into an enclosed shelter, leaving the east approach open at grade.
    const cols=options.density==="standard"?4:6, rows=next()<.5 ? 4 : 6;
    const left=-cols*2.5, top=2.5-rows*1.25, bottom=top+rows*2.5;
    for(let i=0;i<cols;i++) for(let j=0;j<rows;j++) {
      const x=left+i*2.5, y=top+(j+1)*2.5;
      add(floor,x,y,-5.25);
      add(floor,x,y,-2);
      if(!i) add(wall,x,y,-5);
      if(!j) add(wall,x,top,-5,90);
      if(j===rows-1) add(wall,x,bottom,-5,90);
      if(i===cols-1 && (y<=0 || y>5)) add(wall,0,y,-5);
      if(i===0 || j===0 || j===rows-1) {
        const key=next()<.5 ? "SM_Prop_Warehouse_Boxes_Stacked_02" : "SM_Prop_Warehouse_Pallet_Stacked_01";
        if(next()<.58 && lookup.has(key)) add(lookup.get(key),x+1.25,y-1.25,-5,next()<.5?90:0);
      }
    }
    for(const y of [0,5.2]) for(let k=0;k<4;k++)
      add(wall,k*2.5,y,-5,90,{scaleZ:1.66});
    // Frame three sides of the opening with low concrete parapets.
    for(const y of [-.06,6.06]) for(const x of [3.5,5.5,7.5])
      add(wall,x,y,0,90,{scaleY:.8,scaleZ:.32});
    for(const y of [2,4,6]) add(wall,3.45,y,0,0,{scaleY:.8,scaleZ:.32});
    return {tile,objects,notes:[cols*2.5+" x "+rows*2.5+" m shelter","Floor at -5 m","Stock stair entrance"]};
  }

  function generate(options,normal) {
    const {scene,theme,assets,seed}=options;
    const extra=scenarios[theme];
    if(!extra && !options.power && !options.rail) return normal(options);
    if(!seed) return {error:"Enter a seed."};
    const dense=options.density!=="standard", next=gen.random(seed+"/infrastructure");
    const result=extra ? {objects:[],owners:new Map(),centers:[],interiorObjects:[],interiorSpawns:[],
      clutter:[],detail:{buildings:0,props:0,roads:0,spawns:0},target:0,theme:extra[0],seed,notes:[]} : normal(options);
    if(result.error) return result;
    result.notes??=[];
    if(theme==="underground") {
      const plan=basement(options,next);
      if(plan.error) return plan;
      result.stockTile=plan.tile.id;
      result.objects=plan.objects;
      result.notes.push(...plan.notes);
    }
    const tile=scene.sculpt ? poiSculpt.tile(scene) : poiStock.get(result.stockTile||scene.stockTile);
    const s=site(options,result.objects,tile);
    if(theme==="nuclear") {
      const plan=plant(s,next,dense,options.rail);
      if(typeof plan==="string") return {error:plan};
      result.centers.push(plan.center);
      result.notes.push(plan.towers+" cooling tower"+(plan.towers===1?"":"s"));
    }
    if(options.rail) {
      const rail=tracks(s,next,dense);
      if(rail.error) result.notes.push(rail.error);
      else result.notes.push(rail.metres+" m mainline",rail.sidings+" passing loops",rail.track+" track pieces");
    }
    if(options.power) {
      const {count,spans,error}=powerNetwork(s,next,dense);
      if(error || !count) result.notes.push(error || "No clear power pole locations");
      else result.notes.push(count+(count===1?" power pole":" power poles"),spans+(spans===1?" wire span":" wire spans"));
    }
    if(!result.objects.length) return {error:result.notes.join(" / ") || "Select power poles, train tracks or both."};
    if(extra) {
      for (const o of result.objects) {
        const category=assets.get(o.asset)?.category;
        result.detail[category==="Buildings"?"buildings":category==="Spawn points"?"spawns":"props"]++;
      }
      result.notes.unshift(result.objects.length+" placements");
    }
    return result;
  }
  window.poiInfrastructure={scenarios,generate};
})();
