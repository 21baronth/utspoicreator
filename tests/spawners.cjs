const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const rules=vm.runInNewContext(fs.readFileSync(require.resolve("../spawners.js"),"utf8")+"\npoiSpawn");
let id=0;
const marker=(k,x=0,extra={})=>({id:String(++id),asset:rules.ids[k],x,y:0,z:0,scale:1,yaw:0,...extra});
const table={5:{name:"ITEM_OilCanister_C",always:false},7:{name:"_ITEM_Food_parent_C",always:true}};
const report=(...objects)=>rules.inspect({objects},table,()=>0);

assert.equal(rules.kind("/Mod/Other.BP_ItemSpawner_C"),undefined);
for(const [a,b,d] of [["car","trailer",4.5],["car","vending",2.8],["secret","trailer",2.8],
                       ["secret","vending",1],["vending","vending",1],["secret","secret",.5]]){
  assert.equal(rules.spacing(a,b),d);
  assert.equal(rules.spacing(b,a),d);
  assert.equal(report(marker(a),marker(b,d)).attention,0);
  assert.equal(report(marker(a),marker(b,d-.01)).attention,2);
}
for(const k of ["car","trailer","loot"])assert.equal(report(marker(k),marker(k)).attention,0);
assert.equal(report(marker("car"),marker("trailer",4,{z:3})).attention,0);
const c=marker("car",-.1,{hidden:true}),t=marker("trailer",2,{locked:true}),v=marker("vending",-.5);
const combined=report(c,t,v);
assert.equal(combined.attention,3);
assert.equal(combined.index.get(c.id).hits,2);
assert.equal(combined.index.get(c.id).closest.other,v);
assert.equal(report(marker("secret",1,{z:.4})).attention,1);
assert.equal(rules.inspect({objects:[marker("secret")]},table,()=>null).attention,1);
const group=[marker("loot",0,{stockRef:7}),marker("loot",1,{stockRef:7,alwaysSpawn:false}),
  marker("loot",2,{lootRef:5,alwaysSpawn:true}),marker("loot",3,{lootRef:500}),
  marker("loot",4),marker("loot",5),marker("loot",6)];
const original=JSON.stringify(group);
const data=report(...group);
assert.equal(JSON.stringify(group),original);
assert.equal(data.rows[0].item,"Food");
assert.equal(data.rows[2].item,"Oil Canister");
assert.equal(data.always,2);
assert.equal(data.ordinary,4);
assert.equal(data.attention,1);
assert.equal(rules.roll(data,false),4);
assert.equal(rules.roll(data,true),5);
assert.equal(rules.roll(report(),false),0);
assert.equal(rules.roll(report(marker("loot")),true),1);
assert.match(rules.conditions("trailer","copy",2),/loop 3/);
assert.doesNotMatch(rules.conditions("trailer","copy",3),/loop 3/);
assert.doesNotMatch(rules.conditions("trailer","preview",0),/loop 3/);
assert.equal(rules.pool("copy",0).join(),"Wrangel");
assert.equal(rules.pool("copy",4).join(),"Wrangel,Cobra,Farmer");
assert.equal(rules.pool("preview",0).length,7);
console.log("Spawner distances, alternatives, hidden sites, loot overrides, rolls and loop rules passed.");
