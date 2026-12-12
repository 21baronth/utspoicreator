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
const both={rail:true,power:true};
let previous=0;
for(const [w,h,expected] of [[45,60,1],[80,110,2],[756,756,6]]) {
  const scene=poiProject.create("test",w,h);
  const result=generate(scene,"nuclear",both);
  assert.deepEqual(result,generate(scene,"nuclear",both));
  assert.equal(result.objects.filter(o=>o.asset.includes("Cooling_Tower")).length,expected);
  const rail=result.objects.filter(o=>o.network==="rail");
  const poles=result.objects.filter(o=>o.network==="power");
  assert(poles.length>0 && rail.length>previous);
  previous=rail.length;
  const pieces=[];
  for(const o of rail) {
    const yaw=o.yaw*Math.PI/180, length=10*o.scaleX;
    const start=[o.x-length*Math.cos(yaw),o.y-length*Math.sin(yaw)];
    if(pieces.length) assert(pieces.some(([x,y])=>Math.hypot(start[0]-x,start[1]-y)<.01));
    pieces.push([o.x,o.y]);
  }
  for(const pole of poles) {
    const outline=poiGenerator.footprint(pole,assets);
    assert(!rail.some(o=>poiGenerator.overlaps(outline,poiGenerator.footprint(o,assets))));
  }
}
const road={asset:poiProject.street,x:0,y:0,z:0,width:7,length:60,yaw:90,scale:1};
const run=generate({...blank,objects:[road]},"networks",{power:true});
const poles=run.objects.filter(o=>o.network==="power");
const spans=run.objects.filter(o=>o.network==="power-line");
assert.equal(poles.length,4);
assert.equal(spans.length,3);
assert(poles.every(o=>o.asset.endsWith(".SM_Prop_Powerpole_01") && Math.abs(o.x)>3.5 &&
  Math.abs(o.x-poles[0].x)<.001 && o.yaw===90));
assert(run.objects.every(o=>/Powerpole/.test(o.asset)));
function checkWires(objects) {
  const poles=objects.filter(o=>o.network==="power");
  for(const wire of objects.filter(o=>o.network==="power-line")) {
    assert(wire.asset.endsWith(".SM_Prop_Powerpole_Line_01"));
    const theta=wire.yaw*Math.PI/180;
    for(const end of assets.get(wire.asset).bounds[0]) {
      const [dx,,dz]=poiProject.transform(poiProject.tiltMatrix(wire.pitch),[end*wire.scaleX/100,0,5.8]);
      const x=wire.x+(dx-.15)*Math.cos(theta),y=wire.y+(dx-.15)*Math.sin(theta);
      assert(poles.some(p=>Math.hypot(x-p.x,y-p.y,wire.z+dz-p.z-5.8)<.001));
    }
  }
}
checkWires(run.objects);
const withoutPoles=new Map([...assets].filter(([id])=>!id.includes("Powerpole")));
assert.match(poiGenerator.generate({scene:blank,theme:"networks",assets:withoutPoles,
  seed:"test",power:true}).error,/power pole meshes/i);
const obstacle={...poles[0],asset:[...assets.keys()].find(id=>id.endsWith(".SM_Prop_Transformer_01")),y:-15};
const blocked=generate({...blank,objects:[road,obstacle]},"networks",{power:true});
assert(!blocked.objects.some(o=>o.network==="power-line" && o.y< -15));
const railway=generate(blank,"networks",{rail:true});
assert(railway.objects.every(o=>o.network==="rail"));
const tile=stockTiles.find(t=>t.roads.length);
const ref={...poiProject.create("tile",tile.width,tile.depth),stockTile:tile.id};
const town=generate(ref,"networks",both);
assert(town.objects.some(o=>o.network==="rail") && town.objects.some(o=>o.network==="power"));
assert(town.objects.some(o=>o.network==="power-line"));
checkWires(town.objects);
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
console.log("Stock masks, custom terrain, shelter, nuclear plant, power and rail tests passed.");
