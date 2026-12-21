const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const cache=path.resolve(process.argv[2]||".");
global.window=global;
for(const file of ["catalog","scene-meshes"])require(path.join(cache,file+".js"));
require("../project.js");
require("../poi-interiors.js");
require("../edit-tools.js");
const read=(name,key)=>eval(fs.readFileSync(require.resolve("../"+name+".js"),"utf8")+"\n"+key);
global.poiConstruction=read("construction","poiConstruction");
const designer=read("interior-designer","poiDesigner");
const assets=new Map(stockCatalog.assets.map(a=>[a.id,a]));
const named=new Map(stockCatalog.assets.map(a=>[a.name,a]));
const get=name=>named.get(name);
const make=a=>({id:"building",asset:a.id,x:0,y:0,z:0,yaw:0,scale:1});
const motel=get("Motel 01"),house=make(motel);
const floors=designer.floors(motel);
assert.equal(floors.length,2);
const upper=designer.plan(house,floors[1],assets,[]);
assert.equal(upper.rooms.filter(r=>!r.passage).length,4);
assert.ok(upper.rooms.at(-1).passage);
const home=poiInteriors.profiles.home.map(get);
const items=upper.furnish(upper.rooms[0],home);
assert.ok(items.length>=4);
assert.deepEqual(upper.furnish(upper.rooms[0],home),items);
for(const o of items){
  const base=o.z+poiEdit.bottom(o,assets);
  assert.equal(o.owner,house.id);
  assert.ok(Math.abs(base-3.2)<.09);
  assert.ok(Math.abs(base-poiEdit.floor(house,motel,o,floors[1].level))<.1);
}
const ground=designer.plan(house,floors[0],assets,items,floors[1].level);
assert.equal(ground.boxes.length,0);
assert.equal(ground.rooms.length,4);
assert.equal(designer.plan(house,floors[1],assets,items).conflicts.length,0);
const garage=get("Garage 01"),g=designer.floors(garage)[0],shell=make(garage);
const plan=designer.plan(shell,g,assets,[]);
assert.equal(plan.rooms.length,2);
const [shelf]=plan.furnish(plan.rooms[0],[get("Work Shelf 01")],null,true);
assert.ok(shelf);
const occupied=designer.plan(shell,g,assets,[shelf]);
const support=occupied.boxes[0];
const tiers=occupied.shelf(get("Box 02"),support,support);
assert.ok(tiers.length>=3);
assert.ok(tiers[0].z>tiers[1].z);
assert.equal(occupied.shelf(get("Bed 01"),support,support).length,0);
const used=designer.plan(shell,g,assets,[shelf,tiers[1].obj]);
assert.ok(!used.shelf(get("Box 02"),used.boxes[0],support).some(t=>t.z===tiers[1].z));
const [x,y]=g.point([...plan.portals][0]);
const blocker={...shelf,x,y,hidden:true,locked:true};
assert.equal(designer.plan(shell,g,assets,[blocker]).conflicts[0].o,blocker);
const transformed={...shell,yaw:37,scaleX:-1.2,scaleY:.9,z:3};
const rotated=designer.plan(transformed,g,assets,[]);
const fixtures=rotated.furnish(rotated.rooms[0],poiInteriors.profiles.workshop.map(get));
assert.ok(fixtures.length>=3);
assert.equal(designer.plan(transformed,g,assets,fixtures).conflicts.length,0);
for(const o of fixtures){
  const b=rotated.footprint(o);
  assert.equal(rotated.labels[rotated.index(b.x,b.y)],rotated.rooms[0].id);
  assert.ok(Math.abs(b.z[0]-3)<.001);
}
let shells=0,levels=0;
for(const a of assets.values()){
  if(a.category!=="Buildings"||!poiInteriors.canEnter(a))continue;
  shells++;
  for(const floor of designer.floors(a)){
    levels++;
    const plan=designer.plan(make(a),floor,assets,[]);
    if(!plan.rooms.length)continue;
    const placed=plan.furnish(plan.rooms[0],poiInteriors.profiles.workshop.map(get));
    assert.equal(designer.plan(make(a),floor,assets,placed).conflicts.length,0,a.name);
  }
}
console.log("Interior Designer passed",shells,"building meshes,",levels,"floor plans.");
