const assert=require("node:assert/strict");
const path=require("node:path");
const data=path.resolve(process.argv[2] || ".");
global.window=global;
for(const f of ['catalog','project','roads','stock-tiles','stock-tile-view','scene-meshes','poi-interiors','poi-generator'])require(path.join(['catalog','scene-meshes','stock-tiles'].includes(f)?data:path.resolve(__dirname,'..'),f+'.js'));
const assets=new Map(stockCatalog.assets.map(a=>[a.id,a]));

function test(scene,theme,rules={},seed='QA') {
  const before=JSON.stringify(scene);
  const result=poiGenerator.generate({scene,assets,theme,seed,spawns:true,clutter:true,rules});
  assert.equal(JSON.stringify(scene),before);
  assert.ok(!result.error,theme+' '+result.error);
  assert.ok(result.score>=0 && result.score<=100);
  assert.ok(result.detail.buildings<=result.goal && result.peakBuildings<=20);
  const objects=result.objects.map((o,i)=>({...o,id:'p'+i}));
  poiProject.parse(JSON.stringify({...scene,objects}));
  return result;
}
const small=poiProject.create('test',45,60);
for (const theme of Object.keys(poiGenerator.themes)) test(small,theme);
const town=poiProject.create('town',250,300);
for (const layout of ['linear','estate','organic','grid','auto']) {
  const result=test(town,'hamlet',{size:'large',layout});
  assert.ok(result.blocks.length>1);
}
for (const condition of ['recent','abandoned','looted','sand','evacuated','disaster','occupied','reclaimed','ghost','mixed']) {
  const rules={condition,interior:0,loot:0,stories:false,parking:false};
  const a=test(small,'garage',rules);
  assert.deepEqual(a,test(small,'garage',rules));
  assert.equal(a.detail.spawns+a.events.length+a.interiorObjects.length+a.parking,0);
}
for (const size of ['isolated','roadside','hamlet','village','town','large','industrial']) test(town,'hamlet',{size});
for (const tile of stockTiles.filter(t=>t.roads.length).slice(0,4)) {
  const result=test({...poiProject.create(tile.name,tile.width,tile.depth),stockTile:tile.id},'hamlet');
  console.log(tile.name,result.detail.buildings,'buildings');
}
const first=test(town,'garage',{size:'roadside'});
test({...town,objects:first.objects},'hamlet',{size:'village'});
// Small Random sites formerly filled both verges with the same three models.
for (const theme of ["random","relay"]) {
  let total=0, distinct=0;
  for (let i=0;i<50;i++) {
    const r=poiGenerator.generate({scene:small,assets,theme,seed:"variety"+i,spawns:true,interiors:false});
    assert.ok(!r.error,r.error);
    const names=category=>r.objects.map(o=>assets.get(o.asset)).filter(a=>a?.category===category).map(a=>a.name);
    const buildings=names("Buildings");
    assert.equal(new Set(buildings).size,buildings.length,theme+" seed "+i);
    if (theme==="relay") assert.equal(buildings.filter(n=>n==="Radio Tower 01").length,1);
    const props=names("Props").filter(n=>!n.includes("Fence"));
    total+=props.length;
    distinct+=new Set(props).size;
  }
  assert.ok(distinct/total>.65);
}
for (const theme of ["relay","waterworks"]) {
  const r=test(poiProject.create("tower",80,100),theme,{size:"roadside"});
  assert.equal(r.objects.filter(o=>/^(Radio|Water) Tower 01$/.test(assets.get(o.asset)?.name)).length,1);
}
console.log('Settlement checks passed');
