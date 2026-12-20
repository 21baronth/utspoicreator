const assert = require("node:assert/strict");
global.window=global;
for (const name of ["project","roads","stock-tile-view","poi-generator","area-export"]) require("../"+name+".js");

const assets=new Map([["house",{bounds:[[-500,500],[-300,300],[0,210]]}]]);
const scene=poiProject.create("Large settlement",300,300);
const road={id:"street",asset:poiProject.street,x:0,y:20,z:0,yaw:0,width:6,length:240,scale:1};
const house={id:"a",asset:"house",x:70,y:20,z:0,yaw:0,scale:1};
scene.objects=[road,house,{...house,id:"b",x:91,owner:"c"},{...house,id:"c",x:105}];
const before=JSON.stringify(scene);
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
