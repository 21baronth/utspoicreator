const assert=require("node:assert/strict");
global.window=global;
for (const name of ["project","roads","stock-tile-view","poi-generator","edit-tools"]) require("../"+name+".js");

const panel={id:"fence",name:"Panel",category:"Props",bounds:[[0,200],[-5,5],[-20,170]]};
const assets=new Map([[panel.id,panel],["house",{name:"Home",category:"Buildings",bounds:[[-100,100],[-100,100],[0,300]]}]]);
const scene=poiProject.create("Tools",45,60);
const segments=poiEdit.line(panel,{x:0,y:0},{x:0,y:6},0,0,()=>1);
assert.equal(segments.length,3);
segments.forEach((o,i)=>{
  assert.ok(Math.abs(o.y-i*2)<1e-6);
  assert.equal(o.z,1.2);
  assert.equal(o.yaw,90);
});
assert.equal(poiEdit.line(panel,{x:0,y:0},{x:18,y:0},6,0,()=>0).length,4);
assert.throws(()=>poiEdit.line(panel,{x:0,y:0},{x:1000,y:0},1,0,()=>0));
const original=[{...segments[0],asset:"house",id:"a",hidden:true},{...segments[1],owner:"a",id:"b",locked:true}];
const copy=poiEdit.clone(original,"Pair");
assert.notEqual(copy[0].id,"a");
assert.equal(copy[0].id,copy[1].owner);
assert.equal(copy[0].group,copy[1].group);
assert.ok(!copy[0].hidden && !copy[1].locked);
const rotated=poiEdit.relocate(copy,copy[0],{x:3,y:1,z:0},90);
assert.ok(Math.abs(rotated[1].x-1)<1e-6);
assert.ok(Math.abs(rotated[1].y-1)<1e-6);
assert.equal(rotated[1].yaw,180);
scene.objects=rotated;
assert.deepEqual(poiProject.parse(JSON.stringify(scene)),scene);
assert.equal(poiEdit.validate(scene,assets).length,0);
scene.objects.push({...rotated[0],id:"c"},{...rotated[1],asset:"missing",id:"d"},
  {...rotated[1],owner:undefined,id:"e",x:22,z:4,yaw:0});
const road={asset:poiProject.street,x:0,y:-12,z:0,scale:1,length:8,width:4,yaw:0};
scene.objects.push({...road,id:"f"},{...road,x:8,id:"g"},{...road,x:-14,id:"h"});
const issues=poiEdit.validate(scene,assets);
assert.deepEqual(issues.filter(i=>i.message.includes("Isolated")).map(i=>i.id),["h"]);
for (const name of ["Missing asset","Duplicate","Footprint overlaps","Elevated","Extends beyond"])
  assert.ok(issues.some(i=>i.message.includes(name)),name);
console.log("Editing checks passed");
