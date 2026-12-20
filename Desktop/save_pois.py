"""Inspect and rewrite existing roadside POI assignments in UE4.27 saves."""
from dataclasses import dataclass
import heapq
import math
import re

from PakKit import CookedBlueprint, disk_string, read_base_assets, unpack
from cooked_properties import property_list
from playable_pak import CONTENT, read_manifest, payload_at
from stock_reader import exports


POI = re.compile(r"PLACE_\d{2}", re.ASCII)
SAVE_CLASS = b"/Game/_WORK/UnrealSaves/SG_GameSave.SG_GameSave_C\0"
CHUNKS = "STR_SaveWorld_ChunksInfo"
TILE = 75600
PORTS = {
    "ROAD": ((0, -1), (0, 1)), "CORNER": ((-1, 0), (0, -1)),
    "CROSS_FL": ((1, 0), (0, -1), (0, 1)), "CROSS_FR": ((-1, 0), (0, -1), (0, 1)),
    "CROSS_LR": ((-1, 0), (1, 0), (0, -1)),
    "CROSS_FLR": ((-1, 0), (1, 0), (0, -1), (0, 1)),
    "START": ((0, 1),), "END": ((0, -1),),
}


@dataclass(frozen=True)
class Tag:
    kind: str
    inner: str
    value: int
    end: int
    flag: bool = False


def fstring(data, at, limit):
    if at + 4 > limit:
        raise ValueError("Truncated save string.")
    (length,) = unpack("i", data, at)
    size = length if length >= 0 else -length * 2
    end = at + 4 + size
    if end > limit:
        raise ValueError("Truncated save string.")
    if length == 0:
        return "", end
    terminator = b"\0" if length > 0 else b"\0\0"
    value = data[at + 4:end]
    if not value.endswith(terminator):
        raise ValueError("Invalid save string terminator.")
    return value[:-len(terminator)].decode("utf-8" if length > 0 else "utf-16-le"), end


def tag_at(data, at, limit):
    name, at = fstring(data, at, limit)
    if name == "None":
        return name, None, at
    kind, at = fstring(data, at, limit)
    if at + 8 > limit or not kind.endswith("Property"):
        raise ValueError("Invalid save property.")
    size, _ = unpack("ii", data, at)
    at += 8
    inner = ""
    flag = False
    if kind in ("StructProperty", "ArrayProperty", "SetProperty", "ByteProperty", "EnumProperty", "MapProperty"):
        inner, at = fstring(data, at, limit)
        if kind == "StructProperty":
            at += 16
        elif kind == "MapProperty":
            _, at = fstring(data, at, limit)
    elif kind == "BoolProperty":
        if at >= limit or data[at] not in (0, 1):
            raise ValueError("Invalid save Boolean.")
        flag = bool(data[at])
        at += 1
    if at >= limit or data[at] not in (0, 1):
        raise ValueError("Invalid save property GUID.")
    at += 1 + 16 * data[at]
    end = at + size
    if size < 0 or end > limit:
        raise ValueError("Truncated save property.")
    return name, Tag(kind, inner, at, end, flag), end


def fields(data, at, limit):
    result = {}
    while at < limit:
        name, tag, at = tag_at(data, at, limit)
        if tag is None:
            return result, at
        if name in result:
            raise ValueError(f"Duplicate save property {name}.")
        result[name] = tag
    raise ValueError("Missing save property terminator.")


def field(tags, name, kind, inner=None, optional=False):
    found = [tag for key, tag in tags.items() if key == name or key.startswith(name + "_")]
    if not found and optional:
        return None
    if len(found) != 1 or found[0].kind != kind or (inner is not None and found[0].inner != inner):
        raise ValueError(f"The save has an unsupported {name} field.")
    return found[0]


def text_value(data, tag):
    value, end = fstring(data, tag.value, tag.end)
    if end != tag.end:
        raise ValueError("Unexpected save string size.")
    return value


def vector(data, tag):
    values = unpack("3f", data, tag.value) if tag.end - tag.value == 12 else ()
    if not values or not all(math.isfinite(n) for n in values):
        raise ValueError("The save has an invalid position.")
    return values


def read_world(data):
    if data[:4] != b"GVAS" or len(data) > 64 * 1024 * 1024:
        raise ValueError("Choose an UNDER the SAND game save (.sav).")
    start = data.find(SAVE_CLASS, 0, 8192)
    if start < 4 or unpack("i", data, start - 4)[0] != len(SAVE_CLASS):
        raise ValueError("This file is not an UNDER the SAND game save.")
    top, _ = fields(data, start + len(SAVE_CLASS), len(data))
    world = field(top, "SavedWorld", "StructProperty", "STR_SaveWorld", optional=True)
    if not world:
        raise ValueError("Generate a world and save it in the game first.")
    state, _ = fields(data, world.value, world.end)
    template = text_value(data, field(state, "ShablonName", "NameProperty"))
    chunks = field(state, "Chunks", "ArrayProperty", "StructProperty")
    (count,) = unpack("i", data, chunks.value)
    _, struct, at = tag_at(data, chunks.value + 4, chunks.end)
    if not struct or struct.kind != "StructProperty" or struct.inner != CHUNKS or at != chunks.end or not 1 <= count <= 256:
        raise ValueError("Unexpected saved road chunk array.")
    at = struct.value
    result = []
    for slot in range(count):
        props, at = fields(data, at, struct.end)
        road = text_value(data, field(props, "MapName", "StrProperty"))
        location = field(props, "Location", "StructProperty", "Vector", optional=True)
        flip = field(props, "Rotation", "BoolProperty", optional=True)
        place = field(props, "PlaceName", "StrProperty", optional=True)
        result.append({"slot": slot, "road": road, "location": vector(data, location) if location else (0, 0, 0),
                       "flip": bool(flip and flip.flag), "place": text_value(data, place) if place else "",
                       "tag": place})
    if at != struct.end:
        raise ValueError("Unexpected data after the saved road chunks.")
    hero = field(top, "SavedHero", "StructProperty", optional=True)
    position = None
    if hero:
        player, _ = fields(data, hero.value, hero.end)
        transform = field(player, "HeroPosition", "StructProperty", "Transform", optional=True)
        if transform:
            pose, _ = fields(data, transform.value, transform.end)
            location = field(pose, "Translation", "StructProperty", "Vector", optional=True)
            if location:
                position = vector(data, location)
    history = field(state, "ListOfPlaces_PrevBiom", "ArrayProperty", "StrProperty", optional=True)
    return template, result, position, history


def pak_places(pak):
    entries, manifest = read_manifest(pak)
    names = sorted({match[1] for entry in entries
                    if (match := re.fullmatch(re.escape(CONTENT) + r"_MAPS/(?:[^/]+/)*(PLACE_\d{2})\.umap", entry))
                    and 23 <= int(match[1][-2:]) <= 99 and entry[:-5] + ".uexp" in entries})
    if not names:
        raise ValueError("The selected PAK contains no complete custom PLACE_23–PLACE_99 map.")
    titles = {row["slot"]: row["name"] for row in manifest.get("maps", [])}
    return [{"slot": name, "name": titles.get(name, name)} for name in names]


def available_places(pak):
    return [row["slot"] for row in pak_places(pak)]


def template_headings(stock, template):
    if not re.fullmatch(r"SHABLON_\d{2}", template):
        return []
    stem = CONTENT + "_MAPS/LevelShablons/" + template
    keys = (stem + ".umap", stem + ".uexp")
    data = read_base_assets(stock, {}, select=lambda name: name in keys)
    if data.keys() != set(keys):
        return []
    package = CookedBlueprint(*(data[key] for key in keys))

    def prop_values(ref):
        body = payload_at(package, ref)
        props, _ = property_list(package, body)
        return {name: unpack("i" if entry.kind == "ObjectProperty" else "3f", body, entry.value)
                for name, entry in props.items() if name in ("RootComponent", "Cube", "RelativeLocation", "RelativeRotation")}

    result = []
    for row in exports(package):
        if row[3] >= 0 or package.imports[-row[3] - 1] != "BP_ChunkSpawner_C":
            continue
        actor = prop_values(row[0])
        if "RootComponent" not in actor or "Cube" not in actor:
            continue
        root = prop_values(actor["RootComponent"][0])
        cube = prop_values(actor["Cube"][0])
        location = root.get("RelativeLocation", (0, 0, 0))[:2]
        rotation = root.get("RelativeRotation", (0, 0, 0))[1] + cube.get("RelativeRotation", (0, 0, 0))[1]
        result.append((location, rotation))
    return result


def chunk_yaws(stock, template, chunks):
    headings = template_headings(stock, template)
    if not headings:
        return {}
    result = {}
    for chunk in chunks:
        location = chunk["location"][:2]
        closest, yaw = min(headings, key=lambda item: math.dist(item[0], location))
        if math.dist(closest, location) <= 5:
            result[chunk["slot"]] = yaw + 180 * chunk["flip"]
    return result


def road_routes(chunks, hero, yaws):
    if hero is None:
        return {}
    origin = chunks[0]["location"]
    grid = {}
    for chunk in chunks:
        kind = re.split(r"_Biom", chunk["road"], maxsplit=1)[0]
        if kind not in PORTS or chunk["slot"] not in yaws:
            continue
        location = chunk["location"][:2]
        turns = round(yaws[chunk["slot"]] / 90) % 4
        ports = {(x, y) if turns == 0 else (-y, x) if turns == 1 else (-x, -y) if turns == 2 else (y, -x)
                 for x, y in PORTS[kind]}
        cell = tuple(round((value - start) / TILE) for value, start in zip(location, origin))
        grid[cell] = (chunk, ports)
    if not grid:
        return {}
    start = min(grid, key=lambda cell: math.dist(hero[:2], grid[cell][0]["location"][:2]))
    offset = math.dist(hero[:2], grid[start][0]["location"][:2])
    if offset > TILE * 1.75:
        return {}
    visited = {}
    queue = [(offset, start, start)]
    while queue:
        distance, cell, previous = heapq.heappop(queue)
        if cell in visited:
            continue
        visited[cell] = (distance, previous)
        for dx, dy in grid[cell][1]:
            neighbor = (cell[0] + dx, cell[1] + dy)
            if neighbor in grid and neighbor not in visited and (-dx, -dy) in grid[neighbor][1]:
                heapq.heappush(queue, (distance + TILE, neighbor, cell))
    result = {}
    for cell, (distance, _) in visited.items():
        destination = grid[cell][0]
        route = []
        while True:
            route.append(road_point(grid[cell][0]))
            if cell == start:
                break
            cell = visited[cell][1]
        result[destination["slot"]] = {"distance": round(distance / 100), "route": route[::-1]}
    return result


def road_point(chunk):
    x, y, _ = chunk["location"]
    return {"road": chunk["road"], "x": round(x / 100), "y": round(y / 100)}


def poi_anchors(stock, chunks, yaws):
    from build_stock_tiles import read_tile

    roads = {chunk["road"] for chunk in chunks if chunk["slot"] in yaws}
    data = read_base_assets(stock, {}, select=lambda key: key.rsplit("/", 1)[-1].rsplit(".", 1)[0] in roads
                            and key.endswith((".umap", ".uexp")))
    anchors = {}
    for road in roads:
        headers = [key for key in data if key.endswith("/" + road + ".umap")]
        if len(headers) != 1 or headers[0][:-5] + ".uexp" not in data:
            continue
        name = headers[0]
        tile = read_tile(CookedBlueprint(data[name], data[name[:-5] + ".uexp"]), name, {}, {})
        if tile and len(tile["anchors"]) == 1:
            x, y, *_ = tile["anchors"][0]
            anchors[road] = (x + tile["origin"][0], y + tile["origin"][1])
    result = {}
    for chunk in chunks:
        if chunk["road"] not in anchors or chunk["slot"] not in yaws:
            continue
        x, y = anchors[chunk["road"]]
        yaw = math.radians(yaws[chunk["slot"]])
        c, s = math.cos(yaw), math.sin(yaw)
        origin_x, origin_y, _ = chunk["location"]
        result[chunk["slot"]] = {"x": round(origin_x / 100 + x * c - y * s),
                                  "y": round(origin_y / 100 + x * s + y * c)}
    return result


def inspect_save(data, stock):
    template, chunks, hero, _ = read_world(data)
    yaws = chunk_yaws(stock, template, chunks)
    routes = road_routes(chunks, hero, yaws)
    assigned = [c for c in chunks if POI.fullmatch(c["place"]) and 1 <= int(c["place"][-2:]) <= 99]
    anchors = poi_anchors(stock, assigned, yaws)
    slots = [{"slot": c["slot"], **road_point(c), "place": c["place"],
              "anchor": anchors.get(c["slot"]),
              **routes.get(c["slot"], {"distance": None, "route": []})}
             for c in assigned]
    if not slots:
        raise ValueError("This save has no assigned roadside POIs.")
    return sorted(slots, key=lambda row: (row["distance"] is None, row["distance"] or 0, row["slot"]))


def inspect_with_pak(data, stock, pak):
    slots = inspect_save(data, stock)
    maps = pak_places(pak)
    available = {row["slot"] for row in maps}
    missing = sorted({row["place"] for row in slots if int(row["place"][-2:]) >= 23} - available)
    return {"maps": maps, "slots": slots, "missing": missing}


def rewrite_save(data, assignments, maps):
    _, chunks, _, history = read_world(data)
    original = {c["slot"]: c["place"] for c in chunks if POI.fullmatch(c["place"])}
    pending = {item["slot"]: item["place"] for item in assignments}
    if not pending or len(pending) != len(assignments) or len(set(pending.values())) != len(pending):
        raise ValueError("Assign each custom POI and road slot at most once.")
    if not pending.keys() <= original.keys() or not set(pending.values()) <= set(maps):
        raise ValueError("An assignment refers to an unavailable road slot or custom POI.")
    if len(set(original.values())) != len(original):
        raise ValueError("This save has duplicate POI names. Its assignments cannot be safely moved.")
    result = dict(original)
    for slot, name in pending.items():
        existing = next((i for i, value in result.items() if value == name), None)
        if existing is not None:
            result[existing] = result[slot]
        result[slot] = name
    # Explicit assignments take priority if two moves form a cycle.
    if any(result[slot] != name for slot, name in pending.items()):
        raise ValueError("The requested POI movements conflict.")
    changes = {slot: name for slot, name in result.items() if name != original[slot]}
    if not changes:
        raise ValueError("These POIs are already in their selected slots.")
    replaced = {original[slot]: name for slot, name in changes.items()}
    output = bytearray(data)
    for slot, name in changes.items():
        tag = chunks[slot]["tag"]
        before, after = disk_string(original[slot]), disk_string(name)
        if data[tag.value:tag.end] != before or len(before) != len(after):
            raise ValueError("Unexpected saved roadside POI encoding.")
        output[tag.value:tag.end] = after
    if history:
        (count,) = unpack("i", data, history.value)
        at = history.value + 4
        if not 0 <= count <= 256:
            raise ValueError("Unexpected saved POI history count.")
        for _ in range(count):
            name, end = fstring(data, at, history.end)
            if name in replaced:
                value = disk_string(replaced[name])
                if len(value) != end - at:
                    raise ValueError("Unexpected saved POI history encoding.")
                output[at:end] = value
            at = end
        if at != history.end:
            raise ValueError("Unexpected saved POI history size.")
    return bytes(output)
