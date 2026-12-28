/* Fit editable furnishings to the floor and clearance of existing building previews. */
(() => {
  const step = .25;
  const cache = new Map();
  const profiles = {
    home: ["Bed 01", "Kitchen Fridge 02", "Kitchen Counter Sink 01", "Chair Soft 01", "Coffee Table 01", "Bookshelf 02"],
    workshop: ["Workbench 01", "Tyre Rack 01", "Work Shelf 01", "Locker 01", "Item Barrel Oil"],
    storage: ["metal Shelf 01", "Pallet Stack 01", "Crate Cube 01", "Crate Cube 03"],
    shop: ["Shop Counter 02", "Shop Shelf Basic 04", "Market Drinks Fridge 02", "Shop Shelf 02"],
    diner: ["Shop Counter 02", "Cafe Table 01", "Cafe Chair 01", "Cafe Table Small 02", "Cafe Chair 01", "Kitchen Fridge 02"],
    church: ["Church Pew 01", "Church Pew 01", "Church Pew 01", "Church Pew 01", "Church Pew 01", "Church Pew 01"],
    quarters: ["Camp Bed 01", "Camp Bed 01", "Lockers 01", "Crate Cube 01"],
    medical: ["Bed Hospital 01", "Medical Shelf 01", "Bed Gurney 01", "Medical Container 01"],
    office: ["Work Table 01", "Chair Soft 01", "Locker 01", "Radio Control Box 01"],
    greenhouse: ["Work Table 01", "Crate 01", "Item Barrel Water"]
  };

  function profile(name, theme) {
    if (/tower|silo|burnt/i.test(name)) return null;
    if (/tent/i.test(name)) return theme === "medical" ? "medical" : theme === "relief" ? "storage" : "quarters";
    if (/greenhouse/i.test(name)) return "greenhouse";
    if (/train station/i.test(name)) return "office";
    if (/garage|auto repair/i.test(name) || (theme === "maintenance" && /industrial small/i.test(name))) return "workshop";
    if (/shop|gas station/i.test(name)) return "shop";
    if (/diner/i.test(name)) return "diner";
    if (/church/i.test(name)) return "church";
    if (/house|motel/i.test(name)) return "home";
    if (/small building|trailer/i.test(name) && /military|relay|relief|waterworks|parcel|coach|solar/.test(theme)) return "office";
    if (/trailer/i.test(name)) return "home";
    return "storage";
  }

  function clip(poly, z, sign) {
    return poly.flatMap((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const inside = (p[2] - z) * sign >= 0;
      if (inside === ((q[2] - z) * sign >= 0)) return inside ? [p] : [];
      const t = (z - p[2]) / (q[2] - p[2]);
      const edge = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, z];
      return inside ? [p, edge] : [edge];
    });
  }

  function meshGrid(asset, elevation) {
    const key=elevation===undefined ? asset.id : asset.id+"@"+elevation;
    if (cache.has(key)) return cache.get(key);
    const data = window.poiMeshes;
    const mesh = data?.meshes[data.aliases[asset.id] ?? asset.id];
    if (!mesh) return null;
    const [origin, units, coords, faces] = mesh;
    const bytes = encoded => new DataView(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)).buffer);
    const points = bytes(coords), indices = bytes(faces);
    const vertices = Array.from({length: points.byteLength / 6}, (_, i) =>
      origin.map((base, axis) => base + units[axis] * points.getUint16(i * 6 + axis * 2, true)));
    const triangles = Array.from({length: indices.byteLength / 8}, (_, i) =>
      [0, 2, 4].map(offset => vertices[indices.getUint16(i * 8 + offset, true)]));
    const limits = axis => [Math.min(...vertices.map(p => p[axis])), Math.max(...vertices.map(p => p[axis]))];
    const [xmin, xmax] = limits(0), [ymin, ymax] = limits(1);
    const x0 = xmin - .75, y0 = ymin - .75;
    const width = Math.ceil((xmax - x0 + .75) / step), depth = Math.ceil((ymax - y0 + .75) / step);
    const count = width * depth;
    const point = i => [x0 + (i % width + .5) * step, y0 + (Math.floor(i / width) + .5) * step];
    const columns = Array.from({length: count}, () => []);
    const surfaces = Array.from({length: count}, () => []);
    function raster(poly, margin, visit) {
      if (!poly.length) return;
      const minX = Math.max(0, Math.floor((Math.min(...poly.map(p => p[0])) - x0 - margin) / step));
      const maxX = Math.min(width - 1, Math.floor((Math.max(...poly.map(p => p[0])) - x0 + margin) / step));
      const minY = Math.max(0, Math.floor((Math.min(...poly.map(p => p[1])) - y0 - margin) / step));
      const maxY = Math.min(depth - 1, Math.floor((Math.max(...poly.map(p => p[1])) - y0 + margin) / step));
      for (let row = minY; row <= maxY; row++) {
        for (let col = minX; col <= maxX; col++) {
          const i = row * width + col;
          visit(i, ...point(i));
        }
      }
    }
    for (const triangle of triangles) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = triangle;
      const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (Math.abs(det) < 1e-7) continue;
      const horizontal = Math.max(az, bz, cz) - Math.min(az, bz, cz) < .12;
      raster(triangle, 0, (i, x, y) => {
        const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det;
        const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) return;
        const z = az + u * (bz - az) + v * (cz - az);
        columns[i].push(z);
        if (horizontal) surfaces[i].push(z);
      });
    }
    const openBase = elevation===undefined && /tent|^garage 01$|^shed 01$/i.test(asset.name);
    const floorCounts = new Map();
    for (const [i, hits] of surfaces.entries()) {
      const top = hits.filter(z => z >= -.16 && z <= 1.35).reduce((highest, z) => Math.max(highest, z), -Infinity);
      if (!Number.isFinite(top) || !columns[i].some(z => z > top + 1.7)) continue;
      const level = Math.round(top / .1) / 10;
      floorCounts.set(level, (floorCounts.get(level) ?? 0) + 1);
    }
    // Use the dominant walkable surface, ignoring the underside of floor slabs.
    const level = elevation ?? (openBase ? 0 : [...floorCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0);
    // Count flat surfaces with headroom. Ignore slab undersides and uncovered roofs.
    const upper=new Map();
    if (elevation===undefined) surfaces.forEach((hits,i)=>{
      const bands=new Set();
      for(const z of hits) {
        if(z<level+1.8 || !columns[i].some(h=>h>z+1.8) ||
           columns[i].some(h=>h>z+.04 && h<z+1.7))continue;
        bands.add(Math.round(z*10)/10);
      }
      for(const h of bands)upper.set(h,(upper.get(h)||0)+1);
    });
    const levels=[level];
    for(const [h,count] of [...upper].sort((a,b)=>b[1]-a[1]))
      if(count>=64 && levels.every(z=>Math.abs(z-h)>=1.8))levels.push(h);
    levels.sort((a,b)=>a-b);
    const floor = surfaces.map(hits => hits.filter(z => Math.abs(z - level) < .12)
      .reduce((highest, z) => Math.max(highest, z), openBase ? 0 : -Infinity));
    const roof = columns.map(hits => hits.filter(z => z > level + 1.7)
      .reduce((lowest, z) => Math.min(lowest, z), Infinity));
    const blocked = new Uint8Array(count);
    const margin = .18;
    for (const triangle of triangles) {
      const polygon = clip(clip(triangle, level + .13, 1), level + 1.8, -1);
      raster(polygon, margin, (i, x, y) => {
        let positive = false, negative = false, area = 0;
        for (let j = 0; j < polygon.length; j++) {
          const [a, b] = polygon[j], [c, d] = polygon[(j + 1) % polygon.length];
          const dx = c - a, dy = d - b, length = dx * dx + dy * dy;
          const t = length ? Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / length)) : 0;
          if ((x - a - t * dx) ** 2 + (y - b - t * dy) ** 2 <= margin ** 2) {
            blocked[i] = 1;
            return;
          }
          const cross = dx * (y - b) - dy * (x - a);
          positive ||= cross > 1e-7;
          negative ||= cross < -1e-7;
          area += a * d - b * c;
        }
        if (Math.abs(area) > 1e-7 && !(positive && negative)) blocked[i] = 1;
      });
    }

    const indoor = floor.map((z, i) => Number.isFinite(z) && roof[i] < Infinity && !blocked[i]);
    // Flood from outside the shell and measure distance into the covered rooms.
    // A sealed visual shell never contributes reachable floor space.
    const distance = new Int16Array(count).fill(-1);
    const queue = [];
    for (let i = 0; i < count; i++) {
      const col = i % width, row = Math.floor(i / width);
      if (col !== 0 && col !== width - 1 && row !== 0 && row !== depth - 1) continue;
      if (!blocked[i]) {
        distance[i] = 0;
        queue.push(i);
      }
    }
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head], col = i % width;
      for (const n of [col ? i - 1 : -1, col < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (n < 0 || n >= count || blocked[n] || distance[n] !== -1) continue;
        distance[n] = distance[i] + 1;
        queue.push(n);
      }
    }
    // Mark the first metre on either side of transitions into covered floor.
    const entrances = floor.map((_, i) => {
      if (!indoor[i] || distance[i] < 0) return false;
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const n = i + dy * width + dx;
          if (dx * dx + dy * dy <= 9 && distance[n] >= 0 && distance[n] < distance[i] && !indoor[n])
            return true;
        }
      }
      return false;
    });
    const entries = indoor.flatMap((inside, i) => inside && entrances[i] ? [i] : []);
    function reachable(occupied = []) {
      const seen = new Uint8Array(count);
      const queue = entries.filter(i => !occupied.some(box => covers(box, ...point(i))));
      for (const i of queue) seen[i] = 1;
      for (let head = 0; head < queue.length; head++) {
        const i = queue[head], col = i % width;
        for (const n of [col ? i - 1 : -1, col < width - 1 ? i + 1 : -1, i - width, i + width]) {
          if (!indoor[n] || seen[n] || occupied.some(box => covers(box, ...point(n)))) continue;
          seen[n] = 1;
          queue.push(n);
        }
      }
      return seen;
    }
    const accessible = reachable();
    const cells = indoor.flatMap((inside, i) => inside && accessible[i] && !entrances[i] ? [i] : []);
    const grid = {width, depth, point, cells, floor, roof, indoor, entrances, distance, accessible, reachable,step,level,levels,blocked};
    cache.set(key, grid);
    return grid;
  }

  const covers = (box, x, y) => Math.abs(x - box.x) < box.rx + .30 && Math.abs(y - box.y) < box.ry + .30;

  // Project reachable thresholds onto the street-facing edge of the mesh.
  function entrance(asset, front) {
    const grid=meshGrid(asset);
    if (!grid) return null;
    const c=Math.cos(front), s=Math.sin(front);
    const [[x0,x1],[y0,y1]]=asset.bounds;
    const edge=(Math.abs(c)*(x1-x0)+Math.abs(s)*(y1-y0))/200;
    const runs=[];
    grid.entrances.forEach((entry,i)=>{
      if (!entry) return;
      const [x,y]=grid.point(i);
      const dx=x-(x1+x0)/200, dy=y-(y1+y0)/200;
      if (dx*c+dy*s>edge-2) runs.push(-dx*s+dy*c);
    });
    const groups=[];
    for (const v of runs.sort((a,b)=>a-b)) {
      const last=groups.at(-1);
      if (last && v-last[1]<.38) last[1]=v;
      else groups.push([v,v]);
    }
    const widest=groups.sort(([a,b],[x,y])=>(y-x)-(b-a))[0];
    return widest ? (widest[0]+widest[1])/2 : null;
  }

  function populate(building, asset, props, theme, {furnishings, lootAsset, density=1, disorder=0, next=()=>1}) {
    const type = profile(asset.name, theme);
    if (!type) return [];
    const grid = meshGrid(asset);
    if (!grid?.cells.length) return [];
    const {width, depth, point, cells, floor, roof, indoor, entrances, distance, accessible, reachable} = grid;
    const placed = [], footprints = [];
    const angle = building.yaw * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    const round = n => Math.round(n * 1000) / 1000;
    const placement = (asset, x, y, z, yaw) => ({
      asset: asset.id, x: round(building.x + c * x - s * y), y: round(building.y + s * x + c * y),
      z: round(building.z + z), yaw: (building.yaw + yaw) % 360, scale: 1
    });
    const keepsAccess = candidate => {
      const reserved = [...footprints, candidate];
      if (entrances.some((entrance, i) => entrance && covers(candidate, ...point(i)))) return false;
      const connected = reachable(reserved);
      return cells.every(i => connected[i] || reserved.some(box => covers(box, ...point(i))));
    };
    // Group related fixtures in the same part of a floor, away from other functions.
    const zone=name=>/kitchen|fridge|sink/i.test(name) ? "kitchen" :
      /bed|locker/i.test(name) ? "sleep" : /bench|tyre|work/i.test(name) ? "work" :
      /shelf|crate|pallet/i.test(name) ? "storage" : "living";
    const items=profiles[type];
    for (const name of furnishings ? items.slice(0,Math.round(items.length*density)) : []) {
      if (next()<disorder*.28) continue;
      const related=footprints.find(p=>zone(p.name)===zone(name));
      const prop = props.get(name);
      if (!prop) continue;
      const [[x0, x1], [y0, y1], [z0, z1]] = prop.bounds.map(axis => axis.map(n => n / 100));
      const table = type === "diner" && name === "Cafe Chair 01"
        ? footprints.findLast(item => /Cafe Table/.test(item.name))
        : null;
      const candidates = [];
      for (const rotated of [false, true]) {
        const rx = (rotated ? y1 - y0 : x1 - x0) / 2 + .10;
        const ry = (rotated ? x1 - x0 : y1 - y0) / 2 + .10;
        const cols = Math.ceil(rx / step), rows = Math.ceil(ry / step);
        for (const i of cells) {
          const [x, y] = point(i);
          if (footprints.some(p => {
            const clearance = p === table ? .25 : .7;
            return Math.abs(x - p.x) < rx + p.rx + clearance &&
              Math.abs(y - p.y) < ry + p.ry + clearance;
          })) continue;
          let floorMin = floor[i], floorMax = floor[i], fits = true;
          const row = Math.floor(i / width), col = i % width;
          if (col < cols || col + cols >= width || row < rows || row + rows >= depth) continue;
          for (let dy = -rows; dy <= rows && fits; dy++) {
            for (let dx = -cols; dx <= cols; dx++) {
              const n = i + dx + dy * width;
              if (!accessible[n] || entrances[n] || roof[n] < floor[i] + z1 - z0 + .12) {
                fits = false;
                break;
              }
              floorMin = Math.min(floorMin, floor[n]);
              floorMax = Math.max(floorMax, floor[n]);
            }
          }
          if (!fits || floorMax - floorMin > .10) continue;
          // Favor edges of playable space and leave a clear aisle through the room.
          let edges = 0;
          for (const n of [i - cols - 1, i + cols + 1, i - (rows + 1) * width, i + (rows + 1) * width])
            if (!indoor[n]) edges++;
          const grouping=related ? -Math.hypot(x-related.x,y-related.y) :
            Math.min(5,...footprints.map(p=>Math.hypot(x-p.x,y-p.y)));
          const score = table ? -Math.hypot(x - table.x, y - table.y) : edges * 12 + distance[i] * .05 + grouping + disorder*next()*5;
          candidates.push({x, y, rx, ry, rotated, floorMax, score});
        }
      }
      const best = candidates.sort((a, b) => b.score - a.score).find(keepsAccess);
      if (!best) continue;
      footprints.push({...best, name});
      const centerX = (x0 + x1) / 2, centerY = (y0 + y1) / 2;
      const x = best.x - (best.rotated ? -centerY : centerX);
      const y = best.y - (best.rotated ? centerX : centerY);
      placed.push(placement(prop, x, y, best.floorMax - z0, best.rotated ? 90 : 0));
    }
    if (lootAsset) {
      const connected = reachable(footprints);
      const storage = footprints.filter(p => /bench|shelf|rack|locker|crate|pallet|counter|work table|container/i.test(p.name));
      const candidates = [];
      for (const i of cells) {
        if (!connected[i]) continue;
        const [x, y] = point(i);
        const row = Math.floor(i / width), col = i % width;
        if (col < 1 || col >= width - 1 || row < 1 || row >= depth - 1) continue;
        const nearby = [i - 1, i + 1, i - width, i + width,
          i - width - 1, i - width + 1, i + width - 1, i + width + 1];
        if (nearby.some(n => !accessible[n] || entrances[n] || Math.abs(floor[n] - floor[i]) > .1)) continue;
        const nearStorage = storage.some(p => Math.hypot(
          Math.max(0, Math.abs(x - p.x) - p.rx), Math.max(0, Math.abs(y - p.y) - p.ry)) < .85);
        const nearWall = [i - 2, i + 2, i - 2 * width, i + 2 * width].some(n => !indoor[n]);
        if (!nearStorage && !nearWall) continue;
        // Reserve a small parcel-sized footprint and favor storage over empty wall edges.
        candidates.push({x, y, rx: .25, ry: .25, floorZ: floor[i],
          score: Number(nearStorage) * 12 + Number(nearWall) * 3 + distance[i] * .05});
      }
      const best = candidates.sort((a,b) => b.score - a.score).find(keepsAccess);
      if (best) placed.push(placement(lootAsset, best.x, best.y, best.floorZ, 0));
    }
    return placed;
  }
  function floorAt(asset,x,y,elevation) {
    const grid=meshGrid(asset,elevation);
    if (!grid) return;
    const [x0,y0]=grid.point(0);
    const col=Math.round((x-x0)/step), row=Math.round((y-y0)/step);
    const i=row*grid.width+col;
    if (col>=0 && col<grid.width && row>=0 && row<grid.depth && grid.accessible[i]) return grid.floor[i];
  }
  // Sample vertical columns in world metres. A floor needs an open interval
  // above it, ending at the first ceiling, rather than simply a flat face.
  function sliceBuildings(objects,assets){
    const groups=[], slabs=[];
    for(const o of objects){
      const a=assets.get(o.asset);
      if(o.hidden || !a?.bounds || a.category!=="Buildings")continue;
      const [[x0,x1],[y0,y1],[z0,z1]]=poiProject.placementBounds(a.bounds,o).map(pair=>pair.map(v=>v/100));
      if((x1-x0)*(y1-y0)<2)continue;
      if(/\b(sign|crane|stairs|ladder|door|plinth)\b/i.test(a.name))continue;
      const slab=/floor|ceiling|shop concrete/i.test(a.name)&&!/trim/i.test(a.name);
      if(slab && z1-z0>1.6)continue; // Slabs rotated on edge are walls.
      if(slab){
        const angle=(o.yaw||0)*Math.PI/180, c=Math.cos(angle),s=Math.sin(angle);
        const x=o.x+((x0+x1)*c-(y0+y1)*s)/2,y=o.y+((x0+x1)*s+(y0+y1)*c)/2;
        const rx=(Math.abs(c)*(x1-x0)+Math.abs(s)*(y1-y0))/2;
        const ry=(Math.abs(s)*(x1-x0)+Math.abs(c)*(y1-y0))/2;
        slabs.push({o,x,y,rx,ry});
      }else if(z1-z0>=1.7*Math.abs(poiProject.scaleOf(o)[2])) groups.push({name:a.name,parts:[o]});
    }
    // Connected modular slabs form one structure, even across separate Z levels.
    while(slabs.length){
      const cluster=[slabs.pop()];
      for(const a of cluster)for(let i=slabs.length-1;i>=0;i--){
        const b=slabs[i];
        if(Math.abs(a.x-b.x)<=a.rx+b.rx+.1 && Math.abs(a.y-b.y)<=a.ry+b.ry+.1)
          cluster.push(...slabs.splice(i,1));
      }
      groups.push({name:"Modular floors",parts:cluster.map(a=>a.o),modular:true});
    }
    return groups;
  }

  function sliceLevels({parts,modular}){
    const clearance=modular?1.7:1.7*Math.abs(poiProject.scaleOf(parts[0])[2]);
    const columns=new Map();
    let remaining=4000000;
    for(const o of parts){
      const mesh=poiProject.previewGeometry(o.asset);
      if(!mesh)continue;
      const scale=poiProject.scaleOf(o), tilt=poiProject.tiltMatrix(o.pitch,o.roll);
      const a=(o.yaw||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
      const pts=mesh.points.map(p=>{
        const [x,y,z]=poiProject.transform(tilt,p.map((v,i)=>v*scale[i]));
        return [o.x+c*x-s*y,o.y+s*x+c*y,o.z+z];
      });
      for(const [i,j,k] of mesh.triangles){
        const [x,y,z]=pts[i],[bx,by,bz]=pts[j],[cx,cy,cz]=pts[k];
        const det=(bx-x)*(cy-y)-(cx-x)*(by-y);
        if(Math.abs(det)<1e-7)continue;
        const flat=Math.max(z,bz,cz)-Math.min(z,bz,cz)<.035;
        const x0=Math.ceil(Math.min(x,bx,cx)/step),x1=Math.floor(Math.max(x,bx,cx)/step);
        const y0=Math.ceil(Math.min(y,by,cy)/step),y1=Math.floor(Math.max(y,by,cy)/step);
        remaining-=(x1-x0+1)*(y1-y0+1);
        if(remaining<0)return [];
        for(let r=y0;r<=y1;r++)for(let col=x0;col<=x1;col++){
          const dx=col*step-x,dy=r*step-y;
          const u=(dx*(cy-y)-dy*(cx-x))/det,v=((bx-x)*dy-(by-y)*dx)/det;
          if(u<0||v<0||u+v>1)continue;
          const key=col+","+r;
          if(columns.size>250000)return [];
          if(!columns.has(key))columns.set(key,[]);
          columns.get(key).push({z:z+u*(bz-z)+v*(cz-z),flat});
        }
      }
    }
    const bands=new Map();
    for(const hits of columns.values()){
      hits.sort((a,b)=>a.z-b.z);
      for(let i=0;i<hits.length-1;i++){
        const {z,flat}=hits[i],top=hits[i+1].z;
        if(!flat||top-z<clearance)continue;
        const key=Math.round(z*20);
        if(!bands.has(key))bands.set(key,[]);
        bands.get(key).push({z,top});
      }
    }
    const levels=[];
    const round=v=>Math.round(v*1000)/1000;
    for(const samples of [...bands.values()].sort((a,b)=>b.length-a.length)){
      if(samples.length<40)break;
      const z=round(samples.sort((a,b)=>a.z-b.z)[Math.floor(samples.length/2)].z);
      if(levels.some(l=>Math.abs(l.z-z)<clearance))continue;
      const top=round(samples.sort((a,b)=>a.top-b.top)[Math.floor(samples.length*.15)].top);
      levels.push({z,top});
    }
    levels.sort((a,b)=>a.z-b.z);
    return levels.map(({z,top},i)=>({z,height:round(Math.min(top,levels[i+1]?.z??Infinity)-z)}));
  }
  window.poiInteriors = {sliceBuildings,sliceLevels,populate, entrance, floorAt, meshGrid, profiles, canEnter:asset=>Boolean(meshGrid(asset)?.cells.length)};
})();
