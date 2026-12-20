"""Fit stock UE road panels to the paths used by roads.js."""
import math

from cooked_properties import property_list
from PakKit import unpack

DIRT = ("/Game/_EFFECTS/Materials/Colors/MAT_cBrown", "MAT_cBrown", "MaterialInstanceConstant")


def clear_road_grass(c, components, surfaces):
    """Mask the cooked grass weights under road panels on the flat PLACE_08 terrain."""
    mask = set()
    for panel in surfaces:
        angle = math.radians(panel["yaw"])
        dx, dy = math.cos(angle), math.sin(angle)
        half = panel["scaleX"] * 2.5 * math.cos(math.radians(panel.get("pitch", 0)))
        wide = panel["scaleY"] * 5
        x = panel["x"] + 22.5 - half * dx
        y = panel["y"] + 30 - half * dy
        radius = math.hypot(half, wide) + 2
        for i in range(max(0, math.floor(x-radius)), min(46, math.ceil(x+radius))):
            for j in range(max(0, math.floor(y-radius)), min(61, math.ceil(y+radius))):
                a, b = i-x, j-y
                if abs(dx*a + dy*b) <= half+1 and abs(dx*b - dy*a) <= wide+1:
                    mask.add((i, j))
    if not mask:
        return
    for row in components:
        start, size = row[7:9]
        data = c.exports[start:start+size]
        props, end = property_list(c, data)
        x, y = (unpack("i", data, props[k].value)[0] if k in props else 0 for k in ("SectionBaseX", "SectionBaseY"))
        # One 16 x 16 uint16 height array followed by a single uint8 density map.
        weights = end + 36 + 2 * 256
        if (len(data) != weights + 276 or unpack("ii", data, end+28) != (2, 256)
                or unpack("3i", data, weights) != (1, -c.imports.index("LGT_Biom1_LowFoliage")-1, 256)):
            raise ValueError("Unexpected landscape grass layout.")
        for j in range(16):
            for i in range(16):
                if (x+i, y+j) in mask:
                    c.exports[start+weights+12+j*16+i] = 0


def panel(road, x, y, turn, length, width, paint, lift=0):
    marked = paint and road.get("roadType", "street") == "street"
    name = "SM_RoadPlane_DottedLine" if marked else "SM_RoadPlane_NoLines"
    asset = "/Game/_OBJECTS/Road/" + name + "." + name
    yaw = math.radians(road["yaw"])
    c, s = math.cos(yaw), math.sin(yaw)
    # Stock bounds run from -5 to 0 along local X and -5 to 5 along Y.
    # The pivot is the high-X end. Compensate for pitch to keep the projected length.
    slope = road.get("grade", 0) / 100
    return (dict(asset=asset, x=road["x"] + c*x - s*y, y=road["y"] + s*x + c*y,
                 z=road["z"] + x*slope + .04 + lift, yaw=road["yaw"] + turn, scale=1,
                 pitch=math.degrees(math.atan(slope)), scaleX=length*math.hypot(1, slope)/5, scaleY=width/10),
            DIRT if road.get("roadType") == "dirt" else None)


def bend(road, sign):
    length, width = road["length"], road["width"]
    angle = min(math.pi / 4, math.asin(min(1, .9 * length / width)))
    radius = length / (2 * math.sin(angle))
    count = min(24, max(12, round(radius * 2 * angle / 2)))
    half_step = angle / count
    # Extend each chord to cover the outer edge. Offset neighboring panels slightly
    # so that the overlapping inner edges do not flicker.
    overhang = width / 2 * math.tan(half_step)
    chord = 2 * radius * math.sin(half_step)
    for i in range(count):
        t = -angle + (i+1) * 2 * half_step
        heading = -sign * (t-half_step)
        # At the two tangent points cover the wedge against a joining straight too.
        extra = overhang
        x = radius * math.sin(t) + extra * math.cos(heading)
        y = sign * radius * (math.cos(t)-math.cos(angle)) + extra * math.sin(heading)
        yield panel(road, x, y, math.degrees(heading), chord + extra + overhang,
                    width, True, .004 * (i % 2))


def panels(road, uneven=False):
    length, width = road.get("length"), road.get("width")
    kind, shape = road.get("roadType", "street"), road.get("roadShape", "straight")
    if not all(type(n) in (float, int) and .1 <= n <= 75 for n in (length, width)):
        raise ValueError("Road length and width must be between 0.1 and 75 m")
    if kind not in ("street", "town", "dirt") or any(road.get(k, 1) != 1 for k in ("scale", "scaleX", "scaleY", "scaleZ")):
        raise ValueError("Use a standard road type and scale")
    if shape not in ("straight", "tee", "cross", "left", "right"):
        raise ValueError("Choose a supported road shape")
    grade = road.get("grade", 0)
    if type(grade) not in (float, int) or not -30 <= grade <= 30 or grade and (shape != "straight" or road.get("drape")):
        raise ValueError("Use a straight road for grades up to 30%")
    if road.get("pitch") or road.get("roll") or uneven and road.get("drape"):
        raise ValueError("Use Grade road on a sculptable plane or use a fixed road height before export")

    if shape in ("left", "right"):
        yield from bend(road, 1 if shape == "left" else -1)
        return
    half = length / 2
    # Local start, end, width, angle and paint. The junction has a blank center.
    strips = [(-half, half, width, 0, True)]
    if shape != "straight":
        joint, reach = min(half, width / 2), max(half, width * .8)
        strips = [(-joint, joint, width, 0, False)]
        if half > joint:
            strips.extend([(-half, -joint, width, 0, True), (joint, half, width, 0, True)])
        strips.append((-reach, -width / 2, 2 * joint, 90, True))
        if shape == "cross":
            strips.append((width / 2, reach, 2 * joint, 90, True))

    for start, end, span, turn, paint in strips:
        count = max(1, round((end - start) / 5))
        step = (end - start) / count
        for i in range(1, count + 1):
            offset = start + i * step
            x, y = (0, offset) if turn else (offset, 0)
            yield panel(road, x, y, turn, step, span, paint)
