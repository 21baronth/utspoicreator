const assert = require("node:assert/strict");
global.window=global;
global.poiAccess=eval(require("node:fs").readFileSync(require.resolve("../access.js"),"utf8")+"\npoiAccess");
for (const name of ["project","roads","stock-tile-view","poi-generator","area-export"]) require("../"+name+".js");

const assets=new Map([["house",{bounds:[[-500,500],[-300,300],[0,210]]}]]);
const scene=poiProject.create("Large settlement",300,300);
const road={id:"street",asset:poiProject.street,x:0,y:20,z:0,yaw:0,width:6,length:240,scale:1};
const house={id:"a",asset:"house",x:70,y:20,z:0,yaw:0,scale:1};
scene.objects=[road,house,{...house,id:"b",x:91,owner:"c"},{...house,id:"c",x:105}];
const before=JSON.stringify(scene);
const withPlan={...scene,access:{profile:"pickup",trailer:false,entry:{x:70,y:12},goal:{x:64,y:29},
  walkStops:[{x:52,y:20,label:"Garage"},{x:74,y:6}],
  starts:[{kind:"walk",name:"Walk",x:58,y:12,yaw:34},{kind:"walk",name:"Other",x:94,y:12,yaw:0}],
  route:[{x:64,y:20},{x:80,y:20}],parking:[{x:68,y:26,yaw:0,width:3,depth:6,count:1,angle:90}]}};
const plan=poiArea.extract(withPlan,{x:70,y:20},"Test",assets).project.access;
assert.deepEqual(plan.route,[{x:-6,y:0},{x:10,y:0}]);
assert.deepEqual(plan.entry,{x:0,y:-8});
assert.deepEqual(plan.goal,{x:-6,y:9});
assert.deepEqual(plan.walkStops,[{x:-18,y:0,label:"Garage"},{x:4,y:-14}]);
assert(!poiArea.extract(withPlan,{x:76,y:20},"Test",assets).project.access.walkStops);
assert.deepEqual(plan.starts,[{kind:"walk",name:"Walk",x:-12,y:-8,yaw:34}]);
assert.equal(poiArea.extract(withPlan,{x:89,y:20},"Test",assets).project.access.goal,null);
assert.equal(plan.parking[0].x,-2);
assert.equal(poiArea.extract(withPlan,{x:89,y:20},"Test",assets).project.access.route.length,0);
assert.equal(poiArea.extract(withPlan,{x:89,y:20},"Test",assets).project.access.parking.length,1);
assert.equal(poiArea.extract(withPlan,{x:90,y:20},"Test",assets).project.access.parking.length,0);
assert.equal(poiArea.extract(withPlan,{x:70,y:-2},"Test",assets).project.access.parking.length,0);
assert.equal(poiArea.extract(withPlan,{x:70,y:43},"Test",assets).project.access.entry,null);
const area=poiArea.extract(scene,{x:70,y:20},"Block",assets);
assert.equal(area.shortened,1);
assert.deepEqual([...area.edges],["b"]);
const project=poiProject.parse(JSON.stringify(area.project));
assert.deepEqual(project.plane,{width:45,depth:60});
assert.equal(project.objects.length,3);
assert.equal(project.objects[0].length,45);
assert.equal(project.objects[0].x,0);
assert.equal(project.objects[1].y,0);
assert.equal(project.objects[2].owner,undefined);
assert.equal(JSON.stringify(scene),before);

for(let yaw=0;yaw<360;yaw+=5) {
  const source={...scene,objects:[{...road,yaw}]};
  const clipped=poiArea.extract(source,{x:0,y:20},"Road",assets).project.objects[0];
  assert.ok(clipped.length>=39 && clipped.length<=75);
  for(const [x,y] of poiGenerator.strips(clipped).flat()) {
    assert.ok(Math.abs(x)<=22.5001 && Math.abs(y)<=30.0001);
  }
}
assert.throws(()=>poiProject.parse(JSON.stringify({...scene,objects:[{...house,lootRef:-1}]})),/loot/);
console.log("Area extraction, edge warnings and 72 road headings passed.");
