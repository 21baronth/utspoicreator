"""Read-only helpers for the installed Unreal 4.27 game archive."""
import io
import struct
import zlib

EXPORT_RECORD_SIZE = 104

def unpack(fmt, data, offset=0):
    return struct.unpack_from("<" + fmt, data, offset)


def read(stream, fmt):
    return struct.unpack("<" + fmt, stream.read(struct.calcsize("<" + fmt)))


def read_string(stream):
    (length,) = read(stream, "i")
    if length <= 0:
        raise ValueError("Expected an ANSI package string")
    return stream.read(length).removesuffix(b"\0").decode("utf-8")


class CookedBlueprint:
    def __init__(self, header, exports):
        self.header = bytearray(header)
        self.exports = bytearray(exports)
        self.original_header_size = len(header)
        name_count, name_offset = unpack("ii", header, 41)
        self.export_count, self.export_offset = unpack("ii", header, 57)
        import_count, import_offset = unpack("ii", header, 65)
        names = io.BytesIO(header)
        names.seek(name_offset)
        self.names = []
        self.name_records = []
        for _ in range(name_count):
            start = names.tell()
            self.names.append(read_string(names))
            names.read(4)
            self.name_records.append((start, names.tell()))
        self.imports = [
            self.names[unpack("i", header, import_offset + index * 28 + 20)[0]]
            for index in range(import_count)
        ]

    def ref(self, name):
        return -self.imports.index(name) - 1

    def fname(self, name):
        return pack("ii", self.names.index(name), 0)

    def export_entry(self, name):
        name_index = self.names.index(name)
        for index in range(self.export_count):
            record = self.export_offset + index * EXPORT_RECORD_SIZE
            label, _ = unpack("ii", self.header, record + 16)
            if label == name_index:
                size, offset = unpack("qq", self.header, record + 28)
                return record, size, offset - len(self.header)
        raise ValueError(f"Missing export {name}")

def index(game):
    game.seek(-221, 2)
    f = game.read(221)
    magic, ver, pos, size = unpack('IIQQ', f, 17)
    game.seek(pos)
    s = io.BytesIO(game.read(size))
    read_string(s)
    s.read(12)
    for _ in range(2):
        assert read(s,'I') == (1,)
        pos, size = read(s,'QQ')
        s.read(20)
    encoded = s.read(read(s,'I')[0])
    game.seek(pos)
    d = io.BytesIO(game.read(size))
    entries={}
    for _ in range(read(d,'I')[0]):
        folder=read_string(d)
        for _ in range(read(d,'I')[0]):
            name=read_string(d)
            entries[folder+name]=read(d,'i')[0]
    return encoded,entries

def extract(game, encoded, ent):
    flags=unpack('I',encoded,ent)[0]
    pos=unpack('I' if flags>>31 else 'Q',encoded,ent+(8 if flags&63==63 else 4))[0]
    game.seek(pos)
    _, packed, size, compression=read(game,'QQQI')
    game.read(20)
    blocks=[read(game,'QQ') for _ in range(read(game,'I')[0])] if compression else []
    assert read(game,'BI')[0]==0
    if blocks:
        assert compression==1, compression
        data=b''
        for start,end in blocks:
            game.seek(pos+start)
            data+=zlib.decompress(game.read(end-start))
    else:
        data=game.read(size)
    assert len(data)==size
    return data

def exports(c):
 for i in range(c.export_count):
    at=c.export_offset+i*104
    cl,sup,tmpl,outer,nm,num=unpack('6i',c.header,at)
    sz,pos=unpack('qq',c.header,at+28)
    yield i+1,c.names[nm],num,cl,sup,tmpl,outer,pos-len(c.header),sz
