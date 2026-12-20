"""Populate copied survival checkpoints. LoadFromSave restores SavedItems without rolling spawners."""
import hashlib
import math
import struct

from build_stock_tiles import fields as cooked_fields
from PakKit import CookedBlueprint, disk_string, pack, read_base_assets, unpack
from playable_pak import CONTENT, EXTERNAL, mod_index, payload_at, property_list, read_manifest
from save_pois import (SAVE_CLASS, chunk_yaws, field, fields, poi_anchors, read_world,
                       rewrite_save, save_tag, save_transform, tag_at, text_value, vector)
from save_objects import SECRET, populate_objects
from stock_reader import exports


def spawners(c, markers=None):
    """Only actors in the level list are live. Removed template exports still exist."""
    rows = {row[0]: row for row in exports(c)}

    def kind(i):
        ref = rows[i][3]
        return c.imports[-ref-1] if ref < 0 else ""

    def props(i):
        return cooked_fields(c.exports, c.names, rows[i][7])[0]

    level = next(i for i in rows if kind(i) == "Level")
    body = payload_at(c, level)
    at = property_list(c, body)[1] + 12
    count, = unpack("i", body, at)
    if not 0 <= count <= len(rows):
        raise ValueError("Invalid POI actor list.")
    kinds = {asset.split(".")[-1] for asset in EXTERNAL} | {SECRET}
    for actor in unpack(f"{count}i", body, at + 4):
        if not actor:
            continue
        cls = kind(actor)
        if cls in kinds and markers is not None:
            root = props(props(actor)["RootComponent"])
            if root.get("AttachParent"):
                raise ValueError("Unsupported attached POI spawner.")
            markers.append((cls, root.get("RelativeLocation", (0, 0, 0)),
                            root.get("RelativeRotation", (0, 0, 0)), root.get("RelativeScale3D", (1, 1, 1))))
        if cls != "BP_ItemSpawner_C":
            continue
        item = props(actor)
        root = props(item["RootComponent"])
        ref = item["ItemToSpawn"]
        if not -len(c.imports) <= ref < 0 or root.get("AttachParent"):
            raise ValueError("Unsupported item spawner reference.")
        outer, = unpack("i", c.header, unpack("i", c.header, 69)[0] + 28*(-ref-1) + 16)
        if not -len(c.imports) <= outer < 0:
            raise ValueError("Unsupported item package.")
        path, name = c.imports[-outer-1], c.imports[-ref-1]
        number, = unpack("i", c.header, unpack("i", c.header, 69)[0] + 28*(-outer-1) + 24)
        if number:
            path += f"_{number-1}"
        if not path.startswith("/Game/_ITEMS/") or name != path.split("/")[-1] + "_C":
            raise ValueError("Expected a stock loot item.")
        yield (path + "." + name, root.get("RelativeLocation", (0, 0, 0)),
               root.get("RelativeRotation", (0, 0, 0)), item.get("AlwaysSpawn", False))


def loot_roll(pak, places, more, markers):
    _, manifest = read_manifest(pak)
    supported = {m["slot"] for m in manifest.get("maps", [])}
    for place in sorted(places & supported):
        stem = CONTENT + "_MAPS/_PLACES/" + place
        a, b = stem + ".umap", stem + ".uexp"
        _, assets = mod_index(pak, {a, b})
        try:
            items = list(spawners(CookedBlueprint(assets[a], assets[b]), markers.setdefault(place, [])))
        except (IndexError, KeyError, StopIteration, RuntimeError, struct.error) as exc:
            raise ValueError(f"Could not read item spawners for {place}.") from exc
        fixed = [item for item in items if item[-1]]
        pool = [item for item in items if not item[-1]]
        # BP_ChunkSpawner uses index <= length / divisor after shuffling.
        # Stable ordering keeps repeated exports of a checkpoint reproducible.
        pool.sort(key=lambda item: hashlib.sha256(repr((place, item)).encode()).digest())
        yield place, fixed + pool[:1 + len(pool)//(2 if more else 3)]


def item_catalog(stock, classes):
    """Resolve category spawners to actual child classes before the game loads the save."""
    paths = {cls: CONTENT + cls.split(".")[0].removeprefix("/Game/") for cls in classes}
    parents = {cls.split(".")[-1]: cls for cls in classes if cls.split(".")[-1].startswith("_ITEM_")}
    folders = {paths[cls].rsplit("/", 1)[0] for cls in parents.values()}
    children = {cls: [] for cls in parents.values()}
    def candidate(key):
        folder, _, name = key.rpartition("/")
        return folder in folders and name.startswith("ITEM_") and name.endswith((".uasset", ".uexp"))

    assets = read_base_assets(stock, {path + ext: None for path in paths.values()
                                      for ext in (".uasset", ".uexp")}, select=candidate if folders else None)
    for key in assets:
        if candidate(key) and key.endswith(".uasset"):
            path = key[:-7]
            name = path.rsplit("/", 1)[-1] + "_C"
            c = CookedBlueprint(assets[key], assets[path + ".uexp"])
            sup = next((r[4] for r in exports(c) if r[1] == name), 0)
            parent = parents.get(c.imports[-sup-1]) if sup < 0 else None
            if parent:
                cls = "/Game/" + path[len(CONTENT):] + "." + name
                children[parent].append(cls)
                paths[cls] = path
    defaults = {}
    for cls, path in paths.items():
        c = CookedBlueprint(assets[path + ".uasset"], assets[path + ".uexp"])
        name = "Default__" + cls.split(".")[-1]
        ref = next((row[0] for row in exports(c) if row[1] == name), None)
        if ref is None:
            raise ValueError(f"Missing item defaults for {cls}.")
        body = payload_at(c, ref)
        params = property_list(c, body)[0].get("Parameters_Current")
        if params:
            defaults[cls] = bytes(body[params.value:params.end])
    for parent, options in children.items():
        if not options:
            raise ValueError(f"No stock variants found for {parent}.")
        options.sort()
        for cls in options:
            defaults.setdefault(cls, defaults.get(parent, bytes(8)))
    return defaults, children


def world_pose(anchor, location, rotation):
    ax, ay, az, heading = anchor
    x, y, z = location
    c, s = math.cos(heading), math.sin(heading)
    point = (ax + x*c - y*s, ay + x*s + y*c, az + z)
    pitch, yaw, roll = map(math.radians, rotation)
    p, y, r = pitch/2, (heading + yaw)/2, roll/2
    sp, sy, sr = map(math.sin, (p, y, r))
    cp, cy, cr = map(math.cos, (p, y, r))
    quat = (cr*sp*sy - sr*cp*cy, -cr*sp*cy - sr*cp*sy,
            cr*cp*sy - sr*sp*cy, cr*cp*cy + sr*sp*sy)
    if not all(math.isfinite(v) for v in (*point, *quat)):
        raise ValueError("Invalid loot transform.")
    return point, quat


def saved_item(cls, point, quat, params):
    # Tagged STR_SaveItems fields. Omitted attachment and hand fields use game defaults.
    return (save_tag("ItemClass_2_DA1982A84863CC77F7F0F9A489FBDA47", "ObjectProperty", disk_string(cls))
            + save_transform("Transform_5_39C777544B4D84E651FBDEBBF705CAE8", point, quat)
            + save_tag("Parameters_Current_37_3F5E52A44F771294121879B966A7511B", "MapProperty", params,
                       disk_string("StrProperty") + disk_string("IntProperty"))
            + save_tag("PaintedColor_40_38C6744C4B06A0CAE77E37A59749292D", "StrProperty", disk_string("none"))
            + disk_string("None"))


def seed_loot(data, stock, pak, slots, *, preview=False, report=None):
    """Return the copy and loose item count. Report other object changes separately."""
    template, chunks, _, _ = read_world(data)
    targets = [ch for ch in chunks if ch["slot"] in slots]
    top, _ = fields(data, data.index(SAVE_CLASS) + len(SAVE_CLASS), len(data))
    settings = field(top, "GameplaySettings", "StructProperty", optional=True)
    more = settings and field(fields(data, settings.value, settings.end)[0],
                              "MoreItems", "StrProperty", optional=True)
    markers = {}
    rolls = dict(loot_roll(pak, {ch["place"] for ch in targets}, more and text_value(data, more) == "1", markers))
    targets = [ch for ch in targets if rolls.get(ch["place"]) or markers.get(ch["place"])]
    if not targets:
        return data, 0
    anchors = poi_anchors(stock, targets, chunk_yaws(stock, template, chunks), precise=True)
    if any(ch["slot"] not in anchors for ch in targets):
        raise ValueError("Cannot locate spawners on this road. Choose a road with a known POI entrance.")
    points, secrets = [], []
    for ch in targets:
        for kind, loc, rot, scale in markers[ch["place"]]:
            point, quat = world_pose(anchors[ch["slot"]], loc, rot)
            if kind == SECRET:
                secrets.append((point, quat, scale))
            else:
                points.append((kind, point, quat))
    if points or secrets:
        data = populate_objects(data, stock, points, preview, report, secrets=secrets)
        if not any(rolls.values()):
            return data, 0
        top, _ = fields(data, data.index(SAVE_CLASS) + len(SAVE_CLASS), len(data))
    array = field(top, "SavedItems", "ArrayProperty", "StructProperty")
    count, = unpack("i", data, array.value)
    _, entries, end = tag_at(data, array.value + 4, array.end)
    if not entries or entries.inner != "STR_SaveItems" or end != array.end or not 0 <= count <= 100000:
        raise ValueError("Unexpected saved item list.")
    at = entries.value
    existing = {}
    for _ in range(count):
        row, at = fields(data, at, entries.end)
        cls = text_value(data, field(row, "ItemClass", "ObjectProperty"))
        pose = field(row, "Transform", "StructProperty", "Transform")
        xyz = field(fields(data, pose.value, pose.end)[0], "Translation", "StructProperty")
        existing.setdefault(cls, []).append(vector(data, xyz))
    if at != entries.end:
        raise ValueError("Unexpected data after the saved items.")
    params, variants = item_catalog(stock, {item[0] for items in rolls.values() for item in items})
    additions = []
    for ch in targets:
        for cls, location, rotation, _ in rolls[ch["place"]]:
            if cls in variants:
                choices = variants[cls]
                key = hashlib.sha256(repr((cls, location)).encode()).digest()
                cls = choices[int.from_bytes(key[:4], "little") % len(choices)]
            point, quat = world_pose(anchors[ch["slot"]], location, rotation)
            # Match each existing instance at most once, allowing for settling on the ground.
            nearby = existing.get(cls, [])
            match = next((i for i, pos in enumerate(nearby) if math.dist(pos, point) <= 50), None)
            if match is None:
                additions.append((cls, point, quat))
            else:
                nearby.pop(match)
    if not additions:
        return data, 0
    extra = b"".join(saved_item(*item, params.get(item[0], bytes(8))) for item in additions)
    if len(data) + len(extra) > 64*1024*1024 or count + len(additions) > 100000:
        raise ValueError("Too many items for this checkpoint.")
    out = bytearray(data)
    for tag in (array, entries):
        struct.pack_into("<i", out, tag.size_at, tag.end - tag.value + len(extra))
    struct.pack_into("<i", out, array.value, count + len(additions))
    out[array.end:array.end] = extra
    return bytes(out), len(additions)


def prepare_save(data, stock, pak, assignments, maps, *, report=None):
    """Include the other side of a swap when it is also a custom POI."""
    edited = rewrite_save(data, assignments, maps, allow_unchanged=True)
    slots = {row["slot"] for row in assignments}
    before = read_world(data)[1]
    for ch in read_world(edited)[1]:
        if ch["place"] != before[ch["slot"]]["place"]:
            slots.add(ch["slot"])
    return seed_loot(edited, stock, pak, slots, report=report)
