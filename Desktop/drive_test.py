"""Temporary driving rigs for F6 only. Never used to write player save files."""
import math
import struct

from PakKit import disk_string, pack
from save_objects import (END, TRAILER_CLASS, append_rows, body_parts, car_class,
                          object_array, read_list)
from save_pois import (SAVE_CLASS, chunk_yaws, field, fields, poi_anchors, position_hero,
                       read_world, save_struct, save_tag, save_transform, tag_at, text_value)

MODELS = ("Pickup", "Wrangel", "Cobra", "Farmer", "Varan", "Sparrow", "Hamster", "Bear")
IN_CAR = "InCar_52_14A9127B4BCE4F363B912EB78A06B85D"
# Distance from the car origin to the tow component in cm. The small trailer's
# transform is at the tongue, not the center of its bed.
TOW_CM = {"Pickup": 281, "Wrangel": 218, "Cobra": 198, "Farmer": 287,
          "Varan": 313, "Sparrow": 304, "Hamster": 330, "Bear": 284}
REAR_CM = {"Pickup": 139, "Wrangel": 116, "Cobra": 109, "Farmer": 140,
           "Varan": 164, "Sparrow": 151, "Hamster": 210, "Bear": 135}


def _part(path, socket, params=None, nested=b""):
    name = path.rsplit("/", 1)[-1]
    cls = "/Game/_ITEMS/" + path + "." + name + "_C"
    params = {"Durability": 100000, **(params or {})}
    values = pack("ii", 0, len(params)) + b"".join(disk_string(k)+pack("i", v) for k,v in params.items())
    return (save_tag("ItemClass_12_A98048FA4554A1AC9055CEBDA096A678", "ObjectProperty", disk_string(cls))
            + save_tag("Parameters_Current_20_C62674FA48B938F2EB0B9F9C49B2338C", "MapProperty", values,
                       disk_string("StrProperty") + disk_string("IntProperty"))
            + save_tag("AttachedToSocket_13_B61F3D214E0F278BCE3FF9ACE30166FF", "NameProperty", disk_string(socket))
            + nested + END)


def _rig(stock, model, point, quat):
    tire = object_array("AttachedItems_InAttached_29_1EFC4D11448F6D4C8AAEC5B164900251",
                        "STR_SaveItems_Attachments_InAttached", "e776e6a136dea94c932a23ecc27ca764",
                        [_part("Wheels/ITEM_WheelTire_2", "socTire")])
    parts = [_part("SteeringWheels/ITEM_SteeringWheel_1", "socSteeringWheel"),
             _part("Engine/ITEM_Engine_VRUM550M", "socEngine", {"Temperature": 0, "Oil": 3000}),
             _part("Accum/ITEM_Accum_Thor_1", "socAccum", {"Charge": 100000}),
             _part("Radiator/ITEM_Radiator_1", "socRadiator", {"Water": 4000})]
    parts.extend(_part("Wheels/ITEM_WheelBody_1", "Wheel"+side, nested=tire)
                 for side in ("FL","FR","RL","RR"))
    return (save_tag("CarClass_9_AC17ED9B4DD88099A441D8A635C881CB", "ObjectProperty", disk_string(car_class(model)))
            + save_transform("Transform_5_D33B35484EFE5EC2CE57BC88E0EA620E", point, quat)
            + body_parts(stock, model, extra=parts)
            + save_tag("Fuel_13_DD8A932042750C02520A6789243EC465", "IntProperty", pack("i", 25000))
            + save_tag("EngineIsRunning_22_878FE4B8452F11B45CFE4CA0C6D05B53", "BoolProperty", b"", b"\x01")
            + save_struct("BodyColor_Color_17_EF27807F468AC76076FC8C94D7CA7BCB",
                          "LinearColor", pack("4f", .57, .19, .055, 1)) + END)


def _root(data):
    return fields(data, data.index(SAVE_CLASS) + len(SAVE_CLASS), len(data))[0]


def existing_trailer(data):
    return bool(read_list(data, _root(data), "SavedTrailers")[0])


def _seat(data, cls):
    hero = field(_root(data), "SavedHero", "StructProperty")
    player, end = fields(data, hero.value, hero.end)
    if end != hero.end or data[end-len(END):end] != END:
        raise ValueError("Unsupported player record.")
    current = field(player, "InCar", "ObjectProperty", optional=True)
    if current:
        start, end = current.value, current.end
        body = disk_string(cls)
    else:
        start = end = hero.end-len(END)
        body = save_tag(IN_CAR, "ObjectProperty", disk_string(cls))
    result = bytearray(data[:start]+body+data[end:])
    change = len(result)-len(data)
    for tag in (hero, current):
        if tag:
            struct.pack_into("<i", result, tag.size_at, tag.end-tag.value+change)
    return bytes(result)


def _replace_car(data, cls, rig):
    cars, tags = read_list(data, _root(data), "SavedCars")
    if not any(k == cls for k, _ in cars):
        return append_rows(data, "SavedCars", [rig])
    if sum(k == cls for k, _ in cars) != 1:
        raise ValueError("This world has multiple copies of that car. Choose a different model.")
    array, entries = tags
    begin = entries.value
    for k, _ in cars:
        _, end = fields(data, begin, entries.end)
        if k == cls:
            result = bytearray(data[:begin]+rig+data[end:])
            for tag in tags:
                struct.pack_into("<i", result, tag.size_at, tag.end-tag.value+len(result)-len(data))
            return bytes(result)
        begin = end
    raise ValueError("Missing test car record.")


def walking_checkpoint(data, stock, road, project=None, start_index=None):
    """Dismount in the private F6 snapshot without moving any saved vehicles."""
    start = road["anchor"]["onFoot"]
    if start_index is not None:
        start = named_start(data, stock, road["slot"], project, start_index)
    elif project is not None:
        entry = (project.get("access") or {}).get("entry")
        if not isinstance(entry, dict) or any(type(entry.get(k)) not in (int, float)
                or not abs(entry[k]) <= limit for k, limit in (("x", 22.5), ("y", 30))):
            raise ValueError("Set a walking start inside the POI and choose Keep plan first.")
        x, y = entry["x"], entry["y"]
        yaw = math.atan2(-y, -x) if x or y else 0
        goal = project["access"].get("goal")
        stops = project["access"].get("walkStops", [])
        if not isinstance(stops, list) or len(stops) > 12:
            raise ValueError("Invalid walking stop list.")
        destinations = stops + ([goal] if goal is not None else [])
        for point in destinations:
            if not isinstance(point, dict) or any(type(point.get(k)) not in (int, float)
                    or not abs(point[k]) <= limit for k, limit in (("x", 22.5), ("y", 30))):
                raise ValueError("The walking destination must be inside the POI.")
        for point in destinations:
            dx, dy = point["x"]-x, point["y"]-y
            if math.hypot(dx, dy) > .01:
                yaw = math.atan2(dy, dx)
                break
        start = _site_position(data, stock, road["slot"], project, x, y, yaw)
    data = position_hero(data, start)
    hero = field(_root(data), "SavedHero", "StructProperty")
    player, end = fields(data, hero.value, hero.end)
    if end != hero.end:
        raise ValueError("Unsupported player record.")
    seat = field(player, "InCar", "ObjectProperty", optional=True)
    if not seat:
        return data
    at = hero.value
    while at < hero.end:
        _, tag, after = tag_at(data, at, hero.end)
        if tag == seat:
            result = bytearray(data[:at] + data[after:])
            struct.pack_into("<i", result, hero.size_at, hero.end - hero.value - (after - at))
            return bytes(result)
        at = after
    raise ValueError("Unable to clear the seat in the temporary test copy.")


def path_start(data, stock, slot, project, reverse, model):
    """Use the same attachment transform and template origin as exported road panels."""
    path = ((project or {}).get("access") or {}).get("route")
    if not isinstance(path, list) or not 2 <= len(path) <= 100:
        raise ValueError("Choose Drive & access, draw a path and click Keep plan first.")
    if reverse:
        path = path[::-1]
    for point in path:
        if (not isinstance(point, dict) or any(type(point.get(k)) not in (int, float) or
                not abs(point[k]) <= limit for k,limit in (("x",22.5),("y",30)))):
            raise ValueError("The driving path is outside the POI.")
    x, y = path[0]["x"], path[0]["y"]
    dx, dy = path[1]["x"]-x, path[1]["y"]-y
    if math.hypot(dx,dy)<.05:
        raise ValueError("Draw the first two points at least 5 cm apart.")
    return _vehicle_position(data, stock, slot, project, x, y, math.atan2(dy, dx), model)


def named_start(data, stock, slot, project, index, model=None):
    """Resolve a saved test pose in the extracted POI's own coordinate system."""
    starts = ((project or {}).get("access") or {}).get("starts")
    if not isinstance(starts, list) or type(index) is not int or not 0 <= index < len(starts) <= 24:
        raise ValueError("Choose an available test start.")
    pose = starts[index]
    if not isinstance(pose, dict) or pose.get("kind") != ("drive" if model else "walk"):
        raise ValueError("The selected start does not match the test mode.")
    for key, limit in (("x", 22.5), ("y", 30), ("yaw", 360)):
        if type(pose.get(key)) not in (float, int) or not abs(pose[key]) <= limit:
            raise ValueError("Invalid test start position or heading.")
    x, y, yaw = pose["x"], pose["y"], math.radians(pose["yaw"])
    if model:
        return _vehicle_position(data, stock, slot, project, x, y, yaw, model)
    return _site_position(data, stock, slot, project, x, y, yaw)


def _vehicle_position(data, stock, slot, project, x, y, yaw, model):
    # Paths locate the rear axle. The saved transform uses the vehicle origin.
    x += math.cos(yaw) * REAR_CM[model]/100
    y += math.sin(yaw) * REAR_CM[model]/100
    if abs(x)>22.5 or abs(y)>30:
        raise ValueError("Aim into the POI or move the start away from the edge.")
    return _site_position(data, stock, slot, project, x, y, yaw)


def _site_position(data, stock, slot, project, x, y, yaw):
    if (not project or project.get("stockTile") or project.get("holes") or
            project.get("plane", {}).get("width") != 45 or project["plane"].get("depth") != 60):
        raise ValueError("A planned start needs a 45 × 60 m desert plane without openings.")
    z = 0
    grid = project.get("sculpt")
    if grid is not None:
        if not isinstance(grid, list) or len(grid)!=46*61 or any(type(h) is not int or abs(h)>2000 for h in grid):
            raise ValueError("Invalid terrain for the planned start.")
        u,v = x+22.5,y+30
        i,j = min(44,int(u)),min(59,int(v))
        s,t = u-i,v-j
        a,b,c,d = (grid[i+j*46+k]/100 for k in (0,1,46,47))
        z = a+s*(b-a)+t*(c-a) if s+t<=1 else d+(1-s)*(c-d)+(1-t)*(b-d)
    template,chunks,_,_ = read_world(data)
    target = [row for row in chunks if row["slot"] == slot]
    anchors = poi_anchors(stock, target, chunk_yaws(stock,template,chunks), precise=True)
    if slot not in anchors:
        raise ValueError("Could not locate this POI. Choose a different road.")
    ax,ay,az,theta = anchors[slot]
    ct,st = math.cos(theta),math.sin(theta)
    return {"x": ax/100+(x+.5)*ct-y*st, "y": ay/100+(x+.5)*st+y*ct,
            "z": az/100+z+1.65, "yaw": theta+yaw}


def driving_checkpoint(data, stock, road, options, project=None):
    model = options.get("vehicle")
    if model not in MODELS:
        raise ValueError("Choose a supported stock test car.")
    if options.get("hitchTrailer") is True and options.get("parkTrailer") is True:
        raise ValueError("Choose one trailer mode.")
    anchor = road["anchor"]
    start = anchor["onFoot"]
    direction = options.get("direction", "toward")
    if start.get("terrainEstimate") and options.get("testStart") is None and direction not in ("path", "path-end"):
        raise ValueError("This terrain estimate is for walking only. Choose a saved vehicle start or drive path.")
    if options.get("testStart") is not None:
        start = named_start(data, stock, road["slot"], project, options["testStart"], model)
        yaw = start["yaw"]
    elif direction == "toward":
        yaw = start["yaw"]
    elif direction in ("path", "path-end"):
        start = path_start(data, stock, road["slot"], project, direction == "path-end", model)
        yaw = start["yaw"]
    elif direction in ("forward", "reverse") and "roadYaw" in anchor:
        yaw = anchor["roadYaw"] + (math.pi if direction == "reverse" else 0)
    else:
        raise ValueError("This road has no known heading. Choose Face POI.")
    if not all(math.isfinite(v) for v in (start["x"],start["y"],start["z"],yaw)):
        raise ValueError("Invalid road position.")
    quat = (0, 0, math.sin(yaw/2), math.cos(yaw/2))
    point = (100*start["x"], 100*start["y"], 100*(start["z"]-.40))
    cls = car_class(model)
    top = _root(data)
    cars = read_list(data, top, "SavedCars")[0]
    trailers = read_list(data, top, "SavedTrailers")[0]
    if any(k != cls and math.dist(point, pos) < 550 for k,pos in cars+trailers):
        raise ValueError("A saved vehicle is at the test start. Try another road.")
    data = position_hero(data, dict(start, yaw=yaw))
    data = _replace_car(data, cls, _rig(stock, model, point, quat))
    data = _seat(data, cls)
    hitch = options.get("hitchTrailer") is True
    if options.get("parkTrailer") is True or hitch:
        if trailers:
            raise ValueError("Use a test world without a trailer or choose No trailer.")
        gap = TOW_CM[model] if hitch else 700
        behind = (point[0]-gap*math.cos(yaw), point[1]-gap*math.sin(yaw), point[2])
        if any(k != cls and math.dist(behind, pos) < 500 for k,pos in cars):
            raise ValueError("No room behind the test car. Choose another start.")
        data = append_rows(data, "SavedTrailers", [
            save_tag("TrailerClass_2_37C74B4344C6FD7CF20C5A86F0E086E9", "ObjectProperty", disk_string(TRAILER_CLASS))
            + save_transform("Transform_5_B892FA364212362DC52061B93CB90465", behind, quat)
            + (save_tag("Hitched_8_5FAC77DB49D74F55979BE399F24D43C1", "BoolProperty", b"", b"\x01")
               if hitch else b"") + END])
    top = _root(data)
    hero = field(top, "SavedHero", "StructProperty")
    player, _ = fields(data, hero.value, hero.end)
    if text_value(data, field(player, "InCar", "ObjectProperty")) != cls or not any(
        k == cls and math.dist(point, p)<1 for k,p in read_list(data, top, "SavedCars")[0]):
        raise ValueError("Failed to verify the temporary driving checkpoint.")
    return data
