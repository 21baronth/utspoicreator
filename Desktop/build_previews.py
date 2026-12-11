"""Render local library thumbnails from the installed game's stock mesh geometry."""
import json
import math
import struct

from PIL import Image, ImageDraw, features

from build_catalog import HERE, PREFIX, b, extract, index, path
from BadgerGeometry import find_position_buffer, read_lod

TILE = 64
COLUMNS = 24
PALETTE = [(201, 164, 117), (152, 174, 146), (185, 145, 108), (155, 162, 164)]


def read_geometry(package, name):
    try:
        points, _, _, sections = read_lod(package, name)
        return points, sections
    except (ValueError, struct.error, IndexError):
        _, size, offset = package.export_entry(name)
        mesh = package.exports[offset:offset + size]
        start = find_position_buffer(mesh)
        count = struct.unpack_from("<I", mesh, start + 6)[0]
        return tuple(struct.iter_unpack("<3f", mesh[start + 18:start + 18 + count * 12])), []


def render(points, sections):
    cos, sin = math.cos(math.radians(33)), math.sin(math.radians(33))
    pitch = math.radians(25)
    rise, run = math.sin(pitch), math.cos(pitch)
    view = []
    for x, y, z in points:
        forward = sin * x + cos * y
        view.append((cos * x - sin * y, rise * forward - run * z, run * forward + rise * z))
    left, right = min(p[0] for p in view), max(p[0] for p in view)
    top, bottom = min(p[1] for p in view), max(p[1] for p in view)
    scale = (TILE - 12) / max(right - left, bottom - top, .001)
    pixels = [(TILE / 2 + (x - (left + right) / 2) * scale,
               TILE / 2 + (y - (top + bottom) / 2) * scale, z) for x, y, z in view]

    image = Image.new("RGBA", (TILE, TILE))
    paint = ImageDraw.Draw(image)
    if not sections:
        for x, y, _ in pixels:
            paint.ellipse((x - .9, y - .9, x + .9, y + .9), fill=(199, 174, 133, 255))
        return image

    triangles = []
    for material, faces in sections:
        color = PALETTE[material % len(PALETTE)]
        for i, j, k in faces:
            a, b, c = pixels[i], pixels[j], pixels[k]
            u = tuple(b[n] - a[n] for n in range(3))
            v = tuple(c[n] - a[n] for n in range(3))
            nx = u[1] * v[2] - u[2] * v[1]
            ny = u[2] * v[0] - u[0] * v[2]
            nz = u[0] * v[1] - u[1] * v[0]
            if abs(nz) < .05:
                continue
            length = math.hypot(nx, ny, nz)
            depth = (a[2] + b[2] + c[2]) / 3
            light = .42 + .58 * abs((nx * -.38 - ny * .58 + nz * .72) / length)
            triangles.append((depth, [a[:2], b[:2], c[:2]], tuple(round(channel * light) for channel in color)))
    triangles.sort(key=lambda face: face[0])
    for _, triangle, color in triangles:
        paint.polygon(triangle, fill=color)
    return image


def actor_meshes(header):
    count, offset = struct.unpack_from("<ii", header.header, 65)
    imports = [struct.unpack_from("<7i", header.header, offset + i * 28) for i in range(count)]
    for row in imports:
        if header.names[row[2]] != "StaticMesh" or row[4] >= 0:
            continue
        package = header.names[imports[-row[4] - 1][5]]
        if package.startswith("/Game/"):
            yield package


def generate():
    source = (HERE / "catalog.js").read_text(encoding="utf-8-sig")
    assets = json.loads(source.partition("=")[2].strip().removesuffix(";"))["assets"]
    meshes = {a["id"].split(".")[0]: a for a in assets if a["kind"] == "mesh"}
    images = []
    indices = {}
    with path.open("rb") as archive:
        encoded, entries = index(archive)

        def load(package, sidecar):
            stem = PREFIX + package.removeprefix("/Game/")
            header = extract(archive, encoded, entries[stem + ".uasset"])
            data = extract(archive, encoded, entries[stem + ".uexp"]) if sidecar else b""
            return b.CookedBlueprint(header, data)

        for asset in meshes.values():
            package = asset["id"].split(".")[0]
            try:
                geometry = read_geometry(load(package, True), package.rsplit("/", 1)[-1])
                image = render(*geometry)
            except (ValueError, struct.error, IndexError, KeyError, OverflowError):
                continue
            if image.getbbox():
                indices[asset["id"]] = len(images)
                images.append(image)

        for asset in assets:
            if asset["kind"] != "actor" or asset["category"] == "Spawn points":
                continue
            header = load(asset["id"].split(".")[0], False)
            candidates = [meshes[ref] for ref in actor_meshes(header)
                          if ref in meshes and meshes[ref]["id"] in indices]
            if candidates:
                representative = max(candidates, key=lambda a: sum(hi - lo for lo, hi in (a["bounds"] or [])))
                indices[asset["id"]] = indices[representative["id"]]

    rows = math.ceil(len(images) / COLUMNS)
    atlas = Image.new("RGBA", (COLUMNS * TILE, rows * TILE))
    for i, tile in enumerate(images):
        atlas.paste(tile, (i % COLUMNS * TILE, i // COLUMNS * TILE))
    if features.check("webp"):
        atlas.save(HERE / "asset-previews.webp", lossless=True)
    else:
        atlas.save(HERE / "asset-previews.png")
    metadata = dict(columns=COLUMNS, rows=rows, indices=indices)
    (HERE / "asset-previews.js").write_text("window.assetPreviews = " + json.dumps(metadata, separators=(",", ":")) + ";\n",
                                           encoding="utf-8")
    print(f"Generated {len(images)} mesh renders for {len(indices)} asset entries.")


if __name__ == "__main__":
    generate()
