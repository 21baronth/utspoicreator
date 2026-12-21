const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
global.window=global;
for(const name of ["project","roads","stock-tile-view","poi-generator","edit-tools"])require("../"+name+".js");
const read=(name,key)=>eval(fs.readFileSync(require.resolve("../"+name+".js"),"utf8")+"\n"+key);
global.poiSpawn=read("spawners","poiSpawn");
const P=read("prefabs","poiPrefabs");
const assets=new Map([["building",{bounds:[[-100,100],[-50,50],[0,200]]}]]);
const scene=poiProject.create("Slope",45,60);
const main={id:"a",asset:"building",x:5,y:-4,z:3,yaw:0,scale:1,batch:"batch",locked:true,hidden:true,group:"row",groupName:"Loft"};
const child={...main,id:"b",x:6,z:5,asset:poiSpawn.ids.loot,owner:"a",layer:"interior",alwaysSpawn:true,stockRef:19};
const source=[main,child],before=JSON.stringify(source);
const data=P.capture(scene,source,main,"Loft",()=>3);
assert.equal(data.items[1].lootRef,19);
assert(!Object.hasOwn(data.items[1],"stockRef"));
assert(!Object.hasOwn(data.items[0],"batch"));
assert.deepEqual(P.unpack(P.pack([data])),[data]);
const old=P.entry({id:"old",name:"Loft",anchor:data.anchor,items:source});
assert.deepEqual(old.items,data.items);
assert(!P.entry({...data,items:[child]}).items[0].owner);
const box=P.bounds(data.items,assets);
const opts={...P.defaults(),columns:2,rows:2,yaw:90,lift:.5,gapX:1,gapY:2};
const at={x:2,y:1},height=p=>p.y;
const batches=P.layout(data,box,opts,at,height);
assert.equal(batches.length,4);
assert.deepEqual(batches[0].map(o=>[o.x,o.y,o.z,o.yaw]),[[2,1,1.5,90],[2,2,3.5,90]]);
assert.equal(batches[1][0].z,1.5+box.width+1);
assert.equal(batches[2][0].x,2-box.depth-2);
const level=P.layout(data,box,{...opts,follow:false},at,height);
assert(level.every(group=>group[0].z===1.5));
const center=P.layout(data,box,{...P.defaults(),pivot:"center"},at,height)[0];
assert.equal(P.bounds(center,assets).x,2);
const placed=P.copies(data,batches,true);
assert.equal(new Set(placed.map(o=>o.id)).size,8);
assert.equal(new Set(placed.map(o=>o.group)).size,4);
for(let i=0;i<8;i+=2){
  assert.equal(placed[i+1].owner,placed[i].id);
  assert.equal(placed[i+1].group,placed[i].group);
  assert(placed[i+1].alwaysSpawn&&!placed[i+1].locked&&!placed[i+1].hidden);
}
const other=P.copies(data,batches,false);
assert(other.every(o=>!placed.some(p=>p.id===o.id)&&o.group!=="row"));
assert.equal(other[1].layer,"interior");
assert.equal(JSON.stringify(source),before);
assert.equal(P.check(scene,placed,assets).origins,0);
assert.equal(P.check({...scene,objects:placed},placed,assets).duplicates,8);
assert.equal(P.check(scene,[{...main,x:22}],assets).edges,1);
assert.equal(P.check(scene,[{...main,x:23}],assets).origins,1);
assert.equal(P.check(scene,[{...main,asset:poiSpawn.ids.car},{...main,asset:poiSpawn.ids.trailer}],assets).conflicts,1);
assert.throws(()=>P.layout(data,box,{...opts,columns:50,rows:50},at,height),/2,000/);
assert.throws(()=>P.layout(data,box,{...opts,gapX:-1},at,height));
assert.throws(()=>P.unpack('{"version":1,"schema":"uts-poi-prefabs","prefabs":[]}'));
assert.throws(()=>P.entry({...data,items:[main,main]}));
assert.throws(()=>P.entry({...data,items:[{...main,z:null}]}));
assert.throws(()=>P.entry({...data,items:[{...main,asset:poiProject.street,width:-1,length:10}]}));
assert.throws(()=>P.unpack(JSON.stringify({schema:"uts-poi-prefabs",version:1,prefabs:[data,{...data,name:""}]})));
const diner=P.unpack(fs.readFileSync(path.join(__dirname,"../examples/Diner Drive Test.uts-poi.json"),"utf8"))[0];
assert.equal(diner.items.length,66);
assert(!diner.access);
const starters=P.starters();
const courtyard=P.unpack(fs.readFileSync(path.join(__dirname,"../examples/Courtyard Sets.uts-prefabs.json"),"utf8"));
assert.deepEqual(courtyard.map(o=>o.items.length),[18,36,40]);
for(const row of courtyard){
  const p={...scene,objects:P.copies(row,[row.items],false)};
  assert.deepEqual(poiProject.parse(JSON.stringify(p)),p);
  assert(p.objects.every(o=>!o.owner||p.objects.some(q=>q.id===o.owner)));
}
assert.deepEqual(P.unpack(P.pack(starters)),starters);
assert.equal(starters.length,5);
if(process.argv[2]){
  const raw=fs.readFileSync(path.join(process.argv[2],"catalog.js"),"utf8");
  const catalog=JSON.parse(raw.slice(raw.indexOf("=")+1).trim().replace(/;$/,""));
  const byId=new Map(catalog.assets.map(o=>[o.id,o]));
  for(const s of [...starters,...courtyard]){
    const info=P.describe(s,byId);
    assert.deepEqual(info.missing,[]);
    assert(info.box.depth>0&&info.box.width>0);
    assert.equal(P.check(scene,s.items,byId).edges,0);
  }
}
console.log("Prefab checks passed · legacy data, packs, repeated groups, slopes, owner links, loot and bounds.");
