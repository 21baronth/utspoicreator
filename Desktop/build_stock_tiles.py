"""Index the installed stock chunk maps for the POI Creator reference layer."""
import argparse
import base64
import json
import math
import re
import struct
from collections import Counter
from functools import lru_cache
from pathlib import PurePosixPath

from build_catalog import HERE, PREFIX, b, exports, extract, index, path

POI = re.compile(r"/PLACE_\d+\.umap$")
CHUNK = re.compile(r"(?:_Biom[1-5]/|HeroHouse/).+\.umap$")
VECTORS = {"Vector", "Rotator"}
TAG_EXTRAS = {"StructProperty": 24, "ArrayProperty": 8, "SetProperty": 8,
              "ByteProperty": 8, "EnumProperty": 8, "MapProperty": 16}
SAMPLES_PER_COMPONENT = 7
HF_MAGIC = b"NXS\x01HFHF"

def fields(data, names, offset):
    result = {}
    while True:
        name = names[struct.unpack_from("<i", data, offset)[0]]
        if name == "None":
            return result, offset+8
        t, _, size, _ = struct.unpack_from("<4i", data, offset+8)
        kind = names[t]
        extra = offset+24
        offset = extra + TAG_EXTRAS.get(kind, 0)
        boolean = bool(data[offset]) if kind == "BoolProperty" else None
        offset += int(kind == "BoolProperty")
        offset += 17 if data[offset] else 1
        if kind == "BoolProperty":
            value = boolean
        elif kind == "StructProperty" and names[struct.unpack_from("<i", data, extra)[0]] in VECTORS:
            value = struct.unpack_from("<3f", data, offset)
        elif kind in ("IntProperty", "ObjectProperty"):
            value = struct.unpack_from("<i", data, offset)[0]
        else:
            value = memoryview(data)[offset:offset+size]
        result[name] = value
        offset += size

def rotation_matrix(rotator):
    pitch,yaw,roll = map(math.radians,rotator)
    cp,sp = math.cos(pitch),math.sin(pitch)
    cy,sy = math.cos(yaw),math.sin(yaw)
    cr,sr = math.cos(roll),math.sin(roll)
    return (
        (cy*cp, cy*sp*sr-sy*cr, -cy*sp*cr-sy*sr),
        (sy*cp, sy*sp*sr+cy*cr, -sy*sp*cr+cy*sr),
        (sp, -cp*sr, cp*cr),
    )


def rotate(matrix, point):
    return tuple(sum(a*b for a,b in zip(row,point)) for row in matrix)


def editor_angles(matrix):
    # Extract the editor's yaw, pitch and roll from the composed orientation.
    pitch = math.asin(max(-1,min(1,matrix[2][0])))
    if abs(math.cos(pitch)) > 1e-7:
        yaw = math.atan2(matrix[1][0],matrix[0][0])
        roll = math.atan2(-matrix[2][1],matrix[2][2])
    else:
        yaw = math.atan2(-matrix[0][1],matrix[1][1])
        roll = 0
    return tuple(map(math.degrees,(pitch,yaw,roll)))


def read_tile(c, file, catalog, actors, editable=False, *, probe_ground=False):
    rows = {r[0]: r for r in exports(c)}
    def cls(row):
        ref = row[3]
        return c.imports[-ref-1] if ref < 0 else rows[ref][1] if ref else ""
    @lru_cache(maxsize=None)
    def props(ref):
        return fields(c.exports,c.names,rows[ref][7])[0]

    @lru_cache(maxsize=None)
    def world_transform(ref):
        data = props(ref)
        location = data.get("RelativeLocation",(0,0,0))
        rotation = rotation_matrix(data.get("RelativeRotation",(0,0,0)))
        scale = data.get("RelativeScale3D",(1,1,1))
        parent = data.get("AttachParent")
        if parent in rows:
            origin, orientation, parent_scale = world_transform(parent)
            if not data.get("bAbsoluteLocation"):
                offset = rotate(orientation,tuple(a*b for a,b in zip(location,parent_scale)))
                location = tuple(a+b for a,b in zip(origin,offset))
            if not data.get("bAbsoluteRotation"):
                rotation = tuple(tuple(sum(a*b for a,b in zip(row,col)) for col in zip(*rotation))
                                 for row in orientation)
            if not data.get("bAbsoluteScale"):
                scale = tuple(a*b for a,b in zip(scale,parent_scale))
        return location, rotation, scale

    import_count, import_offset = struct.unpack_from("<2i",c.header,65)
    imports = list(struct.iter_unpack("<7i",c.header[import_offset:import_offset+28*import_count]))

    def imported_asset(ref,names):
        if not isinstance(ref,int) or ref>=0:
            return None
        row = imports[-ref-1]
        name = c.names[row[5]]
        package = c.names[imports[-row[4]-1][5]] if row[4]<0 else ""
        if not package.startswith("/Game/"):
            return None
        key = package+"."+name
        return key if names is None else names.get(key)

    landscape = next((r for r in rows.values() if cls(r) == "Landscape"), None)
    if not landscape:
        return
    root_ref = props(landscape[0]).get("RootComponent")
    if not root_ref:
        return
    root = props(root_ref)
    origin = root.get("RelativeLocation",(0,0,0))
    scale = root.get("RelativeScale3D",(100,100,100))
    collisions = []
    for row in rows.values():
        if row[6] != landscape[0] or cls(row) != "LandscapeHeightfieldCollisionComponent":
            continue
        props_c = props(row[0])
        collisions.append((props_c.get("SectionBaseX",0),props_c.get("SectionBaseY",0),
                           props_c.get("CollisionSizeQuads",63),row))
    if not collisions:
        return
    min_x = min(x for x,y,q,r in collisions)
    min_y = min(y for x,y,q,r in collisions)
    span_x = max(x+q for x,y,q,r in collisions)-min_x
    span_y = max(y+q for x,y,q,r in collisions)-min_y
    width, depth = span_x*scale[0]/100,span_y*scale[1]/100
    if not editable and (abs(width-756) > .1 or abs(depth-756) > .1):
        return
    center = [origin[0]+(min_x+span_x/2)*scale[0],origin[1]+(min_y+span_y/2)*scale[1]]
    quads = collisions[0][2]
    intervals = quads if editable else SAMPLES_PER_COMPONENT
    holes = []
    cols, nrows = span_x//quads*intervals+1, span_y//quads*intervals+1
    heights = [None]*(cols*nrows)
    samples = {}
    for x,y,q,row in collisions:
        begin, end = row[7],row[7]+row[8]
        header = c.exports.find(HF_MAGIC,begin,end)
        if header < 0:
            raise ValueError("Missing PhysX heightfield")
        nr,nc = struct.unpack_from("<II",c.exports,header+12)
        descriptor = c.exports.find(struct.pack("<II",4,nr*nc),header+60,header+85)
        # The two float height extrema follow stride/count and precede the samples.
        sample = descriptor+16
        if nr != q+1 or nc != q+1 or descriptor < 0 or sample+4*nr*nc > end:
            raise ValueError("Unexpected PhysX heightfield dimensions")
        if probe_ground and q == quads:
            samples[x-min_x, y-min_y] = sample
        if editable:
            # Collision cells run backwards in X. Both triangle materials are
            # PxHeightFieldMaterial.eHOLE for a complete opening.
            for sx in range(q):
                for sy in range(q):
                    offset = sample + 4*((q-1-sx)*nc+sy)
                    if all((v & 127) == 127 for v in c.exports[offset+2:offset+4]):
                        holes.append((y-min_y+sy)*span_x + x-min_x+sx)
        col_off=(x-min_x)//quads*intervals
        row_off=(y-min_y)//quads*intervals
        for j in range(intervals+1):
            for i in range(intervals+1):
                sx,sy=round(i*q/intervals),round(j*q/intervals)
                # Unreal cooks the PhysX row axis in reverse relative to landscape X.
                height=struct.unpack_from("<h",c.exports,sample+4*((q-sx)*nc+sy))[0]
                z=round(origin[2]+height*scale[2]/128)
                heights[(row_off+j)*cols+col_off+i]=max(-32768,min(32767,z))
    if any(z is None for z in heights):
        raise ValueError("Incomplete landscape sample grid")
    packed = base64.b64encode(struct.pack(f"<{len(heights)}h",*heights)).decode()
    roads, markers, static, placements = [], [], [], []
    levels = {row[0] for row in rows.values() if cls(row) == "Level"}

    def scene_transform(ref):
        xyz, matrix, scale = world_transform(ref)
        pitch,yaw,roll = editor_angles(matrix)
        x,y,z = (round((value-(center[i] if i<2 else 0))/100,3) for i,value in enumerate(xyz))
        return x,y,z,yaw,pitch,roll,scale

    def placement(asset, ref):
        x,y,z,yaw,pitch,roll,scale = scene_transform(ref)
        obj = dict(asset=asset,x=x,y=y,z=z,yaw=round(yaw,3),scale=1)
        for key,value,default in zip(("pitch","roll","scaleX","scaleY","scaleZ"),(pitch,roll,*scale),(0,0,1,1,1)):
            if round(value,5) != default:
                obj[key] = round(value,5)
        return obj

    for row in rows.values():
        kind=cls(row)
        if kind == "LandscapeSplineSegment":
            value=props(row[0]).get("Points")
            parent=props(row[6])
            local_scale=parent.get("RelativeScale3D",(1,1,1))
            offset=parent.get("RelativeLocation",(0,0,0))
            if value is None:
                continue
            count=struct.unpack_from("<i",value)[0]
            start=53
            points=[]
            for _ in range(count):
                point,start=fields(value,c.names,start)
                edge=[]
                for side in ("Left","Right"):
                    v=point[side]
                    pos=[origin[i]+(offset[i]+v[i]*local_scale[i])*scale[i] for i in range(3)]
                    edge.extend(round((pos[i]-(center[i] if i<2 else 0))/100,2) for i in range(3))
                points.append(edge)
            if len(points)>1:
                roads.append(points)
        elif kind == "BP_PlaceSpawner_C":
            pr=props(row[0]).get("RootComponent")
            if pr in rows and not editable:
                x,y,z,yaw,_,_,_=scene_transform(pr)
                markers.append([x,y,z,round(yaw,3)])
        elif kind == "StaticMeshComponent" and row[6] and cls(rows[row[6]]) == "StaticMeshActor":
            pr=props(row[0])
            ref=pr.get("StaticMesh")
            if not isinstance(ref,int) or ref>=0:
                continue
            asset=imported_asset(ref,None if probe_ground else catalog)
            if not asset:
                continue
            if editable:
                placements.append(dict(placement(asset,row[0]), stockRef=row[6]))
                continue
            x,y,z,yaw,pitch,roll,scales=scene_transform(row[0])
            static.append([asset,x,y,z,round(yaw,3),*[round(v,5) for v in scales],round(pitch,5),round(roll,5)])
    if editable:
        for row in rows.values():
            asset = imported_asset(row[3],actors)
            if asset and row[6] in levels:
                root = props(row[0]).get("RootComponent")
                if root and root in rows:
                    placements.append(dict(placement(asset,root), stockRef=row[0]))
    relative=file[len(PREFIX):-5]
    name=PurePosixPath(relative).name
    family="Starting area" if "HeroHouse" in relative else "Biome "+relative.split("/")[1][-1]
    kind=("Intersection" if name.startswith("CROSS") else "Corner" if name.startswith("CORNER") else
          "Road" if name.startswith("ROAD") else "Start / end")
    result = dict(id="/Game/"+relative,name=name,biome=family,kind=kind,width=width,depth=depth,cols=cols,
                rows=nrows,heights=packed,zRange=[min(heights)/100,max(heights)/100],roads=roads,
                anchors=markers,meshes=static,origin=[round(v/100,3) for v in center])
    if probe_ground and scale[:2] == (100,100):
        # Local integer metres. Use full collision resolution rather than the
        # reduced preview grid. Never serialize this short-lived probe.
        def ground(u, v):
            ix, iy = u + span_x//2, v + span_y//2
            sx, sy = ix % quads, iy % quads
            base = samples.get((ix-sx, iy-sy))
            if base is None:
                return None
            cell = base + 4*((quads-1-sx)*(quads+1)+sy)
            if any((val & 127) == 127 for val in c.exports[cell+2:cell+4]):
                return None
            raw = struct.unpack_from("<h", c.exports, cell+4*(quads+1))[0]
            return (origin[2]+raw*scale[2]/128)/100
        result["ground"] = ground

    if editable:
        result.update(kind="POI",biome="POIs",placements=placements,holes=sorted(holes))
        result["loot"] = {}
        for ref, row in rows.items():
            if cls(row) == "BP_ItemSpawner_C" and row[6] in levels:
                item = props(ref)
                result["loot"][ref] = dict(name=c.imports[-item["ItemToSpawn"]-1],
                                           always=item.get("AlwaysSpawn", False),
                                           fixed=item.get("SpawnWithoutPhysics", False))
    props.cache_clear()  # Release property views before the exporter resizes the package.
    return result

def generate(*, pois_only=False):
    source=(HERE/"catalog.js").read_text(encoding="utf-8-sig")
    assets=json.loads(source.partition("=")[2].strip().removesuffix(";"))["assets"]
    catalog={a["id"]:a["id"] for a in assets if a["kind"]=="mesh"}
    actors={a["id"]:a["id"] for a in assets if a["kind"]=="actor"}
    tiles,pois,errors=[],[],[]
    with path.open("rb") as archive:
        encoded, entries=index(archive)
        for file in sorted(entries):
            editable = bool(POI.search(file))
            if not file.startswith(PREFIX+"_MAPS/") or (not editable and (pois_only or not CHUNK.search(file))):
                continue
            try:
                c=b.CookedBlueprint(*(extract(archive,encoded,entries[p]) for p in (file,file[:-4]+"uexp")))
                tile=read_tile(c,file,catalog,actors,editable)
                if tile:
                    (pois if editable else tiles).append(tile)
            except (KeyError,ValueError,IndexError,ZeroDivisionError,struct.error) as error:
                errors.append((file,str(error)))
    if not pois:
        raise RuntimeError("No stock POIs found")
    if not pois_only:
        if not tiles:
            raise RuntimeError("No stock chunks found")
        (HERE/"stock-tiles.js").write_text("window.stockTiles = "+json.dumps(tiles,separators=(",",":"))+";\n",encoding="utf-8")
    (HERE/"stock-pois.js").write_text("window.stockPois = "+json.dumps(pois,separators=(",",":"))+";\n",encoding="utf-8")
    print("Editable POIs:",len(pois),"with placements:",sum(len(p["placements"]) for p in pois))
    print(Counter((t["biome"],t["kind"]) for t in tiles))
    print("Tiles:",len(tiles),"with spline roads:",sum(bool(t["roads"]) for t in tiles))
    print("Errors:",errors)

if __name__=="__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--pois-only", action="store_true")
    generate(pois_only=cli.parse_args().pois_only)
