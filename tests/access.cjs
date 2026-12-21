const assert=require("node:assert/strict");
const fs=require("node:fs");
global.window=global;
for(const name of ["project","roads","stock-tile-view","sculpt","poi-generator","edit-tools"])require("../"+name+".js");
function load(name,variable){return eval(fs.readFileSync(require.resolve("../"+name+".js"),"utf8")+"\n"+variable);}
global.poiSpawn=load("spawners","poiSpawn");
global.poiGrading=load("grading","poiGrading");
const A=load("access","poiAccess");
global.poiAccess=A;
const replay=load("access-replay","poiAccessReplay");
const empty=poiProject.create("Access",45,60);
const model={asset:"wall",id:"block",x:0,y:0,z:0,yaw:0,scale:1};
const assets=new Map([["wall",{bounds:[[-2250,2250],[-10,10],[0,280]],name:"wall",category:"Props"}]]);
const road={...model,id:"road",asset:poiProject.street,length:60,width:7,yaw:90,roadShape:"straight"};
const spur={...road,id:"spur",x:8.5,y:3,width:3.6,yaw:0,length:10};
const site=(...objects)=>A.environment({...empty,objects},assets);
const net=(...objects)=>A.network(site(...objects));
assert.equal(net(road,spur).components.length,1);
assert.equal(net(road,spur).issues.length,0);
assert.equal(net(road,{...spur,x:9}).components.length,2);
assert(net(road,{...spur,x:9}).issues.some(i=>i.message.includes("Loose road")));
assert(net(road,{...spur,z:.5}).issues.some(i=>i.message.includes("Height step")));
assert.equal(net(road,{...spur,x:0}).components.length,1);
assert.equal(net(road).entries.length,2);
function connect(e,from,to){return A.byRoad(e,A.network(e),from,to);}
const origin={x:-1.3,y:-20},dest={x:12,y:3};
const branch=connect(site(road,spur),origin,dest);
assert.equal(branch.roads,2);
assert.equal(branch.points.length,3);
assert(A.distance(branch.points[0],{x:0,y:-20})<1e-6);
assert(A.distance(branch.points[1],{x:0,y:3})<1e-6);
assert(A.distance(branch.points[2],dest)<1e-6);
assert(connect(site(road,{...spur,x:9}),origin,dest).error);
assert(connect(site(road,{...spur,z:.2}),origin,dest).error);
assert(connect(site(road),origin,{x:14,y:-14}).error);
assert(connect(site(road),origin,origin).error);
const cross=site(road,{...spur,x:0,length:38});
assert.equal(connect(cross,origin,dest).points.length,3);
const overpass=site(road,{...spur,x:0,length:38,z:4});
assert(connect(overpass,origin,dest).error);
assert.equal(A.snapRoad(overpass,{x:0,y:3}).z,4);
assert.equal(connect(overpass,origin,overpass.roads[0].nearest({x:1,y:3})).points.length,2);
for(const roadShape of ["tee","cross"]){
 const joint=site({...road,yaw:0,length:20,roadShape});
 const result=connect(joint,{x:-8,y:0},{x:0,y:-8});
 assert.deepEqual(result.points,[{x:-8,y:0},{x:0,y:0},{x:0,y:-8}]);
}
const bend=site({...road,yaw:0,roadShape:"left",length:20});
const bent=connect(bend,{x:-9,y:1},{x:9,y:1});
assert(bent.points.length>15&&bent.points.some(p=>p.y>4));
const loop=site({...road,x:-10,width:4},{...road,x:10,width:4},
 {...spur,x:0,y:10,length:20},{...spur,x:0,y:-10,length:20});
const shorter=connect(loop,{x:-10,y:5},{x:10,y:4});
assert(shorter.points.some(p=>p.y===10)&&shorter.points.every(p=>p.y>=4));
const turnback=A.route([{x:0,y:-10},{x:0,y:10},{x:0,y:-10}],A.profiles.pickup);
assert(Math.abs(turnback.path.at(-1).s-40)<1e-6);
assert(turnback.warnings.some(w=>w.message.includes("U-turn")));
const terraces=site(...Array.from({length:12},(_,i)=>({...road,id:"r"+i,x:i*3-18,width:3,z:i/10})));
for(let i=0;i<12;i++)for(const y of [-24,-8,0,8,24])assert.equal(terraces.height({x:i*3-18,y}),i/10);
assert.equal(terraces.height({x:-16.5,y:-8}),.1);
assert.equal(terraces.height({x:18,y:-8}),0);
assert(net({...road,z:.5}).issues.some(i=>i.message.includes("above ground")));
assert(net({...road,z:-.5}).issues.some(i=>i.message.includes("buried")));
assert(net(road,{...model,y:30,hidden:true}).issues.some(i=>i.message.includes("ends inside")));
assert.equal(A.network(A.environment(require("../examples/Hillside Bend.uts-poi.json"),assets)).components.length,1);
const plan={...A.defaults(),route:[{x:-12,y:-5},{x:4,y:-5},{x:4,y:16}],trailer:true};
const run=A.drive(site(),plan);
assert.equal(run.issues.length,0);
assert.equal(A.driveStats({frames:[]}),null);
const runStats=A.driveStats(run);
assert(runStats.hitch>30&&runStats.hitch<60);
assert.equal(runStats.flagged,0);
assert.equal(runStats.first,-1);
assert(Math.abs(runStats.clearance-.18)<1e-6);
assert.equal(run.stations[1].radius,A.profiles.pickup.radius);
assert.equal(run.stations[1].delta,Math.PI/2);
const split=A.drive(site(),{...plan,route:[plan.route[0],{x:3,y:-5},...plan.route.slice(1)]});
assert.equal(split.length,run.length);
assert.equal(split.stations[2].radius,run.stations[1].radius);
assert(split.stations[1].index<split.stations[2].index);
const repeat=A.drive(site(),{...plan,route:[{x:0,y:0},{x:10,y:0},{x:0,y:0},{x:10,y:0},{x:0,y:0}]});
assert.equal(repeat.stations.at(-1).index,repeat.frames.length-1);
assert.deepEqual(repeat.issues.filter(i=>i.message.includes("U-turn")).map(i=>i.index),
 repeat.stations.slice(1,-1).map(s=>s.index));
const doubles=A.route([{x:0,y:0},{x:0,y:0},{x:1,y:0},{x:1,y:0}],A.profiles.pickup);
assert.deepEqual(doubles.stations.map(s=>s.index),[0,0,4,4]);
const shortS=A.route([{x:-20,y:0},{x:0,y:0},{x:0,y:8},{x:20,y:8}],A.profiles.pickup);
assert.equal(shortS.warnings.length,2);
assert(Math.abs(shortS.stations[1].radius-4)<1e-6);
assert(shortS.stations[1].delta>0&&shortS.stations[2].delta<0);
assert(run.frames.length>100);
assert(run.frames.every(f=>Math.abs(A.distance(f.axle,f.hitch)-3.5)<1e-5));
assert(run.frames.every(f=>Number.isFinite(f.hitchAngle)&&Math.abs(f.vehicle.clearance-.22)<1e-6));
const rise=A.drive(site({...road,grade:10,z:3}),{...plan,trailer:false,route:[{x:0,y:-10},{x:0,y:11}]});
const slopeReplay=replay.create(site({...road,grade:10,z:3}),{...plan,trailer:false},rise);
const driver={driver:true,range:1,pitch:0,yaw:0};
const startCab=slopeReplay.sample(0,driver).camera.eye;
const midway=slopeReplay.sample(0,driver,.5).camera.eye;
const nextCab=slopeReplay.sample(1,driver).camera.eye;
assert(Math.abs((midway[1]-startCab[1])*2-(nextCab[1]-startCab[1]))<.00001);
assert(midway[2]>startCab[2]);
const wallSite=site({...model,y:-16});
const testPlan={...plan,trailer:false,route:[{x:0,y:-10},{x:0,y:2}]};
const sight=replay.create(wallSite,testPlan,A.drive(wallSite,testPlan));
assert(sight.sample(0,{range:1,yaw:0,pitch:.08}).camera.eye[2]>3.7);
assert(rise.frames.every(f=>Math.abs(f.vehicle.grade-10)<1e-5 && Math.abs(f.vehicle.clearance-.22)<1e-6));
const csv=A.samples(rise).trim().split("\r\n");
assert.equal(csv.length,rise.frames.length+1);
assert.equal(csv[1],'0.000,0.000,-10.000,2.000,90.000,10.000,0.000,0.220,,,,""');
assert(!A.samples(run).includes("NaN"));
const tight=A.drive(site(),{...plan,route:[{x:0,y:0},{x:2,y:0},{x:2,y:2}]});
const warning=tight.issues.find(i=>i.message.includes("Tight"));
assert(tight.frames[warning.index].issues.includes(warning.message));
const tightStats=A.driveStats(tight);
assert.equal(tightStats.first,tight.frames.findIndex(f=>f.issues.length));
assert.equal(tightStats.distance,tight.frames[tightStats.first].p.s);
assert.equal(tightStats.flagged,tight.frames.filter(f=>f.issues.length).length);
for(const profile of Object.keys(A.profiles)){
 const movement=A.drive(site(),{...plan,profile});
 const f=movement.frames[0];
 assert(Math.abs(A.distance(f.p,f.nose)-A.profiles[profile].base)<.001);
 const sim=replay.create(site(),{...plan,profile},movement);
 for(const index of [0,Math.floor(movement.frames.length/2),movement.frames.length-1]){
   const sample=sim.sample(index,{range:1,yaw:-.45,pitch:.3});
   const cab=sim.sample(index,{driver:true,yaw:0,pitch:0});
   for(const c of [sample.camera,cab.camera]){
     for(const key of ["right","forward","up"])assert(Math.abs(Math.hypot(...c[key])-1)<1e-6);
     assert(c.eye.every(Number.isFinite));
   }
   assert.equal(sample.parts.filter(p=>p.scale&&!p.shape.flat).length,6);
   assert(sample.parts.length>cab.parts.length);
   for(const part of sample.parts){
     assert(part.position.every(Number.isFinite));
     assert(part.shape.points.every(p=>p.every(Number.isFinite)));
     assert(part.shape.faces.every(face=>face.slice(0,3).every(i=>part.shape.points[i])));
   }
 }
 assert.equal(poiProject.parse(JSON.stringify({...empty,access:{...plan,profile}})).access.profile,profile);
}
assert(run.frames.some(f=>f.axle.x<3.5&&f.p.x>3.98&&f.p.y>1));
assert(A.drive(site(model),plan).issues.some(i=>i.id===model.id));
assert(A.drive(site({...model,z:3}),plan).issues.length===0);
assert(A.drive(site(),{...plan,route:[{x:0,y:0},{x:2,y:0},{x:2,y:3}]}).issues.some(i=>i.message.includes("Tight")));
const start={x:0,y:-15},end={x:5,y:12};
const marker={...model,id:"vendor",asset:poiSpawn.ids.vending,...end};
const blocked=A.walk(site(model,marker),start);
assert.equal(blocked.trace(end).length,0);
assert(!blocked.targets[0].ok);
const clear=A.walk(site(marker),start);
assert(clear.trace(end).length>25&&clear.targets[0].ok);
const direct=clear.trace(end);
const visits=[{x:0,y:-5},{x:8,y:8},{x:2,y:12}];
const outing=A.walkTour(clear,visits,start);
assert(!outing.blocked&&outing.legs.length===4);
assert.equal(outing.path[0].x,outing.path.at(-1).x);
assert.equal(outing.path[0].y,outing.path.at(-1).y);
assert(Math.abs(outing.length-A.walkingStats(outing.path).length)<1e-6);
assert(outing.legs.every((leg,i)=>A.distance(leg.p,outing.path[leg.index])<.3&&(!i||leg.at>outing.legs[i-1].at)));
assert.deepEqual(A.walkTour(clear,[],end).path,direct);
const broken=A.walkTour(blocked,visits,start);
assert.equal(broken.legs.length,1);
assert.equal(broken.blocked.name,"Stop 2");
assert(broken.path.every(p=>p.y<0));
assert(A.walkTour(blocked,[{x:0,y:0}],start).blocked);
const doubled=A.walkTour(clear,[...visits,visits[2]]);
assert.equal(doubled.legs[3].at,doubled.legs[2].at);
assert(A.walkSamples(doubled).includes("Stop 3 + Stop 4"));
const walkSheet=A.walkSamples(outing).trim().split("\r\n");
assert.equal(walkSheet.length,outing.path.length+1);
assert(walkSheet.at(-1).endsWith("Destination"));
const tourPreview=replay.walkthrough(site(),outing.path,outing.legs);
assert(Math.abs(tourPreview.total-outing.length)<.001);
for(const leg of outing.legs){
 const p=tourPreview.sample(leg.at,{pitch:0,yaw:0}).camera.eye;
 assert(A.distance(leg.p,{x:p[0],y:p[1]})<.3);
}
const nearby=A.visitNearby(clear,start,[end,...visits,visits[1],start].map(p=>({p,label:"Point"})),[],end);
assert.equal(nearby.length,3);
assert(A.distance(nearby[0],visits[0])<.3);
assert.equal(A.visitNearby(blocked,start,[{p:end}]).length,0);
assert.equal(A.visitNearby(clear,start,Array.from({length:50},(_,i)=>({p:{x:1,y:i-24}}))).length,12);
const scrambled=[{x:0,y:9},{x:0,y:-8},{x:0,y:3}];
const ordered=A.shortenWalk(clear,scrambled,{x:0,y:18});
assert(ordered.saved>30);
assert.deepEqual(ordered.order.map(p=>p.y),[-8,3,9]);
assert.equal(A.shortenWalk(clear,ordered.order,{x:0,y:18}),undefined);
assert.equal(A.shortenWalk(blocked,scrambled,start),undefined);
const schedule=A.walkTour(clear,ordered.order,{x:0,y:18});
const marked=A.tourStarts(schedule);
assert.equal(marked.length,3);
assert(marked.every(s=>s.kind==="walk"&&s.yaw===90));
assert.equal(A.tourStarts(schedule,marked).length,0);
assert.equal(A.tourStarts(schedule,[marked[1]]).length,2);
assert.equal(A.tourStarts(A.walkTour(clear,ordered.order)).at(-1).yaw,90);
assert(Math.abs(A.walkingStats(direct).length-A.distance(direct[0],direct.at(-1)))<1e-6);
const slit=site();
slit.hole=p=>p.y>0&&p.y<1&&p.x<8;
const detour=A.walk(slit,start).trace({x:0,y:12});
assert(detour.length&&detour.some(p=>p.x>=8)&&!detour.some(p=>slit.hole(p)));
const diagonal=A.walk(site(),{x:-10,y:-10}).trace({x:10,y:10});
assert(Math.abs(A.walkingStats(diagonal).length-Math.hypot(20,20))<.5);
assert.equal(A.walkingStats(diagonal).maxGrade,0);
assert(!clear.trace({x:24,y:0}).length);
const stair=site();
stair.height=p=>.1*p.y;
const ascent=A.walk(stair,start).trace({x:0,y:15});
const stats=A.walkingStats(ascent);
assert(Math.abs(stats.maxGrade-10)<.001&&stats.ascent>2.96&&stats.descent===0);
const eye=replay.walkthrough(stair,ascent);
assert(Math.abs(eye.total-stats.length)<.001);
assert(eye.sample(0,{pitch:0,yaw:0}).camera.right[0]<-.99,"Walking along +Y, the diner at negative X must appear on the right");
assert.equal(eye.sample(0,{pitch:0,yaw:0}).camera.verticalFov,59);
assert(slopeReplay.sample(0,driver).camera.right[0]<-.99);
assert(Math.abs(eye.sample(0,{pitch:0,yaw:0}).camera.eye[2]-ascent[0].z-1.65)<1e-4);
assert(eye.sample(eye.total,{pitch:0,yaw:0}).camera.forward.every(Number.isFinite));
const corner=site();
corner.plane={width:3.2,depth:3.2};
corner.hole=p=>(p.x<0)!==(p.y<0);
const routeWalk=A.walk(corner,{x:-.75,y:-.75});
assert(!routeWalk.trace({x:.75,y:.75}).length,"Can’t walk diagonally through touching corners");
const step=site();
step.height=p=>p.y>0?1:0;
assert(!A.walk(step,start).trace(end).length);
const hill=site();
hill.height=p=>Math.abs(p.x)<1?Math.max(0,.9-Math.abs(p.y)*.32):0;
const aroundHill=A.walk(hill,{x:0,y:-6}).trace({x:0,y:6});
assert(aroundHill.some(p=>Math.abs(p.x)>1));
assert(A.walkingStats(aroundHill).ascent<.05);
const corral=site(...[0,90,180,270].map((yaw,i)=>({
 ...model,id:"face"+i,yaw,...A.offset({x:0,y:0},yaw*Math.PI/180,0,6)
})));
const pen=A.walk(corral,start);
assert(!A.corridors(pen,A.profiles.cobra).clear({x:0,y:0}));
assert(A.corridors(clear,A.profiles.bear).clear(end));
assert(!pen.trace({x:0,y:5.5},1.1).length);
const row={x:12,y:0,yaw:-90,angle:90,width:3,depth:6,count:3};
const finish=A.finishBay([{x:0,y:-20}],row,1,A.profiles.pickup,empty.plane);
assert.equal(finish.points.length,3);
assert(Math.abs(finish.points.at(-1).x-10.445)<.001);
assert(A.finishBay(finish.points,row,1,A.profiles.pickup,empty.plane).error);
const parked={...model,id:"car",asset:poiSpawn.ids.car,x:12};
const parkingWalk=site(parked,{...parked,id:"trailer",x:4,asset:poiSpawn.ids.trailer,yaw:90});
const fromSide={x:0,y:0},otherSide={x:19,y:0};
const reserved=A.walk(parkingWalk,fromSide,"pickup"),free=A.walk(parkingWalk,fromSide);
assert(reserved.blocked[reserved.at(12,0)]&&!free.blocked[free.at(12,0)]);
assert.equal(reserved.reservations.length,2);
assert(reserved.targets.every(m=>m.ok));
assert.deepEqual(A.corridors(reserved,A.profiles.pickup).reachable,A.corridors(free,A.profiles.pickup).reachable);
const roundCars=reserved.trace(otherSide);
assert(A.walkingStats(roundCars).length>A.walkingStats(free.trace(otherSide)).length);
assert(roundCars.every(p=>!reserved.blocked[reserved.at(p.x,p.y)]));
const occupiedView=replay.walkthrough(parkingWalk,roundCars,[],reserved.reservations);
const movingParts=occupiedView.sample(0,{yaw:0,pitch:0}).parts;
assert.deepEqual(occupiedView.sample(0,{yaw:0,pitch:0}).hiddenMarkers,new Set(["car","trailer"]));
assert.equal(movingParts.filter(p=>p.scale&&!p.shape.flat).length,6);
assert(movingParts.every(p=>p.position.every(Number.isFinite)));
assert(A.drive(site(parked),{...plan,route:finish.points}).issues.some(i=>i.id==="car"&&i.message.includes("spawn")));
for(const angle of [0,45,60,90]){
 const aim=A.finishBay([],{...row,angle},1,A.profiles.cobra,empty.plane);
 const end=A.drive(site(),{...plan,profile:"cobra",trailer:false,route:aim.points}).frames.at(-1);
 assert(A.distance(A.offset(end.p,end.p.heading,A.profiles.cobra.base/2),row)<1e-6);
 const bays=A.lot({...row,angle}).bays;
 assert.equal(bays.length,3);
 assert(!poiGenerator.overlaps(bays[0].poly,bays[1].poly));
}
const env=site(road),before=JSON.stringify(env.scene);
assert.deepEqual(A.parking(env,{...row,y:21},{driveway:true}).problems,[]);
const carPark=A.parking(env,row,{level:true,pave:true,driveway:true,marker:"car"});
assert.deepEqual(carPark.problems,[]);
assert.equal(carPark.roads.length,2);
assert.equal(carPark.markers[0].asset,poiSpawn.ids.car);
assert.equal(JSON.stringify(env.scene),before);
assert(A.parking(site(model),row).problems.length);
assert(A.parking(env,{...row,yaw:90},{driveway:true}).problems.length);
assert(A.parking(env,{...row,x:21}).problems.length);
assert(A.parking(site(road,carPark.markers[0]),row,{marker:"car"}).problems.length);
assert.deepEqual(A.parking(site(road,carPark.markers[0]),row).notes,[]);
assert(A.parking(site(road,{...carPark.markers[0],x:row.x-3}),row).notes.length);
const pair={level:true,pave:true,driveway:true,markers:["car","","trailer"]};
const mixed=A.parking(env,row,pair);
assert.deepEqual(mixed.problems,[]);
assert.deepEqual(mixed.markers.map(m=>poiSpawn.kind(m.asset)),["car","trailer"]);
assert.equal(A.distance(...mixed.markers),6);
assert(A.parking(env,row,{markers:["car","trailer"]}).problems.some(s=>s.includes("4.5 m")));
assert(!A.parking(env,{...row,width:4.5},{markers:["car","trailer"]}).problems.length);
assert(!A.parking(env,row,{markers:["car","car","car"]}).problems.length);
const occupied=site(road,{...parked,x:row.x+2});
assert(A.parking(occupied,row,{markers:["","car"]}).problems.some(s=>s.includes("already")));
assert(A.parking(env,row,{markers:["loot"]}).problems.length);
const raised=site({...road,x:row.x,z:.35});
assert.equal(A.parking(raised,row,{markers:["car"]}).markers[0].z,.35);
const lane=A.corridors(clear,A.profiles.pickup);
for(const angle of [0,45,60,90]){
 const rotated={...row,angle};
 const bay=A.lot(rotated).bays[1];
 const info=A.bayInfo(env,rotated,bay,"pickup",clear,lane);
 assert(info.open&&!info.markers.length&&!info.notes.length);
 assert(info.exit.yaw>=-180&&info.exit.yaw<=180);
 const center=A.offset(info.exit,info.exit.yaw*Math.PI/180,A.profiles.pickup.base/2);
 assert(A.distance(center,bay.p)<1e-5);
 assert(bay.aisle.x<Math.min(...bay.poly.map(p=>p[0])));
 if(angle)assert(A.offset(info.exit,info.exit.yaw*Math.PI/180,2).x<info.exit.x);
}
assert(A.bayInfo(env,row,A.lot(row).bays[1],"bear",clear,lane).notes.some(n=>n.includes("Too small")));
const lotSpaces=A.findParking(env,row,pair,[row],clear,lane,{x:12,y:0});
assert(lotSpaces.length>1&&lotSpaces.length<=12);
for(const spot of lotSpaces){
 const proposed=A.parking(env,spot,pair);
 assert(!proposed.problems.length);
 assert(!poiGenerator.overlaps(proposed.poly,A.lot(row).poly));
 assert(Math.abs(proposed.access.x)<Math.abs(spot.x));
}
assert.deepEqual(A.findParking(site(),row,pair,[],clear,lane),[]);
assert.deepEqual(A.findParking(env,{...row,count:12,width:5,depth:12,angle:0},pair,[],clear,lane),[]);
assert.deepEqual(A.findParking(env,row,{markers:["car","trailer"]},[],clear,lane),[]);
assert.equal(JSON.stringify(env.scene),before);
const access={...plan,entry:start,goal:end,parking:[row]};
const drivePose={kind:"drive",name:"Pickup at bend",profile:"pickup",trailer:true,x:0,y:-15,yaw:90};
const walkPose={kind:"walk",name:"Walk north",x:0,y:0,yaw:-90};
access.starts=[drivePose,walkPose];
assert(!A.checkStart(site(),clear,drivePose).length);
assert(A.checkStart(site(),clear,{...drivePose,x:22,yaw:0}).some(s=>s.includes("origin outside")));
assert(A.checkStart(site(model),blocked,walkPose).length);
assert(A.checkStart(site(model),blocked,{...drivePose,y:-1}).some(s=>s.includes("wall")));
assert(!A.checkStart(site(),clear,walkPose).length);
// F6 checks the actual setup, including a temporary detached trailer,
// then checks two metres in the direction of travel.
const edgePose={...drivePose,y:25};
assert(!A.checkStart(site(),clear,edgePose).length);
assert.match(A.checkStart(site(),clear,edgePose,null,true)[0],/First 2 m.*site edge/);
assert.match(A.inspectStart(site(),clear,{...walkPose,y:-29},null,true).ahead,/edge/);
const detached={...drivePose,y:-22,parkBehind:true};
assert(!A.checkStart(site(),clear,{...detached,parkBehind:false}).length);
const detachedCheck=A.inspectStart(site(),clear,detached,null,true);
assert.match(detachedCheck.flags[0],/Trailer.*site edge/);
assert(Math.abs(detachedCheck.frame.hitch.y-(detached.y+A.profiles.pickup.rear-7))<1e-6);
const highRoad=site({...road,z:.65});
assert(A.checkStart(highRoad,clear,drivePose).some(f=>f.includes("Pavement")));
const intoWall={...walkPose,y:1.8};
assert(!A.checkStart(site(model),blocked,intoWall).length);
assert.match(A.inspectStart(site(model),blocked,intoWall,null,true).ahead,/obstructed/);
for(const pose of [walkPose,intoWall,{...drivePose,y:-1},edgePose]){
  const snapshot=JSON.stringify(pose),env=site(model);
  const options=A.nearbyStarts(env,blocked,pose);
  assert(options.length>0&&options.length<=5);
  for(const {x,y,frame} of options){
    assert(A.distance(pose,{x,y})<=10.001);
    assert.deepEqual(A.checkStart(env,blocked,{...pose,x,y},null,true),[]);
    if(pose.kind==="walk")assert(blocked.prev[blocked.at(x,y)]>=0);
    else assert(frame.tow&&Math.abs(frame.p.heading-Math.PI/2)<1e-8);
  }
  assert.equal(JSON.stringify(pose),snapshot);
}
const packed=site({...model,scale:160});
assert.deepEqual(A.nearbyStarts(packed,A.walk(packed,start),walkPose),[]);
assert.deepEqual(A.nearbyStarts(packed,clear,{...drivePose,y:0}),[]);
for(const p of [drivePose,walkPose]){
 const view=replay.startView(site(),p)({driver:true,pitch:0,yaw:0});
 assert(Math.abs(Math.atan2(view.camera.forward[1],view.camera.forward[0])*180/Math.PI-p.yaw)<.001);
}
const example=poiProject.parse(JSON.stringify(require("../examples/Diner Drive Test.uts-poi.json")));
const dinerRoute=connect(A.environment(example,assets),{x:0,y:-23},{x:14,y:24});
assert.equal(dinerRoute.points.length,3);
assert.equal(dinerRoute.roads,3);
assert(A.distance(dinerRoute.points[1],{x:0,y:24})<1e-6);
assert.deepEqual(connect(A.environment(example,assets),{x:0,y:-23},{x:14.04,y:23.91}),dinerRoute);
assert.deepEqual(example.access.starts.map(p=>p.kind),["drive","walk"]);
const dinerSite=A.environment(example,assets);
function searchBays(e,p,j=1,whole=false){
 const candidates=A.bayApproaches(e,A.network(e),p,p.parking[0],j,whole);
 let step=candidates.next();
 while(!step.done)step=candidates.next();
 return step.value;
}
const savedDiner=JSON.stringify(example);
const choices=searchBays(dinerSite,example.access,0,true);
assert.equal(choices.skipped,1);
assert.equal(choices.gates,2);
assert(choices.results.every(r=>r.index!==0));
const winner=choices.results[0];
assert.equal(winner.index,1);
assert.equal(winner.stats.flagged,0);
assert.equal(winner.gate,1);
assert(winner.offRoad<.1&&winner.length>60);
assert(choices.results.some(r=>r.index===1&&r.gate===2&&r.stats.message?.includes("Tight turn")));
assert(searchBays(dinerSite,example.access,0).results[0].stats.message.includes("spawn"));
const towed=searchBays(dinerSite,{...example.access,trailer:true});
assert(towed.results.every(s=>s.gate===1&&s.stats.message.includes("Trailer extends")));
assert(towed.results[0].points[0].y>winner.points[0].y+3);
assert(searchBays(site(),example.access).error.includes("boundary"));
assert(searchBays(site({...road,length:57}),example.access).error.includes("entrance"));
assert(searchBays(site(road,...A.lot(row).bays.map((b,i)=>({...parked,...b.p,id:"m"+i}))),
 {...example.access,parking:[row]},1,true).error.includes("Every bay"));
assert.equal(JSON.stringify(example),savedDiner);
for(const path of choices.results){
 const sim=A.drive(dinerSite,{...example.access,route:path.points}),f=sim.frames.at(-1);
 const center=A.offset(f.p,f.p.heading,A.profiles.pickup.base/2);
 assert(A.distance(center,A.lot(example.access.parking[0]).bays[path.index].p)<.001);
 assert.equal(path.stats.flagged,A.driveStats(sim).flagged);
 assert(!sim.frames[0].issues.some(i=>i.includes("edge")));
}
const narrow=site({...parked,x:4.1,y:0,yaw:0});
const alley={...A.defaults(),route:[{x:0,y:-10},{x:0,y:10}]};
assert(!A.drive(narrow,alley).issues.length);
assert(!A.drive(narrow,{...alley,parkedProfile:"cobra"}).issues.length);
const occupiedAlley={...alley,parkedProfile:"bear"};
const parkedDrive=A.drive(narrow,occupiedAlley);
assert(parkedDrive.issues.some(i=>i.id==="car"&&i.message.includes("Overlaps parked Bear")));
assert.equal(parkedDrive.reservations.length,1);
const occupiedCamera=replay.create(narrow,occupiedAlley,parkedDrive).sample(0,{driver:true,yaw:0,pitch:0});
assert(occupiedCamera.hiddenMarkers.has("car"));
assert(A.checkStart(narrow,clear,{...drivePose,y:0},"bear").some(m=>m.includes("parked Bear")));
assert(!A.drive(site({...parked,x:4.1,y:0,yaw:90}),occupiedAlley).issues.length);
assert(!A.drive(site({...parked,x:4.1,y:0,z:6}),occupiedAlley).reservations.length);
for(const [profile,trailer,part] of [["pickup",false,null],["bear",false,"Bear"],["pickup",true,"Trailer"]]){
 const trial=A.drive(dinerSite,{...example.access,profile,trailer});
 const flags=trial.frames.at(-1).issues.filter(s=>s.includes("extends outside the bay"));
 assert.equal(flags.length,part?1:0);
 if(part)assert(flags[0].includes(part)&&flags[0].includes("bay 2"));
}
const guide=A.guide(access,null,[{...road,z:.35}]);
assert.equal(guide.bays.length,3);
assert.equal(guide.points.length,run.frames.length);
assert.equal(guide.points[0].z,.06);
assert(guide.points.some(p=>Math.abs(p.z-.41)<.001));
assert.equal(guide.entry.z,.41);
assert.equal(guide.goal.y,end.y);
assert.equal(guide.starts[1].z,.41);
const parse=access=>poiProject.parse(JSON.stringify({...env.scene,access}));
assert.deepEqual(parse({...access,walkStops:nearby}).access.walkStops,nearby);
assert.equal(A.guide({...access,walkStops:visits},null,[]).walkStops.length,3);
for(const walkStops of [null,[null],[{x:0,y:31}],[{...start,label:7}],[{...start,label:"A\nB"}],Array(13).fill(start)])
 assert.throws(()=>parse({...access,walkStops}),/Invalid walking stops/);
assert.deepEqual(parse(access).access,access);
const siteStamp=A.testSite(env.scene);
assert(A.inspectStart(site(),clear,drivePose).frame.tow);
assert(!A.inspectStart(site(),clear,{...drivePose,trailer:false}).frame.tow);
const chase={driver:false,pitch:.38,yaw:-.42,range:1};
const rig=replay.startView(site(),drivePose)(chase);
const solo=replay.startView(site(),{...drivePose,trailer:false})(chase);
assert(rig.parts.length>solo.parts.length&&rig.camera.eye.every(Number.isFinite));
const recorded={...drivePose,test:{outcome:"passed",key:A.testKey(siteStamp,drivePose),date:"2026-12-20",note:"Wide enough\nfor a trailer"}};
const problem={...walkPose,test:{outcome:"issue",key:A.testKey(siteStamp,walkPose),date:"2026-12-20",note:"Check the door"}};
const tests=[recorded,problem,{...walkPose,test:{note:"Try the hill"}},{...recorded,yaw:70}];
const setups=A.startSetups(site(),tests,0);
assert.equal(setups.length,16);
assert.equal(setups.filter(o=>o.existing>=0).length,1);
assert.equal(setups.find(o=>o.existing===0).title,"Pickup + trailer");
assert(setups.every(({pose})=>pose.yaw===recorded.yaw&&pose.y===recorded.y&&pose.x===recorded.x&&!pose.test));
assert.deepEqual(A.startSetups(env,tests,1),[]);
assert.equal(A.startSetups(site(model),[{...drivePose,y:-1}],0).filter(o=>o.flags.length).length,16);
const logCsv=A.testCsv(env,clear,{starts:[...tests,{...walkPose,name:'=3,"Name"',test:{note:" +4"}}]});
assert(logCsv.includes('"Retest","Passed","2026-12-20"')&&logCsv.includes('"Needs work","Needs work"'));
assert(logCsv.includes('"\'=3,""Name"""')&&logCsv.includes('"\' +4"'));
assert(logCsv.includes('"Wide enough\nfor a trailer"'));
assert.deepEqual(parse({...access,starts:tests}).access.starts,tests);
const results=A.testProgress(siteStamp,tests);
assert.deepEqual(results.counts,{passed:1,issue:1,pending:1,retest:1});
assert.equal(results.next(-1),1);
assert.equal(results.next(1),2);
assert.equal(results.next(3),1);
assert.equal(A.testProgress(siteStamp,[recorded]).next(-1),-1);
assert.equal(A.testProgress(siteStamp,[walkPose]).next(-1),0);
assert.equal(A.testProgress(siteStamp,[walkPose]).next(0),-1);
assert.equal(A.testResult(siteStamp,{...recorded,name:"Another name"}).outcome,"passed");
for(const diff of [{trailer:false},{x:.1},{profile:"bear"}])
 assert.equal(A.testResult(siteStamp,{...recorded,...diff}).outcome,"retest");
assert.equal(A.testSite({...env.scene,access,name:"New",objects:env.scene.objects.map(o=>({...o,hidden:true,locked:true}))}),siteStamp);
for(const diff of [{objects:[...env.scene.objects,model]},{sculpt:[0,1,0]},{holes:[1]}]){
 const changed=A.testSite({...env.scene,...diff});
 assert.equal(A.testResult(changed,recorded).outcome,"retest");
 assert.equal(A.testResult(changed,recorded).note,recorded.test.note);
}
for(const test of [null,true,[],{note:"x".repeat(241)},{note:"x\0"},{note:[]},{outcome:"passed"},{...recorded.test,outcome:"invalid"},{...recorded.test,key:""}])
 assert.throws(()=>parse({...access,starts:[{...drivePose,test}]}),/Invalid test result/);
assert.throws(()=>parse({...access,reserveSpawns:1}),/pedestrian clearance/);
assert.equal(parse({...access,parkedProfile:"bear"}).access.parkedProfile,"bear");
assert.throws(()=>parse({...access,parkedProfile:"invalid"}),/parked vehicle/);
for(const bad of [null,{},[{}],Array(25).fill(walkPose),[{...drivePose,profile:"bogus"}],
  [{...drivePose,trailer:null}],[{...walkPose,name:" "}],[{...walkPose,yaw:361}],
  [{...walkPose,x:40}],[{...walkPose,name:"a\nb"}],[{...walkPose,kind:"fly"}]]){
  assert.throws(()=>parse({...access,starts:bad}),/Invalid test start/);
}
for(const bad of [null,{}, {...plan,profile:"bad"},{...plan,route:[{x:28,y:0}]},{...plan,entry:{}},{...plan,goal:{x:0,y:31}},
 {...plan,parking:[{...row,count:99}]},{...plan,parking:[{...row,angle:30}]},{...plan,route:Array(101).fill(start)}]){
 assert.throws(()=>parse(bad),/Invalid drive/);
}
assert(!poiProject.parse(before).access);
console.log("Access checks passed · road joins, heights, towing, parking, walking and JSON validation.");
