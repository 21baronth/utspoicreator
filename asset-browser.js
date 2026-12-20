// Local organization belongs to the library, never to the saved POI.
const poiBrowser=(()=>{
  const markers=new Set([
    "/Game/_ITEMS/_ItemSpawner/BP_ItemSpawner.BP_ItemSpawner_C",
    "/Game/_ITEMS/_ItemSpawner/BP_SandSecret_Spawner.BP_SandSecret_Spawner_C",
    "/Game/_CARS/BP_NewCarSpawner.BP_NewCarSpawner_C",
    "/Game/_CARS/BP_TrailerSpawner.BP_TrailerSpawner_C",
    "/Game/_OBJECTS/Vendings/BP_ObjectSpawner_Vending.BP_ObjectSpawner_Vending_C"
  ]);
  function describe(a) {
    const dimensions=a.bounds?.map(([min,max])=>(max-min)/100);
    const longest=dimensions && Math.max(...dimensions);
    const size=!dimensions?"unknown":longest<1?"small":longest<=5?"medium":"large";
    const type=markers.has(a.id)?"marker":a.kind==="mesh" && a.source!=="Modded"?"mesh":"project";
    const label=({marker:"PAK spawner",mesh:"Stock mesh",project:"Project only"})[type];
    const measure=dimensions?dimensions.map(n=>+n.toFixed(2)).join(" × ")+" m":"Size unknown";
    return {size,type,label,measure};
  }
  function setup({assets,rows,makeButton,preview,refresh,status,position,canDrop,onDrag,onDrop}) {
    const $=id=>document.getElementById(id);
    const store="poi-asset-library-v1";
    let data;
    try {data=JSON.parse(localStorage.getItem(store));} catch {}
    const ids=a=>Array.isArray(a)?[...new Set(a.filter(id=>typeof id==="string"))]:[];
    const favorites=new Set(ids(data?.favorites));
    let recent=ids(data?.recent).slice(0,40);
    const collections=new Map();
    for (const c of Array.isArray(data?.collections)?data.collections:[]) {
      if (typeof c?.name==="string" && c.name.trim()) collections.set(c.name,new Set(ids(c.items)));
    }
    const shelf=$("shelf"), scale=$("part-scale"), group=$("part-group"), size=$("part-size"), support=$("part-support");
    const list=$("assets"), tip=$("asset-tip"), dialog=$("collection-dialog"), name=$("collection-name");
    const info=new Map(rows.map(({asset})=>[asset.id,describe(asset)]));
    scale.value=data?.scale??96;
    function persist(){
      try {
        localStorage.setItem(store,JSON.stringify({favorites:[...favorites],recent,scale:scale.value,
          collections:[...collections].map(([name,items])=>({name,items:[...items]}))}));
      } catch { status("Library storage unavailable. Changes last only for this session."); }
    }
    const resize=()=>list.style.setProperty("--tile",scale.value+"px");
    scale.oninput=resize; scale.onchange=persist;
    resize();
    function shelves(selected=shelf.value) {
      shelf.replaceChildren(new Option("All assets",""),new Option("★ Favorites","favorites"),new Option("Recently placed","recent"));
      for(const key of collections.keys()) shelf.add(new Option(key,"set:"+key));
      shelf.value=selected;
      if (shelf.selectedIndex<0) shelf.selectedIndex=0;
    }
    shelves();
    const reset=()=>{page=96;list.scrollTop=0;hide();refresh();};
    function clearFilters(){
      group.value=size.value=support.value="";
      reset();
    }
    $("clear-filters").onclick=clearFilters;
    for (const el of [group,size,support]) el.onchange=reset;
    shelf.onchange=()=>{
      group.value=size.value=support.value=$("search").value="";
      if (shelf.value) $("tabs").querySelector("button").click();
      reset();
    };
    $("filters").onclick=()=>{
      const filter=$("asset-filters");
      filter.hidden=!filter.hidden;
      $("filters").setAttribute("aria-expanded",String(!filter.hidden));
    };
    let current=null;
    function collectionRows() {
      const content=$("collection-list");
      content.replaceChildren();
      for (const [key,items] of collections) {
        const row=document.createElement("div"), label=document.createElement("label");
        if (current) {
          const input=document.createElement("input");
          input.type="checkbox";input.checked=items.has(current.id);
          input.onchange=()=>{
            if(input.checked) items.add(current.id); else items.delete(current.id);
            persist(); refresh();
          };
          label.append(input);
        }
        label.append(document.createTextNode(key));
        const remove=document.createElement("button");
        remove.textContent="Delete";
        remove.onclick=()=>{
          if(!confirm("Delete collection “"+key+"”? Your assets and projects stay intact."))return;
          collections.delete(key);persist();shelves();collectionRows();reset();
        };
        row.append(label,remove);content.append(row);
      }
      if(!content.childElementCount)content.textContent="Create a collection below to get started.";
    }
    function manage(asset=null){
      hide();current=asset;
      $("collection-item").textContent=asset?"Include “"+asset.name+"” in":"Use + on an asset to add it to a collection.";
      $("collection-message").textContent="";
      name.value="";collectionRows();dialog.showModal();
    }
    $("collections").onclick=()=>manage();
    $("collection-close").onclick=()=>dialog.close();
    $("collection-create").onsubmit=e=>{
      e.preventDefault();
      const key=name.value.trim();
      if(!key || collections.has(key)) {
        $("collection-message").textContent="Enter a unique collection name.";return;
      }
      collections.set(key,new Set(current?[current.id]:[]));
      persist();shelves();collectionRows();name.value="";refresh();
      $("collection-message").textContent=current?"Created collection and added the asset.":"Collection created.";
    };

    // One shared WebGL preview. Only upload a mesh once the user dwells on its tile.
    let timer,viewer,shown=null,drag=null,page=96,previous="";
    const surface=tip.querySelector("canvas");
    function hide(){clearTimeout(timer);tip.hidden=true;shown=null;}
    function renderPreview(){
      if(!shown || tip.hidden || !viewer)return;
      const obj={id:"preview",asset:shown.id,x:0,y:0,z:0,yaw:0,scale:1};
      const span=Math.max(.1,...shown.bounds.map(([a,b])=>(b-a)/100));
      viewer.fit({width:span,depth:span});
      viewer.centerOn(obj);
      viewer.zoom(-200);
      viewer.draw({plane:{width:span,depth:span},objects:[obj],isolated:true},null,null,{minutes:730,textures:true});
    }
    function show(button,asset) {
      hide();
      timer=setTimeout(()=>{
        if(!button.isConnected || drag || document.querySelector("dialog[open]"))return;
        shown=asset;
        const details=info.get(asset.id);
        tip.querySelector("strong").textContent=asset.name;
        tip.querySelector("span").textContent=details.measure;
        tip.querySelector("small").textContent=details.label+" · "+asset.source;
        tip.querySelector(".asset-preview")?.remove();
        tip.hidden=false;
        surface.hidden=true;
        if(asset.bounds && poiProject.previewGeometry(asset.id)) {
          try {
            surface.hidden=false;
            viewer??=createPoi3D(surface,assets,renderPreview);
            renderPreview();
            surface.hidden=!viewer;
          } catch {surface.hidden=true;}
        }
        if(surface.hidden)tip.prepend(preview(asset));
        const r=button.getBoundingClientRect();
        tip.style.left=Math.min(innerWidth-tip.offsetWidth-10,list.getBoundingClientRect().right+12)+"px";
        tip.style.top=Math.max(8,Math.min(r.top,innerHeight-tip.offsetHeight-10))+"px";
      },380);
    }
    list.addEventListener("scroll",hide);
    window.addEventListener("blur",hide);
    window.addEventListener("resize",hide);
    document.addEventListener("pointerdown",hide,true);
    function card(asset) {
      const tile=document.createElement("div"), button=makeButton(asset);
      tile.className="part-card";
      const detail=info.get(asset.id);
      const description=asset.name+" · "+detail.measure+" · "+detail.label;
      button.removeAttribute("title");
      button.setAttribute("aria-label",description);
      button.querySelector("small").textContent=detail.label;
      button.draggable=true;
      button.onpointerenter=button.onfocus=()=>show(button,asset);
      button.onpointerleave=button.onblur=hide;
      button.ondragstart=e=>{
        if(!canDrop()){e.preventDefault();return;}
        hide(); drag=asset.id;
        e.dataTransfer.setData("application/x-uts-poi-asset",drag);
        e.dataTransfer.effectAllowed="copy";
      };
      const star=document.createElement("button"),plus=document.createElement("button");
      star.className="part-star";plus.className="part-plus";
      function mark(){
        const on=favorites.has(asset.id);
        star.textContent=on?"★":"☆";
        star.setAttribute("aria-pressed",String(on));
        star.title=(on?"Unfavorite ":"Favorite ")+asset.name;
        star.setAttribute("aria-label",star.title);
      }
      mark();
      star.onclick=()=>{
        if(favorites.has(asset.id))favorites.delete(asset.id);else favorites.add(asset.id);
        mark();persist();if(shelf.value==="favorites")refresh();
      };
      plus.textContent="+";
      plus.title="Collections for "+asset.name;
      plus.setAttribute("aria-label",plus.title);
      plus.onclick=()=>manage(asset);
      tile.append(button,star,plus);return tile;
    }
    const sorted=[...rows].sort((a,b)=>a.asset.name.localeCompare(b.asset.name,undefined,{numeric:true}));
    function render(category,words,scroll) {
      hide();
      const key=JSON.stringify([category,words,shelf.value,group.value,size.value,support.value]);
      if(key!==previous){page=96;scroll=0;previous=key;}
      const pool=shelf.value==="favorites"?favorites:shelf.value==="recent"?new Set(recent):collections.get(shelf.value.slice(4));
      const available=sorted.filter(({asset:a,searchText})=>
        (!pool || pool.has(a.id)) && (category==="All" || a.category===category) && words.every(w=>searchText.includes(w)));
      const old=group.value;
      const groups=[...new Set(sorted.filter(({asset})=>category==="All"||asset.category===category).map(({asset})=>asset.group))].sort();
      group.replaceChildren(new Option("All groups",""),...groups.map(g=>new Option(g,g)));
      if (groups.includes(old))group.value=old;
      const matches=available.filter(({asset:a})=>{
        const d=info.get(a.id);
        return (!group.value||group.value===a.group) && (!size.value||size.value===d.size) &&
          (!support.value || (support.value==="supported"?d.type!=="project":d.type===support.value));
      });
      if(shelf.value==="recent")matches.sort((a,b)=>recent.indexOf(a.asset.id)-recent.indexOf(b.asset.id));
      const count=[group,size,support].filter(el=>el.value).length;
      $("filters").textContent=count?"Filters · "+count:"Filters";
      $("part-count").textContent=matches.length.toLocaleString()+" found";
      list.replaceChildren(...matches.slice(0,page).map(({asset})=>card(asset)));
      if(!matches.length){
        const p=document.createElement("p");p.className="empty";
        p.textContent=!pool?.size && pool?"No assets here yet. Star, collect or place assets from All assets.":"No matches. Try All or reset the filters.";
        list.append(p);
      }
      if(matches.length>page) {
        const more=document.createElement("button");more.className="more-parts";
        more.textContent="Show more · "+(matches.length-page)+" left";
        more.onclick=()=>{page+=96;refresh();};list.append(more);
      }
      list.scrollTop=scroll;
    }
    function finish(){
      if(!drag)return;
      drag=null;onDrag(null);
    }
    window.addEventListener("dragend",finish);
    for(const canvas of [$("map"),$("map3d")]){
      canvas.ondragover=e=>{
        if(!drag || !canDrop())return;
        e.preventDefault();
        const ok=onDrag(drag,...position(e));
        e.dataTransfer.dropEffect=ok?"copy":"none";
      };
      canvas.ondragleave=()=>{if(drag)onDrag(null);};
      canvas.ondrop=e=>{
        if(!drag)return;
        e.preventDefault();
        const id=drag;drag=null;
        if(canDrop())onDrop(id,...position(e));
        else onDrag(null);
      };
    }
    function record(id) {
      if(!assets.has(id))return;
      recent=[id,...recent.filter(a=>a!==id)].slice(0,40);
      persist();
      if(shelf.value==="recent" && document.body.dataset.layout==="architect") refresh();
    }
    return {render,record,hide};
  }
  return {setup,describe};
})();
