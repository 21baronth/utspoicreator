"""Inspect and rewrite existing roadside POI assignments in UE4.27 saves."""
from dataclasses import dataclass
import heapq
import math
import re
import struct
from pathlib import PurePath
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

from PakKit import CookedBlueprint, disk_string, pack, read_base_assets, unpack
from cooked_properties import name_at, property_list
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
    size_at: int = 0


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
    size_at = at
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
    return name, Tag(kind, inner, at, end, flag, size_at), end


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


def save_tag(name, kind, body, extra=b""):
    return disk_string(name) + disk_string(kind) + pack("ii", len(body), 0) + extra + b"\0" + body


def save_struct(name, kind, body, guid=bytes(16)):
    return save_tag(name, "StructProperty", body, disk_string(kind) + guid)


def save_transform(name, point, quat, scale=(1, 1, 1)):
    pose = (save_struct("Rotation", "Quat", pack("4f", *quat))
            + save_struct("Translation", "Vector", pack("3f", *point))
            + save_struct("Scale3D", "Vector", pack("3f", *scale)) + disk_string("None"))
    return save_struct(name, "Transform", pose)


def read_world(data, *, metadata=None):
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
    if metadata is not None:
        metadata.update(state)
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


def template_headings(stock, template, *, roles=None):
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
        if roles is not None:
            body = payload_at(package, row[0])
            props, _ = property_list(package, body)
            kind = props.get("ChunkType")
            roles[location] = name_at(package, body, kind.value) if kind else "ROAD"
        rotation = root.get("RelativeRotation", (0, 0, 0))[1] + cube.get("RelativeRotation", (0, 0, 0))[1]
        result.append((location, rotation))
    return result


def chunk_yaws(stock, template, chunks, *, roles=None):
    kinds = {} if roles is not None else None
    headings = template_headings(stock, template, roles=kinds)
    if not headings:
        return {}
    result = {}
    for chunk in chunks:
        location = chunk["location"][:2]
        closest, yaw = min(headings, key=lambda item: math.dist(item[0], location))
        if math.dist(closest, location) <= 5:
            result[chunk["slot"]] = yaw + 180 * chunk["flip"]
            if roles is not None:
                roles[chunk["slot"]] = kinds[closest]
    return result


def road_grid(chunks, yaws):
    origin = chunks[0]["location"]
    grid = {}
    for chunk in chunks:
        kind = chunk["road"].upper().split("_BIOM", 1)[0]
        if kind not in PORTS or chunk["slot"] not in yaws:
            continue
        location = chunk["location"][:2]
        turns = round(yaws[chunk["slot"]] / 90) % 4
        ports = {(x, y) if turns == 0 else (-y, x) if turns == 1 else (-x, -y) if turns == 2 else (y, -x)
                 for x, y in PORTS[kind]}
        cell = tuple(round((value - start) / TILE) for value, start in zip(location, origin))
        grid[cell] = (chunk, ports)
    return grid


def neighbors(grid, cell):
    for dx, dy in grid[cell][1]:
        neighbor = (cell[0] + dx, cell[1] + dy)
        if neighbor in grid and (-dx, -dy) in grid[neighbor][1]:
            yield neighbor


def road_routes(chunks, hero, yaws):
    grid = road_grid(chunks, yaws)
    if not grid or hero is None:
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
        for neighbor in neighbors(grid, cell):
            if neighbor not in visited:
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


def road_instructions(route, anchor):
    steps = []
    for index, point in enumerate(route):
        if index == len(route) - 1:
            instruction = "Reach the destination road"
        else:
            following = route[index + 1]
            dx, dy = following["x"] - point["x"], following["y"] - point["y"]
            heading = f"{dx:+} m along X" if abs(dx) > abs(dy) else f"{dy:+} m along Y"
            if index == 0:
                maneuver = "Follow the road"
            else:
                previous = route[index - 1]
                turn = (point["x"] - previous["x"]) * dy - (point["y"] - previous["y"]) * dx
                maneuver = "Turn right" if turn > 0 else "Turn left" if turn < 0 else "Continue straight"
            instruction = f"{maneuver} toward {following['road']} ({heading})"
        steps.append({**point, "instruction": instruction})
    approach = None
    if anchor and len(route) >= 2 and route[-1]["road"].upper().startswith("ROAD_"):
        last, prior = route[-1], route[-2]
        dx, dy = last["x"] - prior["x"], last["y"] - prior["y"]
        length = math.hypot(dx, dy)
        if length:
            ax, ay = anchor["x"] - last["x"], anchor["y"] - last["y"]
            across = (dx * ay - dy * ax) / length
            along = round((dx * ax + dy * ay) / length)
            if abs(across) >= 5:
                station = f"about {abs(along)} m {'past' if along > 0 else 'before'} the road center" if abs(along) >= 5 else "near the road center"
                approach = f"Look {'right' if across > 0 else 'left'} on approach, {station}."
    return steps, approach


def roadside_start(tile, *, with_heading=False):
    """Choose a road center sample outside the footprint of the streamed POI."""
    x, y = tile["anchors"][0][:2]
    candidates = []
    for strip in tile["roads"]:
        for row in strip:
            u, v, z = ((a+b)/2 for a, b in zip(row[:3], row[3:]))
            distance = math.hypot(u-x, v-y)
            if 40 <= distance <= 160 and max(abs(u), abs(v)) <= 374 and math.isfinite(z):
                # The left-to-right edge is perpendicular to the driving direction.
                dx, dy = row[3]-row[0], row[4]-row[1]
                tangent = math.atan2(-dx, dy) if math.hypot(dx, dy) > 1 else None
                candidates.append((distance, u, v, z, tangent))
    if not candidates:
        return None
    best = min(candidates, key=lambda item: item[:4])
    return best if with_heading else best[:4]


def terrain_walk_start(tile):
    """Estimate an on-foot approach when a road has no usable spline data."""
    ground = tile.get("ground")
    if not ground:
        return None
    x, y, z, angle = tile["anchors"][0]
    # Outside a centered 45 x 60 m lot even at a corner. Prefer the approach
    # facing the road. Reject holes, large steps, cliffs and nearby props.
    for offset in (0, 20, -20, 40, -40, 60, -60, 90, -90):
        direction = math.radians(angle+offset)
        for distance in (44, 50, 56, 64):
            u = round(x + distance*math.cos(direction))
            v = round(y + distance*math.sin(direction))
            if max(abs(u), abs(v)) > 368:
                continue
            if any(math.hypot(u-m[1], v-m[2]) < 12*max(1, abs(m[5]), abs(m[6])) for m in tile["meshes"]):
                continue
            heights = [ground(u+i,v+j) for i in range(-2,3) for j in range(-2,3)]
            if any(h is None or not math.isfinite(h) for h in heights):
                continue
            if max(heights)-min(heights) <= .55 and abs(heights[12]-z) < 4:
                return math.hypot(u-x,v-y), u, v, max(heights), None
    return None


def poi_anchors(stock, chunks, yaws, *, precise=False):
    from build_stock_tiles import read_tile

    # Tunnel transitions save ROAD_BIOM3_... while stock packages use ROAD_Biom3_...
    # Preserve the serialized name and only normalize lookup keys.
    roads = {chunk["road"].casefold() for chunk in chunks if chunk["slot"] in yaws}
    data = read_base_assets(stock, {}, select=lambda key: key.rsplit("/", 1)[-1].rsplit(".", 1)[0].casefold() in roads
                            and key.endswith((".umap", ".uexp")))
    anchors = {}
    for road in roads:
        headers = [key for key in data if key.casefold().endswith("/" + road + ".umap")]
        if len(headers) != 1 or headers[0][:-5] + ".uexp" not in data:
            continue
        name = headers[0]
        tile = read_tile(CookedBlueprint(data[name], data[name[:-5] + ".uexp"]), name, {}, {},
                         probe_ground=not precise)
        if tile and len({tuple(a) for a in tile["anchors"]}) == 1:
            start = None if precise else roadside_start(tile, with_heading=True)
            estimated = False
            if not precise and not start:
                start = terrain_walk_start(tile)
                estimated = bool(start)
            anchors[road] = (*tile["anchors"][0], tile["origin"], start, estimated)
    result = {}
    for chunk in chunks:
        key = chunk["road"].casefold()
        if key not in anchors or chunk["slot"] not in yaws:
            continue
        x, y, z, heading, origin, start, estimated = anchors[key]
        yaw = math.radians(yaws[chunk["slot"]])
        c, s = math.cos(yaw), math.sin(yaw)
        origin_x, origin_y, origin_z = chunk["location"]
        def world(a, b):
            u, v = a + origin[0], b + origin[1]
            return origin_x/100 + u*c - v*s, origin_y/100 + u*s + v*c
        ax, ay = world(x, y)
        if precise:
            result[chunk["slot"]] = (ax*100, ay*100, origin_z + z*100, yaw + math.radians(heading))
            continue
        anchor = {"x": round(ax), "y": round(ay)}
        if start:
            distance, u, v, z, tangent = start
            px, py = world(u, v)
            anchor["onFoot"] = {"x": px, "y": py, "z": origin_z/100 + z + 1.65,
                                "yaw": math.atan2(ay-py, ax-px), "distance": round(distance)}
            if estimated:
                anchor["onFoot"]["terrainEstimate"] = True
            if tangent is not None:
                anchor["roadYaw"] = tangent + yaw
        result[chunk["slot"]] = anchor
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
    for slot in slots:
        slot["route"], slot["approach"] = road_instructions(slot["route"], slot["anchor"])
    if not slots:
        raise ValueError("This save has no assigned roadside POIs.")
    return sorted(slots, key=lambda row: (row["distance"] is None, row["distance"] or 0, row["slot"]))


def inspect_world(data, stock):
    """Read-only survey. Tunnel directions come from template actors, not randomized END map suffixes."""
    state, roles = {}, {}
    template, chunks, hero, history = read_world(data, metadata=state)
    yaws = chunk_yaws(stock, template, chunks, roles=roles)
    grid = road_grid(chunks, yaws)
    links = {row["slot"]: sorted(grid[n][0]["slot"] for n in neighbors(grid, cell))
             for cell, (row, _) in grid.items()}

    def strings(tag):
        if not tag:
            return []
        if tag.end-tag.value < 4:
            raise ValueError("Invalid saved world list.")
        count, = unpack("i", data, tag.value)
        if not 0 <= count <= 256:
            raise ValueError("Invalid saved world list length.")
        at, result = tag.value+4, []
        for _ in range(count):
            name, at = fstring(data, at, tag.end)
            result.append(name)
        if at != tag.end:
            raise ValueError("Unexpected saved world list data.")
        return result

    biome = field(state, "BiomeName", "StrProperty", optional=True)
    loop = field(state, "WorldLoopNumber_Current", "IntProperty", optional=True)
    exits = strings(field(state, "EndsToGo", "ArrayProperty", "StrProperty", optional=True))
    if loop and loop.end-loop.value != 4:
        raise ValueError("Invalid world loop counter.")
    survey = []
    for chunk in chunks:
        i = chunk["slot"]
        role = roles.get(i, "UNKNOWN")
        entry = dict(road_point(chunk), slot=i, role=role, place=chunk["place"],
                     flip=chunk["flip"], yaw=yaws.get(i), links=links.get(i, []))
        if role in ("ENDF", "ENDL", "ENDR"):
            index = ("ENDF", "ENDL", "ENDR").index(role)
            entry["direction"] = ("Forward", "Left", "Right")[index]
            entry["destination"] = exits[index] if index < len(exits) else None
        survey.append(entry)
    return dict(template=template, biome=text_value(data, biome) if biome else None,
                loop=unpack("i",data,loop.value)[0] if loop else 0,
                excluded=strings(history) if history else None, chunks=survey,
                player={"x":round(hero[0]/100),"y":round(hero[1]/100)} if hero else None)


def inspect_with_pak(data, stock, pak):
    slots = inspect_save(data, stock)
    maps = pak_places(pak)
    available = {row["slot"] for row in maps}
    missing = sorted({row["place"] for row in slots if int(row["place"][-2:]) >= 23} - available)
    template, _, hero, _ = read_world(data)
    return {"maps": maps, "slots": slots, "missing": missing, "world": template, "atlas": inspect_world(data,stock),
            "player": {"x": round(hero[0]/100), "y": round(hero[1]/100)} if hero else None}


def rewrite_save(data, assignments, maps, *, allow_unchanged=False):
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
        if allow_unchanged:
            return data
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


def position_hero(data, start):
    """Move only the copied player's translation and orientation for an on-foot test."""
    top, _ = fields(data, data.index(SAVE_CLASS) + len(SAVE_CLASS), len(data))
    hero = field(top, "SavedHero", "StructProperty")
    player, _ = fields(data, hero.value, hero.end)
    transform = field(player, "HeroPosition", "StructProperty", "Transform")
    pose, _ = fields(data, transform.value, transform.end)
    location = field(pose, "Translation", "StructProperty", "Vector")
    rotation = field(pose, "Rotation", "StructProperty", "Quat")
    vector(data, location)
    if rotation.end-rotation.value != 16:
        raise ValueError("This save does not have a supported player orientation.")
    result = bytearray(data)
    heading = start["yaw"]/2
    struct.pack_into("<3f", result, location.value, *(100 * start[k] for k in ("x", "y", "z")))
    struct.pack_into("<4f", result, rotation.value, 0, 0, math.sin(heading), math.cos(heading))
    return bytes(result)


@dataclass(frozen=True)
class Checkpoint:
    data: bytes
    save_name: str
    pak_name: str
    card: str
    summary: dict

    def write(self, output, pak):
        with ZipFile(output, "w", ZIP_DEFLATED) as archive:
            archive.write(pak, f"PAKs/{self.pak_name}", compress_type=ZIP_STORED)
            archive.writestr(f"SaveGames/{self.save_name}", self.data)
            archive.writestr("PLAYTEST.txt", self.card)


def prepare_playtest(data, stock, pak, save_name, pak_name, place, assignments=(), *, on_foot=False):
    """Roll spawners once. The review, temporary game and ZIP share this checkpoint."""
    for filename, extension in ((save_name, ".sav"), (pak_name, ".pak")):
        if (not isinstance(filename, str) or PurePath(filename).suffix.casefold() != extension
                or any(char in filename for char in '/\\:\n\r\0') or len(filename) > 255):
            raise ValueError(f"Choose a file with a valid {extension} filename.")
    maps = {row["slot"]: row["name"] for row in pak_places(pak)}
    if place not in maps:
        raise ValueError("The selected POI is missing from the custom PAK.")
    slots = inspect_save(data, stock)
    assignments = list(assignments)
    destination = next((item["slot"] for item in assignments if item["place"] == place), None)
    if destination is None:
        claimed = {item["slot"] for item in assignments}
        selected = next((slot for slot in slots if slot["place"] == place and slot["slot"] not in claimed), None)
        if selected is None:
            selected = next((slot for slot in slots if slot["distance"] is not None and slot["slot"] not in claimed
                             and int(slot["place"][-2:]) <= 22), None)
        if selected is None:
            raise ValueError("No connected stock road slot is free. Assign a road to this POI first.")
        destination = selected["slot"]
        assignments.append({"slot": destination, "place": place})
    from save_loot import prepare_save
    objects = {}
    edited, added = prepare_save(data, stock, pak, assignments, maps, report=objects)
    _, chunks, _, _ = read_world(edited)
    missing = sorted({chunk["place"] for chunk in chunks if POI.fullmatch(chunk["place"])
                      and int(chunk["place"][-2:]) >= 23} - maps.keys())
    if missing:
        raise ValueError("The selected PAK is missing maps used by this save: " + ", ".join(missing))

    original_slots = slots
    assigned_ids = {item["slot"] for item in assignments}
    start = None
    if on_foot:
        target = next(slot for slot in slots if slot["slot"] == destination)
        start = (target["anchor"] or {}).get("onFoot")
        if not start:
            raise ValueError("No reliable starting point on this road. Queue a different road or disable the on-foot start.")
        edited = position_hero(edited, start)
        slots = inspect_save(edited, stock)
    checkpoints = []
    slots_by_id = {slot["slot"]: slot for slot in slots}
    for item in assignments:
        slot_id, map_id = item["slot"], item["place"]
        checkpoints.append({**slots_by_id[slot_id], "place": map_id, "name": maps[map_id]})
    primary = next(checkpoint for checkpoint in checkpoints if checkpoint["slot"] == destination)
    affected = []
    for row in original_slots:
        before, after = row["place"], chunks[row["slot"]]["place"]
        if before != after or row["slot"] in assigned_ids:
            affected.append({"slot": row["slot"], "road": row["road"], "before": before, "after": after})
    changes = [f"Road {r['slot']} · {r['road']} · {r['before']} → {r['after']}" for r in affected]
    changes.append(f"Added {added} loot items to this checkpoint. Existing items were preserved.")
    if objects:
        changes.extend([f"Cars added {objects['cars']} · Trailers added {objects['trailers']} · "
                        f"Vending machines added {objects['vending']} · Buried secrets added {objects['secrets']}",
                        *objects["notes"]])
    lines = [
        "UNDER the SAND POI playtest", "",
        f"Start with {primary['name']} ({place}) on {primary['road']}.", "",
        *changes, "",
        "1. Close the game and back up the matching save slot and any PAK this ZIP replaces.",
        f"2. Copy PAKs/{pak_name} beside the stock PAK in UnderTheSandREDUX/Content/Paks.",
        f"3. Copy SaveGames/{save_name} to the game's Saved/SaveGames folder using its included filename.",
        (f"4. Load the slot on foot about {start['distance']} m from the POI, facing it. Vehicles stay behind."
         if start else "4. Load that save slot. Use the route below to drive from its saved position."),
        "5. To repeat the same test after driving, close the game and restore the save from this ZIP.", "",
    ]
    for checkpoint in [primary, *(row for row in checkpoints if row is not primary)]:
        lines.extend([
            f"{checkpoint['name']} ({checkpoint['place']}) on {checkpoint['road']} · save road slot {checkpoint['slot']}",
            f"Road center X {checkpoint['x']} m, Y {checkpoint['y']} m.",
        ])
        if (anchor := checkpoint["anchor"]) is not None:
            lines.append(f"POI attachment X {anchor['x']} m, Y {anchor['y']} m.")
        if start and checkpoint is primary:
            if start.get("terrainEstimate"):
                lines.append("Estimated terrain start. Check for obstacles and uneven ground before moving.")
            lines.extend([f"On-foot start X {start['x']:.1f} m, Y {start['y']:.1f} m. Walk toward the POI.", ""])
            continue
        if checkpoint["distance"] is None:
            lines.append("No connected route was resolved from the saved player position.")
        else:
            lines.append(f"Approximate distance to road center: {checkpoint['distance']:,} m.")
            for i, step in enumerate(checkpoint["route"], 1):
                lines.append(f"{i}. {step['road']} at X {step['x']} m, Y {step['y']} m. {step['instruction']}.")
        if checkpoint["approach"]:
            lines.append(checkpoint["approach"])
        lines.append("")
    summary = {"place": place, "name": primary["name"], "road": primary["road"], "slot": destination,
               "lootAdded": added, "objectsAdded": objects}
    if start:
        summary["walkDistance"] = start["distance"]
    return Checkpoint(edited, save_name, pak_name, "\n".join(lines),
                      {**summary, "changes": affected, "size": len(edited)})


def write_playtest_bundle(output, data, stock, pak, save_name, pak_name, place, assignments=(), *, on_foot=False):
    test = prepare_playtest(data, stock, pak, save_name, pak_name, place, assignments, on_foot=on_foot)
    test.write(output, pak)
    return {k: v for k, v in test.summary.items() if k not in ("changes", "size")}
