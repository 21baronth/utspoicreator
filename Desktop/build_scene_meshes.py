"""Build compact local 3D previews from the installed stock PAK."""
import base64
import json
import struct

from build_catalog import HERE, PREFIX, b, extract, index, path
from build_previews import actor_meshes
from BadgerGeometry import read_lod
from stock_materials import MATERIAL_FORMAT, TEXTURE_SIZE, layers_for, material_slots


def pack_mesh(points, sections, uv=None, materials=()):
    axes = list(zip(*points))
    origin = [min(axis) for axis in axes]
    span = [max(axis) - bottom for axis, bottom in zip(axes, origin)]
    quantization = 32767
    for grid in (40, 24, 14, 8, 4):
        vertices = {}
        remap = []
        representatives = []
        for p in points:
            key = tuple(round((v - lo) * grid / size) if size else 0
                        for v, lo, size in zip(p, origin, span))
            if key not in vertices:
                vertices[key] = len(representatives)
                representatives.append(p)
            remap.append(vertices[key])
        if len(vertices) >= 65536:
            continue
        faces = {}
        for material, triangles in sections:
            for face in triangles:
                indices = tuple(remap[i] for i in face)
                if len(set(indices)) == 3:
                    faces.setdefault(tuple(sorted(indices)), ((*indices, material), face))
        if len(faces) <= 4200 or grid == 4:
            break
    if not faces:
        return None
    coords = b"".join(struct.pack("<3H", *(round((v - lo) * quantization / size) if size else 0
                                          for v, lo, size in zip(point, origin, span)))
                      for point in representatives)
    triangles = b"".join(struct.pack("<4H", *face) for face, _ in faces.values())
    result = [[round(v / 100, 5) for v in origin], [v / (quantization * 100) for v in span],
              base64.b64encode(coords).decode(), base64.b64encode(triangles).decode()]
    if uv and any(layer is not None for layer in materials):
        texcoords = b"".join(struct.pack("<2e", *uv[i]) for _, face in faces.values() for i in face)
        result.extend([base64.b64encode(texcoords).decode(), materials])
    return result


def generate():
    catalog = (HERE / "catalog.js").read_text(encoding="utf-8-sig").partition("=")[2].strip().removesuffix(";")
    assets = json.loads(catalog)["assets"]
    meshes, actors = {}, {}
    refs = {asset["id"].split(".")[0]: asset["id"] for asset in assets if asset["kind"] == "mesh"}
    with path.open("rb") as archive:
        encoded, entries = index(archive)
        layers, material_layer = layers_for(archive, encoded, entries)
        for asset in assets:
            asset_id = asset["id"]
            reference = asset_id.split(".")[0]
            stem = PREFIX + reference.removeprefix("/Game/")
            if asset["category"] == "Spawn points":
                continue
            header = extract(archive, encoded, entries[stem + ".uasset"])
            if asset["kind"] == "actor":
                candidates = [refs[ref] for ref in actor_meshes(b.CookedBlueprint(header, b"")) if ref in refs]
                if candidates:
                    actors[asset_id] = candidates
                continue
            try:
                data = extract(archive, encoded, entries[stem + ".uexp"])
                package = b.CookedBlueprint(header, data)
                name = reference.rsplit("/", 1)[-1]
                points, _, uv, sections = read_lod(package, name)
                slots = material_slots(package, name, max(material for material, _ in sections) + 1)
                mesh = pack_mesh(points, sections, uv, [material_layer(slot) for slot in slots])
                if mesh:
                    meshes[asset_id] = mesh
            except (ValueError, IndexError, KeyError, struct.error, OverflowError):
                continue
    sizes = {asset["id"]: sum(hi - lo for lo, hi in asset["bounds"] or []) for asset in assets}
    aliases = {}
    for actor, candidates in actors.items():
        available = [ref for ref in candidates if ref in meshes]
        if available:
            aliases[actor] = max(available, key=sizes.get)
    result = dict(meshes=meshes, aliases=aliases)
    (HERE / "scene-meshes.js").write_text("window.poiMeshes = " + json.dumps(result, separators=(",", ":")) + ";\n", encoding="utf-8")
    material_data = dict(size=TEXTURE_SIZE, format=MATERIAL_FORMAT, layers=layers)
    (HERE / "scene-materials.js").write_text("window.poiMaterials = " + json.dumps(material_data, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"Generated {len(meshes)} mesh previews, {len(aliases)} actor previews and {len(layers)} stock texture layers.")


if __name__ == "__main__":
    generate()
