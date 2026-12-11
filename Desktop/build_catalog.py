"""Read the installed stock PAK and generate the editor's local catalog."""
import json
import re
import struct
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
import stock_reader as b
from stock_reader import exports, extract, index
path = None
from BadgerGeometry import find_position_buffer

PREFIX = "UnderTheSandREDUX/Content/"
PROP_GROUPS = [
    ("Furniture & fixtures", r"chair|sofa|couch|table|shelf|shelves|counter|desk|cabinet|bed|locker|toilet|sink|bathtub|bench"),
    ("Storage & containers", r"crate|barrel|box|pallet|container|basket|bag|canister|bottle|bucket|sack"),
    ("Signs & storefronts", r"sign|poster|billboard|awning|banner|display"),
    ("Fences & barriers", r"fence|barrier|barricade|railing|guardrail|bollard"),
    ("Roads & rail", r"road|rail|track|asphalt|pavement|curb|sidewalk"),
    ("Lighting & utilities", r"light|lamp|pole|wire|cable|generator|antenna|vent|fan|pipe|transformer"),
    ("Nature & terrain", r"rock|cactus|tree|bush|grass|plant|log|cliff|sand"),
    ("Vehicles & wreckage", r"vehicle|wreck|car_|truck|trailer|plane|wheel|tire"),
    ("Tools & machinery", r"tool|shovel|drill|hammer|machine|motor|workbench|pump|jack"),
    ("Debris & decoration", r"trash|rubble|debris|scrap|junk|cloth|curtain"),
]
SPAWNERS = {
    "BP_HeroStart": ("Starting positions", "Player start"),
    "BP_Car_Start": ("Starting positions", "Car start"),
    "BP_GarageCarStart": ("Starting positions", "Garage car start"),
    "BP_BrewersBlackbird_Flock_Flocking_RandomSpawn": ("Wildlife", "Random bird flock spawner"),
    "BP_ItemSpawner": ("Loot", "Item spawner"),
    "BP_SandSecret_Spawner": ("Loot", "Buried secret spawner"),
    "BP_ObjectSpawner_Vending": ("World objects", "Vending machine spawner"),
    "BP_NewCarSpawner": ("Vehicles", "Car spawner"),
    "BP_TrailerSpawner": ("Vehicles", "Trailer spawner"),
    "BP_PlaceSpawner": ("World generation", "POI attachment point"),
    "BP_ChunkSpawner": ("World generation", "Chunk spawner"),
}

def classify(relative, name):
    folder = relative.split("/")
    if name in SPAWNERS:
        return ("Spawn points", *SPAWNERS[name])
    if re.search(r"/Buildings?/|/Modular/|^SM_(?:Bld|Building)_", relative + "/" + name, re.I):
        family = re.match(r"SM_(?:Bld|Building)_([^_]+)", name, re.I)
        return "Buildings", family[1] if family else folder[0], label(name)
    group = folder[1] if folder[0].startswith("_") and len(folder) > 2 else next(
        (part for part in folder[1:-1] if part not in ("Meshes", "Mesh", "StaticMeshes")), folder[0])
    if group in ("Props", "Environment", "Environments", "InteriorProps", "StreetProps", "Meshes"):
        group = next((title for title, pattern in PROP_GROUPS if re.search(pattern, name, re.I)),
                     "Other props · " + label(folder[0]))
    else:
        group = label(group)
    return "Props", group, label(name)

def label(name):
    name = re.sub(r"^(?:SM|Bld|Prop|BP|ITEM|NONITEM)_", "", name)
    name = re.sub(r"^(?:Bld|Prop)_", "", name)
    return re.sub(r"(?<=[a-z])(?=[A-Z])", " ", name.replace("_", " ")).strip()

def bounds(c, name):
    try:
        _, size, start = c.export_entry(name)
        data = c.exports[start:start+size]
        location = find_position_buffer(data)
        count = struct.unpack_from("<I", data, location + 6)[0]
        axes = list(zip(*struct.iter_unpack("<3f", data[location+18:location+18+12*count])))
        return [[round(min(axis), 2), round(max(axis), 2)] for axis in axes]
    except (ValueError, struct.error, OverflowError):
        return None

def terrain_fields(c, offset):
    data = c.exports
    while True:
        name = c.names[struct.unpack_from("<i", data, offset)[0]]
        if name == "None":
            return
        type_index, _, size, _ = struct.unpack_from("<4i", data, offset + 8)
        kind = c.names[type_index]
        offset += 24
        offset += {"StructProperty": 24, "ArrayProperty": 8, "SetProperty": 8,
                   "ByteProperty": 8, "EnumProperty": 8, "MapProperty": 16,
                   "BoolProperty": 1}.get(kind, 0)
        has_guid = data[offset]
        offset += 17 if has_guid else 1
        if name in ("SectionBaseX", "SectionBaseY", "ComponentSizeQuads"):
            yield name, struct.unpack_from("<i", data, offset)[0]
        if name == "RelativeScale3D":
            yield name, struct.unpack_from("<3f", data, offset)
        offset += size

def read_map(c):
    rows = list(exports(c))
    def class_name(row):
        ref = row[3]
        return c.imports[-ref-1] if ref < 0 else rows[ref-1][1] if ref else ""
    landscapes = {row[0]: row for row in rows if class_name(row) in ("Landscape", "LandscapeStreamingProxy")}
    tiles = defaultdict(list)
    roots = {}
    actors = set()
    for row in rows:
        name = class_name(row)
        if name.endswith("_C") and row[6] and rows[row[6]-1][1] == "PersistentLevel":
            actors.add(name[:-2])
        if row[6] not in landscapes:
            continue
        if name == "LandscapeComponent":
            values = dict(terrain_fields(c, row[7]))
            tiles[row[6]].append((values.get("SectionBaseX", 0), values.get("SectionBaseY", 0),
                                  values["ComponentSizeQuads"]))
        elif row[1] == "RootComponent0":
            roots[row[6]] = dict(terrain_fields(c, row[7]))
    sizes = set()
    for owner, components in tiles.items():
        scale = roots.get(owner, {}).get("RelativeScale3D")
        if not scale:
            continue
        sizes.add(tuple(round((max(tile[axis]+tile[2] for tile in components) -
                               min(tile[axis] for tile in components)) * abs(scale[axis]) / 100, 2)
                        for axis in (0, 1)))
    return sizes, actors

def generate():
    dimensions = defaultdict(Counter)
    maps_by_size = defaultdict(list)
    level_actors = set()
    assets = []
    with path.open("rb") as archive:
        encoded, entries = index(archive)
        def package(file):
            other = file.rsplit(".", 1)[0] + ".uexp"
            return b.CookedBlueprint(*(extract(archive, encoded, entries[p]) for p in (file, other)))
        for file in entries:
            if file.startswith(PREFIX + "_MAPS/") and file.endswith(".umap"):
                sizes, actors = read_map(package(file))
                level_actors.update(actors)
                name = Path(file).stem
                group = ("POI" if name.startswith("PLACE_") else
                         "Landscape template" if name.startswith("SHABLON_") else "World chunk")
                for size in sizes:
                    dimensions[size][group] += 1
                    maps_by_size[size].append(name)
        for file in sorted(entries):
            if not file.startswith(PREFIX) or not file.endswith(".uasset"):
                continue
            relative = file[len(PREFIX):-7]
            name = relative.rsplit("/", 1)[-1]
            c = b.CookedBlueprint(extract(archive, encoded, entries[file]), b"") if file[:-7]+".uexp" in entries else None
            if c is None:
                continue
            mesh = any(row[1] == name and row[3] < 0 and c.imports[-row[3]-1] == "StaticMesh"
                       for row in exports(c))
            actor = (name in SPAWNERS or name in level_actors) and name + "_C" in c.names
            if not mesh and not actor:
                continue
            if mesh:
                c.exports = extract(archive, encoded, entries[file[:-7] + ".uexp"])
            category, group, title = classify(relative, name)
            if actor and name not in SPAWNERS:
                group = "Placed actors · " + group
            object_path = "/Game/" + relative + "." + name + ("_C" if actor else "")
            assets.append(dict(id=object_path, category=category, group=group, name=title,
                               source=relative.split("/")[0], kind="actor" if actor else "mesh",
                               bounds=bounds(c, name) if mesh else None))
    presets = [{"name": " / ".join(groups), "width": x, "depth": y, "sources": dict(groups)}
               for (x, y), groups in sorted(dimensions.items())]
    result = dict(assets=assets, presets=presets)
    (HERE / "catalog.js").write_text("window.stockCatalog = " + json.dumps(result, separators=(",", ":")) + ";\n",
                                    encoding="utf-8")
    print(presets)
    print("Largest footprint maps:", ", ".join(maps_by_size[max(maps_by_size)]))
    print(Counter(asset["category"] for asset in assets))
    print("Measured mesh bounds:", sum(bool(asset["bounds"]) for asset in assets))

if __name__ == "__main__":
    generate()
