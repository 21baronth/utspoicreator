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
console.log('Settlement checks passed');
