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
    if (theme==="networks") return "";
    if (theme==="underground") return width===45 && depth===60 && !scene.sculpt && !scene.stockTile && !scene.objects.length && !scene.holes?.length
      ? "" : "Start with an empty 45 x 60 m plane.";
    if (theme!=="clutter" && theme!=="nature" && (Math.min(width,depth)<26 || Math.max(width,depth)<32))
      return "This scenario needs a plane at least 26 × 32 m.";
    return "";
  }

  const sizes={isolated:[1,3],roadside:[2,5],hamlet:[4,8],village:[8,15],town:[15,30],large:[30,60],industrial:[5,20]};
  // Disorder, loot, context props. Mixed conditions are sampled per block.
  const conditions={
    recent:[.05,1,["Crate 01","Pallet 01"]], abandoned:[.65,.75,["Rubbish Pile 03","Barrel Old 01"]],
    looted:[.9,.2,["Crate Open 04","Luggage Retro Open 01"]], sand:[.95,.4,["Env Rocks 03","Env Rock Round 01"]],
    evacuated:[.45,.6,["Suitcase 01","Item Bag 02"]], disaster:[1,.45,["Car Wrecked Squished 01","Rubbish Pile 04"]],
    occupied:[.2,1,["Camp Chair 01","Camp Bed 01"]], reclaimed:[.1,.9,["Pallet 01","Item Barrel Water"]],
    ghost:[1,.1,["Bush 01","Powerpole Broken 01"]]
  };
  function conditionSettings(key,rules) {
    const [decay,rate,props]=conditions[key];
    const shift=(rules.abandonment??.5)-.5;
    return [Math.min(1,Math.max(0,decay+shift)),Math.min(1,rate*(1-shift)),props];
  }
  const districts=[
    [40,["hamlet","caravan"]],[20,["market","motel","fuel","diner","garage"]],
    [15,["freight","mechanics","salvage"]],[10,["church","medical","relay"]],
    [10,["farm","grain","nursery"]],[5,["vacant"]]
  ];
  function district(next,industrial) {
    let roll=next()*100;
    const pool=industrial ? [...districts[2][1],"parcel","maintenance"] :
      districts.find(([weight])=>(roll-=weight)<0)[1];
    return pool[Math.floor(next()*pool.length)];
  }
  function setback(name,next) {
    const [a,b]=/gas station/i.test(name) ? [10,18] : /farmhouse/i.test(name) ? [10,25] :
      /warehouse|hangar/i.test(name) ? [8,15] : /garage|auto repair/i.test(name) ? [6,12] :
      /church/i.test(name) ? [5,12] : /shop|diner/i.test(name) ? [2,3] : [3,8];
    return a+(b-a)*next();
  }

  const stories={
    home:[
      ["Packing up","Suitcase 01","Item Bag 02"],["Backyard gathering","Cafe Table 01","Chair Plastic 01"],
      ["Moving day","Chair Soft 01","Container Cardboard1"],["Temporary beds","Camp Bed 01","Camp Chair 01"],
      ["Home storage","Pallet 01","Crate Cube 01"]],
    shop:[
      ["Interrupted delivery","Pallet 01","Crate Cube 03"],["Empty parking lot","Barrier Cone 03","Barrier Cone 03"],
      ["Roadside market","Shop Table 06","Container Cardboard1"],["Renovation","Pallet 02","Crate Open 04"],
      ["Temporary shelter","Camp Bed 01","Item Bag 02"]],
    yard:[
      ["Unfinished repair","Item Wheel Tire 2 old","Item Barrel Oil"],["Construction","Pallet 01","Barrier Cone 03"],
      ["Unloading","Pallet 01","Crate Cube 01"],["Overflowing scrap","Barrel Old 01","Item Wheel Tire 2 old"],
      ["Warehouse quarters","Camp Bed 01","Locker 01"]],
    road:[
      ["Breakdown","Car Wrecked 01","Barrier Cone 03"],["Campsite","Camp Chair 01","Camp Bed 01"],
      ["Accident","Car Wrecked Squished 01","Barrier Cone 03"],["Roadside repair","Car Wrecked Open Boot 01","Item Wheel Tire 2 old"],
      ["Evacuation","Car Wrecked SUV 01","Suitcase 02"],["Convoy","Car Wrecked Van 01","Car Wrecked SUV 01"]]
  };

  // Use only models with known frontage. Keep the lead and required secondary
  // from the recipe, then offer related uses for the remaining parcels.
  const supportGroups=[
    [/^(hamlet|church|motel|market|diner|wayside|coach|flea|caravan)$/,
      ["Village House 01","Village House 06","House 01","House 03","Shop 03","Trailer 01","Garage 01"]],
    [/^(farm|grain|nursery)$/,
      ["Farmhouse 01","Farmhouse 02","Greenhouse 01","Barn 01","Barn 02","Silo Small 01","Garage 01"]],
    [/^(military|militaryBase|relief|medical|camp|airfield)$/,
      ["Military Tent 01","Military Tent 02","Military Tent 03","Trailer 01","Garage 01","Warehouse 01"]],
    [/.*/,["Garage 01","Warehouse 01","Trailer 01","Auto Repair 01","Junk Shelter 03","Junk Shelter 04"]]
  ];
  const signature=/^(Radio Tower|Water Tower|Church|Train Station|Hangar|Gas Station|Motel|Diner) /;
  const supplies=["Crate Cube 03","Crate Open 04","Container Cardboard1","Pallet 02","Barrel Old 01",
    "Trash Can 01","Item Barrel Water","Item Bag 02","Pallet Stack 01","Crate 01"];
  const workshopExtras=["Spool Wheel 01","Workbench 01","Barrier Cone 03","Item Wheel Tire 2 old","Cart 01","Locker 01"];
  const domesticExtras=["Chair Plastic 01","Deckchair 01","Bench 01","Bench 02","Camp Chair 01","Cafe Table Small 02"];

  function generateCluster({scene,assets,theme,seed,spawns,power,centers,spacing,expand,extendRoads,compact,reservedApproaches,rules,remaining,condition,prior}) {
    if (!seed || !Object.hasOwn(themes,theme)) {
      return {error:"Choose a scenario and enter a seed."};
    }
    const next=random(seed), tile=scene.sculpt ? poiSculpt.tile(scene) : poiStock.get(scene.stockTile);
    const recipe=themes[theme];
    const dense=Boolean(tile && expand);
    const [disorder,lootRate,decay]=conditionSettings(condition,rules);
    const cap=Math.min(remaining,recipe.maxBuildings ?? (tile || !compact ? 20 : 12));
    const {layout}=rules;
    const {width,depth}=scene.plane;
    const blocked=fitBlockReason(scene,theme);
    if (blocked) return {error:blocked};
    const assetsByName=new Map();
    for (const asset of assets.values()) if (!assetsByName.has(asset.name)) assetsByName.set(asset.name,asset);
    const choose = names => shuffle(names,next).map(name=>assetsByName.get(name)).filter(Boolean);
    const counts=new Map();
    for (const o of scene.objects) counts.set(o.asset,(counts.get(o.asset)||0)+1);
    const support=supportGroups.find(([pattern])=>pattern.test(theme))[1];
    const extras=supportGroups[0][0].test(theme) ? domesticExtras : workshopExtras;
    const structures=scene.objects.filter(o=>o.asset!==street).map(o=>
      footprint(o,assets,rules.preserve && !prior.includes(o) && assets.get(o.asset)?.category==="Buildings" ? 3 : .4));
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
        if (layout==="organic" || (layout==="auto" && next()<.25)) bends.unshift(...diagonal);
        if (layout==="linear") bends.splice(0,bends.length,0);
        if (layout==="estate") bends.sort((a,b)=>Math.abs(b)-Math.abs(a));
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
      if (layout==="linear") continue;
      for (const fraction of shuffle([-.38,-.25,-.12,0,.12,.25,.38],next)) {
        const [dx,dy]=turn(parent.length*fraction,0,yaw);
        for (const sign of shuffle([-1,1],next)) {
          const angle=yaw+sign*Math.PI/2;
          const [ox,oy]=turn(length/2-.02,0,angle);
          links.push({x:parent.x+dx+ox,y:parent.y+dy+oy,angle,length,kind:"town",parent});
        }
      }
    }
    // Close aligned gaps before growing another dead end.
    if (rules.continue) for (const parent of extendRoads) {
      for (const other of extendRoads) {
        if (parent===other || Math.abs(Math.sin(radians(other.yaw-parent.yaw)))>.01) continue;
        const yaw=radians(parent.yaw);
        const [x,y]=turn(other.x-parent.x,other.y-parent.y,-yaw);
        const length=x-(other.length+parent.length)/2;
        if (Math.abs(y)>.5 || length<26 || length>125) continue;
        const [dx,dy]=turn((parent.length+length)/2,0,yaw);
        links.unshift({x:parent.x+dx,y:parent.y+dy,angle:yaw,length:length+.04,kind:"town",parent,other});
      }
    }
    const frontage=candidateSites(scene,tile,next,expand && !network.length);
    const offHighway=[];
    if (tile?.roads.length && expand && layout!=="linear") {
      for (const junction of frontage.filter(site=>site.highway)) {
        for (const side of shuffle([-1,1],next)) {
          const offset=side*(48+Math.round(next()*47));
          const diagonal=(next()<.5 ? -1 : 1)*Math.abs(offset);
          const runs=layout==="organic" ? [diagonal,0] : layout==="auto" && next()<.26 ? [diagonal,0] : [0];
          for (const run of runs) {
            const [dx,dy]=turn(run,offset,junction.angle);
            offHighway.push({...junction,x:junction.x+dx,y:junction.y+dy,width:0,
              kind:"town",frontage:undefined,junction});
          }
        }
      }
    }
    const spaced=site=>centers.every(([x,y])=>Math.hypot(site.x-x,site.y-y)>=spacing);
    const branches=offHighway.filter(spaced);
    const direct=frontage.filter(spaced);
    const extensions=links.filter(spaced).filter(site=>!network.some(([other])=>{
      if (other===site.parent || other===site.other || Math.abs(Math.sin(site.angle-radians(other.yaw)))>.05) return false;
      const [x,y]=turn(site.x-other.x,site.y-other.y,-site.angle);
      return Math.abs(y)<18 && Math.abs(x)<(site.length+other.length)/2;
    })).slice(0,60);
    const highway=/^(motel|fuel|diner|garage|coach)$/.test(theme);
    const remote=/^(farm|grain|salvage|freight|military|militaryBase)$/.test(theme);
    const radius=s=>Math.hypot(s.x,s.y);
    if (remote) branches.sort((a,b)=>radius(b)-radius(a));
    if (theme==="church" || theme==="market") direct.sort((a,b)=>radius(a)-radius(b));
    // Prefer frontage beside crossings for public buildings.
    if (theme==="market" || theme==="church") {
      const count=s=>network.filter(([road])=>{
        const [u,v]=turn(s.x-road.x,s.y-road.y,-radians(road.yaw));
        return Math.abs(u)<road.length/2+8 && Math.abs(v)<18;
      }).length;
      direct.sort((a,b)=>count(b)-count(a));
    }
    const sites=highway && tile?.roads.length
      ? [...direct.filter(s=>s.highway),...extensions,...branches,...direct.filter(s=>!s.highway)]
      : [...extensions,...branches.slice(0,70),...direct.slice(0,100)];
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
        if (detailType==="props" && asset.bounds) assetObject.z=round(assetObject.z-asset.bounds[2][0]/100);
        objects.push(assetObject);
        occupied.push(pad);
        detail[detailType]++;
        return assetObject;
      };
      const addPlot=(names,u,side,{repeat=false,frontageLimits}={})=>{
        if (plots.length>=cap) return null;
        const candidates=choose(names);
        const uses=a=>(counts.get(a.id)||0)+plots.filter(p=>p.obj.asset===a.id).length;
        if (rules.unique || next()<rules.variety) candidates.sort((a,b)=>uses(a)-uses(b));
        for (const a of candidates) {
          if (signature.test(a.name) && (usedBuildings.has(a.id) ||
              scene.objects.some(o=>o.asset===a.id && Math.hypot(o.x-site.x,o.y-site.y)<90))) continue;
          if (rules.unique && plots.some(p=>p.obj.asset===a.id && (cap<=8 || Math.abs(p.u-u)<28))) continue;
          if ((!repeat && usedBuildings.has(a.id)) || !Object.hasOwn(buildingFront,a.name)) continue;
          const angle=-side*Math.PI/2-radians(buildingFront[a.name]);
          const [[x0,x1],[y0,y1]]=sizeOf(a);
          const depth=Math.abs((x1-x0)*Math.sin(angle))+Math.abs((y1-y0)*Math.cos(angle));
          const frontage=Math.abs((x1-x0)*Math.cos(angle))+Math.abs((y1-y0)*Math.sin(angle));
          if (frontageLimits && (u-frontage/2<frontageLimits[0] || u+frontage/2>frontageLimits[1])) continue;
          const clearance=recipe.setback ?? Math.min(setback(a.name,next),Math.max(2,Math.min(width,depth)/2-half-depth-1.6));
          const v=side*(half+clearance+depth/2);
          const obj=addAsset(a,u,v,angle,compact && repeat ? 1.05 : 1.35,"buildings",.95);
          if (obj) {
            const offset=window.poiInteriors?.entrance?.(a,radians(buildingFront[a.name]));
            const plot={u,v,side,depth,frontage,obj,door:u+side*(offset??0),detected:offset!=null,
              garage:/garage|auto repair|hangar/i.test(a.name)};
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
          ...network.filter(([road])=>road!==site.parent && road!==site.other).flatMap(([,polys])=>polys)];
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
      // Relay and waterworks already reserve their tower as the required secondary.
      const landmark=(recipe.landmark || rules.landmark) && !recipe.secondary.some(name=>signature.test(name)) &&
        Math.min(width,depth)>=70 ?
        (recipe.landmark ? [recipe.landmark] : !centers.length && remaining>=4 ?
          [/hamlet|church|market/.test(theme) ? "Church 01" : /relay|military/.test(theme) ? "Radio Tower 01" : "Water Tower 01"] : []) : [];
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
      if (plots.length<Math.min(cap,recipe.minimum)) {
        if (!addPlot(recipe.secondary,lead,-plot.side)) continue;
      }
      if (recipe.extraPlotChance && next()<recipe.extraPlotChance) {
        const u=lead+(next()<.5 ? -spacing : spacing);
        addPlot(recipe.secondary,u,-plot.side);
      }

      // Reserve frontage before furnishing the site.
      function reserveApproach(p) {
        const driveLength=Math.abs(p.v)-p.depth/2-half-.05;
        const secondarySpur=Boolean((site.junction || site.parent || (dense && site.main)) && p!==plot);
        const laneWidth=p.garage ? 4 : secondarySpur ? 3.2 : recipe.spawnCar && p===plot ? 3.8 : 2.4;
        const driveKind=recipe.road==="street" ? "town" : "dirt";
        const access=road(p.door,p.side*(half+driveLength/2),Math.PI/2,driveLength,laneWidth,driveKind);
        if (!access) return false;
        const corridor=rect(access.x,access.y,driveLength,laneWidth,radians(access.yaw));
        const frontageObstacles=[...structures,...objects.filter(o=>o.asset!==street && o!==p.obj).map(o=>footprint(o,assets,.3))];
        const [start,end]=site.frontage ?? [-frontageLength/2,frontageLength/2];
        if (rules.validate && (p.door<start || p.door>end)) return false;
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

            offset+=length+gap;
            placed++;
          }
          if (placed) break;
        }
      }
      const ownFrontage=site.parent || site.junction || site.main;
      if (compact || (dense && ownFrontage) || rules.size!=="auto") {
        const frontage=ownFrontage ? [-frontageLength/2,frontageLength/2] : site.frontage;
        const core=recipe.singleAnchor ? recipe.secondary : [...recipe.main,...recipe.secondary];
        const alternatives=[...support,"Shed 01","Small Building 02","Industrial Small 01","Junk Shelter 01"];
        const choices=[...new Set([...core,...alternatives.slice(0,Math.ceil(alternatives.length*rules.variety))])]
          .filter(name=>!signature.test(name) && !(recipe.singleAnchor && recipe.main.includes(name)));
        const sides=shuffle([-1,1],next);
        const increment=(compact ? 3.5 : 10)+(1-rules.density)*6;
        const limit=frontage ? Math.min(110,Math.max(-frontage[0],frontage[1])) : 0;
        const offsets=frontage ? [0] : [];
        for (let distance=increment;distance<=limit-(compact ? 2 : 5);distance+=increment)
          offsets.push(...shuffle([-distance,distance],next));
        for (const u of offsets) {
          if (detail.buildings>=cap) break;
          for (const side of sides) {
            if (detail.buildings>=cap) break;
            const added=addPlot(choices,u,side,{repeat:true,frontageLimits:frontage});
            if (!added || reserveApproach(added)) continue;
            objects.pop();
            occupied.pop();
            plots.pop();
            if (!plots.some(p=>p.obj.asset===added.obj.asset)) usedBuildings.delete(added.obj.asset);
            detail.buildings--;
          }
        }
      }
      // Keep a path to the verge free even after later blocks and clutter are added.
      function spawn(asset,u,v,vehicle=false) {
        const run=Math.abs(v)-half;
        const center=at(u,Math.sign(v)*(half+run/2));
        const path=rect(center.x,center.y,vehicle ? 5.6 : 1.1,run-.02,site.angle);
        const [lo,hi]=site.frontage ?? [-frontageLength/2,frontageLength/2];
        if (u<lo || u>hi || occupied.some(o=>overlaps(path,o))) return false;
        if (!addAsset(asset,u,v,0,vehicle ? .65 : .35,"spawns",.6,vehicle ? [5.6,2.8] : undefined)) return false;
        occupied.push(path);
        approaches.push(path);
        return true;
      }
      for (const p of plots) {
        if (spawns && next()<rules.loot*lootRate) {
          const loot=assetsByName.get("Item spawner");
          for (const sign of [1,-1]) {
            if (spawn(loot,p.u+sign*(p.frontage/2+2.65),p.v-p.side*(p.depth/2-1)))
              break;
          }
        }
      }
      if (spawns && rules.parking && recipe.spawnCar && rules.loot>0) {
        const vehicle=assetsByName.get("Car spawner");
        for (const sign of [1,-1]) {
          if (spawn(vehicle,plot.u+sign*(plot.frontage/2+5),plot.side*(half+4.2),true))
            break;
        }
      }
      const events=[];
      const propUses=a=>(counts.get(a.id)||0)+objects.filter(o=>o.asset===a.id).length;
      const diverse=names=>{
        const pool=choose([...new Set(names)]);
        if (next()<rules.variety) pool.sort((a,b)=>propUses(a)-propUses(b));
        return pool;
      };
      const near=(a,u,v,radius)=>{
        const point=at(u,v);
        const close=o=>o.asset===a.id && Math.hypot(o.x-point.x,o.y-point.y)<radius;
        return objects.some(close) || scene.objects.some(close);
      };
      const fixture=(name,u,v,yaw=0)=>{
        const asset=assetsByName.get(name);
        if (!asset?.bounds || asset.category!=="Props") return;
        const placed=addAsset(asset,u,v,yaw,.14,"props",.45);

        return placed;
      };
      // Partition the two verges at the midpoint of adjacent facade edges.
      for (const p of plots) {
        const neighbors=plots.filter(q=>p.side===q.side && q!==p);
        const left=p.u-p.frontage/2, right=p.u+p.frontage/2;
        const lo=Math.max(left-5,...neighbors.filter(q=>q.u<p.u).map(q=>(left+q.u+q.frontage/2)/2));
        const hi=Math.min(right+5,...neighbors.filter(q=>q.u>p.u).map(q=>(right+q.u-q.frontage/2)/2));
        const rear=p.v+p.side*(p.depth/2+2);
        p.lot=[lo,hi];
        if (rules.utilities && !power) {
          const u=lo+1,v=p.side*(half+1.1);
          const poles=diverse(["Powerpole 01",...(disorder>.5 ? ["Powerpole Broken 01"] : [])]);
          if (!poles.some(a=>near(a,u,v,17))) {
            for (const pole of poles) if (!near(pole,u,v,32) && fixture(pole.name,u,v)) break;
          }
        }
        if (rules.fences && hi-lo>10 && p!==plot)
          fixture("Fence Gate 01",lo+.6,p.v,Math.PI/2);
        const parkingU=p.door+(p.door<p.u ? 1 : -1)*5.6;
        if (rules.parking && parkingU-3>lo && parkingU+3<hi && Math.abs(p.v)-p.depth/2-half>4) {
          const spot=at(parkingU,p.side*(half+2));
          const bay=rect(spot.x,spot.y,5.8,3,site.angle);
          if (within(bay) && !occupied.some(o=>overlaps(o,bay))) {
            occupied.push(bay);
            approaches.push(bay);
            p.parking=true;
          }
        }
        if (next()<rules.clutter) {
          const candidate=diverse(decay).find(a=>!rules.unique || !near(a,lo+2,rear,24));
          const placed=candidate && fixture(candidate.name,lo+2,rear);
          if (placed && condition==="sand") placed.z=round(placed.z-.12);
        }
        if (!rules.stories || (p!==plot && next()>.45)) continue;
        const name=assets.get(p.obj.asset).name;
        const type=next()<.2 ? "road" : /house|trailer/i.test(name) ? "home" :
          /shop|motel|diner|church/i.test(name) ? "shop" : "yard";
        const preferred={evacuated:"Packing up",disaster:"Accident",occupied:"Temporary beds",reclaimed:"Renovation"};
        const scenes=shuffle(stories[type],next).filter(([name])=>!events.includes(name));
        if (!scenes.length) continue;
        const [title,a,b]=scenes.find(([name])=>name===preferred[condition]) ?? scenes[0];
        const v=type==="road" ? p.side*(half+2.2) : rear;
        const u=(lo+hi)/2;
        const first=fixture(a,u,v);
        if (!first) continue;
        let second;
        const base=assetsByName.get(a).bounds, top=assetsByName.get(b);
        if (a==="Pallet 01" && b.startsWith("Crate Cube") && top?.bounds) {
          const stacked={...first,asset:top.id,z:round(first.z+(base[2][1]-top.bounds[2][0])/100)};
          if (within(footprint(stacked,assets)) && footprint(stacked,assets).every(([x,y])=>
              Math.hypot(x-first.x,y-first.y)<.69)) {
            stacked.z=poiProject.restOn(stacked,[{...first,id:"pallet"}],assets)?.z ?? stacked.z;
            objects.push(stacked);
            detail.props++;
            second=stacked;
          }
        }
        const gap=(base[0][1]-base[0][0]+(top?.bounds?.[0][1]??50)-(top?.bounds?.[0][0]??-50))/200+.55;
        if (!second && u+gap<hi) second=fixture(b,u+gap,v);
        if (second) events.push(title);
        else { objects.pop(); occupied.pop(); detail.props--; }
      }
      const perimeter=rules.fences && (perimeters[theme] || wood);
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

              if (offset===1) continue;
              const end=u-side*(span+postWidth)/2-side*.17;
              addAsset(post,end,v,0,.075,"props",.3);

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
        const local=p===plot ? recipe.props : (recipe.supportProps ?? recipe.props);
        const pool=[...extras,...supplies];
        const props=diverse([...local,...(p===plot ? [] : pool.slice(0,Math.ceil(pool.length*rules.variety)))])
          .filter(a=>!rules.unique || !near(a,p.u,p.v,22));
        const count=Math.min(props.length,Math.round((recipe.spawnCar ? 6 : 4)*rules.clutter));
        for (let i=0;i<count;i++) {
          const prop=props[i];
          const sideOffset=(i%2===0 ? 1 : -1)*(p.frontage/2+2.6+next()*1.4);
          const rear=p.v+p.side*(p.depth/2+2.5+next()*1.2);
          const nearSide=p.v+p.side*((next()-.35)*p.depth*.65);
          const aligned=next()<.95-disorder*.45 ? 0 : Math.PI/2;
          const loose=/\b(?:wrecked|rubbish|barrel|dumpster|hay pile)\b/i.test(prop.name);
          const angles=loose && next()<.55
            ? [aligned+(next()<.5 ? -1 : 1)*Math.PI/4,aligned] : [aligned];
          const placed=angles.some(angle=>addAsset(prop,p.u+sideOffset,nearSide,angle,.35,"props",1.4));
          if (!placed) angles.some(angle=>addAsset(prop,p.u+(i-1.5)*2.7,rear,angle,.35,"props",1.4));
        }
      }
      return {objects,approaches,plots,events,detail,theme:recipe.label,seed,center:[site.x,site.y],offHighway:Boolean(site.junction),extended:Boolean(site.parent)};
    }
    return {error:"No clear roadside site fits this scenario. Try another seed, a larger plane, or a flatter tile."};
  }

  function scatterClutter(scene,assets,tile,objects,approaches,seed,amount=1) {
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
    const target=Math.min(135,Math.round(amount*Math.sqrt(width*depth)/4));
    for (let patch=0;patch<target*6 && placed.length<target;patch++) {
      const building=buildings.length && next()<.55 ? buildings[Math.floor(next()*buildings.length)] : null;
      const offset=turn(12+next()*17,0,next()*2*Math.PI);
      const x=building ? building.x+offset[0] : (next()-.5)*width;
      const y=building ? building.y+offset[1] : (next()-.5)*depth;
      const pool=pools[Number(Boolean(building) && next()<.75)];
      if (!pool.length) continue;
      const count=1+Math.floor(next()*3);
      for (let i=0;i<count && placed.length<target;i++) {
        const nearby=placed.filter(o=>Math.hypot(o.x-x,o.y-y)<22);
        const asset=shuffle(pool,next).find(a=>!nearby.some(o=>o.asset===a.id)) ?? pool[Math.floor(next()*pool.length)];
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

  // Flat blank planes can reserve a full street network before allocating lots.
  function planRoads(width,depth,layout) {
    const horizontal=width>=depth;
    const long=Math.max(width,depth)-6, short=Math.min(width,depth)-6;
    const roads=[];
    function line(x,y,u,v,kind="town") {
      const w=kind==="dirt" ? 3.2 : 4.5;
      roads.push({asset:street,x:round((horizontal ? x+u : y+v)/2),y:round((horizontal ? y+v : x+u)/2),
        z:0,yaw:round(degrees(horizontal ? Math.atan2(v-y,u-x) : Math.atan2(u-x,v-y))),scale:1,
        length:round(Math.hypot(u-x,v-y)),width:w,roadShape:"straight",roadType:kind});
    }
    const a=long*.32,b=short*.32;
    if (layout==="estate") {
      line(-long/2,0,-a,0);
      for (const sign of [-1,1]) {
        line(-a,b*sign,a,b*sign);
        line(a*sign,-b,a*sign,b);
      }
      line(-a,0,a,0,"dirt");
    } else {
      line(-long/2,0,long/2,0);
      if (layout==="grid") {
        for (const sign of [-1,1]) {
          line(sign*a,-short/2,sign*a,short/2);
          line(-a,sign*b,a,sign*b);
        }
        if (long>160) line(0,-b,0,b);
      }
      if (layout==="organic") {
        for (const sign of [-1,1]) {
          line(0,0,sign*b,sign*b);
          line(sign*b,sign*b,-sign*a,sign*b);
        }
      }
    }
    return roads;
  }

  function evaluate(scene,assets,tile,all,properties,goal,events,rules) {
    const plots=[...properties.values()], n=plots.length;
    const roads=all.filter(o=>o.asset===street);
    const pads=roads.map(o=>rect(o.x,o.y,o.length+.2,o.width+.2,radians(o.yaw)));
    const roots=[...stockRoads(tile),...scene.objects.filter(o=>o.asset===street).flatMap(strips)];
    const linked=new Set();
    if (!roots.length && pads.length) linked.add(0);
    for (let size=-1;size!==linked.size;) {
      size=linked.size;
      pads.forEach((pad,i)=>{
        if (!linked.has(i) && (roots.some(r=>overlaps(r,pad)) || [...linked].some(j=>overlaps(pads[j],pad)))) linked.add(i);
      });
    }
    const connected=linked.size===pads.length;
    if (!connected) return {error:"A street or driveway is disconnected. Try another seed."};
    const {width,depth}=scene.plane;
    if (all.some(o=>!Number.isFinite(o.x+o.y+o.z) || Math.abs(o.x)>width/2 || Math.abs(o.y)>depth/2 ||
        (o.asset===street ? strips(o).flat() : footprint(o,assets)).some(([x,y])=>Math.abs(x)>width/2+.01 || Math.abs(y)>depth/2+.01)))
      return {error:"A placement falls outside the map."};
    const structures=plots.map(p=>footprint(p.obj,assets));
    if (structures.some((a,i)=>structures.slice(i+1).some(b=>overlaps(a,b))))
      return {error:"Overlapping buildings. Try another seed."};
    const detected=plots.filter(p=>p.detected).length;
    const distinct=new Set(plots.map(p=>p.obj.asset)).size;
    const props=all.filter(o=>assets.get(o.asset)?.category==="Props" && !/^Fence /.test(assets.get(o.asset).name));
    const propVariety=props.length ? new Set(props.map(o=>o.asset)).size/props.length : 1;
    const landmark=plots.find(p=>/tower|hangar|church|silo|warehouse|windmill/i.test(assets.get(p.obj.asset).name));
    const visible=Boolean(landmark) && (roots.length ? roots : pads).slice(0,80).some(poly=>{
      const [x,y]=poly[0], dx=landmark.obj.x-x,dy=landmark.obj.y-y;
      if (tile) {
        const start=poiStock.height(tile,x,y);
        const top=landmark.obj.z+assets.get(landmark.obj.asset).bounds[2][1]/100;
        if (start===null) return false;
        for (let i=1;i<16;i++) {
          const t=i/16;
          if (poiStock.height(tile,x+dx*t,y+dy*t)>(start+1.6)*(1-t)+top*t) return false;
        }
      }
      const ray=rect(x+dx/2,y+dy/2,Math.hypot(dx,dy),.3,Math.atan2(dy,dx));
      return !structures.some((b,i)=>plots[i]!==landmark && overlaps(ray,b));
    });
    const warnings=[];
    if (detected<n) warnings.push((n-detected)+" estimated entrances");
    if (distinct<n) warnings.push((n-distinct)+(n-distinct===1 ? " repeated building" : " repeated buildings"));
    if (rules.landmark && goal>=8 && !visible) warnings.push("No clear landmark view");
    const terrain=tile ? plots.reduce((sum,p,i)=>{
      const heights=structures[i].map(([x,y])=>poiStock.height(tile,x,y));
      return sum+Math.max(0,1-(Math.max(...heights)-Math.min(...heights)));
    },0)/n : 1;
    const score=Math.round(20+15+5*detected/n+15*plots.filter(p=>p.lot[1]-p.lot[0]>=p.frontage+2).length/n+
      15*Math.min(1,n/goal)+6*distinct/n+4*propVariety+10*(rules.stories ? Math.min(1,events.length*3/n) : 1)+
      5*terrain+5*Number(!rules.landmark || goal<8 || visible===true));
    return {score,warnings,parking:plots.filter(p=>p.parking).length,visible};
  }

  function generate(options) {
    const {scene,seed}=options;
    const {width,depth}=scene.plane;
    const tile=scene.sculpt ? poiSculpt.tile(scene) : poiStock.get(scene.stockTile);
    if (options.theme==="nature") return scatterNature(options,tile);
    const clutterOnly=options.theme==="clutter";
    const compact=options.density!=="standard";
    if (clutterOnly && !seed) return {error:"Enter a seed to scatter clutter."};
    const rules={density:compact ? .78 : .42,clutter:.7,variety:.85,loot:.75,interior:.85,
      layout:"auto",size:"auto",condition:"mixed",mixed:true,continue:true,preserve:true,
      fences:true,utilities:true,parking:true,stories:true,unique:true,validate:true,landmark:true,...options.rules};
    const bounds=sizes[rules.size] || [1,60];
    const goal=Math.min(options.singleSite ? 20 : tile ? Math.round(40+160*rules.density) : 60,Math.max(1,Math.floor(width*depth/145)),sizes[rules.size] ?
      Math.round(bounds[0]+(bounds[1]-bounds[0])*rules.density) :
      Math.max(1,Math.round(width*depth/370*(.32+rules.density))));
    const plan=random(seed+"/plan");
    const blocks=[], events=[], properties=new Map();
    const target=clutterOnly ? 0 : options.singleSite || goal<=5 ? 1 : Math.min(Math.ceil(goal/3),compact && tile ? 10 : 8,Math.max(Math.ceil(goal/8),Math.ceil(Math.sqrt(width*depth/3000))),
      Math.max(1,Math.floor(Math.max(width,depth)/30)));
    const spacing=tile ? (compact ? 52 : 62) : Math.max(23,Math.min(62,Math.max(width,depth)/target*.72));
    const objects=[], centers=[], approaches=[], detail={buildings:0,props:0,spawns:0,roads:0};
    let theme=clutterOnly ? "Clutter" : undefined, offHighway=0, extended=0, peakBuildings=0;
    if (target>1 && !tile && !scene.objects.length && Math.min(width,depth)>=96 && rules.layout!=="auto") {
      objects.push(...planRoads(width,depth,rules.layout));
      detail.roads=objects.length;
    }
    const extendRoads=options.singleSite || !rules.continue ? [] : scene.objects.filter(road=>road.asset===street &&
      (road.roadShape ?? "straight")==="straight" &&
      road.length>=24 && (tile || Math.abs(road.z)<.1));
    const choices=Object.keys(themes);
    const scenario=rules.size==="industrial" && options.theme==="random" ? "freight" : options.theme==="random" && seed ? choices[Math.floor(random(seed)()*choices.length)] : options.theme;
    const settings=Object.keys(conditions);
    // Prior property driveways are implicit, so protect the first few metres outside their entries.
    if (rules.preserve) for (const obj of scene.objects) {
      const a=options.assets.get(obj.asset);
      if (!a || !Object.hasOwn(buildingFront,a.name)) continue;
      const front=radians(buildingFront[a.name]), yaw=radians(obj.yaw);
      const [[x0,x1],[y0,y1]]=sizeOf(a,obj.scale,obj);
      const edge=(Math.abs(Math.cos(front))*(x1-x0)+Math.abs(Math.sin(front))*(y1-y0))/2;
      const [cx,cy]=turn((x0+x1)/2,(y0+y1)/2,yaw);
      const [dx,dy]=turn(edge+3,window.poiInteriors?.entrance?.(a,front)??0,yaw+front);
      approaches.push(rect(obj.x+cx+dx,obj.y+cy+dy,6,4,yaw+front));
    }
    for (let index=0;index<target && detail.buildings<goal;index++) {
      const condition=rules.condition==="mixed" ? settings[Math.floor(plan()*settings.length)] : rules.condition;
      let zone=index && rules.mixed ? district(plan,rules.size==="industrial") : scenario;
      if (zone==="vacant") {
        // Preserve an empty parcel beside the last road.
        const last=objects.findLast(o=>o.asset===street && o.length>26);
        if (last) {
          const yaw=radians(last.yaw);
          const [dx,dy]=turn(last.length*.35,11,yaw);
          const lot=rect(last.x+dx,last.y+dy,12,14,yaw);
          const inside=lot.every(([x,y])=>Math.abs(x)<width/2 && Math.abs(y)<depth/2);
          if (inside && ![...objects,...scene.objects].some(o=>o.asset!==street && overlaps(lot,footprint(o,options.assets)))) {
            approaches.push(lot);
            blocks.push({theme:"Vacant lot",condition:"abandoned"});
            continue;
          }
        }
        zone="hamlet";
      }
      const remaining=goal-detail.buildings;
      const quota=Math.min(20,remaining,Math.ceil(remaining/(target-index))+1);
      const roads=rules.layout==="auto" || tile ? objects.filter(o=>o.asset===street && o.length>=24 && o.roadType!=="dirt") : [];
      const attempt=theme=>generateCluster({...options,theme,rules,remaining:quota,condition,prior:objects,scene:{...scene,objects:[...scene.objects,...objects]},
        seed:index===0 ? seed : seed+"/"+(index+1),centers,spacing,expand:target>1,extendRoads:[...extendRoads,...roads],compact,reservedApproaches:approaches});
      let result=attempt(zone);
      if (result.error && zone!==scenario) result=attempt(scenario);
      if (result.error) {
        if (!detail.buildings) return result;
        break;
      }
      theme ??= result.theme;
      const actual=result.theme===themes[zone].label ? zone : scenario;
      blocks.push({theme:result.theme,condition});
      events.push(...result.events);
      for (const p of result.plots) properties.set(p.obj,{...p,condition,actual});
      centers.push(result.center);
      offHighway+=Number(result.offHighway);
      extended+=Number(result.extended);
      peakBuildings=Math.max(peakBuildings,result.detail.buildings);
      objects.push(...result.objects);
      approaches.push(...result.approaches);
      for (const key of Object.keys(detail)) detail[key]+=result.detail[key];
    }
    const clutter=clutterOnly || options.clutter ? scatterClutter(scene,options.assets,tile,objects,approaches,seed,clutterOnly ? 1 : rules.clutter) : [];
    if (clutterOnly && !clutter.length) return {error:"No clear space for clutter on this plane."};
    const furnishings=options.interiors !== false;
    const propsByName=new Map();
    let lootAsset;
    for (const asset of options.assets.values()) {
      if (furnishings && asset.category==="Props" && asset.bounds && !propsByName.has(asset.name))
        propsByName.set(asset.name,asset);
      if (options.spawns && asset.name==="Item spawner") lootAsset=asset;
    }
    const owners=new Map();
    const indoor=window.poiInteriors && (furnishings || lootAsset)
      ? objects.flatMap(obj=>{
        const asset=options.assets.get(obj.asset);
        const p=properties.get(obj);
        if (!p) return [];
        const [disorder,rate]=conditionSettings(p.condition,rules);
        const contents=poiInteriors.populate(obj,asset,propsByName,p.actual,{furnishings,
          lootAsset:plan()<rate*rules.loot ? lootAsset : null,density:rules.interior,disorder,next:plan});
        for (const item of contents) owners.set(item,obj);
        return contents;
      })
      : [];
    const lootId=lootAsset?.id;
    const budget=Math.ceil(detail.buildings*rules.loot*1.25);
    const interiorSpawns=indoor.filter(obj=>obj.asset===lootId).slice(0,budget);
    let available=budget-interiorSpawns.length;
    for (let i=objects.length-1;i>=0;i--) {
      if (objects[i].asset===lootId && available--<=0) { objects.splice(i,1); detail.spawns--; }
    }
    const interiorObjects=indoor.filter(obj=>obj.asset!==lootAsset?.id);
    detail.props+=interiorObjects.length+clutter.length;
    detail.spawns+=interiorSpawns.length;
    const all=[...objects,...interiorObjects,...interiorSpawns,...clutter];
    const review=clutterOnly ? {} : evaluate(scene,options.assets,tile,all,properties,goal,events,rules);
    if (review.error) return review;
    return {objects:all,owners,interiorObjects,interiorSpawns,clutter,blocks,events,goal,...review,
      detail,theme,seed,centers,target,offHighway,extended,peakBuildings};
  }

  function layoutBounds(objects,assets) {
    const points=objects.flatMap(obj=>obj.asset===street ? strips(obj).flat() : footprint(obj,assets));
    return points.reduce((box,[x,y])=>({minX:Math.min(box.minX,x),maxX:Math.max(box.maxX,x),
      minY:Math.min(box.minY,y),maxY:Math.max(box.maxY,y)}),
      {minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity});
  }
  window.poiGenerator={themes,random,overlaps,strips,fitBlockReason,footprint,layoutBounds,
    generate:options=>window.poiInfrastructure ? poiInfrastructure.generate(options,generate) : generate(options)};

})();
