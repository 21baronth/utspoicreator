"""Build a local UE4.27 streaming POI PAK from Baron's POI Creator - Under the Sand Edition projects."""
import argparse
import hashlib
import io
import json
import math
import os
import re
import struct
import tempfile
from itertools import accumulate
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from PakKit import (CookedBlueprint, EXPORT_RECORD_SIZE, MAGIC, make_patch_pak,
                    name_hashes, pack, read, read_base_assets, read_string, tag_header, unpack)
from cooked_properties import export_data, property_list
from stock_reader import exports, index, extract

CONTENT = "UnderTheSandREDUX/Content/"
CONTROLLER = CONTENT + "_MAPS/CONT_Level"
TEMPLATE = CONTENT + "_MAPS/_PLACES/PLACE_08"
OUTPUT = "UnderTheSand_POICreator_100_P.pak"
CONTROLLER_FILES = {CONTROLLER + ext for ext in (".uasset", ".uexp")}
STOCK_FUNCTION = "166e35f5c34f3c70"
TEMPLATE_HASHES = {
    TEMPLATE + ".umap": "4a8f936c845075af23515e81e9be9b2319771e43bb15cb7fbff601946ebf5125",
    TEMPLATE + ".uexp": "6be90852ffcb6710c219e46679f1736718a57fa49fbf847cb67f216f82c5ab9e",
}
# Only known cooked entrances. The original material, PhysX data and any
# retained interactive actors must all come from the same game package.
UNDERGROUND = {
    "PLACE_07": (328, "28242a3f5c71c768772a90ecd719ae87ce7702966c278dddeb0851604068315e",
                 "56f9d06acb36800d41096131fd8288e51df9e020d4b41545110aebb881e0c71e"),
    "PLACE_10": (386, "0f979681e007771f37e8196055fed1e1244698953c502ad265f3eae64d123509",
                 "68275bfe2cd50115c77189ddefc6c2ea0b679b1d458e7b284514f9d8fa7f1345"),
    "PLACE_11": (369, "791c0bd9f1ae129ffcab55a99185439f46ab2983661de4d71483725e48edef81",
                 "43df893f67c87421706025ad0b41d3c20eb3cc77206d4c57f1e6c3cc0f7286c0"),
    "PLACE_12": (184, "45e41f08be54c125d99b6dfd369b77fb94c16f962f32d315a6d3666da0aa4472",
                 "80fa15160ac1d550ffb253075017f404b6729c72f94dc209158e72dfc00f56b8"),
}
TERRAINS = {"/Game/_MAPS/_PLACES/"+key: key for key in UNDERGROUND}
CORE = "/Script/CoreUObject"
ENGINE = "/Script/Engine"


def mod_index(path):
    """List a mounted PAK and read its controller, if present."""
    with path.open("rb") as stream:
        stream.seek(-221, 2)
        footer = stream.read(221)
        magic, version, offset, size = unpack("IIQQ", footer, 17)
        if magic != MAGIC or footer[16] or version not in (8, 11):
            raise ValueError(f"Cannot check PAK compatibility for {path.name}.")
        if version == 11:
            encoded, entries = index(stream)
            return set(entries), {name: extract(stream, encoded, entries[name])
                                  for name in CONTROLLER_FILES & entries.keys()}
        stream.seek(offset)
        data = stream.read(size)
        if hashlib.sha1(data).digest() != footer[41:61]:
            raise ValueError(f"Invalid PAK index in {path.name}.")
        directory = io.BytesIO(data)
        if read_string(directory) != "../../../":
            raise ValueError(f"Unexpected PAK mount point in {path.name}.")
        entries, controller = set(), {}
        for _ in range(read(directory, "i")[0]):
            name = read_string(directory)
            at, stored, length, compression = read(directory, "QQQI")
            digest = directory.read(20)
            if compression:
                directory.read(16 * read(directory, "I")[0])
            flags, _ = read(directory, "BI")
            entries.add(name)
            if name not in CONTROLLER_FILES:
                continue
            if compression or flags or stored != length:
                raise ValueError(f"Cannot read the controller override in {path.name}.")
            stream.seek(at + 53)
            controller[name] = stream.read(length)
            if hashlib.sha1(controller[name]).digest() != digest:
                raise ValueError(f"Invalid controller entry in {path.name}.")
        return entries, controller


def effective_controller(pak, base):
    selected, source, priority = base, pak.name, -1
    occupied = set()
    for mod in sorted(pak.parent.glob("**/*.pak")):
        if mod == pak or mod == pak.parent / OUTPUT:
            continue
        entries, controller = mod_index(mod)
        occupied.update(name.casefold() for name in entries)
        if not controller:
            continue
        if controller.keys() != CONTROLLER_FILES or mod.parent != pak.parent:
            raise ValueError(f"Cannot safely resolve the controller in {mod.name}.")
        match = re.search(r"_(\d+)_P\.pak$", mod.name, re.I)
        rank = (int(match[1]) + 1) if match else int(mod.name.upper().endswith("_P.PAK"))
        if rank >= 101 or rank == priority and selected != controller:
            raise ValueError(f"Conflicting controller priority in {mod.name}.")
        if rank > priority:
            selected, source, priority = controller, mod.name, rank
    return selected, source, occupied


def patch_count(controller, total):
    c = CookedBlueprint(controller[CONTROLLER + ".uasset"], controller[CONTROLLER + ".uexp"])
    if not hashlib.sha256(export_data(c, "MakeMapsToLoadLists")).hexdigest().startswith(STOCK_FUNCTION):
        raise ValueError("This controller changes the POI selection function. Export stopped to preserve the mod.")
    _, _, start = c.export_entry("Default__CONT_Level_C")
    defaults = export_data(c, "Default__CONT_Level_C")
    field = property_list(c, defaults)[0].get("MapsCount_Places")
    if not field or field.kind != "IntProperty" or unpack("i", defaults, field.value)[0] != 22:
        raise ValueError("The active controller already changes the registered POI count.")
    struct.pack_into("<i", c.exports, start + field.value, 22 + total)
    return {CONTROLLER + ".uasset": bytes(c.header), CONTROLLER + ".uexp": bytes(c.exports)}


def mesh_import(c, path, name):
    """Resolve the full package and object pair, allowing duplicate short names."""
    count, start = unpack("2i", c.header, 65)
    rows = list(struct.iter_unpack("<7i", c.header[start:start + count * 28]))
    package = next((-i for i, row in enumerate(rows, 1)
                    if row[4] == 0 and c.names[row[5]] == path), None)
    mesh = next((-i for i, row in enumerate(rows, 1)
                 if row[4] == package and c.names[row[5]] == name and c.names[row[2]] == "StaticMesh"), None)
    if mesh:
        return mesh
    c.append_names([path, name])
    added = []
    if package is None:
        added.append(c.fname(CORE) + c.fname("Package") + pack("i", 0) + c.fname(path))
        package = -count - 1
        c.imports.append(path)
    added.append(c.fname(ENGINE) + c.fname("StaticMesh") + pack("i", package) + c.fname(name))
    c.imports.append(name)
    records = b"".join(added)
    for i in range(c.export_count):
        at = c.export_offset + i * EXPORT_RECORD_SIZE + 36
        struct.pack_into("<q", c.header, at, unpack("q", c.header, at)[0] + len(records))
    for at in (24, 61, 73, 165, 189):
        struct.pack_into("<i", c.header, at, unpack("i", c.header, at)[0] + len(records))
    struct.pack_into("<q", c.header, 169, unpack("q", c.header, 169)[0] + len(records))
    struct.pack_into("<i", c.header, 65, len(c.imports))
    c.header[c.export_offset:c.export_offset] = records
    c.export_offset += len(records)
    return -len(c.imports)


def transform_fields(c, obj):
    def vector(prop, kind, values):
        return tag_header(c, prop, "StructProperty", 12, c.fname(kind) + bytes(16)) + pack("3f", *values)
    location = (obj["x"] * 100 + 50, obj["y"] * 100, obj["z"] * 100)
    rotation = tuple(obj.get(axis, 0) for axis in ("pitch", "yaw", "roll"))
    scale = tuple(obj["scale"] * obj.get("scale" + axis, 1) for axis in "XYZ")
    return (vector("RelativeLocation", "Vector", location) + vector("RelativeRotation", "Rotator", rotation)
            + vector("RelativeScale3D", "Vector", scale))


def payload_at(c, number):
    record = c.export_offset + (number - 1) * EXPORT_RECORD_SIZE
    size, at = unpack("qq", c.header, record + 28)
    return bytearray(c.exports[at - len(c.header):at - len(c.header) + size])


def append_actors(c, level, keep, count_at, old_count, groups):
    """Replace the level actor list and append cooked actor/component exports."""
    old_exports = c.export_count
    level_record = c.export_offset + (level - 1) * EXPORT_RECORD_SIZE
    payload = payload_at(c, level)
    actors = list(accumulate(map(len, groups[:-1]), initial=old_exports + 1)) if groups else []
    refs = keep + actors
    c.replace_export_at(level_record, payload[:count_at] + pack("i", len(refs))
                        + pack(f"{len(refs)}i", *refs) + payload[count_at + 4 + old_count * 4:])
    header = c.header
    dep_base, dep_start = unpack("ii", header, 185)
    table, depends, aux = c.export_offset, unpack("i", header, 73)[0], unpack("i", header, 165)[0]
    if depends != table + old_exports * EXPORT_RECORD_SIZE or aux != depends + old_exports * 4 or dep_start + dep_base * 4 != len(header):
        raise ValueError("Unexpected POI template export layout.")
    first, serial, creates = unpack("3i", header, level_record + 84)
    slot = first + serial + creates
    entries = [entry for group in groups for entry in group]
    new_deps = [dep for *_, deps in entries for dep in deps]
    table_growth = len(entries) * (EXPORT_RECORD_SIZE + 4)
    growth = table_growth + 4 * (len(actors) + len(new_deps))
    at = dep_start + slot * 4
    header[at:at] = pack(f"{len(actors)}i", *actors)
    struct.pack_into("<i", header, level_record + 92, creates + len(actors))
    for i in range(old_exports):
        record = table + i * EXPORT_RECORD_SIZE
        struct.pack_into("<q", header, record + 36, unpack("q", header, record + 36)[0] + growth)
        start = unpack("i", header, record + 84)[0]
        if start >= slot and record != level_record:
            struct.pack_into("<i", header, record + 84, start + len(actors))

    records, payloads = bytearray(), bytearray()
    next_dep = dep_base + len(actors)
    next_payload = len(header) + table_growth + 4 * len(new_deps) + len(c.exports) - 4
    for donor, outer, name, body, category_counts, dependencies in entries:
        at = table + (donor - 1) * EXPORT_RECORD_SIZE
        record = bytearray(header[at:at + EXPORT_RECORD_SIZE])
        struct.pack_into("<i", record, 12, outer)
        record[16:24] = c.fname(name)
        struct.pack_into("<qq", record, 28, len(body), next_payload)
        struct.pack_into("<5i", record, 84, next_dep, *category_counts)
        records.extend(record)
        payloads.extend(body)
        next_dep += len(dependencies)
        next_payload += len(body)
    header.extend(pack(f"{len(new_deps)}i", *new_deps))
    header[aux:aux] = bytes(len(entries) * 4)
    header[depends:depends] = records
    for at, value in ((24, len(header)), (57, old_exports + len(entries)), (73, depends + len(records)),
                      (113, old_exports + len(entries)), (165, aux + table_growth),
                      (185, next_dep), (189, dep_start + table_growth)):
        struct.pack_into("<i", header, at, value)
    struct.pack_into("<q", header, 169, next_payload)
    c.exports[-4:-4] = payloads


def rename_template(c, name, source):
    if source in ("PLACE_10", "PLACE_11", "PLACE_12"):
        # UE stores unpadded numeric suffixes as the second half of an FName.
        world, = [row for row in exports(c) if row[1:3] == ("PLACE", int(source[-2:])+1)]
        at = c.export_offset + (world[0]-1)*EXPORT_RECORD_SIZE
        struct.pack_into("<i", c.header, at+20, int(name[-2:])+1)
        return
    start = unpack("i", c.header, 45)[0]
    for i, old in enumerate(c.names):
        length = unpack("i", c.header, start)[0]
        if old in (source, "/Game/_MAPS/_PLACES/"+source):
            new = old.replace(source, name)
            c.header[start + 4:start + 4 + length - 1] = new.encode("ascii")
            c.header[start + 4 + length:start + 8 + length] = name_hashes(new)
            c.names[i] = new
        start += length + 8


def mesh_group(c, level, donor, component, label, obj, mesh, first):
    def ref(name, value):
        return tag_header(c, name, "ObjectProperty", 4) + pack("i", value)
    none = c.fname("None")
    actor_body = ref("StaticMeshComponent", first + 1) + ref("RootComponent", first + 1) + none + bytes(4)
    mesh_body = ref("StaticMesh", mesh) + transform_fields(c, obj) + none + bytes(8)
    def refs(number):
        at = c.export_offset + (number - 1) * EXPORT_RECORD_SIZE
        return unpack("i", c.header, at)[0], unpack("i", c.header, at + 8)[0]
    actor_cls, actor_template = refs(donor)
    comp_cls, comp_template = refs(component)
    return [(donor, level, label, actor_body, (0, 1, 3, 1),
             (first + 1, actor_cls, actor_template, comp_template, level)),
            (component, first, "StaticMeshComponent0", mesh_body, (0, 2, 2, 1),
             (mesh, actor_template, comp_cls, comp_template, first))]


def sculpt_landscape(c, rows, kind, name, grid):
    """PLACE_08 only. Grid contains signed centimetres at one-metre intervals."""
    if (not isinstance(grid, list) or len(grid) != 46*61 or
        any(type(z) is not int or abs(z)>2000 or (z and (i%46 in (0,45) or i//46 in (0,60)))
            for i,z in enumerate(grid))):
        raise ValueError("Invalid sculpt grid or nonzero POI boundary.")
    def check(ok):
        if not ok:
            raise ValueError("Unexpected PLACE_08 landscape layout. Export cancelled.")
    def height(x,y):
        return round(grid[min(60,max(0,y))*46+min(45,max(0,x))]*128/100)
    def put(i,b):
        c.replace_export_at(c.export_offset+(i-1)*EXPORT_RECORD_SIZE,b)
    def bounds(b,p,lo,hi):
        at=p['CachedLocalBox'].value
        check(unpack('6f',b,at)==(0,0,0,15,15,0))
        struct.pack_into('<f',b,at+8,lo/128)
        struct.pack_into('<f',b,at+20,hi/128)
    seen=set()
    for i in rows:
        k=kind(i)
        if k not in ('LandscapeComponent','LandscapeHeightfieldCollisionComponent'):
            continue
        b=payload_at(c,i)
        p,end=property_list(c,b)
        def prop(key):
            return unpack('i',b,p[key].value)[0] if key in p else 0
        x,y=prop('SectionBaseX'),prop('SectionBaseY')
        check(x in (0,15,30) and y in (0,15,30,45) and (k,x,y) not in seen)
        seen.add((k,x,y))
        vals=[height(x+u,y+v) for v in range(16) for u in range(16)]
        lo,hi=min(vals),max(vals)
        bounds(b,p,lo,hi)
        if k=='LandscapeHeightfieldCollisionComponent':
            check(prop('CollisionSizeQuads')==15)
            h=b.find(b'NXS\x01HFHF',end)
            d=h+70
            check(h>=end and unpack('II',b,h+12)==(16,16) and unpack('II',b,d)==(4,256))
            check(unpack('6f',b,d-24)==(0,0,0,15,0,15))
            struct.pack_into('<6f',b,d-24,0,lo,0,15,hi,15)
            struct.pack_into('<ff',b,d+8,lo,hi)
            for j,v in enumerate(vals):
                at=d+16+4*((15-j%16)*16+j//16)
                check(unpack('h',b,at)[0]==0)
                struct.pack_into('<h',b,at,v)
            g=p['HeightfieldGuid']
            b[g.value:g.end]=uuid5(NAMESPACE_URL,f'uts/{name}/{i}/{vals}').bytes_le
        else:
            check(prop('ComponentSizeQuads')==15 and prop('NumSubsections')==1)
            check(b[end+36:end+548]==b'\x00\x80'*256)
            struct.pack_into('<256H',b,end+36,*(32768+v for v in vals))
            tex=prop('HeightmapTexture')
            check(kind(tex)=='Texture2D')
            t=payload_at(c,tex)
            props,s=property_list(c,t)
            check(t[s+52:s+63]==b'PF_B8G8R8A8' and unpack('i',t,s+68)[0]==5)
            at=s+96
            for n in (16,8,4,2):
                check(unpack('II',t,at-16)==(4*n*n,4*n*n) and unpack('III',t,at+4*n*n)==(n,n,1))
                for v in range(n):
                    for u in range(n):
                        X=x+round(15*u/(n-1)) if n>1 else x+8
                        Y=y+round(15*v/(n-1)) if n>1 else y+8
                        z=height(X,Y)+32768
                        a=(height(X-1,Y)-height(X+1,Y))/256
                        f=(height(X,Y-1)-height(X,Y+1))/256
                        scale=127.5/math.sqrt(1+a*a+f*f)
                        off=at+4*(v*n+u)
                        check(t[off+1:off+3]==b'\x00\x80')
                        t[off:off+4]=bytes((round(127.5+a*scale),z&255,z>>8,round(127.5+f*scale)))
                at+=4*n*n+36
            put(tex,t)
        put(i,b)
    check(len(seen)==24)



SAND_SECRET = "/Game/_ITEMS/_ItemSpawner/BP_SandSecret_Spawner.BP_SandSecret_Spawner_C"


def sand_secret_group(c, rows, level, actor, name, obj, first):
    """Clone the stock Blueprint and its three owned components from a verified template."""
    body = payload_at(c, actor)
    props, _ = property_list(c, body)
    keys = ("DefaultSceneRoot", "StaticMesh", "Box")
    children = [unpack("i", body, props[k].value)[0] for k in keys]
    root = children[0]
    array = props["BlueprintCreatedComponents"]
    if (unpack("i", body, props["RootComponent"].value)[0] != root
            or unpack("4i", body, array.value) != (3, *children)
            or any(rows[n][6] != actor or rows[n][1] != k for n, k in zip(children, keys))):
        raise ValueError("Unexpected stock Sand Secret component layout.")
    refs = {n: first + i for i, n in enumerate([actor, *children])}
    for key, child in zip((*keys, "RootComponent"), (*children, root)):
        struct.pack_into("<i", body, props[key].value, refs[child])
    struct.pack_into("<3i", body, array.value + 4, *(refs[n] for n in children))

    group = []
    dep_start = unpack("i", c.header, 189)[0]
    for n in refs:
        if n != actor:
            body = payload_at(c, n)
            props, _ = property_list(c, body)
            if n == root:
                fields = ("RelativeLocation", "RelativeRotation", "RelativeScale3D")
                for field in sorted((props[k] for k in fields if k in props), key=lambda f: -f.start):
                    del body[field.start:field.end]
                body = transform_fields(c, obj) + body
            else:
                parent = props["AttachParent"].value
                if unpack("i", body, parent)[0] != root:
                    raise ValueError("Unexpected stock Sand Secret attachment.")
                struct.pack_into("<i", body, parent, refs[root])
        # Preserve the four preload dependency categories and redirect local references.
        at = c.export_offset + (n - 1) * EXPORT_RECORD_SIZE
        start, *counts = unpack("5i", c.header, at + 84)
        deps = unpack(f"{sum(counts)}i", c.header, dep_start + start * 4)
        group.append((n, level if n == actor else first, name if n == actor else rows[n][1],
                      body, counts, [refs.get(d, d) for d in deps]))
    return group


def cook_project(base, mesh_resolver, project, name):
    if not isinstance(project, dict) or project.get("schema") != "uts-poi" or project.get("version") != 1:
        raise ValueError("Choose a version 1 project for Baron's POI Creator - Under the Sand Edition.")
    plane = project.get("plane", {})
    tile = project.get("stockTile")
    source = TERRAINS.get(tile, "PLACE_08")
    if (plane.get("width"), plane.get("depth")) != (45, 60) or (tile and tile not in TERRAINS):
        raise ValueError("Use a 45 x 60 m plane or stock underground terrain 07, 10, 11 or 12.")
    objects = project.get("objects")
    if not isinstance(objects, list) or (not objects and not project.get("sculpt")) or len(objects) > 2000:
        raise ValueError("Playable export needs 1–2,000 placements.")
    stem = TEMPLATE.replace("PLACE_08", source)
    c = CookedBlueprint(base[stem + ".umap"], base[stem + ".uexp"])
    originals, holes, expected = {}, [], 95
    if tile:
        from build_stock_tiles import read_tile
        terrain = read_tile(c, stem+".umap", None, None, True)
        originals = {o["stockRef"]: o for o in terrain["placements"]}
        holes, expected = terrain["holes"], UNDERGROUND[source][0]
    if project.get("holes", holes) != holes:
        raise ValueError("Painted cuts are preview only. Restore the original openings in Terrain before export.")
    rename_template(c, name, source)
    c.append_names(["RelativeScale3D", "StaticMeshComponent0"] + [f"POI_Placement_{i}" for i in range(len(objects))])
    rows = {row[0]: row for row in exports(c)}
    def kind(i):
        ref = rows[i][3]
        return c.imports[-ref - 1] if ref < 0 else None
    level = next(i for i in rows if kind(i) == "Level")
    donor = next(i for i in rows if kind(i) == "StaticMeshActor" and rows[i][6] == level)
    component = next(i for i in rows if kind(i) == "StaticMeshComponent" and rows[i][6] == donor)
    level_data = payload_at(c, level)
    _, end = property_list(c, level_data)
    count_at = end + 12
    count = unpack("i", level_data, count_at)[0]
    old = unpack(f"{count}i", level_data, count_at + 4)
    if count != expected or any(i and rows[i][6] != level for i in old):
        raise ValueError("Unexpected stock POI template actor list.")
    keep = [i for i in old if i and kind(i) in ("WorldSettings", "Landscape")]
    if len(keep) != 2:
        raise ValueError("Could not locate the stock desert landscape.")
    landscape = next(i for i in keep if kind(i) == "Landscape")
    terrain = payload_at(c, landscape)
    guid = property_list(c, terrain)[0]["LandscapeGuid"]
    if guid.end - guid.value != 16:
        raise ValueError("Unexpected POI landscape GUID.")
    terrain[guid.value:guid.end] = uuid5(NAMESPACE_URL, f"uts-poi-creator/{name}").bytes_le
    c.replace_export_at(c.export_offset + (landscape - 1) * EXPORT_RECORD_SIZE, terrain)
    if "sculpt" in project:
        if tile:
            raise ValueError("Sculpting requires a blank 45 x 60 m base.")
        sculpt_landscape(c, rows, kind, name, project["sculpt"])
    secret = next((n for n in old if n and kind(n) == "BP_SandSecret_Spawner_C"), None)
    next_ref = c.export_count + 1
    groups, retained = [], set()
    for i, obj in enumerate(objects):
        if not isinstance(obj, dict):
            raise ValueError(f"Placement {i + 1} is not an object.")
        values = [obj.get(k, default) for k, default in
                  (("x", None), ("y", None), ("z", None), ("yaw", None), ("scale", None),
                   ("pitch", 0), ("roll", 0), ("scaleX", 1), ("scaleY", 1), ("scaleZ", 1))]
        ref = obj.get("stockRef")
        original = originals.get(ref) if type(ref) is int else None
        if original and ref in old and ref not in retained and obj.get("asset") == original["asset"]:
            defaults = {"pitch": 0, "roll": 0, "scaleX": 1, "scaleY": 1, "scaleZ": 1}
            if all(obj.get(k, defaults.get(k)) == original.get(k, defaults.get(k))
                   for k in ("x", "y", "z", "yaw", "scale", *defaults)):
                retained.add(ref)
                continue
        if (not all(type(n) in (int, float) and math.isfinite(n) and abs(n) <= 100000 for n in values)
                or abs(values[0]) > 22.5 or abs(values[1]) > 30 or not 0 < values[4] <= 100
                or any(not 0 < abs(n) <= 100 for n in values[7:])):
            raise ValueError(f"Placement {i + 1} has an invalid transform.")
        asset = obj.get("asset", "")
        label = f"POI_Placement_{i}"
        if asset == SAND_SECRET:
            if secret is None:
                raise ValueError(f"Placement {i + 1} requires a stock Sand Secret spawner template.")
            group = sand_secret_group(c, rows, level, secret, label, obj, next_ref)
        else:
            reference = mesh_resolver(asset) if isinstance(asset, str) else None
            if not reference:
                raise ValueError(f"Placement {i + 1} cannot be exported as a stock mesh: {asset}")
            group = mesh_group(c, level, donor, component, label, obj, mesh_import(c, *reference), next_ref)
        groups.append(group)
        next_ref += len(group)
    keep = [ref for ref in old if ref in keep or ref in retained]
    append_actors(c, level, keep, count_at, count, groups)
    return bytes(c.header), bytes(c.exports)


def build_playable_pak(pak, projects, output):
    if not 1 <= len(projects) <= 77:
        raise ValueError("Choose 1–77 projects for the same PAK.")
    if output.name != OUTPUT or output.resolve() == pak.resolve():
        raise ValueError(f"Export using the fixed filename {OUTPUT}.")
    required = {**dict.fromkeys(CONTROLLER_FILES), **TEMPLATE_HASHES}
    for project in projects:
        source = TERRAINS.get(project.get("stockTile")) if isinstance(project, dict) else None
        if source:
            stem = TEMPLATE.replace("PLACE_08", source)
            required[stem+".umap"], required[stem+".uexp"] = UNDERGROUND[source][1:]
    base = read_base_assets(pak, required)
    with pak.open("rb") as stream:
        encoded, entries = index(stream)
        checked = {}

        def mesh_resolver(asset):
            if asset in checked:
                return checked[asset]
            path, _, name = asset.rpartition(".")
            key = CONTENT + path.removeprefix("/Game/") + ".uasset"
            if not path.startswith("/Game/") or path.rsplit("/", 1)[-1] != name or key not in entries:
                return None
            package = CookedBlueprint(extract(stream, encoded, entries[key]), b"")
            is_mesh = any(row[1] == name and row[3] < 0 and package.imports[-row[3] - 1] == "StaticMesh"
                          for row in exports(package))
            checked[asset] = (path, name) if is_mesh else None
            return checked[asset]

        controller, source, occupied = effective_controller(pak, {key: base[key] for key in CONTROLLER_FILES})
        payloads = patch_count(controller, len(projects))
        manifest = []
        for number, project in enumerate(projects, 23):
            name = f"PLACE_{number:02}"
            stem = CONTENT + "_MAPS/_PLACES/" + name
            if any(key.casefold().endswith(f"/{name.lower()}.umap") for key in occupied | entries.keys()):
                raise ValueError(f"A mounted PAK already contains {name}.")
            header, body = cook_project(base, mesh_resolver, project, name)
            payloads.update({stem + ".umap": header, stem + ".uexp": body})
            manifest.append(name)
    data = make_patch_pak(payloads)
    with tempfile.TemporaryDirectory(prefix="poi-export-", dir=output.parent) as staging:
        temporary = Path(staging) / OUTPUT
        temporary.write_bytes(data)
        os.replace(temporary, output)
    return {"path": str(output), "places": manifest, "controller": source}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-pak", required=True, type=Path)
    parser.add_argument("--output", type=Path, default=Path(OUTPUT))
    parser.add_argument("projects", nargs="+", type=Path)
    args = parser.parse_args()
    print(json.dumps(build_playable_pak(args.game_pak, [json.loads(p.read_text(encoding="utf-8-sig"))
                                                         for p in args.projects], args.output), indent=2))
