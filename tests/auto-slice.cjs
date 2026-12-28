const assert=require("node:assert/strict"),path=require("node:path");
global.window=global;
const cache=path.resolve(process.argv[2]);
for(const file of ["catalog","scene-meshes","stock-tiles","stock-pois"])require(path.join(cache,file+".js"));
for(const file of ["project","poi-interiors","stock-tile-view","roads","poi-generator","terrain","infrastructure"])require("../"+file+".js");
const assets=new Map(stockCatalog.assets.map(a=>[a.id,a]));
function detect(objects){
  const before=JSON.stringify(objects);
  const result=poiInteriors.sliceBuildings(objects,assets).flatMap(g=>poiInteriors.sliceLevels(g));
  assert.equal(JSON.stringify(objects),before);
  return result;
}
const motel={asset:stockCatalog.assets.find(a=>a.name==="Motel 01").id,x:0,y:0,z:0,yaw:0,scale:1};
const levels=detect([motel]);
assert.equal(levels.length,2);
assert(Math.abs(levels[0].z-.224)<.01 && Math.abs(levels[1].z-3.145)<.01);
const moved=detect([{...motel,z:-4.75,yaw:67,scaleZ:1.2,scaleX:-1}]);
assert.equal(moved.length,2);
for(let i=0;i<2;i++){
  assert(Math.abs(moved[i].z-(levels[i].z*1.2-4.75))<.01);
  assert(Math.abs(moved[i].height-levels[i].height*1.2)<.05);
}
assert.deepEqual(detect([{...motel,hidden:true}]),[]);
for(const [entrance,expected] of Object.entries({shelter:[-5],PLACE_07:[-4.838],PLACE_10:[-9.1,-3.126],PLACE_11:[-19.998],PLACE_12:[-2.838]})){
  const scene=poiProject.create("test",45,60);
  const result=poiGenerator.generate({scene,theme:"underground",assets,seed:"fixture",entrance});
  assert(!result.error,result.error);
  const floors=detect(result.objects).filter(f=>f.z<-.5).sort((a,b)=>a.z-b.z);
  console.log(entrance,floors);
  assert.equal(floors.length,expected.length);
  expected.forEach((z,i)=>assert(Math.abs(floors[i].z-z)<.01));
}
