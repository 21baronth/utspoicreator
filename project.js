/* The project format stores Unreal asset references and metre-based transforms. */
(() => {
  const schema = "uts-poi";
  const version = 1;
  const street = "uts-poi:street";
  const roadTypes = Object.freeze({
    street: Object.freeze({name: "Street", width: 7}),
    town: Object.freeze({name: "Town street", width: 4.5}),
    dirt: Object.freeze({name: "Dirt road", width: 4})
  });
  const roadShapes = Object.freeze({
    straight: "Straight", left: "Left turn", right: "Right turn", tee: "T-junction", cross: "Four-way junction"
  });
  function tiltMatrix(pitch=0,roll=0) {
    const p=(pitch%360)*Math.PI/180, r=(roll%360)*Math.PI/180;
    const cp=Math.cos(p), sp=Math.sin(p), cr=Math.cos(r), sr=Math.sin(r);
    return [cp,0,sp,sp*sr,cr,-cp*sr,-sp*cr,sr,cp*cr];
  }
  function transform(matrix,[x,y,z]) {
    return [matrix[0]*x+matrix[3]*y+matrix[6]*z,
      matrix[1]*x+matrix[4]*y+matrix[7]*z,matrix[2]*x+matrix[5]*y+matrix[8]*z];
  }
  function tiltedBounds(bounds,{pitch=0,roll=0}) {
    if (!pitch && !roll) return bounds;
    const matrix=tiltMatrix(pitch,roll);
    const output=[[Infinity,-Infinity],[Infinity,-Infinity],[Infinity,-Infinity]];
    for (const x of bounds[0]) for (const y of bounds[1]) for (const z of bounds[2]) {
      transform(matrix,[x,y,z]).forEach((value,i)=>{
        output[i][0]=Math.min(value,output[i][0]);
        output[i][1]=Math.max(value,output[i][1]);
      });
    }
    return output;
  }
  const scaleOf = obj => [obj.scaleX, obj.scaleY, obj.scaleZ].map(axis => (axis ?? 1) * (obj.scale ?? 1));
  function placementBounds(bounds, obj) {
    const scales = scaleOf(obj);
    return tiltedBounds(bounds.map((axis,i) => axis.map(value => value * scales[i]).sort((a,b)=>a-b)), obj);
  }
  const isStockPoi = id => typeof id === "string" && /\/PLACE_\d+$/.test(id);
  const geometryCache = new Map();
  function previewGeometry(id) {
    const data = globalThis.poiMeshes;
    const reference = data?.aliases[id] || id;
    if (geometryCache.has(reference)) return geometryCache.get(reference);
    const mesh = data?.meshes[reference];
    if (!mesh) return null;
    const [origin, units, coords, faces, uv, materials] = mesh;
    const bytes = encoded => new DataView(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)).buffer);
    const positions = bytes(coords), indices = bytes(faces);
    const points = Array.from({length: positions.byteLength / 6}, (_, i) =>
      origin.map((n, axis) => n + units[axis] * positions.getUint16(i * 6 + axis * 2, true)));
    const triangles = Array.from({length: indices.byteLength / 8}, (_, i) =>
      [0, 2, 4, 6].map(offset => indices.getUint16(i * 8 + offset, true)));
    const geometry = {points, triangles, uv: uv ? bytes(uv) : null, materials};
    geometryCache.set(reference, geometry);
    return geometry;
  }

  function clipToEdge(polygon, axis, edge, sign) {
    return polygon.flatMap((point, i) => {
      const next = polygon[(i + 1) % polygon.length];
      const inside = (point[axis] - edge) * sign >= 0;
      if (inside === ((next[axis] - edge) * sign >= 0)) return inside ? [point] : [];
      const weight = (edge - point[axis]) / (next[axis] - point[axis]);
      const intersection = point.map((n, j) => n + (next[j] - n) * weight);
      return inside ? [point, intersection] : [intersection];
    });
  }

  function restOn(obj, objects, assets) {
    const bounds = assets.get(obj.asset)?.bounds;
    if (!bounds || obj.asset === street) return null;
    const projected = placementBounds(bounds, obj).map(axis => axis.map(n => n / 100));
    const selectedMesh = previewGeometry(obj.asset);
    const tilt = tiltMatrix(obj.pitch,obj.roll), scale = scaleOf(obj);
    const bottom = selectedMesh
      ? Math.min(...selectedMesh.points.map(point => transform(tilt, point.map((n,i)=>n*scale[i]))[2]))
      : projected[2][0];
    const angle = obj.yaw * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    const [[left, right], [near, far]] = projected;
    const edges = [[0,left,1],[0,right,-1],[1,near,1],[1,far,-1]];
    let support = null;
    let highest = -Infinity;
    for (const other of objects) {
      if (other.id === obj.id || other.asset === street) continue;
      const otherBounds = assets.get(other.asset)?.bounds;
      if (!otherBounds) continue;
      const [dx, dy] = [other.x - obj.x, other.y - obj.y];
      const xOffset = c * dx + s * dy, yOffset = -s * dx + c * dy;
      const otherScale=scaleOf(other);
      const radius = Math.hypot(...otherBounds.map((axis,i) => Math.max(...axis.map(Math.abs))*otherScale[i])) / 100;
      if (xOffset + radius <= left || xOffset - radius >= right ||
          yOffset + radius <= near || yOffset - radius >= far) continue;
      const relativeYaw = (other.yaw - obj.yaw) * Math.PI / 180;
      const u = Math.cos(relativeYaw), v = Math.sin(relativeYaw);
      const matrix = tiltMatrix(other.pitch,other.roll);
      const mesh = previewGeometry(other.asset);
      const points = mesh?.points ?? otherBounds[2].flatMap(z =>
        otherBounds[1].flatMap(y => otherBounds[0].map(x => [x/100,y/100,z/100])));
      const world = points.map(point => {
        const [x, y, z] = transform(matrix, point.map((n,i)=>n*otherScale[i]));
        return [xOffset + x * u - y * v, yOffset + x * v + y * u, other.z + z];
      });
      // Same-height placements can be stacked. Ignore objects already above the selected one.
      if (Math.min(...world.map(point => point[2])) > Math.max(obj.z, obj.z + bottom) + .002) continue;
      const faces = mesh?.triangles ?? [[0,1,2],[1,2,3],[4,5,6],[5,6,7],
        [0,1,4],[1,4,5],[2,3,6],[3,6,7],[0,2,4],[2,4,6],[1,3,5],[3,5,7]];
      for (const [a,b,c] of faces) {
        let polygon = [world[a],world[b],world[c]];
        for (const [axis, edge, sign] of edges) {
          polygon = clipToEdge(polygon,axis,edge,sign);
          if (polygon.length < 3) break;
        }
        if (polygon.length < 3) continue;
        const area = polygon.reduce((sum,[x,y],i) => {
          const [u,v] = polygon[(i+1)%polygon.length];
          return sum + x*v - y*u;
        },0);
        if (Math.abs(area) < 1e-8) continue;
        const surface = Math.max(...polygon.map(point => point[2]));
        if (surface > highest) {
          highest = surface;
          support = other;
        }
      }
    }
    return support && {support,z: Math.round((highest - bottom) * 1000) / 1000};
  }

  function create(name, width, depth) {
    return {schema, version, name, plane: {width, depth}, objects: []};
  }
  function parse(raw) {
    const project = JSON.parse(raw);
    if (!project || project.schema !== schema || project.version !== version)
      throw new Error("Choose a version 1 project for Baron's POI Creator - Under the Sand Edition.");
    const {name, plane, objects} = project;
    if (typeof name !== "string" || !name.trim() || name.length > 100 ||
        !plane || ![plane.width, plane.depth].every(n => Number.isFinite(n) && n >= .1 && n <= 100000) ||
        !Array.isArray(objects) ||
        (project.stockTile !== undefined && (typeof project.stockTile !== "string" || !project.stockTile.startsWith("/Game/_MAPS/"))))
      throw new Error("The project has an invalid name, plane or scene.");
    if (project.sculpt !== undefined && (plane.width!==45 || plane.depth!==60 || project.stockTile ||
        project.holes?.length || !Array.isArray(project.sculpt) || project.sculpt.length!==46*61 ||
        project.sculpt.some((z,i)=>!Number.isInteger(z) || Math.abs(z)>2000 ||
          (z && (i%46===0 || i%46===45 || i<46 || i>=2760)))))
      throw new Error("Invalid sculpted POI. Use a 45 × 60 m desert plane with a level border.");
    if (project.holes !== undefined && (!Array.isArray(project.holes) ||
        ![plane.width,plane.depth].every(n=>Number.isInteger(n) && n<=1024) ||
        (project.stockTile && !isStockPoi(project.stockTile)) ||
        project.holes.some((n,i,a)=>!Number.isInteger(n) || n<0 || n>=plane.width*plane.depth || (i && a[i-1]>=n))))
      throw new Error("The terrain opening grid is invalid.");
    if(project.access!==undefined){
      const a=project.access;
      const inPlane=p=>p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
        Math.abs(p.x)<=plane.width/2+.00001 && Math.abs(p.y)<=plane.depth/2+.00001;
      const profiles=["pickup","wrangel","cobra","farmer","varan","sparrow","hamster","bear"];
      if(!a || !profiles.includes(a.profile) || typeof a.trailer!=="boolean" ||
         !Array.isArray(a.route) || a.route.length>100 || !a.route.every(inPlane) ||
         (a.entry!==null && !inPlane(a.entry)) || (a.goal!=null && !inPlane(a.goal)) ||
         !Array.isArray(a.parking) || a.parking.length>60 ||
         a.parking.some(r=>!inPlane(r) || !Number.isFinite(r.yaw) || Math.abs(r.yaw)>360 ||
          ![0,45,60,90].includes(r.angle) || !Number.isInteger(r.count) || r.count<1 || r.count>12 ||
          !Number.isFinite(r.width) || r.width<2 || r.width>5 ||
          !Number.isFinite(r.depth) || r.depth<4 || r.depth>12))
        throw new Error("Invalid drive path, walking start or parking row in this project.");
      if(a.walkStops!==undefined&&(!Array.isArray(a.walkStops)||a.walkStops.length>12||
        !a.walkStops.every(p=>inPlane(p)&&(p.label===undefined||typeof p.label==="string"&&p.label.length<=60&&!/[\x00-\x1f]/.test(p.label)))))
        throw new Error("Invalid walking stops. Keep up to 12 points inside the site.");
      if(a.reserveSpawns!==undefined&&typeof a.reserveSpawns!=="boolean")
        throw new Error("Invalid pedestrian clearance setting.");
      if(a.parkedProfile!==undefined&&!profiles.includes(a.parkedProfile))
        throw new Error("Invalid parked vehicle profile.");
      if(a.starts!==undefined && (!Array.isArray(a.starts)||a.starts.length>24||
          a.starts.some(s=>!inPlane(s)||!Number.isFinite(s.yaw)||Math.abs(s.yaw)>360||
            typeof s.name!=="string"||!s.name.trim()||s.name.length>40||/[\u0000-\u001f]/.test(s.name)||
            !["drive","walk"].includes(s.kind)||s.kind==="drive"&&(!profiles.includes(s.profile)||typeof s.trailer!=="boolean"))))
        throw new Error("Invalid test start. Check the location, heading, name and vehicle.");
      for(const {test} of a.starts??[]){
        if(test===undefined)continue;
        if(!test||typeof test!=="object"||Array.isArray(test)||
           test.note!==undefined&&(typeof test.note!=="string"||test.note.length>240||/[\x00-\x09\x0b-\x1f]/.test(test.note))||
           test.outcome!==undefined&&(!["passed","issue"].includes(test.outcome)||
             typeof test.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(test.date)||
             typeof test.key!=="string"||!test.key.length||test.key.length>160))
          throw new Error("Invalid test result. Check the outcome, date and note for this start.");
      }
    }
    const ids = new Set();
    const xLimit = isStockPoi(project.stockTile) ? Math.max(1000,plane.width/2) : plane.width/2;
    const yLimit = isStockPoi(project.stockTile) ? Math.max(1000,plane.depth/2) : plane.depth/2;
    for (const obj of objects) {
      if (!obj || typeof obj.id !== "string" || !obj.id || ids.has(obj.id) ||
          typeof obj.asset !== "string" || !obj.asset ||
          ![obj.x, obj.y, obj.z, obj.yaw, obj.scale].every(Number.isFinite) ||
          [obj.pitch,obj.roll].some(v=>v!==undefined && !Number.isFinite(v)) ||
          [obj.scaleX,obj.scaleY,obj.scaleZ].some(v=>v!==undefined && (!Number.isFinite(v) || v===0 || Math.abs(v)>100)) ||
          obj.scale <= 0 || obj.scale > 100 ||
          Math.abs(obj.x) > xLimit || Math.abs(obj.y) > yLimit)
        throw new Error("The project contains an invalid placement.");
      if (obj.asset === street && (![obj.length, obj.width].every(n => Number.isFinite(n) && n >= .1 && n <= 150000) ||
          (obj.grade !== undefined && (!Number.isFinite(obj.grade) || Math.abs(obj.grade)>30 ||
            (obj.grade!==0 && (obj.drape || (obj.roadShape??"straight")!=="straight")))) ||
          obj.scale !== 1 || [obj.scaleX,obj.scaleY,obj.scaleZ].some(v=>v!==undefined && v!==1) || obj.pitch || obj.roll || (obj.drape !== undefined && typeof obj.drape !== "boolean") || (obj.roadType !== undefined && !Object.hasOwn(roadTypes, obj.roadType)) ||
          (obj.roadShape !== undefined && !Object.hasOwn(roadShapes, obj.roadShape))))
        throw new Error("The project contains an invalid street.");
      if ((obj.lootRef !== undefined && (!Number.isSafeInteger(obj.lootRef) || obj.lootRef <= 0)) ||
          (obj.alwaysSpawn !== undefined && typeof obj.alwaysSpawn !== "boolean"))
        throw new Error("An item spawner has invalid loot settings.");
      if(obj.kitLink!==undefined){
        const link=obj.kitLink;
        if(!link||typeof link.family!=="string"||!link.family||link.family.length>128||
          typeof obj.group!=="string"||!obj.group||!Number.isInteger(link.count)||link.count<1||link.count>2000||
          !Number.isInteger(link.slot)||link.slot<0||link.slot>=link.count)
          throw new Error("A prefab link is invalid.");
      }
      if(obj.modules!==undefined&&(!Array.isArray(obj.modules)||obj.modules.length>8||
        obj.modules.some(v=>typeof v!=="string"||!v.trim()||v.length>60)))
        throw new Error("A nested prefab path is invalid.");
      ids.add(obj.id);
    }
    return project;
  }
  globalThis.poiProject = {create, parse, street, roadTypes, roadShapes, tiltMatrix, transform, tiltedBounds, placementBounds, scaleOf, isStockPoi, previewGeometry, restOn};
})();
