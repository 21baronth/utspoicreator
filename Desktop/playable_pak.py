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
from road_export import panels, clear_road_grass

CONTENT = "UnderTheSandREDUX/Content/"
CONTROLLER = CONTENT + "_MAPS/CONT_Level"
TEMPLATE = CONTENT + "_MAPS/_PLACES/PLACE_08"
OUTPUT = "UnderTheSand_POICreator_100_P.pak"
MANIFEST = CONTENT + "POICreator/manifest.json"
CONTROLLER_FILES = {CONTROLLER + ext for ext in (".uasset", ".uexp")}
STOCK_FUNCTION = "166e35f5c34f3c70"
# Actor totals and archive fingerprints for the supported cooked templates.
STOCK_TEMPLATES = {
    "/Game/_MAPS/_PLACES/PLACE_01": (181,
        "1448f831037b439dccf8b0cf0e04fb0ab150cdc1de1a18a91c3dccb5d463c31c",
        "333869460e1ae0ec8165bfc92b4b490ae7da0c8ad17dc8db527fdae07edae830"),
    "/Game/_MAPS/_PLACES/PLACE_02": (318,
        ("ff2f6faa1867a6d23dc5fa643cbe14cc6b91dab4bf245e0eeda56b467c388f3e",
         "ee9e60dd23a16aa6a66842b0826589eccb5f678299208b689c833a0aa901abf1"),
        ("d880299c0464dade5ce829346d35ca31914a6654d2319978e5faaf23615365ff",
         "4f8ca58760801dd3cb77110e4ca01127d0f6d5466314c68484569f35c372f094")),
    "/Game/_MAPS/_PLACES/PLACE_03": (223,
        "cd077ad83519eddda684c8157f1514a90364d07238ce101b2da554d47abd539c",
        "1064f63fd3daefe03368eb9f2ac9cb9cd6d2a09c5ebdb538c0b0c6a25a0867ce"),
    "/Game/_MAPS/_PLACES/PLACE_04": (327,
        "ed727318b71633fcdb87cd038f4473642ef3a1535e49ffc1b3c7527af04a5dc1",
        "3cceffd1719c746f11a985166fcb14c603a75aab42db428723ba64346581973e"),
    "/Game/_MAPS/_PLACES/PLACE_05": (156,
        "b64430b562b0611848dd8a76dd7db54a8536de1b708462ff836c98c98ce8a586",
        "db7297c59820159c62603e7868ee4ba29617faad6d773832f1209f8e7a8cfaf9"),
    "/Game/_MAPS/_PLACES/PLACE_06": (22,
        "25da5e5309d38f35d1f8168eb7f21c398b0dc54cb1c3d741c32c18ddd33207b3",
        "88f5896a86c94de49f150b1a2f7bb94ce34ef588f09d9f4fa9f5d5106cae5086"),
    "/Game/_MAPS/_PLACES/PLACE_07": (328,
        "28242a3f5c71c768772a90ecd719ae87ce7702966c278dddeb0851604068315e",
        "56f9d06acb36800d41096131fd8288e51df9e020d4b41545110aebb881e0c71e"),
    "/Game/_MAPS/_PLACES/PLACE_08": (95,
        "4a8f936c845075af23515e81e9be9b2319771e43bb15cb7fbff601946ebf5125",
        "6be90852ffcb6710c219e46679f1736718a57fa49fbf847cb67f216f82c5ab9e"),
    "/Game/_MAPS/_PLACES/PLACE_09": (114,
        "12fd28d69417e4fa3f4d457ef2407a4c3851785b7bfe181d43e1a4d374b1cc27",
        "e7b7897723a835ace5f45b16e8e9af1c7a855d5f171538d5b4eeea72579fdb7b"),
    "/Game/_MAPS/_PLACES/PLACE_10": (386,
        "0f979681e007771f37e8196055fed1e1244698953c502ad265f3eae64d123509",
        "68275bfe2cd50115c77189ddefc6c2ea0b679b1d458e7b284514f9d8fa7f1345"),
    "/Game/_MAPS/_PLACES/PLACE_11": (369,
        "791c0bd9f1ae129ffcab55a99185439f46ab2983661de4d71483725e48edef81",
        "43df893f67c87421706025ad0b41d3c20eb3cc77206d4c57f1e6c3cc0f7286c0"),
    "/Game/_MAPS/_PLACES/PLACE_12": (184,
        "45e41f08be54c125d99b6dfd369b77fb94c16f962f32d315a6d3666da0aa4472",
        "80fa15160ac1d550ffb253075017f404b6729c72f94dc209158e72dfc00f56b8"),
    "/Game/_MAPS/_PLACES/PLACE_13": (165,
        "5bc73f4810cb0f308867dbca22fdfbfac7cc179998dd2e260e3d6164ddfa4c83",
        "afc7e84e08d14045b90748923e827c9f557e1598cb4e250820fd37f894565416"),
    "/Game/_MAPS/_PLACES/PLACE_14": (163,
        "47ea80340dd18c26d01f17bafebfab09d5c993668cc186b295f7fa23fe20d379",
        "2c1529950a6446bfa95d8fb204544650a26fd72f5f62e4aee3c4120bd6f40ae0"),
    "/Game/_MAPS/_PLACES/PLACE_15": (164,
        "c06a787dcbbd3627c452466d386d8ca9b87a7420aab416e138365d2e906c494e",
        "72db4c0ea041d52b84fbcd960f56a4a01a53fab8a9755810e198994acca0e1bd"),
    "/Game/_MAPS/_PLACES/PLACE_16": (80,
        "17fc0964ba747e4be280d49b1054e5ffaab53e015b741926a8e7a1daf6afe9a0",
        "8c95bf96e9b63a3305af1fae24a3e3e8325a1199848724650581f084d9264570"),
    "/Game/_MAPS/_PLACES/PLACE_17": (35,
        "b9cf37a3eccf7797bf688cdf484132d395590aff1b664a461a92eb824463fbe9",
        "57247e3a27a637b9f529b6f827c4e16982797b932f3b15b5768d2df306acc6b9"),
    "/Game/_MAPS/_PLACES/PLACE_18": (34,
        "7f3494f3e4633249bf3eeab682c86a6982ff88d59602f02fdb71d1c9b75c1a8d",
        "af24a2ec56b4c4f70fffb5e3658d7cb2bd13c8f1483be1a69295bf219ae7fb22"),
    "/Game/_MAPS/_PLACES/PLACE_19": (62,
        "d657051d2dcd7926cad283f08d2ecf4a98b02f49576eb82fba5b208a57024ffc",
        "283beffb88585e4d0eaa5d5d06dc2d8b1963149dc287674e4f4d1df59471556f"),
    "/Game/_MAPS/_PLACES/PLACE_20": (109,
        "4e8158242a344ff9312e2b348e906aaa8ce3bfe8204081f90b37ef1e6dc18365",
        "a6bd818956dde6c5f36692af490913cfaf4221153194ef05072bbf4071984c88"),
    "/Game/_MAPS/_PLACES/PLACE_21": (162,
        "3b0fa2c9b0655261c6ae7981f596816736986d927e698dd9010d85ebd485943f",
        "e64de2738b3869de028df982acb524f8f529f98d30baa980533d16331ebe38fc"),
    "/Game/_MAPS/_Biom3/Places/PLACE_22": (170,
        "4f959d84ffb5b064cbb101e825224851b6def69b1f2a9b8f78e7462ec41935c0",
        "71d7f23b65c05d5a3d128702ab8b2720219b460f959047259de80dbc65744f72"),
}
TEMPLATE_HASHES = dict(zip((TEMPLATE + ".umap", TEMPLATE + ".uexp"),
                           STOCK_TEMPLATES["/Game/_MAPS/_PLACES/PLACE_08"][1:]))
CORE = "/Script/CoreUObject"
ENGINE = "/Script/Engine"


def mod_index(path, wanted=CONTROLLER_FILES):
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
                                  for name in wanted & entries.keys()}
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
            if name not in wanted:
                continue
            if compression or flags or stored != length:
                raise ValueError(f"Cannot read {name} in {path.name}.")
            if name == MANIFEST and length > 128 * 1024:
                raise ValueError("The POI manifest is too large.")
            stream.seek(at + 53)
            controller[name] = stream.read(length)
            if hashlib.sha1(controller[name]).digest() != digest:
                raise ValueError(f"Invalid controller entry in {path.name}.")
        return entries, controller


def read_manifest(pak):
    entries, payloads = mod_index(pak, {MANIFEST})
    if MANIFEST not in payloads:
        return entries, {}
    manifest = json.loads(payloads[MANIFEST])
    if (not isinstance(manifest, dict) or manifest.get("schema") != "uts-poi-pak"
            or manifest.get("version") != 1 or not isinstance(manifest.get("maps"), list)
            or not 1 <= len(manifest["maps"]) <= 77):
        raise ValueError("Invalid POI Creator manifest.")
    for number, row in enumerate(manifest["maps"], 23):
        expected = f"PLACE_{number:02}"
        stem = CONTENT + "_MAPS/_PLACES/" + expected
        if (not isinstance(row, dict) or row.get("slot") != expected
                or not isinstance(row.get("name"), str) or not 1 <= len(row["name"]) <= 100
                or not {stem + ".umap", stem + ".uexp"} <= entries):
            raise ValueError("The POI manifest does not match the maps in this PAK.")
    return entries, manifest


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


def mesh_import(c, path, name, kind="StaticMesh"):
    """Resolve the full package and object pair, allowing duplicate short names."""
    count, start = unpack("2i", c.header, 65)
    rows = list(struct.iter_unpack("<7i", c.header[start:start + count * 28]))
    package = next((-i for i, row in enumerate(rows, 1)
                    if row[4] == 0 and c.names[row[5]] == path), None)
    mesh = next((-i for i, row in enumerate(rows, 1)
                 if row[4] == package and c.names[row[5]] == name and c.names[row[2]] == kind), None)
    if mesh:
        return mesh
    c.append_names([path, name, kind])
    added = []
    if package is None:
        added.append(c.fname(CORE) + c.fname("Package") + pack("i", 0) + c.fname(path))
        package = -count - 1
        c.imports.append(path)
    added.append(c.fname(ENGINE) + c.fname(kind) + pack("i", package) + c.fname(name))
    c.imports.append(name)
    append_import_records(c, added)
    return -len(c.imports)


def append_import_records(c, added):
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


def transform_fields(c, obj, origin):
    def vector(prop, kind, values):
        return tag_header(c, prop, "StructProperty", 12, c.fname(kind) + bytes(16)) + pack("3f", *values)
    location = ((obj["x"] + origin[0]) * 100, (obj["y"] + origin[1]) * 100, obj["z"] * 100)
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
        if isinstance(donor, (bytes, bytearray)):
            record = bytearray(donor)
        else:
            number = donor if isinstance(donor, int) else donor[0]
            at = table + (number - 1) * EXPORT_RECORD_SIZE
            record = bytearray(header[at:at + EXPORT_RECORD_SIZE])
            if isinstance(donor, tuple):
                _, cls, template = donor
                struct.pack_into("<iii", record, 0, cls, 0, template)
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
    if int(source[-2:]) >= 10:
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


def mesh_group(c, level, donor, component, label, obj, mesh, first, origin, material=None):
    def ref(name, value):
        return tag_header(c, name, "ObjectProperty", 4) + pack("i", value)
    none = c.fname("None")
    actor_body = ref("StaticMeshComponent", first + 1) + ref("RootComponent", first + 1) + none + bytes(4)
    materials = ()
    override = b""
    if material:
        c.append_names(["OverrideMaterials", "ArrayProperty"])
        materials = (mesh_import(c, *material),)
        override = tag_header(c, "OverrideMaterials", "ArrayProperty", 8, c.fname("ObjectProperty")) + pack("ii", 1, *materials)
    mesh_body = ref("StaticMesh", mesh) + override + transform_fields(c, obj, origin) + none + bytes(8)
    def refs(number):
        at = c.export_offset + (number - 1) * EXPORT_RECORD_SIZE
        return unpack("i", c.header, at)[0], unpack("i", c.header, at + 8)[0]
    actor_cls, actor_template = refs(donor)
    comp_cls, comp_template = refs(component)
    return [(donor, level, label, actor_body, (0, 1, 3, 1),
             (first + 1, actor_cls, actor_template, comp_template, level)),
            (component, first, "StaticMeshComponent0", mesh_body, (0, 2 + len(materials), 2, 1),
             (mesh, *materials, actor_template, comp_cls, comp_template, first))]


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


ITEM_SPAWNER = ITEM = "/Game/_ITEMS/_ItemSpawner/BP_ItemSpawner.BP_ItemSpawner_C"
# Only load these pinned stock packages when their actor appears in the project.
EXTERNAL = {
    "/Game/_CARS/BP_NewCarSpawner.BP_NewCarSpawner_C": (
        "_Biom1/Roads/ROAD_Biom1_01", 131,
        "cfb363d5f9a0577767105b3ff7d2e0417f8385742cdd704a6a789befbd1506af",
        "ebfadfd6e974cc2c359feec6507b23a17b4fa13eb1de2d801ab81ccc48e64858"),
    "/Game/_CARS/BP_TrailerSpawner.BP_TrailerSpawner_C": (
        "_Biom1/Roads/ROAD_Biom1_02", 166,
        ("5d10e4d0a86af2cf0deabd88d636e5931109d7e9c70a8a1164a7b59522ef88e4",
         "78ac25ebd66df3a6ec2bdb5346c9753d9fc090bce7b50c3a9f7a3da56bc9010b"),
        ("04c67dc946080407768f402ddb9d590e7970ecd3166914f9b29b87461dd2a80a",
         "3fcb5e505004020dcc563de5e34a27f25a0a4e83d963b29f6aea52dd75ac99f4")),
    "/Game/_OBJECTS/Vendings/BP_ObjectSpawner_Vending.BP_ObjectSpawner_Vending_C": (
        "_PLACES/PLACE_01", 113,
        "1448f831037b439dccf8b0cf0e04fb0ab150cdc1de1a18a91c3dccb5d463c31c",
        "333869460e1ae0ec8165bfc92b4b490ae7da0c8ad17dc8db527fdae07edae830"),
}


class SpawnerSource:
    """Translate only the import chains and tagged properties used by the pinned actors."""
    def __init__(self, c, base, asset):
        # PLACE_06, PLACE_09 and PLACE_22 have no native secret spawner.
        # PLACE_08 is already verified and available for every export.
        if asset == SAND_SECRET:
            path, self.actor = "_PLACES/PLACE_08", 61
        else:
            path, self.actor, *_ = EXTERNAL[asset]
        stem = CONTENT + "_MAPS/" + path
        self.src = src = CookedBlueprint(base[stem + ".umap"], base[stem + ".uexp"])
        self.rows = {r[0]: r for r in exports(src)}
        cls = self.rows[self.actor][3]
        if cls >= 0 or src.imports[-cls-1] != asset.split(".")[-1]:
            raise ValueError("Unexpected stock spawner class.")
        self.c = c
        self.mapped = {}
        count, at = unpack("2i", c.header, 65)
        self.existing = {bytes(c.header[at+i*28:at+i*28+28]): -i-1 for i in range(count)}
        self.pending = []
        self.names = {}

    def name(self, data, at):
        index, = unpack("i", data, at)
        if index not in self.names:
            value = self.src.names[index]
            self.c.append_names([value])
            self.names[index] = self.c.names.index(value)
        struct.pack_into("<i", data, at, self.names[index])

    def imported(self, i):
        if not i:
            return 0
        if i > 0:
            raise ValueError("Unexpected reference outside the spawner.")
        if i not in self.mapped:
            at = unpack("i", self.src.header, 69)[0] + (-i-1)*28
            row = self.src.header[at:at+28]
            for pos in (0, 8, 20):
                self.name(row, pos)
            struct.pack_into("<i", row, 16, self.imported(unpack("i", row, 16)[0]))
            key = bytes(row)
            if key not in self.existing:
                self.c.imports.append(self.c.names[unpack("i", row, 20)[0]])
                self.existing[key] = -len(self.c.imports)
                self.pending.append(key)
            self.mapped[i] = self.existing[key]
        return self.mapped[i]

    def translate(self, data, ref, start=0):
        fields, end = property_list(self.src, data, start)
        self.name(data, end)
        for key, p in fields.items():
            self.name(data, p.start)
            self.name(data, p.start + 8)
            if p.kind in ("StructProperty", "EnumProperty", "ArrayProperty"):
                self.name(data, p.start + 24)
            if p.kind == "ObjectProperty":
                struct.pack_into("<i", data, p.value, ref(unpack("i", data, p.value)[0]))
            elif p.kind in ("EnumProperty", "NameProperty"):
                self.name(data, p.value)
            elif key == "BodyInstance":
                self.translate(data, ref, p.value)
            elif key == "UCSModifiedProperties":
                # Array of tagged SimpleMemberReference structs, preceded by an inner tag.
                at = p.value + 4
                for pos in (at, at+8, at+24):
                    self.name(data, pos)
                at += 49
                for _ in range(unpack("i", data, p.value)[0]):
                    at = self.translate(data, ref, at)
                if at != p.end:
                    raise ValueError("Unexpected spawner member array.")
            elif key == "BlueprintCreatedComponents":
                for at in range(p.value+4, p.end, 4):
                    struct.pack_into("<i", data, at, ref(unpack("i", data, at)[0]))
            elif p.kind not in ("BoolProperty", "IntProperty") and p.subtype not in ("Vector", "Rotator", "Guid"):
                raise ValueError(f"Unsupported stock spawner property {key}.")
        return end + 8


def spawner_group(c, rows, level, actor, name, obj, first, origin, source=None):
    src = source.src if source else c
    body = payload_at(src, actor)
    props, _ = property_list(src, body)
    array = props["BlueprintCreatedComponents"]
    count, = unpack("i", body, array.value)
    children = unpack(f"{count}i", body, array.value+4)
    root = children[0]
    if (unpack("i", body, props["RootComponent"].value)[0] != root
            or any(rows[n][6] != actor or rows[n][2] for n in children)
            or len(set(children)) != count):
        raise ValueError("Unexpected stock spawner component layout.")
    refs = {n: first + i for i, n in enumerate([actor, *children])}

    def ref(i):
        if i in refs:
            return refs[i]
        if i == rows[actor][6]:
            return level
        return source.imported(i) if source else i

    group = []
    dep_start = unpack("i", src.header, 189)[0]
    for n in refs:
        body = payload_at(src, n)
        props, _ = property_list(src, body)
        at = src.export_offset + (n-1)*EXPORT_RECORD_SIZE
        start, *counts = unpack("5i", src.header, at+84)
        deps = unpack(f"{sum(counts)}i", src.header, dep_start + start*4)
        record = src.header[at:at+EXPORT_RECORD_SIZE]
        if source:
            source.translate(body, ref)
            for pos in (0, 4, 8):
                struct.pack_into("<i", record, pos, ref(unpack("i", record, pos)[0]))
            c.append_names([rows[n][1]])
        else:
            for field in props.values():
                if field.kind == "ObjectProperty":
                    struct.pack_into("<i", body, field.value, ref(unpack("i", body, field.value)[0]))
            if n == actor:
                struct.pack_into(f"<{count}i", body, array.value+4, *(refs[x] for x in children))
        if n == actor and obj["asset"] == ITEM and "alwaysSpawn" in obj:
            if type(obj["alwaysSpawn"]) is not bool:
                raise ValueError("Invalid item spawner setting.")
            if "AlwaysSpawn" in props:
                body[props["AlwaysSpawn"].start+24] = int(obj["alwaysSpawn"])
            elif obj["alwaysSpawn"]:
                c.append_names(["AlwaysSpawn", "BoolProperty"])
                pos = props["RootComponent"].start
                body[pos:pos] = tag_header(c, "AlwaysSpawn", "BoolProperty", 0, bytes([1]))
        if n == root:
            keys = ("RelativeLocation", "RelativeRotation", "RelativeScale3D")
            for field in sorted((props[k] for k in keys if k in props), key=lambda f: -f.start):
                del body[field.start:field.end]
            body = transform_fields(c, obj, origin) + body
        group.append((record, level if n == actor else first, name if n == actor else rows[n][1],
                      body, counts, [ref(d) for d in deps]))
    if source and source.pending:
        append_import_records(c, source.pending)
        source.pending.clear()
    return group




def cook_project(base, mesh_resolver, project, name, *, omit_unsupported=False, report=None, preview=None):
    if not isinstance(project, dict) or project.get("schema") != "uts-poi" or project.get("version") != 1:
        raise ValueError("Choose a version 1 project for Baron's POI Creator - Under the Sand Edition.")
    plane = project.get("plane", {})
    tile = project.get("stockTile")
    if ((plane.get("width"), plane.get("depth")) != (45, 60)
            or (tile and (not isinstance(tile, str) or tile not in STOCK_TEMPLATES))):
        raise ValueError("Use a 45 × 60 m plane or a stock POI terrain template.")
    objects = project.get("objects")
    if not isinstance(objects, list) or (not objects and not project.get("sculpt")) or len(objects) > 2000:
        raise ValueError("Playable export needs 1–2,000 placements.")
    stem = CONTENT + tile.removeprefix("/Game/") if tile else TEMPLATE
    c = CookedBlueprint(base[stem + ".umap"], base[stem + ".uexp"])
    originals, holes, expected, origin = {}, [], 95, (0.5, 0)
    uneven = False
    if tile:
        from build_stock_tiles import read_tile
        terrain = read_tile(c, stem+".umap", None, None, True)
        uneven = terrain["zRange"] != [0, 0]
        originals = {o["stockRef"]: o for o in terrain["placements"]}
        holes, expected, origin = terrain["holes"], STOCK_TEMPLATES[tile][0], terrain["origin"]
    if project.get("holes", holes) != holes:
        raise ValueError("Painted cuts are preview only. Restore the original openings in Terrain before export.")
    rename_template(c, name, stem.rsplit("/", 1)[-1])
    c.append_names(["RelativeScale3D", "StaticMeshComponent0"])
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
        uneven = any(project["sculpt"])
    secret = next((n for n in old if n and kind(n) == "BP_SandSecret_Spawner_C"), None)
    if tile:
        # Carry stock atmosphere and collision actors that the editor does not expose.
        auxiliary = {"BlockingVolume", "PostProcessVolume", "AudioVolume", "PointLight",
                     "DecalActor", "InstancedFoliageActor"}
        keep.extend(i for i in old if i and i not in originals and kind(i) in auxiliary)
    sources = [i for i in old if i and kind(i) == "BP_ItemSpawner_C"]
    standard = [i for i in sources if "AlwaysSpawn" not in property_list(c, payload_at(c, i))[0]]
    planned, retained, issues = [], set(), []
    item_count = spawners = meshes = roads = 0
    road_surfaces = []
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
            if "lootRef" not in obj and "alwaysSpawn" not in obj and all(obj.get(k, defaults.get(k)) == original.get(k, defaults.get(k))
                   for k in ("x", "y", "z", "yaw", "scale", *defaults)):
                retained.add(ref)
                continue
        if (not all(type(n) in (int, float) and math.isfinite(n) and abs(n) <= 100000 for n in values)
                or abs(values[0]) > 22.5 or abs(values[1]) > 30 or not 0 < values[4] <= 100
                or any(not 0 < abs(n) <= 100 for n in values[7:])):
            raise ValueError(f"Placement {i + 1} has an invalid transform.")
        asset = obj.get("asset", "")
        try:
            if asset == ITEM_SPAWNER:
                source = obj.get("lootRef", ref if original and original["asset"] == asset else None)
                if source is None and standard:
                    source = standard[item_count % len(standard)]
                if type(source) is not int or source not in sources:
                    raise ValueError("Choose an item from this POI's loot list")
                planned.append((obj, source, None))
                item_count += 1
                spawners += 1
                continue
            if asset == SAND_SECRET:
                planned.append((obj, ref if original and original["asset"] == asset else secret, None))
                spawners += 1
                continue
            if isinstance(asset, str) and asset in EXTERNAL:
                planned.append((obj, None, None))
                spawners += 1
                continue
            if isinstance(asset, str) and asset.endswith("_C"):
                raise ValueError("This interactive actor is project-only. Keep imported actors at their original transforms.")
            road = asset == "uts-poi:street"
            parts = panels(obj, uneven) if road else [(obj, None)]
            resolved = []
            for part, material in parts:
                key = part.get("asset")
                reference = mesh_resolver(key) if isinstance(key, str) else None
                if not reference:
                    raise ValueError("Asset is not an available stock static mesh")
                resolved.append((part, reference, material))
            planned.extend(resolved)
            meshes += len(resolved)
            if road:
                road_surfaces.extend(part for part, _, _ in resolved)
            roads += int(road)
        except ValueError as error:
            issues.append({"index": i + 1, "id": obj.get("id"), "asset": asset, "reason": str(error)})
        if meshes > 4000:
            raise ValueError("Road panels and placements exceed 4,000 meshes. Shorten or remove roads.")
    if report is not None:
        report.update(meshes=meshes, roads=roads, spawners=spawners, retained=len(retained), unsupported=issues)
    if issues and not omit_unsupported:
        first = issues[0]
        raise ValueError(f"{len(issues)} unsupported placement(s). Placement {first['index']}: "
                         f"{first['reason']} ({first['asset']}).")
    if not planned and not retained and not project.get("sculpt"):
        raise ValueError("No playable placements remain.")
    if not tile and roads:
        clear_road_grass(c, (rows[i] for i in rows if kind(i) == "LandscapeComponent"), road_surfaces)
    c.append_names([f"POI_Placement_{i}" for i in range(len(planned))])
    groups, external = [], {}
    first = c.export_count + 1
    for i, (obj, reference, material) in enumerate(planned):
        label = f"POI_Placement_{i}"
        asset = obj["asset"]
        if asset in EXTERNAL or (asset == SAND_SECRET and reference is None):
            if asset not in external:
                external[asset] = SpawnerSource(c, base, asset)
            src = external[asset]
            group = spawner_group(c, src.rows, level, src.actor, label, obj, first, origin, src)
        elif asset in (ITEM, SAND_SECRET):
            group = spawner_group(c, rows, level, reference, label, obj, first, origin)
        else:
            mesh = mesh_import(c, *reference)
            group = mesh_group(c, level, donor, component, label, obj, mesh, first, origin, material)
        groups.append(group)
        first += len(group)
    keep = [ref for ref in old if ref in keep or ref in retained]
    if preview is not None:
        from test_scene import inspection_actors
        groups.extend(inspection_actors(c, level, donor, component, first, preview, origin))
    append_actors(c, level, keep, count_at, count, groups)
    return bytes(c.header), bytes(c.exports)


def build_playable_pak(pak, projects, output=None, *, omit_unsupported=False, preserve_slots=True, preview=None,
                       expected_sha256=None):
    """Cook a dry run when output is omitted. A failed batch writes no PAK."""
    if not 1 <= len(projects) <= 77:
        raise ValueError("Choose 1–77 projects for the same PAK.")
    if output is not None and (output.name != OUTPUT or output.resolve() == pak.resolve()):
        raise ValueError(f"Export using the fixed filename {OUTPUT}.")
    by_name = {}
    for project in projects:
        name = project.get("name") if isinstance(project, dict) else None
        if not isinstance(name, str) or not name.strip() or len(name) > 100:
            raise ValueError("Give each project a name of 1–100 characters.")
        key = name.strip().casefold()
        if key in by_name:
            raise ValueError(f"Give each project a distinct name. Duplicate: {name}")
        by_name[key] = project
    source_indices = {key: i for i, key in enumerate(by_name)}
    installed = pak.parent / OUTPUT
    order = []
    if preview is not None and len(projects) != 1:
        raise ValueError("Test one POI at a time.")
    if preview is None and preserve_slots and installed.is_file():
        _, existing = read_manifest(installed)
        order = [row["name"].strip().casefold() for row in existing.get("maps", [])]
        missing = [row["name"] for row, key in zip(existing.get("maps", []), order) if key not in by_name]
        if missing:
            raise ValueError("Include the projects already assigned to slots, or turn off slot preservation "
                             "if your saves can use a different lineup. Missing: " + ", ".join(missing))
        projects = [by_name[key] for key in order] + [project for key, project in by_name.items() if key not in order]
    required = {**dict.fromkeys(CONTROLLER_FILES), **TEMPLATE_HASHES}
    for project in projects:
        tile = project.get("stockTile")
        if isinstance(tile, str) and tile in STOCK_TEMPLATES:
            stem = CONTENT + tile.removeprefix("/Game/")
            required[stem+".umap"], required[stem+".uexp"] = STOCK_TEMPLATES[tile][1:]
        if isinstance(project, dict) and isinstance(project.get("objects"), list):
            for obj in project["objects"]:
                asset = obj.get("asset") if isinstance(obj, dict) else None
                if isinstance(asset, str) and asset in EXTERNAL:
                    path, _, header_hash, body_hash = EXTERNAL[asset]
                    stem = CONTENT + "_MAPS/" + path
                    required[stem+".umap"], required[stem+".uexp"] = header_hash, body_hash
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

        if preview is None:
            controller, source, occupied = effective_controller(pak, {key: base[key] for key in CONTROLLER_FILES})
            payloads = patch_count(controller, len(projects))
        else:
            # The inspection map is the only level in its own profile.
            payloads, source, occupied = {}, None, set()
        maps = []
        occupied = occupied | {key.casefold() for key in entries}
        for number, project in enumerate(projects, 23):
            name = f"PLACE_{number:02}"
            stem = CONTENT + "_MAPS/_PLACES/" + name
            key = project["name"].strip().casefold()
            row = {"slot": name, "name": project["name"].strip(),
                   "sourceIndex": source_indices[key], "preserved": key in order}
            maps.append(row)
            try:
                if any(key.endswith(f"/{name.lower()}.{ext}") for key in occupied for ext in ("umap", "uexp")):
                    raise ValueError(f"A mounted PAK already contains files for {name}.")
                header, body = cook_project(base, mesh_resolver, project, name,
                                            omit_unsupported=omit_unsupported, report=row, preview=preview)
                payloads.update({stem + ".umap": header, stem + ".uexp": body})
            except ValueError as error:
                row["error"] = str(error)
    ready = all("error" not in row for row in maps)
    result = {"ready": ready, "places": [row["slot"] for row in maps], "maps": maps,
              "controller": source, "installed": installed.is_file(), "preserved": len(order)}
    if not ready:
        return result
    payloads[MANIFEST] = json.dumps({"schema": "uts-poi-pak", "version": 1, "controller": source,
                                     "maps": [{key: row[key] for key in ("slot", "name")} for row in maps]},
                                    ensure_ascii=False).encode("utf-8")
    data = make_patch_pak(payloads)
    # A check builds the exact archive in memory. Refuse to replace a file if
    # the installed lineup, controller or cooked contents changed in between.
    digest = hashlib.sha256(data).hexdigest()
    result.update(sizeBytes=len(data), sha256=digest, filename=OUTPUT)
    if output is None:
        return result
    if expected_sha256 is not None and expected_sha256 != digest:
        raise ValueError("The PAK changed since the last check. Check export again before writing.")
    with tempfile.TemporaryDirectory(prefix="poi-export-", dir=output.parent) as staging:
        temporary = Path(staging) / OUTPUT
        temporary.write_bytes(data)
        with temporary.open("rb") as stream:
            actual = hashlib.file_digest(stream, "sha256").hexdigest()
        if actual != digest:
            raise ValueError("The saved PAK differs from the checked build. Check free disk space and try again.")
        entries, manifest = read_manifest(temporary)
        if entries != set(payloads) or manifest != json.loads(payloads[MANIFEST]):
            raise ValueError("Could not verify the PAK file list and project slots. Export stopped.")
        os.replace(temporary, output)
    return {**result, "path": str(output), "verified": True}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-pak", required=True, type=Path)
    parser.add_argument("--output", type=Path, default=Path(OUTPUT))
    parser.add_argument("--check", action="store_true", help="Check the projects without writing a PAK")
    parser.add_argument("--omit-unsupported", action="store_true", help="Omit unsupported assets")
    parser.add_argument("--new-lineup", action="store_true", help="Assign slots in the supplied order")
    parser.add_argument("projects", nargs="+", type=Path)
    args = parser.parse_args()
    result = build_playable_pak(args.game_pak, [json.loads(p.read_text(encoding="utf-8-sig")) for p in args.projects],
                                None if args.check else args.output, omit_unsupported=args.omit_unsupported,
                                preserve_slots=not args.new_lineup)
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result["ready"] else 1)
