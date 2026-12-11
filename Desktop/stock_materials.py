"""Read base-color texture mips for the local preview from the installed game."""
import base64
import io
import re
import struct
from functools import lru_cache

from PIL import Image, features

from build_catalog import PREFIX, b, extract

MATERIAL_FORMAT = "webp" if features.check("webp") else "png"

FORMATS = {b"PF_DXT1": (1, 8), b"PF_DXT5": (3, 16), b"PF_BC7": (7, 16)}
TEXTURE_SIZE = 512


def imports(package):
    count, offset = struct.unpack_from("<ii", package.header, 65)
    rows = list(struct.iter_unpack("<7i", package.header[offset:offset + count * 28]))
    return {
        -i - 1: (package.names[row[2]], package.names[row[5]], package.names[rows[-row[4] - 1][5]])
        for i, row in enumerate(rows) if row[4] < 0
    }


def material_slots(package, name, count):
    materials = {index: ref for index, (kind, _, ref) in imports(package).items()
                 if kind in ("Material", "MaterialInstanceConstant") and ref.startswith("/Game/")}
    if count == 1 and len(materials) == 1:
        return list(materials.values())
    _, size, start = package.export_entry(name)
    data = package.exports[start:start + size]
    # FStaticMaterial records end the export. Search the tail for the slot count and
    # confirm the references, FNames and UV channel flags before accepting a table.
    for length in range(count, count + 6):
        marker = struct.pack("<i", length)
        offset = data.rfind(marker, max(0, len(data) - 1400), len(data) - length * 36)
        while offset >= 0:
            rows = [struct.unpack_from("<5i", data, offset + 4 + i * 36) for i in range(length)]
            if (all((ref in materials or ref == 0) and 0 <= slot < len(package.names) and
                    number >= 0 and initialized in (0, 1) and override in (0, 1)
                    for ref, slot, number, initialized, override in rows)
                    and any(row[0] in materials for row in rows)):
                return [materials.get(row[0]) for row in rows]
            offset = data.rfind(marker, max(0, len(data) - 1400), offset)
    return []


def decode_mip(data, bulk):
    match = re.search(rb"PF_(?:DXT1|DXT5|BC7)\x00", data)
    if not match:
        return None
    decoder, block_size = FORMATS[match[0][:-1]]
    offset = match.end() + 4  # FirstMipToSerialize
    count, = struct.unpack_from("<I", data, offset)
    offset += 4
    if not 1 <= count <= 16:
        return None
    best = None
    for _ in range(count):
        cooked, flags, length, disk_size, location = struct.unpack_from("<4Iq", data, offset)
        inline = bool(flags & 0x40)
        start = offset + 24
        offset = start + (disk_size if inline else 0)
        width, height, slices = struct.unpack_from("<3I", data, offset)
        offset += 12
        expected = max(1, (width + 3)//4) * max(1, (height + 3)//4) * block_size
        if not cooked or slices != 1 or expected != length or length != disk_size:
            continue
        if max(width, height) > TEXTURE_SIZE or min(width, height) < 1:
            continue
        if not inline and (not flags & 0x100 or location < 0):
            continue
        best = (width, height, data[start:start + length] if inline else None, location, length)
        break
    if not best:
        return None
    width, height, raw, location, length = best
    if raw is None:
        raw = bulk()[location:location + length]
    if len(raw) != length:
        return None
    return Image.frombytes("RGBA", (width, height), raw, "bcn", decoder)


def layers_for(archive, encoded, entries):
    layers = []

    def read(ref, suffix):
        stem = PREFIX + ref.removeprefix("/Game/")
        return extract(archive, encoded, entries[stem + suffix])

    @lru_cache(None)
    def image_layer(ref):
        try:
            h, d = read(ref, ".uasset"), read(ref, ".uexp")
            package = b.CookedBlueprint(h, d)
            _, size, offset = package.export_entry(ref.rsplit("/", 1)[-1])
            image = decode_mip(d[offset:offset + size], lambda: read(ref, ".ubulk"))
            if image is None:
                return None
            if image.size != (TEXTURE_SIZE, TEXTURE_SIZE):
                image = image.resize((TEXTURE_SIZE, TEXTURE_SIZE), Image.Resampling.BILINEAR)
            buf = io.BytesIO()
            image.save(buf, MATERIAL_FORMAT, quality=87)
            layers.append(base64.b64encode(buf.getvalue()).decode("ascii"))
            return len(layers) - 1
        except (KeyError, ValueError, IndexError, OSError, struct.error):
            return None

    @lru_cache(None)
    def material_layer(ref):
        if not ref:
            return None
        try:
            package = b.CookedBlueprint(read(ref, ".uasset"), b"")
            entries = list(imports(package).values())
            textures = [path for kind, name, path in entries if kind == "Texture2D" and path.startswith("/Game/")
                        and not re.search(r"normal|rough|metallic|mask|height|(?:_|-)(?:ORM|N|RMA|MRA)(?:_|$)", name, re.I)]
            textures.sort(key=lambda path: not bool(re.search(r"base.?color|albedo|diffuse|_D$|_A$", path, re.I)))
            for texture in textures:
                layer = image_layer(texture)
                if layer is not None:
                    return layer
            for kind, _, parent in entries:
                if kind in ("Material", "MaterialInstanceConstant") and parent.startswith("/Game/") and parent != ref:
                    return material_layer(parent)
        except (KeyError, ValueError, IndexError, struct.error, RecursionError):
            pass
        return None

    return layers, material_layer
