"""Read tagged UE4 package properties used by the exporter."""
from dataclasses import dataclass

from PakKit import unpack

TAG_INFO = {"StructProperty": 24, "BoolProperty": 1, "ByteProperty": 8, "EnumProperty": 8,
            "ArrayProperty": 8, "SetProperty": 8, "MapProperty": 16}


@dataclass(frozen=True)
class Property:
    kind: str
    subtype: str
    start: int
    value: int
    end: int
    boolean: bool = False


def name_at(package, data, offset):
    index, number = unpack("ii", data, offset)
    if not 0 <= index < len(package.names) or number < 0:
        raise ValueError("Invalid cooked property name")
    name = package.names[index]
    return f"{name}_{number - 1}" if number else name


def property_at(package, data, start, limit):
    name = name_at(package, data, start)
    if name == "None":
        return name, None
    kind = name_at(package, data, start + 8)
    size, index = unpack("ii", data, start + 16)
    info = start + 24
    guid = info + TAG_INFO.get(kind, 0)
    if not kind.endswith("Property") or min(size, index) < 0 or guid >= limit or data[guid] > 1:
        raise ValueError(f"Invalid cooked property {name}")
    value = guid + 1 + 16 * data[guid]
    if value + size > limit:
        raise ValueError(f"Truncated cooked property {name}")
    subtype = name_at(package, data, info) if kind in ("StructProperty", "ArrayProperty") else ""
    boolean = kind == "BoolProperty" and data[info] == 1
    return name, Property(kind, subtype, start, value, value + size, boolean)


def property_list(package, data, start=0, limit=None):
    limit = len(data) if limit is None else limit
    fields = {}
    while start + 8 <= limit:
        name, prop = property_at(package, data, start, limit)
        if prop is None:
            return fields, start
        if name in fields:
            raise ValueError(f"Ambiguous cooked property {name}")
        fields[name] = prop
        start = prop.end
    raise ValueError("Missing cooked property terminator")


def export_data(package, name):
    _, size, offset = package.export_entry(name)
    return package.exports[offset:offset + size]
