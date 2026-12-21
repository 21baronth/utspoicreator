"""Restore POI vehicles, vending machines and buried secrets in a survival checkpoint."""
import math
import struct

from PakKit import CookedBlueprint, disk_string, pack, read_base_assets, unpack
from playable_pak import CONTENT, SAND_SECRET, payload_at, property_list
from save_pois import (SAVE_CLASS, field, fields, fstring, save_struct, save_tag,
                       save_transform, tag_at, text_value, vector)
from stock_reader import exports

CAR = "BP_NewCarSpawner_C"
TRAILER = "BP_TrailerSpawner_C"
VENDING = "BP_ObjectSpawner_Vending_C"
SECRET = SAND_SECRET.split(".")[-1]
SECRET_CLASS = "/Game/_OBJECTS/SandSecret/BP_SandSecret.BP_SandSecret_C"
VENDING_CLASS = "/Game/_OBJECTS/Vendings/BP_Vending.BP_Vending_C"
TRAILER_CLASS = "/Game/_CARS/Trailers/Trailer_Small.Trailer_Small_C"
# The game omits empty lists. These are the struct IDs from the supported GVAS format.
ARRAYS = {
    "SavedCars": ("STR_SaveCars", "72ced62252bb6246b24b3b98e0f1a98b", "CarClass"),
    "SavedTrailers": ("STR_SaveTrailers", "1a173c4a4388704797057b702ebe57f6", "TrailerClass"),
    "SavedObjects": ("STR_SavedObjects", "d7d1ae10a2c8544d84a6a3a6fa2069f7", "ObjectClass"),
}
# The first car is available at the start. BP_NewCarSpawner expands the pool by loop.
MODELS = ((0, "Wrangel"), (2, "Cobra"), (4, "Farmer"), (8, "Varan"),
          (10, "Sparrow"), (14, "Hamster"), (16, "Bear"))
END = disk_string("None")


def object_array(name, kind, guid, rows):
    body = pack("i", len(rows)) + save_struct(name, kind, b"".join(rows), bytes.fromhex(guid))
    return save_tag(name, "ArrayProperty", body, disk_string("StructProperty"))


def read_list(data, top, name):
    kind, _, key = ARRAYS[name]
    array = field(top, name, "ArrayProperty", "StructProperty", optional=True)
    if not array:
        return [], None
    count, = unpack("i", data, array.value)
    _, entries, end = tag_at(data, array.value + 4, array.end)
    if not entries or entries.inner != kind or end != array.end or not 0 <= count <= 100000:
        raise ValueError(f"Unexpected {name} array.")
    at = entries.value
    rows = []
    for _ in range(count):
        row, at = fields(data, at, entries.end)
        cls = text_value(data, field(row, key, "ObjectProperty"))
        pose = field(row, "Transform", "StructProperty", "Transform")
        pos = field(fields(data, pose.value, pose.end)[0], "Translation", "StructProperty")
        rows.append((cls, vector(data, pos)))
    if at != entries.end:
        raise ValueError(f"Unexpected data after {name}.")
    return rows, (array, entries)


def append_rows(data, name, rows):
    top, end = fields(data, data.index(SAVE_CLASS) + len(SAVE_CLASS), len(data))
    existing, tags = read_list(data, top, name)
    if len(existing) + len(rows) > 100000:
        raise ValueError("Too many saved objects.")
    if not tags:
        if data[end-len(END):end] != END:
            raise ValueError("No save terminator found.")
        at = end - len(END)
        kind, guid, _ = ARRAYS[name]
        return data[:at] + object_array(name, kind, guid, rows) + data[at:]
    array, entries = tags
    extra = b"".join(rows)
    result = bytearray(data)
    for tag in tags:
        struct.pack_into("<i", result, tag.size_at, tag.end - tag.value + len(extra))
    struct.pack_into("<i", result, array.value, len(existing) + len(rows))
    result[array.end:array.end] = extra
    return bytes(result)


def int_parameter(name, key, value):
    body = pack("ii", 0, 1) + disk_string(key) + pack("i", value)
    return save_tag(name, "MapProperty", body, disk_string("StrProperty") + disk_string("IntProperty"))


def body_parts(stock, model, *, extra=()):
    """Fit the stock doors and lids for this model, without copying another vehicle's inventory."""
    prefix = CONTENT + "_ITEMS/Doors/" + model + "/ITEM_Car"
    assets = read_base_assets(stock, {}, select=lambda k: k.startswith(prefix) and k.endswith((".uasset", ".uexp")))
    parts = []
    for key in sorted(assets):
        if not key.endswith(".uasset"):
            continue
        stem = key[:-7]
        name = stem.split("/")[-1] + "_C"
        c = CookedBlueprint(assets[key], assets[stem + ".uexp"])
        ref = next((r[0] for r in exports(c) if r[1] == "Default__" + name), None)
        if not ref:
            raise ValueError(f"Missing vehicle part defaults for {name}.")
        body = payload_at(c, ref)
        p = property_list(c, body)[0]
        target = p["CanAttachToCars"]
        count, car = unpack("ii", body, target.value)
        if count != 1 or car >= 0 or c.imports[-car - 1] != f"CAR_{model}_C":
            continue
        if name.startswith("ITEM_CarHood_"):
            socket = "socHood"
        elif name.startswith("ITEM_CarTrunkDoor_"):
            socket = "socTrunkDoor"
        else:
            socket = c.names[unpack("i", body, p["CanAttachTo_Sockets"].value + 4)[0]]
        cls = "/Game/" + stem[len(CONTENT):] + "." + name
        parts.append(
            save_tag("ItemClass_12_A98048FA4554A1AC9055CEBDA096A678", "ObjectProperty", disk_string(cls))
            + int_parameter("Parameters_Current_20_C62674FA48B938F2EB0B9F9C49B2338C", "Durability", 100000)
            + save_tag("AttachedToSocket_13_B61F3D214E0F278BCE3FF9ACE30166FF", "NameProperty", disk_string(socket))
            + save_tag("PaintedColor_32_48E069B14CD3409E0B5718B6701FBC87", "StrProperty", disk_string("none"))
            + END)
    if not parts:
        raise ValueError(f"Missing stock body parts for {model}.")
    return object_array("AttachedItems_10_C4747DF641123533712A0DA8001E1009", "STR_SaveItems_Attachments",
                        "128b0f56e1551d4e9545645bc9f7c795", [*parts, *extra])


def car_class(model):
    return f"/Game/_CARS/{model}/CAR_{model}.CAR_{model}_C"


def discovered(data, top):
    hero = field(top, "SavedHero", "StructProperty")
    found = field(fields(data, hero.value, hero.end)[0], "FoundedCars", "ArrayProperty", "ObjectProperty", optional=True)
    result = {car_class("Pickup")}
    if found:
        count, = unpack("i", data, found.value)
        if not 0 <= count <= 4096:
            raise ValueError("Unexpected discovered car list.")
        at = found.value + 4
        for _ in range(count):
            name, at = fstring(data, at, found.end)
            result.add(name)
        if at != found.end:
            raise ValueError("Invalid discovered car list.")
    return result


def saved_object(cls, pose, params):
    return (save_tag("ObjectClass_14_42CD441E48BD77AD18EEB2BDEA4877DB", "ObjectProperty", disk_string(cls))
            + save_transform("Transform_12_7EE10DAF421D978EF5DFACBBA4FED98C", *pose)
            + save_tag("Parameters_Current_13_722E224F470A1BF485113C85CC651E26", "MapProperty", params,
                       disk_string("StrProperty") + disk_string("IntProperty")) + END)


def populate_objects(data, stock, points, preview, report, *, secrets=()):
    top, _ = fields(data, data.index(SAVE_CLASS) + len(SAVE_CLASS), len(data))
    world = field(top, "SavedWorld", "StructProperty")
    loop_tag = field(fields(data, world.value, world.end)[0], "WorldLoopNumber_Current", "IntProperty", optional=True)
    if loop_tag and loop_tag.end - loop_tag.value != 4:
        raise ValueError("Invalid world loop number.")
    loop = unpack("i", data, loop_tag.value)[0] if loop_tag else 0
    cars, _ = read_list(data, top, "SavedCars")
    trailers, _ = read_list(data, top, "SavedTrailers")
    objects, _ = read_list(data, top, "SavedObjects")
    car_positions = [p for _, p in cars]
    vehicles = car_positions + [p for _, p in trailers]
    machines = [p for cls, p in objects if cls == VENDING_CLASS]
    added = {key: [] for key in ARRAYS}
    notes = []

    def nearby(point, positions, radius):
        return any(math.dist(point, pos) < radius for pos in positions)

    def free(point):
        return not nearby(point, vehicles, 450) and not nearby(point, machines, 280)

    # The controller selects one candidate for each vehicle type across the world.
    car_sites = [(p, q) for kind, p, q in points if kind == CAR]
    if car_sites:
        known = discovered(data, top)
        present = {cls for cls, _ in cars}
        options = [name for level, name in MODELS if (preview or level <= loop)
                   and car_class(name) not in known | present]
        site = next(((p, q) for p, q in car_sites if free(p)), None)
        if any(nearby(p, car_positions, 300) for p, _ in car_sites):
            notes.append("Car already at a marker")
        elif not preview and present - known:
            notes.append("An undiscovered car is already in the world")
        elif not options:
            notes.append("No undiscovered car model available")
        elif not site:
            notes.append("Car space occupied")
        else:
            model = options[-1] if not preview else options[0]
            added["SavedCars"].append(
                save_tag("CarClass_9_AC17ED9B4DD88099A441D8A635C881CB", "ObjectProperty", disk_string(car_class(model)))
                + save_transform("Transform_5_D33B35484EFE5EC2CE57BC88E0EA620E", *site)
                + body_parts(stock, model)
                + save_struct("BodyColor_Color_17_EF27807F468AC76076FC8C94D7CA7BCB",
                              "LinearColor", pack("4f", .18, .18, .18, 1)) + END)
            vehicles.append(site[0])

    trailer_sites = [(p, q) for kind, p, q in points if kind == TRAILER]
    if trailer_sites:
        site = next(((p, q) for p, q in trailer_sites if free(p)), None)
        if trailers:
            notes.append("Trailer already in the world")
        elif loop < 3 and not preview:
            notes.append("Trailer unlocks at world loop 3")
        elif not site:
            notes.append("Trailer space occupied")
        else:
            added["SavedTrailers"].append(
                save_tag("TrailerClass_2_37C74B4344C6FD7CF20C5A86F0E086E9", "ObjectProperty", disk_string(TRAILER_CLASS))
                + save_transform("Transform_5_B892FA364212362DC52061B93CB90465", *site) + END)
            vehicles.append(site[0])

    blocked = 0
    for kind, point, quat in points:
        if kind != VENDING:
            continue
        if nearby(point, machines, 100) or nearby(point, vehicles, 280):
            blocked += 1
            continue
        params = pack("ii", 0, 1) + disk_string("Count") + pack("i", 3)
        added["SavedObjects"].append(saved_object(VENDING_CLASS, (point, quat), params))
        machines.append(point)
    if blocked:
        notes.append(f"Occupied vending spots skipped: {blocked}")
    vending_count = len(added["SavedObjects"])
    # A fresh BP_SandSecret uses an empty parameter map. The game writes ScaleZ
    # as the player digs. Leave saved records intact, including partial digs.
    existing = [p for cls, p in objects if cls == SECRET_CLASS]
    for point, quat, scale in secrets:
        if not all(math.isfinite(v) for v in scale):
            raise ValueError("Invalid buried secret scale.")
        if nearby(point, existing, 50) or nearby(point, machines, 100) or nearby(point, vehicles, 280):
            continue
        added["SavedObjects"].append(saved_object(SECRET_CLASS, (point, quat, scale), bytes(8)))
        existing.append(point)
    secret_count = len(added["SavedObjects"]) - vending_count
    if secret_count < len(secrets):
        notes.append(f"Existing or occupied buried secret spots skipped: {len(secrets)-secret_count}")
    for name, rows in added.items():
        if rows:
            data = append_rows(data, name, rows)
    if len(data) > 64*1024*1024:
        raise ValueError("Too many objects for this checkpoint.")
    if report is not None:
        report.update(cars=len(added["SavedCars"]), trailers=len(added["SavedTrailers"]),
                      vending=vending_count, secrets=secret_count, notes=notes)
    return data
