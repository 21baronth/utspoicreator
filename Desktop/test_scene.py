"""Native UE4 actors added only to the temporary inspection map."""
import math
from playable_pak import CORE, ENGINE, append_import_records, pack, tag_header, transform_fields, unpack


def native_actor(c, level, donor, component, first, kind, component_kind, root_name,
                 property_name, label, pose, extra=b""):
    default = "Default__" + kind
    c.append_names(list(dict.fromkeys([kind, component_kind, root_name, default, property_name, label])))
    records = []
    count, start = unpack("ii", c.header, 65)

    def imported(package, cls, outer, name):
        for index in range(count):
            if c.imports[index] != name:
                continue
            row = unpack("7i", c.header, start + index * 28)
            if (c.names[row[0]], c.names[row[2]], row[4]) == (package, cls, outer):
                return -index - 1
        records.append(c.fname(package) + c.fname(cls) + pack("i", outer) + c.fname(name))
        c.imports.append(name)
        return -len(c.imports)

    engine = c.ref(ENGINE)
    actor_cls = imported(CORE, "Class", engine, kind)
    comp_cls = imported(CORE, "Class", engine, component_kind)
    actor_template = imported(ENGINE, kind, engine, default)
    comp_template = imported(ENGINE, component_kind, actor_template, root_name)
    append_import_records(c, records)

    def reference(name):
        return tag_header(c, name, "ObjectProperty", 4) + pack("i", first + 1)

    none = c.fname("None")
    actor_body = reference(property_name) + reference("RootComponent") + none + bytes(4)
    component_body = transform_fields(c, dict(pose, scale=1), (0, 0)) + extra + none + bytes(4)
    return [
        ((donor, actor_cls, actor_template), level, label, actor_body, (0, 1, 3, 1),
         (first + 1, actor_cls, actor_template, comp_template, level)),
        ((component, comp_cls, comp_template), first, root_name, component_body, (0, 1, 2, 1),
         (actor_template, comp_cls, comp_template, first)),
    ]


def start_pose(options, origin):
    view = options.get("view", "overview")
    if view == "camera":
        camera = options.get("camera") or {}
        if not isinstance(camera, dict) or not all(type(camera.get(k)) in (float, int)
                and math.isfinite(camera[k]) and abs(camera[k]) <= 2000 for k in ("x", "y", "z", "yaw", "pitch")):
            raise ValueError("Choose a closer 3D camera position.")
        return dict(x=camera["x"] + origin[0], y=camera["y"] + origin[1], z=camera["z"],
                    yaw=camera["yaw"], pitch=camera["pitch"])
    if view == "selection":
        target = options.get("target") or {}
        x, y, z = (target.get(k) for k in ("x", "y", "z"))
        if not all(type(v) in (int, float) and math.isfinite(v) and abs(v) <= 1000 for v in (x, y, z)):
            raise ValueError("Select an object to inspect first.")
        return dict(x=x + origin[0] + 4, y=y + origin[1] - 9, z=z + 4, yaw=114, pitch=-16)
    return {
        "overview": dict(x=17, y=-58, z=21, yaw=106, pitch=-18),
        "entry": dict(x=0.5, y=-32, z=1.75, yaw=90, pitch=0),
        "overhead": dict(x=0.5, y=0, z=67, yaw=90, pitch=-89),
        "reverse": dict(x=-16, y=58, z=21, yaw=-74, pitch=-18),
    }.get(view, dict(x=0.5, y=-50, z=15, yaw=90, pitch=-12))


def inspection_actors(c, level, donor, component, first, options, origin):
    c.append_names(["Intensity", "FloatProperty", "ByteProperty", "Mobility", "EComponentMobility",
                    "EComponentMobility::Movable", "CapsuleComponent", "LightComponent"])
    start = start_pose(options, origin)
    yield native_actor(c, level, donor, component, first, "PlayerStart", "CapsuleComponent",
                       "CollisionCapsule", "CapsuleComponent", "InspectionStart", start)
    movable = (tag_header(c, "Mobility", "ByteProperty", 8, c.fname("EComponentMobility"))
               + c.fname("EComponentMobility::Movable"))
    lights = [(-52, 128, 6), (-24, -45, 1.5)]
    if options.get("light") == "low":
        lights = [(-12, -135, 6), (-50, 45, 1.15)]
    for i, (pitch, yaw, intensity) in enumerate(lights, 1):
        light = movable + tag_header(c, "Intensity", "FloatProperty", 4) + pack("f", intensity)
        pose = dict(x=0, y=0, z=32, yaw=yaw, pitch=pitch)
        yield native_actor(c, level, donor, component, first + i * 2, "DirectionalLight",
                           "DirectionalLightComponent", "LightComponent0", "LightComponent",
                           f"InspectionLight{i}", pose, light)
    c.append_names(["FogDensity", "FogInscatteringColor", "LinearColor", "StartDistance"])
    fog = (movable + tag_header(c, "FogDensity", "FloatProperty", 4) + pack("f", 0.012)
           + tag_header(c, "StartDistance", "FloatProperty", 4) + pack("f", 9000)
           + tag_header(c, "FogInscatteringColor", "StructProperty", 16, c.fname("LinearColor") + bytes(16))
           + pack("4f", 0.26, 0.37, 0.48, 1))
    yield native_actor(c, level, donor, component, first + 6, "ExponentialHeightFog",
                       "ExponentialHeightFogComponent", "HeightFogComponent0", "Component",
                       "InspectionSky", dict(x=0, y=0, z=0), fog)
