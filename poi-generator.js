/* Seeded layouts made from stock assets, with geometry-based placement rules. */
(() => {
  const street = poiProject.street;
  const themes = {
    garage: {
      label: "Roadside garage", description: "A repair shop with a clear driveway, a service yard, and roadside clutter.",
      road: "street", main: ["Auto Repair 01","Garage 01"], secondary: ["Junk Shelter 04","Trailer 01"],
      props: ["Dumpster 01","Pallet 01","Item Barrel Oil","Car Wrecked Open Boot 01","Crate Open 04"],
      minimum: 1, spawnCar: true
    },
    hamlet: {
      label: "Desert hamlet", description: "Two or more homes along a narrow street, with small front yards and supplies by the walls.",
      road: "town", extraPlotChance: .8, main: ["House 02 withcellar","House 03","House 01"], secondary: ["House 03","House Burnt 01","Trailer 01"],
      props: ["Bench 02","Container Cardboard1","Item Barrel Water","Crate 01","Rubbish Pile 03"],
      minimum: 2
    },
    farm: {
      label: "Farm outpost", description: "A farmhouse and outbuilding beside a dirt lane, with water storage, hay, and crates.",
      road: "dirt", main: ["Farmhouse 02","Farmhouse 01"], secondary: ["Barn 02","Shed 01","Silo Small 01","Water Tower 01"],
      props: ["Hay Pile 02","Crate 01","Water Tank 02","Item Barrel Water","Pallet 01"],
      minimum: 2
    },
    salvage: {
      label: "Salvage yard", description: "A small office, open vehicle access, and wrecks and supplies arranged along the yard edges.",
      road: "dirt", main: ["Trailer 01","Small Building 02","Junk Shelter 04"], secondary: ["Junk Shelter 01","Junk Shelter 03"],
      props: ["Car Wrecked Rusted 01","Car Wrecked SUV 01","Pallet Stack 01","Dumpster 01","Item Barrel Oil"],
      minimum: 1, spawnCar: true
    },
    diner: {
      label: "Highway diner", description: "A diner with a roadside sign, a customer pull-in, and deliveries tucked out of sight.",
      road: "street", main: ["Diner 01"], secondary: ["Junk Shelter 01","Trailer 01","Small Building 02"],
      front: ["Diner Sign 01","Bench 02","Trash Can 01"], props: ["Dumpster 01","Container Cardboard1","Crate 01","Pallet 01"],
      minimum: 1, spawnCar: true
    },
    fuel: {
      label: "Abandoned fuel stop", description: "A deserted station with room to pull off the highway and barrels stored to the side.",
      road: "street", main: ["Gas Station 01"], secondary: ["Small Building 02","Junk Shelter 03","Industrial Small 01"],
      front: ["Gaspump Burnt 01","Sign Post 02","Barrier Cone 03"], props: ["Item Barrel Petrol","Car Wrecked Rusted 01","Dumpster 01","Pallet 01"],
      minimum: 1, spawnCar: true
    },
    motel: {
      label: "Desert motel", description: "A motel with an open arrival area and a small service structure beside it.",
      road: "street", main: ["Motel 01"], secondary: ["Small Building 02","Junk Shelter 03","Shed 01"],
      front: ["Bench 02"], props: ["Dumpster 01","Container Cardboard1","Item Barrel Water","Car Wrecked Van 01"],
      minimum: 1, spawnCar: true
    },
    church: {
      label: "Village church", description: "A church and a neighboring home with a clear walking approach from the street.",
      road: "town", main: ["Church 01"], secondary: ["House 03","Village House 01","Village House 06"],
      front: ["Bench 01","Bench 02"], props: ["Crate 01","Item Barrel Water","Container Cardboard1","Rubbish Pile 03"],
      minimum: 2
    },
    market: {
      label: "General store", description: "A small shop with street-facing display space and crates stacked beside the delivery entrance.",
      road: "town", main: ["Shop Medium 02","Shop 03"], secondary: ["Shed 01","Junk Shelter 03","House 03"],
      front: ["shop Counter 01","Bench 02"], props: ["Crate 01","Crate Cube 01","Pallet Stack 01","Container Cardboard1"],
      minimum: 2
    },
    camp: {
      label: "Field camp", description: "A cluster of tents near a dirt approach, with the space between shelters kept clear.",
      road: "dirt", main: ["Military Tent 01","Military Tent 02","Military Tent 03"],
      secondary: ["Military Tent 01","Military Tent 02","Military Tent 03","Junk Shelter 04"],
      props: ["Crate Cube 01","Crate Cube 03","Item Barrel Water","Pallet 01","Water Tank 02"],
      minimum: 2, extraPlotChance: .8
    },
    freight: {
      label: "Freight depot", description: "A warehouse and loading yard with space for vehicles and pallet storage away from the entrance.",
      road: "street", main: ["Warehouse 01"], secondary: ["Industrial Small 01","Small Building 02","Trailer 01"],
      props: ["Pallet Stack 01","Crate Cube 01","Crate Cube 03","Container Cardboard1","Dumpster 01"],
      minimum: 2, spawnCar: true
    },
    relay: {
      label: "Relay station", description: "A service hut and radio tower reached by a dirt service road.",
      road: "dirt", main: ["Industrial Small 01","Small Building 02","Shed 01"], secondary: ["Radio Tower 01"],
      props: ["Radio Control Box 01","Powerpole 03","Pallet 01","Item Barrel Oil","Crate Cube 01"],
      minimum: 2
    },
    military: {
      label: "Military checkpoint", description: "A roadside guard post with barriers beside the entrance and a supply tent across the street.",
      road: "town", main: ["Small Building 02","Trailer 01"], secondary: ["Military Tent 01","Military Tent 02"],
      front: ["Barrier Plastic 01","Barrier Cone 03"], props: ["Radio Control Box 01","Crate Cube 01"],
      supportProps: ["Item Barrel Water","Crate Cube 03","Pallet Stack 01"],
      opposite: true, singleAnchor: true, minimum: 2
    },
    militaryBase: {
      label: "Abandoned military vehicle depot",
      description: "A guard post and barracks with wire fencing, supply crates, and armored or helicopter wrecks where there is room.",
      road: "town", main: ["Small Building 02","Industrial Small 01"], secondary: ["Military Tent 02","Military Tent 03","Military Tent 01"],
      front: ["Barrier Concrete 04 Striped 02","Sign Post 02"],
      props: ["Radio Control Box 01","Crate Cube 01","Barrel Old 01"],
      supportProps: ["Crate Cube 03","Water Tank 02","Pallet Stack 01","Item Barrel Water"],
      minimum: 2, setback: 5, singleAnchor: true, maxBuildings: 12, vehicleYard: true
    },
    mechanics: {
      label: "Mechanics motor pool", description: "A repair bay with a deep vehicle apron, tools alongside the workshop, and parts storage in a separate yard.",
      road: "street", main: ["Auto Repair 01","Garage 01"], secondary: ["Junk Shelter 04","Shed 01"],
      props: ["Workbench 01","Tyre Rack 01","Lift Tool 01","Item Barrel Oil"],
      supportProps: ["Pallet Stack 01","Car Wrecked Rusted 01","Crate Open 04"],
      setback: 9, singleAnchor: true, minimum: 2, spawnCar: true
    },
    medical: {
      label: "Field aid station", description: "A triage tent faces a supply shelter across the lane, with a waiting bench beside the approach.",
      road: "town", main: ["Military Tent 03","Military Tent 02"], secondary: ["Military Tent 01","Trailer 01"],
      front: ["Bench 02"], props: ["Wheel Chair 01","Medical Container 01"],
      supportProps: ["Crate Cube 01","Medical Container 01","Item Barrel Water"],
      opposite: true, singleAnchor: true, minimum: 2
    },
    waterworks: {
      label: "Water distribution yard", description: "A service hut shares a dirt lane with a water tower. Tanks and water barrels cluster around the tower.",
      road: "dirt", main: ["Small Building 02","Shed 01"], secondary: ["Water Tower 01"],
      props: ["Workbench 01","Crate 01"], supportProps: ["Water Tank 02","Item Barrel Water"],
      minimum: 2, singleAnchor: true, maxBuildings: 2
    },
    maintenance: {
      label: "Road maintenance depot", description: "A vehicle garage with cones at the entrance and a separate shed for spare barriers and pallets.",
      road: "town", main: ["Garage 01","Industrial Small 01"], secondary: ["Shed 01","Junk Shelter 03"],
      front: ["Barrier Cone 03","Barrier Hazzard Sign 01","Sign Post 02"], props: ["Workbench 01","Spool Wheel 01"],
      supportProps: ["Barrier Plastic 01","Pallet Stack 02","Barrier Hazzard Sign 01"],
      minimum: 2, singleAnchor: true, spawnCar: true
    },
    relief: {
      label: "Relief supply post", description: "A distribution trailer faces a tent across the street. Benches mark the public side and bulk supplies stay with the tents.",
      road: "town", main: ["Trailer 01","Small Building 02"], secondary: ["Military Tent 02","Military Tent 03"],
      front: ["Bench 01","Bench 02"], props: ["Container Cardboard1","Medical Container 01"],
      supportProps: ["Water Tank 02","Item Barrel Water","Crate Cube 03","Pallet 01"],
      opposite: true, singleAnchor: true, minimum: 2
    },
    nursery: {
      label: "Dryland nursery", description: "A greenhouse, shaded packing shelter, and rows of watering and garden supplies.",
      road: "dirt", main: ["Greenhouse 01"], secondary: ["Shed 01","Junk Shelter 01"],
      props: ["Wheelbarrow Damaged 01","Item Barrel Water","Crate Open 04"],
      supportProps: ["Crate 01","Water Tank 02","Pallet 02"], yard: ["Cart 01","Item Barrel Water","Item Barrel Water"],
      minimum: 2, singleAnchor: true
    },
    grain: {
      label: "Grain cooperative", description: "A drive-through barn with a silo, hay storage, and an open unloading lane.",
      road: "dirt", main: ["Barn 01","Barn 02"], secondary: ["Silo Small 01","Shed 01"],
      props: ["Hay Pile 02","Wheelbarrow Damaged 01","Pallet 02"], yard: ["Cart 01","Hay Pile 02"],
      setback: 7, minimum: 2, singleAnchor: true, maxBuildings: 6
    },
    coach: {
      label: "Disused coach stop", description: "A roadside waiting shelter, ticket office, and a retired coach on a separate lay-by where it fits.",
      road: "street", main: ["Junk Shelter 04"], secondary: ["Small Building 02","Trailer 01"],
      front: ["Sign Bus Stop 01","Bench 02"], props: ["Trash Can 01","Luggage Retro Open 01","Bench 01"],
      yard: ["Car Wrecked Bus 01"], setback: 7, minimum: 2, singleAnchor: true
    },
    flea: {
      label: "Open-air flea market", description: "An old shop anchors a row of outdoor stalls, with tables and carts grouped beside it.",
      road: "town", main: ["Shop Medium 02","Shop 03"], secondary: ["Junk Shelter 01","Junk Shelter 03"],
      front: ["Sign Market 01","Shopping Cart 01"], props: ["Crate Open 04","Shop Table 06","Container Cardboard1"],
      supportProps: ["Crate 01","Cafe Table Folding 01","Shopping Cart Broken 01"],
      yard: ["Shop Table 06","Cafe Table Folding 02","Cart 01"], setback: 6, minimum: 2, singleAnchor: true
    },
    wayside: {
      label: "Desert wayside", description: "A small roadside shelter with picnic tables and a clear place to pull off the road.",
      road: "street", main: ["Junk Shelter 04","Junk Shelter 01"], secondary: ["Small Building 02","Shed 01"],
      front: ["Sign Post 02","Trash Can 01"], props: ["Bench 01","Item Barrel Water","Env Rock Round 01"],
      yard: ["Park Table 01","Park Table 01","Trash Can 01"], minimum: 1, spawnCar: true, maxBuildings: 4
    },
    solar: {
      label: "Solar service yard", description: "A maintenance hut with an orderly ground-mounted panel row and storage across the lane.",
      road: "dirt", main: ["Industrial Small 01","Small Building 02"], secondary: ["Shed 01","Trailer 01"],
      front: ["Barrier Hazzard Sign 01"], props: ["Spool Wheel 01","Radio Control Box 01","Crate 01"],
      yard: ["Solar Panel 01","Solar Panel 01","Solar Panel 01","Solar Panel 01"],
      opposite: true, minimum: 2, singleAnchor: true, maxBuildings: 5
    },
    caravan: {
      label: "Caravan court", description: "Small homes and trailers on opposite sides of a narrow lane, with a shared seating area off the street.",
      road: "town", main: ["Trailer 01","Village House 06"], secondary: ["Trailer 01","Junk Shelter 01","Village House 06"],
      props: ["Camp Chair 01","Item Barrel Water","Container Cardboard1","Deckchair 01"],
      yard: ["Park Table 01","Camp Chair 01","Camp Chair 01"], opposite: true, minimum: 2
    },
    parcel: {
      label: "Parcel depot", description: "A roadside collection office across from its sorting shed, with benches out front and crates stacked at the back.",
      road: "town", main: ["Small Building 02","Industrial Small 01"], secondary: ["Shed 01","Junk Shelter 03","Warehouse 01"],
      front: ["Bench 02","Sign Post 02"], props: ["Container Cardboard1","Trash Can 01"],
      supportProps: ["Pallet Stack 02","Container Cardboard1","Crate Cube 03"],
      opposite: true, minimum: 2, singleAnchor: true
    },
    station: {
      label: "Closed railway station", description: "A station facing the approach road, with an old rail siding beside it when the site has room.",
      road: "town", main: ["Train Station 01"], secondary: ["Junk Shelter 03","Shed 01"],
      front: ["Bench 02","Trash Can 01"], props: ["Luggage Retro Open 01","Crate 01","Pallet 01"],
      yard: ["Env Train Track Rails 01","Env Train Track Rails 01"], yardGap: .10, minimum: 2, singleAnchor: true
    },
    airfield: {
      label: "Abandoned airfield service lane", description: "A fenced service yard with a hangar on larger plots and a workshop on compact sites.",
      road: "town", main: ["Garage 01","Industrial Small 01"], landmark: "Hangar 01",
      secondary: ["Military Tent 01","Small Building 02","Shed 01"],
      front: ["Sign Post 02","Barrier Cone 03"], props: ["Workbench 01","Barrel Old 01","Pallet Stack 01"],
      yard: ["Barrier Plastic 01","Spool Wheel 01","Crate Cube 03"],
      minimum: 2, setback: 8, singleAnchor: true, maxBuildings: 7
    }
  };
  const wire = ["Fence Wire 01","Fence Wire Post 01"];
  const wood = ["Fence Painted 02","Fence Painted Pole 02"];
  const perimeters = {
    garage: wire, hamlet: wood, farm: wood, salvage: wire, motel: wood, market: wood,
    camp: wire, freight: wire, relay: wire, military: wire, militaryBase: wire, mechanics: wire,
    medical: wood, waterworks: wire, maintenance: wire, relief: wood,
    nursery: wood, grain: wood, solar: wire, caravan: wood, parcel: wire, station: wire, airfield: wire
  };

  // Outward direction of the entrance, storefront, or service opening in the stock mesh.
  // Round utility structures use a nominal service side.
  const buildingFront = Object.freeze({
    "Auto Repair 01":0, "Garage 01":90, "Junk Shelter 04":-90, "Trailer 01":-90,
    "House 02 withcellar":0, "House 03":0, "House 01":180, "House Burnt 01":0,
    "Farmhouse 02":90, "Farmhouse 01":90, "Barn 02":0, "Shed 01":90,
    "Silo Small 01":0, "Water Tower 01":0, "Small Building 02":90,
    "Junk Shelter 01":0, "Junk Shelter 03":0, "Diner 01":0,
    "Gas Station 01":90, "Industrial Small 01":0, "Motel 01":0, "Church 01":90,
    "Village House 01":90, "Village House 06":90, "Shop Medium 02":0, "Shop 03":90,
    "Military Tent 01":0, "Military Tent 02":0, "Military Tent 03":0,
    "Warehouse 01":90, "Radio Tower 01":0, "Greenhouse 01":90, "Barn 01":0,
    "Train Station 01":90, "Hangar 01":90
  });
  const turn = (x,y,angle) => {
    const c=Math.cos(angle), s=Math.sin(angle);
    return [x*c-y*s,x*s+y*c];
  };
  const degrees = angle => angle*180/Math.PI;
  const radians = yaw => yaw*Math.PI/180;
  const round = value => Math.round(value*1000)/1000;
  function random(seed) {
    let value=2166136261;
    for (const letter of seed) value=Math.imul(value ^ letter.codePointAt(0),16777619);
    return () => {
      value=(value+0x6D2B79F5)|0;
      let t=Math.imul(value^(value>>>15),1|value);
      t=(t+Math.imul(t^(t>>>7),61|t))^t;
      return ((t^(t>>>14))>>>0)/4294967296;
    };
  }
  const shuffle = (items,next) => {
    const result=[...items];
    for (let i=result.length-1;i>0;i--) {
      const j=Math.floor(next()*(i+1));
      [result[i],result[j]]=[result[j],result[i]];
    }
    return result;
  };
  const sizeOf = (asset,scale=1,rotation={}) =>
    poiProject.placementBounds(asset?.bounds ?? [[-45,45],[-45,45],[0,0]],{...rotation,scale})
      .slice(0,2).map(([lo,hi])=>[lo/100,hi/100]);
  function rect(x,y,width,depth,angle) {
    return [[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]]
      .map(([u,v])=>turn(u,v,angle)).map(([u,v])=>[x+u,y+v]);
  }
  function footprint(obj,assets,margin=0) {
    const [[x0,x1],[y0,y1]]=sizeOf(assets.get(obj.asset),obj.scale,obj);
    const angle=radians(obj.yaw);
    const [dx,dy]=turn((x0+x1)/2,(y0+y1)/2,angle);
    return rect(obj.x+dx,obj.y+dy,x1-x0+margin*2,y1-y0+margin*2,angle);
  }
  function overlaps(a,b) {
    for (const points of [a,b]) {
      for (let i=0;i<points.length;i++) {
        const [x,y]=points[i], [u,v]=points[(i+1)%points.length];
        const axis=[v-y,x-u];
        if (Math.hypot(...axis)<1e-7) continue;
        const project=poly=>poly.map(([px,py])=>px*axis[0]+py*axis[1]);
        const p=project(a), q=project(b);
        if (Math.max(...p)<=Math.min(...q)+1e-6 || Math.max(...q)<=Math.min(...p)+1e-6) return false;
      }
    }
    return true;
  }
  function strips(obj) {
    const {points,faces}=poiRoads.mesh(obj);
    return faces.map(face=>face.map(i=>{
      const [x,y]=turn(points[i][0],points[i][1],radians(obj.yaw));
      return [x+obj.x,y+obj.y];
    }));
  }
  function stockRoads(tile, fraction=.38) {
    return tile?.roads.flatMap(road=>road.slice(1).map((p,i)=>{
      const q=road[i];
      const narrow=([lx,ly,,rx,ry])=>[
        [(lx+rx)/2+fraction*(lx-rx)/2,(ly+ry)/2+fraction*(ly-ry)/2],
        [(lx+rx)/2+fraction*(rx-lx)/2,(ly+ry)/2+fraction*(ry-ly)/2]
      ];
      const [a,b]=narrow(q), [c,d]=narrow(p);
      return [a,b,d,c];
    })) || [];
  }
  function stockStructures(tile,assets,margin=.25) {
    return (tile?.meshes || []).map(([asset,x,y,,yaw,sx,sy])=>{
      const [[x0,x1],[y0,y1]]=sizeOf(assets.get(asset));
      const angle=radians(yaw), [dx,dy]=turn((x0+x1)*sx/2,(y0+y1)*sy/2,angle);
      return rect(x+dx,y+dy,Math.abs((x1-x0)*sx)+2*margin,Math.abs((y1-y0)*sy)+2*margin,angle);
    });
  }

  function candidateSites(scene,tile,next,allowNewRoad) {
    const {width,depth}=scene.plane;
    const existing=scene.objects.filter(o=>o.asset===street);
    const sites=[];
    const addSite=(x,y,angle,w,kind,main,highway=false,frontage)=>{
      if (Math.abs(x)>width/2-10 || Math.abs(y)>depth/2-10) return;
      sites.push({x,y,angle,width:w,kind,main,highway,frontage});
    };
    for (const road of existing) {
      for (const strip of poiRoads.strips(road)) {
        for (let i=0;i<strip.rows.length-1;i++) {
          const [ax,ay,,,a]=strip.rows[i], [bx,by,,,b]=strip.rows[i+1];
          if (b-a<1) continue;
          const steps=Math.min(12,Math.max(1,Math.floor((b-a)/18)));
          for (let j=0;j<steps;j++) {
            const t=(j+.5)/steps;
            const [dx,dy]=turn(ax+(bx-ax)*t,ay+(by-ay)*t,radians(road.yaw));
            addSite(road.x+dx,road.y+dy,radians(road.yaw)+Math.atan2(by-ay,bx-ax),
              strip.width,road.roadType ?? "street",false,false,[-(b-a)*t,(b-a)*(1-t)]);
          }
        }
      }
    }
    for (const road of tile?.roads || []) {
      for (let i=1;i<road.length;i+=2) {
        const a=road[i-1],b=road[i];
        const x=(a[0]+a[3]+b[0]+b[3])/4, y=(a[1]+a[4]+b[1]+b[4])/4;
        const angle=Math.atan2(b[1]+b[4]-a[1]-a[4],b[0]+b[3]-a[0]-a[3]);
        const w=.38*Math.hypot(b[3]-b[0],b[4]-b[1]);
        const halfSpan=Math.hypot(b[0]+b[3]-a[0]-a[3],b[1]+b[4]-a[1]-a[4])/4;
        addSite(x,y,angle,Math.max(4,w),"street",false,true,[-halfSpan,halfSpan]);
      }
    }
    if (sites.length) {
      const randomized=shuffle(sites,next);
      if (tile?.anchors.length) {
        const distance=site=>Math.min(...tile.anchors.map(([x,y])=>Math.hypot(site.x-x,site.y-y)));
        randomized.sort((a,b)=>Math.floor(distance(a)/45)-Math.floor(distance(b)/45));
      }
      sites.splice(0,sites.length,...randomized);
      if (!allowNewRoad || tile?.roads.length) return sites;
    }

    const orientations=width>depth ? [0,Math.PI/2] : [Math.PI/2,0];
    const anchors=tile?.anchors.map(([x,y,,yaw])=>({x,y,angle:radians(yaw)})) || [];
    for (const anchor of shuffle(anchors,next))
      addSite(anchor.x,anchor.y,anchor.angle,0,null,true);
    for (const angle of orientations) {
      for (const shift of shuffle([0,3,-3,6,-6],next)) {
        const [x,y]=turn(0,shift,angle);
        addSite(x,y,angle,0,null,true);
      }
    }
    if (allowNewRoad && tile && !tile.roads.length) {
      const positions=[];
      for (let i=-3;i<=3;i++) {
        for (let j=-3;j<=3;j++) {
          positions.push([i*width/8,j*depth/8]);
        }
      }
      for (const [x,y] of shuffle(positions,next)) {
        for (const angle of orientations) addSite(x,y,angle,0,null,true);
      }
    }
    return sites;
  }

  function fitBlockReason(scene,theme) {
    const {width,depth}=scene.plane;
    if (theme!=="clutter" && theme!=="nature" && (Math.min(width,depth)<26 || Math.max(width,depth)<32))
      return "This scenario needs a plane at least 26 × 32 m.";
    return "";
  }

  function generateCluster({scene,assets,theme,seed,spawns,centers,spacing,expand,extendRoads,compact,reservedApproaches}) {
    if (!seed || !Object.hasOwn(themes,theme)) {
      return {error:"Choose a scenario and enter a seed."};
    }
    const next=random(seed), tile=poiStock.get(scene.stockTile);
    const recipe=themes[theme];
    const dense=Boolean(tile && expand);
    const {width,depth}=scene.plane;
    const blocked=fitBlockReason(scene,theme);
    if (blocked) return {error:blocked};
    const assetsByName=new Map();
    for (const asset of assets.values()) if (!assetsByName.has(asset.name)) assetsByName.set(asset.name,asset);
    const choose = names => shuffle(names,next).map(name=>assetsByName.get(name)).filter(Boolean);
    const structures=scene.objects.filter(o=>o.asset!==street).map(o=>footprint(o,assets,.4));
    structures.push(...stockStructures(tile,assets),...reservedApproaches);
    const network=scene.objects.filter(o=>o.asset===street).map(road=>[road,strips(road)]);
    const original=[...structures,...network.flatMap(([,polys])=>polys)];
    const fixedRoads=stockRoads(tile);
    const within=(poly,margin=.65)=>poly.every(([x,y])=>Math.abs(x)<=width/2-margin && Math.abs(y)<=depth/2-margin);
    const onGround = (obj,poly,slope) => {
      if (!tile) return obj;
      const values=[poiStock.height(tile,obj.x,obj.y),...poly.map(([x,y])=>poiStock.height(tile,x,y))];
      if (values.some(v=>v===null) || Math.max(...values)-Math.min(...values)>slope) return null;
      return {...obj,z:round(values.reduce((total,n)=>total+n,0)/values.length)};
    };

    const links=[];
    for (const parent of shuffle(extendRoads,next)) {
      const yaw=radians(parent.yaw);
      for (const sign of shuffle([-1,1],next)) {
        const [dx,dy]=turn(sign*parent.length/2,0,yaw);
        const outgoing=yaw+(sign<0 ? Math.PI : 0);
        const bends=shuffle([0,Math.PI/2,-Math.PI/2],next);
        const diagonal=shuffle([Math.PI/4,-Math.PI/4],next);
        if (next()<.25) bends.unshift(...diagonal);
        else bends.push(...diagonal);
        for (const bend of bends) {
          const angle=outgoing+bend;
          const length=Math.min(dense ? 116 : 52,Math.max(30,Math.min(width,depth)*.7));
          const [ox,oy]=turn(length/2-.02,0,angle);
          links.push({x:parent.x+dx+ox,y:parent.y+dy+oy,angle,length,kind:"town",parent});
        }
      }
    }
    for (const parent of shuffle(extendRoads,next)) {
      const yaw=radians(parent.yaw);
      const length=Math.min(dense ? 116 : 52,Math.max(30,Math.min(width,depth)*.7));
      for (const fraction of shuffle([-.38,-.25,-.12,0,.12,.25,.38],next)) {
        const [dx,dy]=turn(parent.length*fraction,0,yaw);
        for (const sign of shuffle([-1,1],next)) {
          const angle=yaw+sign*Math.PI/2;
          const [ox,oy]=turn(length/2-.02,0,angle);
          links.push({x:parent.x+dx+ox,y:parent.y+dy+oy,angle,length,kind:"town",parent});
        }
      }
    }
    const frontage=candidateSites(scene,tile,next,expand);
    const offHighway=[];
    if (tile?.roads.length && expand) {
      for (const junction of frontage.filter(site=>site.highway)) {
        for (const side of shuffle([-1,1],next)) {
          const offset=side*(48+Math.round(next()*47));
          const diagonal=(next()<.5 ? -1 : 1)*Math.abs(offset);
          const runs=next()<.26 ? [diagonal,0] : [0,diagonal];
          for (const run of runs) {
            const [dx,dy]=turn(run,offset,junction.angle);
            offHighway.push({...junction,x:junction.x+dx,y:junction.y+dy,width:0,
              kind:"town",junction});
          }
        }
      }
    }
    const spaced=site=>centers.every(([x,y])=>Math.hypot(site.x-x,site.y-y)>=spacing);
    const branches=offHighway.filter(spaced);
    const direct=frontage.filter(spaced);
    const sites=[...links.filter(spaced).slice(0,100),...branches.slice(0,110),...direct.slice(0,100)];
    for (const site of sites) {
      const roadKind=site.kind ?? recipe.road;
      const roadWidth=site.width || poiProject.roadTypes[roadKind].width;
      const half=roadWidth/2;
      const objects=[], plots=[], approaches=[], usedBuildings=new Set(), occupied=[...original,...fixedRoads], detail={buildings:0,props:0,spawns:0,roads:0};
      const at=(u,v)=>{
        const [x,y]=turn(u,v,site.angle);
        return {x:round(site.x+x),y:round(site.y+y)};
      };
      const road=(u,v,angle,length,w,kind)=>{
        const point=at(u,v);
        return onGround({asset:street,...point,z:0,yaw:round(degrees(site.angle+angle)),scale:1,
          length:round(length),width:w,roadType:kind,roadShape:"straight"},rect(point.x,point.y,length,w,site.angle+angle),2);
      };
      const addAsset=(asset,u,v,rotation,margin,detailType,slope,customFootprint)=>{
        if (!asset) return null;
        const point=at(u,v);
        const angle=site.angle+rotation;
        const [[x0,x1],[y0,y1]]=sizeOf(asset);
        const [dx,dy]=turn((x0+x1)/2,(y0+y1)/2,angle);
        const draft={asset:asset.id,x:round(point.x-dx),y:round(point.y-dy),z:0,yaw:round(degrees(angle)),scale:1};
        const base=customFootprint ? rect(point.x,point.y,...customFootprint,angle) : footprint(draft,assets);
        const pad=customFootprint ? rect(point.x,point.y,customFootprint[0]+margin*2,customFootprint[1]+margin*2,angle)
          : footprint(draft,assets,margin);
        if (!within(pad) || Math.abs(draft.x)>width/2 || Math.abs(draft.y)>depth/2 ||
            occupied.some(other=>overlaps(pad,other))) return null;
        const assetObject=onGround(draft,base,slope);
        if (!assetObject) return null;
        objects.push(assetObject);
        occupied.push(pad);
        detail[detailType]++;
        return assetObject;
      };
      const addPlot=(names,u,side,{repeat=false,frontageLimits}={})=>{
        for (const a of choose(names)) {
          if ((!repeat && usedBuildings.has(a.id)) || !Object.hasOwn(buildingFront,a.name)) continue;
          const angle=-side*Math.PI/2-radians(buildingFront[a.name]);
          const [[x0,x1],[y0,y1]]=sizeOf(a);
          const depth=Math.abs((x1-x0)*Math.sin(angle))+Math.abs((y1-y0)*Math.cos(angle));
          const frontage=Math.abs((x1-x0)*Math.cos(angle))+Math.abs((y1-y0)*Math.sin(angle));
          if (frontageLimits && (u-frontage/2<frontageLimits[0] || u+frontage/2>frontageLimits[1])) continue;
          const setback=recipe.setback ?? (recipe.spawnCar ? 6.8 : 4);
          const v=side*(half+setback+depth/2);
          const obj=addAsset(a,u,v,angle,compact && repeat ? 1.05 : 1.35,"buildings",.95);
          if (obj) {
            const plot={u,v,side,depth,frontage};
            plots.push(plot);
            usedBuildings.add(a.id);
            return plot;
          }
        }
        return null;
      };
      const makeRoad=(x,y,yaw,length,width,roadType)=>({
        asset:street,x:round(x),y:round(y),z:0,yaw:round(degrees(yaw)),scale:1,
        length:round(length),width,roadType,roadShape:"straight",...(tile ? {drape:true} : {})
      });
      const clear=(road,obstacles=original)=>{
        const angle=radians(road.yaw);
        const poly=rect(road.x,road.y,road.length,road.width,angle);
        if (!within(poly) || obstacles.some(obstacle=>overlaps(poly,obstacle))) return false;
        if (!tile) return true;
        const steps=Math.ceil(road.length/4);
        let previous;
        for (let i=0;i<=steps;i++) {
          const distance=(i/steps-.5)*road.length;
          const samples=[-road.width/2,0,road.width/2].map(offset=>{
            const [dx,dy]=turn(distance,offset,angle);
            return poiStock.height(tile,road.x+dx,road.y+dy);
          });
          if (samples.some(z=>z===null) || Math.max(...samples)-Math.min(...samples)>road.width*.20 ||
              (previous!==undefined && Math.abs(samples[1]-previous)>road.length/steps*.19)) return false;
          previous=samples[1];
        }
        return true;
      };
      let frontageLength=52;
      if (site.parent) {
        const continuation=makeRoad(site.x,site.y,site.angle,site.length,roadWidth,"town");
        if (tile && !site.parent.drape) {
          const [dx,dy]=turn(site.length/2-.02,0,site.angle);
          const ground=poiStock.height(tile,site.x-dx,site.y-dy);
          if (ground===null || Math.abs(ground-site.parent.z)>.55) continue;
        }
        const obstacles=[...structures,...fixedRoads,
          ...network.filter(([road])=>road!==site.parent).flatMap(([,polys])=>polys)];
        if (!clear(continuation,obstacles)) continue;
        frontageLength=continuation.length;
        objects.push(continuation);
        occupied.push(...strips(continuation));
        detail.roads++;
      }
      if (site.junction) {
        const [[ax,ay],[bx,by]]=[[site.junction.x,site.junction.y],[site.x,site.y]];
        const length=Math.hypot(bx-ax,by-ay);
        const connectorYaw=Math.atan2(by-ay,bx-ax);
        const connector=makeRoad((ax+bx)/2,(ay+by)/2,connectorYaw,length,roadWidth,"town");
        const beyondJunction=rect(ax+(bx-ax)*(length+14)/(2*length),
          ay+(by-ay)*(length+14)/(2*length),length-14,connector.width,connectorYaw);
        if (!clear(connector) || fixedRoads.some(poly=>overlaps(poly,beyondJunction))) continue;
        const local=(dense ? (compact ? [208,176,144,112,84,52] : [176,144,112,84,52]) : [52]).map(length=>makeRoad(bx,by,site.angle,length,roadWidth,roadKind))
          .find(candidate=>clear(candidate) && !fixedRoads.some(poly=>
            overlaps(poly,rect(bx,by,candidate.length,candidate.width,site.angle))));
        if (!local) continue;
        frontageLength=local.length;
        objects.push(connector,local);
        occupied.push(...strips(connector),...strips(local));
        detail.roads+=2;
      }
      if (site.main) {
        const angle=site.angle;
        const room=Math.min((width/2-Math.abs(site.x)-half*Math.abs(Math.sin(angle)))/Math.max(.001,Math.abs(Math.cos(angle))),
          (depth/2-Math.abs(site.y)-half*Math.abs(Math.cos(angle)))/Math.max(.001,Math.abs(Math.sin(angle))));
        if (room<13) continue;
        const length=Math.min(expand && !tile ? 600 : 80,2*room)-.02;
        const primary=dense ? [...(compact ? [208] : []),176,144,112,84,52,Math.floor(2*room)-1]
          .filter(length=>length>=26 && length<2*room)
          .map(length=>makeRoad(site.x,site.y,site.angle,length,roadWidth,roadKind))
          .find(candidate=>clear(candidate,[...original,...fixedRoads])) : road(0,0,0,length,roadWidth,roadKind);
        if (!primary) continue;
        const geometry=strips(primary);
        if (geometry.some(poly=>occupied.some(obstacle=>overlaps(poly,obstacle)))) continue;
        frontageLength=primary.length;
        objects.push(primary);
        occupied.push(...geometry);
        detail.roads++;
      }

      const side=next()<.5 ? -1 : 1;
      const lead=Math.round((next()-.5)*(site.main ? 8 : 4));
      const landmark=recipe.landmark && Math.min(width,depth)>=70 ? [recipe.landmark] : [];
      const plot=(landmark.length && (addPlot(landmark,lead,side) || addPlot(landmark,lead,-side))) ||
        addPlot(recipe.main,lead,side) || addPlot(recipe.main,lead,-side);
      if (!plot) continue;
      const spacing=14+Math.floor(next()*6);
      const offsets=shuffle([lead-spacing,lead+spacing],next);
      if (recipe.opposite) {
        for (const u of [lead,...offsets]) {
          if (addPlot(recipe.secondary,u,-plot.side)) break;
        }
      } else {
        for (const u of offsets) {
          if (addPlot(recipe.secondary,u,plot.side) || addPlot(recipe.secondary,u,-plot.side)) break;
        }
      }
      if (plots.length<recipe.minimum) {
        if (!addPlot(recipe.secondary,lead,-plot.side)) continue;
      }
      if (recipe.extraPlotChance && next()<recipe.extraPlotChance) {
        const u=lead+(next()<.5 ? -spacing : spacing);
        addPlot(recipe.secondary,u,-plot.side);
      }

      // Reserve frontage before furnishing the site.
      function reserveApproach(p) {
        const driveLength=Math.abs(p.v)-p.depth/2-half-1.5;
        const secondarySpur=Boolean((site.junction || site.parent || (dense && site.main)) && p!==plot);
        const laneWidth=secondarySpur ? 3.2 : recipe.spawnCar && p===plot ? 3.8 : 2.4;
        const driveKind=recipe.road==="street" ? "town" : "dirt";
        const access=road(p.u,p.side*(half+driveLength/2),Math.PI/2,driveLength,laneWidth,driveKind);
        if (!access) return false;
        const corridor=rect(access.x,access.y,driveLength,laneWidth,radians(access.yaw));
        const frontageObstacles=[...structures,...objects.filter(o=>o.asset!==street).map(o=>footprint(o,assets,.3))];
        if (!within(corridor) || frontageObstacles.some(o=>overlaps(corridor,o))) return false;
        occupied.push(corridor);
        approaches.push(corridor);
        if (secondarySpur && !strips(objects[0]).some(poly=>overlaps(poly,corridor))) {
          objects.push({...access,roadType:"dirt",length:round(access.length+.2),z:0,...(tile ? {drape:true} : {})});
          detail.roads++;
        }
        if (!tile && recipe.spawnCar && p===plot) {
          objects.push(access);
          detail.roads++;
        }
        return true;
      }
      if (!plots.every(reserveApproach)) continue;
      if (recipe.vehicleYard) {
        const staged = (names, clearance, rowOffsets) => {
          const spots = rowOffsets.flatMap(v=>[8,-8,15,-15,22,-22,0,31,-31]
            .flatMap(u=>[plot.side,-plot.side].map(side=>[plot.u+u,side*(half+v)])));
          for (const asset of choose(names)) {
            for (const [u,v] of spots) {
              for (const heading of [Math.PI/2,0]) {
                const object=addAsset(asset,u,v,heading,clearance,"props",.55);
                if (!object) continue;
                object.z=round(object.z-asset.bounds[2][0]/100);
                return;
              }
            }
          }
        };
        staged(["Veh Light Tank 01 Destroyed","Veh Tank USA Destroyed 01"],1.4,[7,11,17,24]);
        const helicopters=["Veh Helicopter Attack 02 Destroyed"];
        if (Math.min(width,depth)>=70) helicopters.push("Veh Helicopter Transport 01 Destroyed");
        staged(helicopters,2.4,[15,21,27,34]);
      }
      if (recipe.yard) {
        // Place a line of related props alongside the lead plot before filling the remaining frontage.
        const fixtures=recipe.yard.map(name=>assetsByName.get(name)).filter(Boolean);
        const gap=recipe.yardGap ?? 1;
        const margin=Math.min(.35,gap/2-.01);
        for (const sign of [1,-1]) {
          let offset=plot.frontage/2+2.4;
          const v=plot.side*(half+2.5);
          let placed=0;
          for (const asset of fixtures) {
            const [[x0,x1],[y0,y1]]=sizeOf(asset);
            const length=x1-x0;
            const row=Math.max(Math.abs(v),(y1-y0)/2+half+1);
            const u=plot.u+sign*(offset+length/2);
            const prop=addAsset(asset,u,plot.side*row,0,margin,"props",.65) ||
              addAsset(asset,u,plot.v,0,margin,"props",.65);
            if (!prop) continue;
            prop.z=round(prop.z-asset.bounds[2][0]/100);
            offset+=length+gap;
            placed++;
          }
          if (placed) break;
        }
      }
      const ownFrontage=site.parent || site.junction || site.main;
      if (compact || (dense && ownFrontage)) {
        const frontage=ownFrontage ? [-frontageLength/2,frontageLength/2] : site.frontage;
        const choices=recipe.singleAnchor ? recipe.secondary : [...new Set([...recipe.main,...recipe.secondary])];
        const cap=recipe.maxBuildings ?? (tile || !compact ? 20 : 12);
        const sides=shuffle([-1,1],next);
        const increment=compact ? 3.5 : 10;
        const limit=frontage ? Math.min(110,Math.max(-frontage[0],frontage[1])) : 0;
        const offsets=compact && frontage ? [0] : [];
        for (let distance=increment;distance<=limit-(compact ? 2 : 5);distance+=increment)
          offsets.push(...shuffle([-distance,distance],next));
        for (const u of offsets) {
          if (detail.buildings>=cap) break;
          for (const side of sides) {
            if (detail.buildings>=cap) break;
            const added=addPlot(choices,u,side,{repeat:true,frontageLimits:compact ? frontage : undefined});
            if (!added || reserveApproach(added)) continue;
            objects.pop();
            occupied.pop();
            plots.pop();
            detail.buildings--;
          }
        }
      }
      for (const p of plots) {
        if (spawns) {
          const loot=assetsByName.get("Item spawner");
          for (const sign of [1,-1]) {
            if (addAsset(loot,p.u+sign*(p.frontage/2+2.65),p.v-p.side*(p.depth/2-1),0,.35,"spawns",.8))
              break;
          }
        }
      }
      if (spawns && recipe.spawnCar) {
        const vehicle=assetsByName.get("Car spawner");
        for (const sign of [1,-1]) {
          if (addAsset(vehicle,plot.u+sign*(plot.frontage/2+5),plot.side*(half+4.2),0,.65,"spawns",.75,[5.6,2.8]))
            break;
        }
      }
      const perimeter=perimeters[theme];
      if (perimeter) {
        const [panel,post]=perimeter.map(name=>assetsByName.get(name));
        if (panel && post) {
          const [[lo,hi]]=sizeOf(panel), [[postLo,postHi]]=sizeOf(post);
          const span=hi-lo, postWidth=postHi-postLo;
          for (const side of [-1,1]) {
            const start=Math.max(3.3,plot.frontage/2*.65);
            for (const offset of [0,1]) {
              const u=plot.u+side*(start+(offset+.5)*span+offset*.22);
              const v=plot.side*(half+2.35);
              const placed=addAsset(panel,u,v,0,.075,"props",.35);
              if (!placed) break;
              placed.z=round(placed.z-panel.bounds[2][0]/100);
              if (offset===1) continue;
              const end=u-side*(span+postWidth)/2-side*.17;
              const marker=addAsset(post,end,v,0,.075,"props",.3);
              if (marker) marker.z=round(marker.z-post.bounds[2][0]/100);
            }
          }
        }
      }
      for (const [i,prop] of choose(recipe.front || []).entries()) {
        const sign=i%2===0 ? 1 : -1;
        addAsset(prop,plot.u+sign*(plot.frontage/2+1.5+Math.floor(i/2)*2),plot.side*(half+2.7),
          0,.45,"props",.75);
      }
      for (const p of plots) {
        const props=choose(p===plot ? recipe.props : (recipe.supportProps ?? recipe.props));
        const count=Math.min(props.length,recipe.spawnCar ? 5 : 3);
        for (let i=0;i<count;i++) {
          const prop=props[i];
          const sideOffset=(i%2===0 ? 1 : -1)*(p.frontage/2+2.6+next()*1.4);
          const rear=p.v+p.side*(p.depth/2+2.5+next()*1.2);
          const nearSide=p.v+p.side*((next()-.35)*p.depth*.65);
          const aligned=next()<.75 ? 0 : Math.PI/2;
          const loose=/\b(?:wrecked|rubbish|barrel|dumpster|hay pile)\b/i.test(prop.name);
          const angles=loose && next()<.55
            ? [aligned+(next()<.5 ? -1 : 1)*Math.PI/4,aligned] : [aligned];
          const placed=angles.some(angle=>addAsset(prop,p.u+sideOffset,nearSide,angle,.35,"props",1.4));
          if (!placed) angles.some(angle=>addAsset(prop,p.u+(i-1.5)*2.7,rear,angle,.35,"props",1.4));
        }
      }
      return {objects,approaches,detail,theme:recipe.label,seed,center:[site.x,site.y],offHighway:Boolean(site.junction),extended:Boolean(site.parent)};
    }
    return {error:"No clear roadside site fits this scenario. Try another seed, a larger plane, or a flatter tile."};
  }

  function scatterClutter(scene,assets,tile,objects,approaches,seed) {
    const next=random(seed+"/clutter");
    const {width,depth}=scene.plane;
    const natural=["Bush 01","Env Rock Round 01","Env Rock 02","Env Rocks 03"];
    const discarded=["Container Cardboard1","Rubbish Pile 04","Pallet 02","Barrel Old 01","Item Wheel Tire 2 old"];
    const props=new Map();
    for (const asset of assets.values()) {
      if (asset.category==="Props" && asset.bounds && !props.has(asset.name)) props.set(asset.name,asset);
    }
    const pools=[natural,discarded].map(names=>names.map(name=>props.get(name)).filter(Boolean));
    const buildings=[...scene.objects,...objects].filter(obj=>assets.get(obj.asset)?.category==="Buildings");
    const reserve=(obj,buildingMargin)=>obj.asset===street ? strips(obj)
      : [footprint(obj,assets,assets.get(obj.asset)?.category==="Buildings" ? buildingMargin : .5)];
    const obstacles=[...stockRoads(tile,1),...stockStructures(tile,assets,3),...approaches,
      ...scene.objects.flatMap(obj=>reserve(obj,5)),...objects.flatMap(obj=>reserve(obj,2.5))];
    // Broad-phase bounds keep checks cheap when the tile has many stock placements.
    const bounds=poly=>{
      const xs=poly.map(p=>p[0]), ys=poly.map(p=>p[1]);
      return {poly,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
    };
    const occupied=obstacles.map(bounds);
    const placed=[];
    const target=Math.min(90,Math.max(1,Math.round(Math.sqrt(width*depth)/5.5)));
    for (let patch=0;patch<target*6 && placed.length<target;patch++) {
      const building=buildings.length && next()<.55 ? buildings[Math.floor(next()*buildings.length)] : null;
      const offset=turn(12+next()*17,0,next()*2*Math.PI);
      const x=building ? building.x+offset[0] : (next()-.5)*width;
      const y=building ? building.y+offset[1] : (next()-.5)*depth;
      const pool=pools[Number(Boolean(building) && next()<.75)];
      if (!pool.length) continue;
      const count=1+Math.floor(next()*3);
      for (let i=0;i<count && placed.length<target;i++) {
        const asset=pool[Math.floor(next()*pool.length)];
        const yaw=Math.floor(next()*8)*45;
        const obj={asset:asset.id,x:round(x+(next()-.5)*6),y:round(y+(next()-.5)*6),z:0,yaw,scale:1};
        const area=bounds(footprint(obj,assets,1));
        if (area.left < -width/2 || area.right > width/2 || area.top < -depth/2 || area.bottom > depth/2 ||
            occupied.some(other=>area.left<other.right && area.right>other.left && area.top<other.bottom &&
              area.bottom>other.top && overlaps(area.poly,other.poly))) continue;
        if (tile) {
          const samples=[[obj.x,obj.y],...footprint(obj,assets)].map(([x,y])=>poiStock.height(tile,x,y));
          if (samples.some(z=>z===null) || Math.max(...samples)-Math.min(...samples)>.55) continue;
          obj.z=samples.reduce((total,z)=>total+z,0)/samples.length;
        }
        obj.z=round(obj.z-asset.bounds[2][0]/100);
        occupied.push(area);
        placed.push(obj);
      }
    }
    return placed;
  }

  function scatterNature({scene,assets,seed,density,minScale=50,maxScale=150,rotate=true,avoid=true},tile) {
    if (!seed) return {error:"Enter a seed to scatter nature."};
    if (scene.stockTile && !tile) return {error:"Load the stock tile before scattering nature."};
    if (![minScale,maxScale].every(Number.isFinite) || minScale<10 || maxScale>300 || minScale>maxScale)
      return {error:"Enter an ordered scale range from 10% to 300%."};
    const {width,depth}=scene.plane, next=random(seed+"/nature");
    const weights={grass:37,bush:17,stone:31,rock:5,tree:10};
    const slopes={grass:.65,bush:.65,stone:1.1,rock:1.2,tree:.45};
    let total=0;
    const pools=Object.entries(window.poiNatureAssets ?? {}).flatMap(([type,ids])=>{
      const choices=ids.map(id=>assets.get(id)).filter(asset=>asset?.bounds && asset.kind==="mesh");
      return choices.length ? [{type,choices,end:total+=weights[type]}] : [];
    });
    if (!pools.length) return {error:"Nature meshes are unavailable."};
    const bins=new Map(), large=[];
    const cell=16;
    function extents(poly) {
      const xs=poly.map(p=>p[0]), ys=poly.map(p=>p[1]);
      return [Math.floor(Math.min(...xs)/cell),Math.floor(Math.max(...xs)/cell),
        Math.floor(Math.min(...ys)/cell),Math.floor(Math.max(...ys)/cell)];
    }
    function visit(poly,fn) {
      const [left,right,top,bottom]=extents(poly);
      for (let x=left;x<=right;x++) for (let y=top;y<=bottom;y++) fn(x+","+y);
    }
    function reserve(poly) {
      const [left,right,top,bottom]=extents(poly);
      if ((right-left+1)*(bottom-top+1)>256) {large.push(poly);return;}
      visit(poly,key=>{
        if (!bins.has(key)) bins.set(key,[]);
        bins.get(key).push(poly);
      });
    }
    if (avoid) for (const poly of [
      ...stockRoads(tile,1),...stockStructures(tile,assets,1),
      ...scene.objects.flatMap(obj=>obj.asset===street ? strips(obj) : [footprint(obj,assets,1)])
    ]) reserve(poly);
    const objects=[];
    const count=Math.min(6000,Math.max(1,Math.round(width*depth/400))*(density==="dense" ? 3 : 1));
    for (let trial=0;trial<count*16 && objects.length<count;trial++) {
      const roll=next()*total;
      const {type,choices}=pools.find(pool=>roll<pool.end);
      const asset=choices[Math.floor(next()*choices.length)];
      const scale=round((minScale+next()*(maxScale-minScale))/100);
      let x=(next()-.5)*width,y=(next()-.5)*depth;
      if (objects.length && next()<.48) {
        const neighbor=objects[Math.floor(next()*objects.length)];
        const [dx,dy]=turn(2+next()*11,0,next()*2*Math.PI);
        x=neighbor.x+dx;y=neighbor.y+dy;
      }
      const object={asset:asset.id,x:round(x),y:round(y),z:0,yaw:rotate ? Math.floor(next()*360) : 0,scale};
      const area=footprint(object,assets,.35);
      if (area.some(([u,v])=>Math.abs(u)>width/2 || Math.abs(v)>depth/2) ||
          Math.abs(object.x)>width/2 || Math.abs(object.y)>depth/2) continue;
      const nearby=new Set(large);
      visit(area,key=>{for (const poly of bins.get(key) ?? []) nearby.add(poly);});
      if ([...nearby].some(poly=>overlaps(area,poly))) continue;
      if (tile) {
        const radius=Math.max(.15,...area.map(([u,v])=>Math.hypot(u-object.x,v-object.y)));
        const ground=poiStock.height(tile,object.x,object.y);
        const heights=area.map(([u,v])=>poiStock.height(tile,u,v));
        if (ground===null || heights.some(z=>z===null || Math.abs(z-ground)>radius*slopes[type])) continue;
        object.z=ground;
      }
      object.z=round(object.z-asset.bounds[2][0]*scale/100);
      objects.push(object);
      reserve(area);
    }
    if (!objects.length) return {error:"No clear space for nature on this plane."};
    return {objects,clutter:objects,interiorObjects:[],interiorSpawns:[],centers:[],target:0,
      detail:{buildings:0,props:objects.length,spawns:0,roads:0},theme:"Nature & Terrain Clutter",seed};
  }

  function generate(options) {
    const {scene,seed}=options;
    const {width,depth}=scene.plane;
    const tile=poiStock.get(scene.stockTile);
    if (options.theme==="nature") return scatterNature(options,tile);
    const clutterOnly=options.theme==="clutter";
    const compact=options.density!=="standard";
    if (clutterOnly && !seed) return {error:"Enter a seed to scatter clutter."};
    const target=clutterOnly ? 0 : options.singleSite ? 1 : Math.min(compact && tile ? 10 : 8,Math.ceil(Math.sqrt(width*depth/3000)),
      Math.max(1,Math.floor(Math.max(width,depth)/30)));
    const spacing=tile ? (compact ? 52 : 62) : Math.max(23,Math.min(62,Math.max(width,depth)/target*.72));
    const objects=[], centers=[], approaches=[], detail={buildings:0,props:0,spawns:0,roads:0};
    let theme=clutterOnly ? "Clutter" : undefined, offHighway=0, extended=0, peakBuildings=0;
    const extendRoads=options.singleSite ? [] : scene.objects.filter(road=>road.asset===street &&
      (road.roadShape ?? "straight")==="straight" &&
      road.length>=24 && (tile || Math.abs(road.z)<.1));
    const choices=Object.keys(themes);
    const scenario=options.theme==="random" && seed ? choices[Math.floor(random(seed)()*choices.length)] : options.theme;
    for (let index=0;index<target;index++) {
      const result=generateCluster({...options,theme:scenario,scene:{...scene,objects:[...scene.objects,...objects]},
        seed:index===0 ? seed : seed+"/"+(index+1),centers,spacing,expand:target>1,extendRoads,compact,reservedApproaches:compact ? approaches : []});
      if (result.error) {
        if (!objects.length) return result;
        break;
      }
      theme ??= result.theme;
      centers.push(result.center);
      offHighway+=Number(result.offHighway);
      extended+=Number(result.extended);
      peakBuildings=Math.max(peakBuildings,result.detail.buildings);
      objects.push(...result.objects);
      approaches.push(...result.approaches);
      for (const key of Object.keys(detail)) detail[key]+=result.detail[key];
    }
    const clutter=clutterOnly || options.clutter ? scatterClutter(scene,options.assets,tile,objects,approaches,seed) : [];
    if (clutterOnly && !clutter.length) return {error:"No clear space for clutter on this plane."};
    const furnishings=options.interiors !== false;
    const propsByName=new Map();
    let lootAsset;
    for (const asset of options.assets.values()) {
      if (furnishings && asset.category==="Props" && asset.bounds && !propsByName.has(asset.name))
        propsByName.set(asset.name,asset);
      if (options.spawns && asset.name==="Item spawner") lootAsset=asset;
    }
    const indoor=window.poiInteriors && (furnishings || lootAsset)
      ? objects.flatMap(obj=>{
        const asset=options.assets.get(obj.asset);
        return asset?.category==="Buildings"
          ? poiInteriors.populate(obj,asset,propsByName,scenario,{furnishings,lootAsset})
          : [];
      })
      : [];
    const interiorSpawns=indoor.filter(obj=>obj.asset===lootAsset?.id);
    const interiorObjects=indoor.filter(obj=>obj.asset!==lootAsset?.id);
    detail.props+=interiorObjects.length+clutter.length;
    detail.spawns+=interiorSpawns.length;
    return {objects:[...objects,...interiorObjects,...interiorSpawns,...clutter],interiorObjects,interiorSpawns,clutter,
      detail,theme,seed,centers,target,offHighway,extended,peakBuildings};
  }

  function layoutBounds(objects,assets) {
    const points=objects.flatMap(obj=>obj.asset===street ? strips(obj).flat() : footprint(obj,assets));
    return points.reduce((box,[x,y])=>({minX:Math.min(box.minX,x),maxX:Math.max(box.maxX,x),
      minY:Math.min(box.minY,y),maxY:Math.max(box.maxY,y)}),
      {minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity});
  }
  window.poiGenerator={themes,generate,fitBlockReason,footprint,layoutBounds};
})();
