// node tests/terrain-infrastructure.cjs <generated editor cache> [updated stock-pois.js directory]
const assert=require("node:assert/strict");
const path=require("node:path");
global.window=global;
const data=path.resolve(process.argv[2] || ".");
for(const name of ["catalog","stock-tiles","stock-pois","project","roads","stock-tile-view","poi-generator","terrain","infrastructure"]) {
  const base=name==="stock-pois" ? (process.argv[3]||data) :
    ["catalog","stock-tiles"].includes(name) ? data : path.join(__dirname,"..");
  require(path.resolve(base,name+".js"));
}
const assets=new Map(stockCatalog.assets.map(a=>[a.id,a]));
function generate(scene,theme,extra={}) {
  const options={scene,theme,assets,seed:"fixture",...extra}, before=JSON.stringify(scene);
  const result=poiGenerator.generate(options);
  assert(!result.error,result.error);
  assert.equal(JSON.stringify(scene),before);
  const project=poiProject.parse(JSON.stringify({...scene,stockTile:result.stockTile||scene.stockTile,
    objects:result.objects.map((o,i)=>({...o,id:"id"+i}))}));
  for(const o of project.objects) {
    assert(assets.has(o.asset)||o.asset===poiProject.street);
    if(theme==="underground" || o.asset===poiProject.street) continue;
    for(const [x,y] of poiGenerator.footprint(o,assets))
      assert(Math.abs(x)<=scene.plane.width/2+.001 && Math.abs(y)<=scene.plane.depth/2+.001);
  }
  return project;
}
const blank=poiProject.create("test",45,60);
const both={rail:true,lights:true};
let previous=0;
for(const [w,h,expected] of [[45,60,1],[80,110,2],[756,756,6]]) {
  const scene=poiProject.create("test",w,h);
  const result=generate(scene,"nuclear",both);
  assert.deepEqual(result,generate(scene,"nuclear",both));
  assert.equal(result.objects.filter(o=>o.asset.includes("Cooling_Tower")).length,expected);
  const rail=result.objects.filter(o=>o.network==="rail");
  const lamps=result.objects.filter(o=>o.network==="lighting");
  assert(lamps.length>0 && rail.length>previous);
  previous=rail.length;
  const pieces=[];
  for(const o of rail) {
    const yaw=o.yaw*Math.PI/180, length=10*o.scaleX;
    const start=[o.x-length*Math.cos(yaw),o.y-length*Math.sin(yaw)];
    if(pieces.length) assert(pieces.some(([x,y])=>Math.hypot(start[0]-x,start[1]-y)<.01));
    pieces.push([o.x,o.y]);
  }
  for(const lamp of lamps) {
    const outline=poiGenerator.footprint(lamp,assets);
    assert(!rail.some(o=>poiGenerator.overlaps(outline,poiGenerator.footprint(o,assets))));
  }
}
const road={asset:poiProject.street,x:0,y:0,z:0,width:7,length:60,yaw:90,scale:1};
const lamps=generate({...blank,objects:[road]},"networks",{lights:true});
assert(lamps.objects.length>=3 && lamps.objects.every(o=>o.network==="lighting" && Math.abs(o.x)>3.5));
const railway=generate(blank,"networks",{rail:true});
assert(railway.objects.every(o=>o.network==="rail"));
const tile=stockTiles.find(t=>t.roads.length);
const ref={...poiProject.create("tile",tile.width,tile.depth),stockTile:tile.id};
const town=generate(ref,"networks",both);
assert(town.objects.some(o=>o.network==="rail") && town.objects.some(o=>o.network==="lighting"));
assert(poiGenerator.generate({scene:blank,theme:"networks",assets,seed:"empty"}).error);
assert(poiGenerator.generate({scene:ref,theme:"underground",assets,seed:"empty"}).error);
for(const [entrance,count] of [["shelter",36],["PLACE_07",36],["PLACE_10",25],["PLACE_11",16],["PLACE_12",6]]) {
  const scene=generate(blank,"underground",{entrance});
  assert.equal(poiTerrain.holes(scene).length,count);
  assert.equal(poiStock.mesh(poiTerrain.display(scene)).faces.length,(45*60-count)*2);
  const filled={...scene,holes:[]};
  assert.equal(poiStock.mesh(poiTerrain.display(filled)).faces.length,45*60*2);
  if(entrance==="shelter") assert.equal(scene.objects.filter(o=>o.asset.includes("Stairs")).length,2);
  if(count<36) assert(scene.objects.some(o=>o.asset.endsWith("BP_Ladder_C") && o.stockRef));
}
for(const invalid of [[-1],[2,2],[2,1],[2700],[.4]])
  assert.throws(()=>poiProject.parse(JSON.stringify({...blank,holes:invalid})));
const cut={...blank,holes:[0,1,45,46,1350]};
const {points,faces}=poiStock.mesh(poiTerrain.display(cut));
const area=faces.reduce((sum,face)=>{
  const [[x,y],[u,v],[a,b]]=face.map(i=>points[i]);
  return sum+Math.abs((u-x)*(b-y)-(a-x)*(v-y))/2;
},0);
assert.equal(area,45*60-cut.holes.length);
console.log("Stock masks, custom terrain, shelter, nuclear plant, lighting and rail tests passed.");
