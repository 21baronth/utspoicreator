"""Set PAK to the stock WindowsNoEditor archive. No game files are changed."""
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Desktop"))
import playable_pak as pak
from build_stock_tiles import read_tile

bush = dict(asset="/Game/PolygonWestern/Meshes/Props/SM_Prop_Bush_01.SM_Prop_Bush_01",
            x=0, y=0, z=0, yaw=0, scale=1)
secret = dict(asset="/Game/_ITEMS/_ItemSpawner/BP_SandSecret_Spawner.BP_SandSecret_Spawner_C",
              x=2, y=-3, z=1, yaw=45, scale=2, scaleZ=0.75)
objects = [dict(bush, x=i) for i in range(9)] + [
    secret, dict(bush, x=-5), dict(secret, x=-2), dict(secret, x=4)]
projects = [dict(schema="uts-poi", version=1, plane=dict(width=45, depth=60),
                 objects=objects, stockTile=tile) for tile in [None, *pak.TERRAINS]]
stems = [pak.CONTENT + f"_MAPS/_PLACES/PLACE_{i}" for i in range(23, 28)]
with tempfile.TemporaryDirectory() as directory:
    output = Path(directory) / pak.OUTPUT
    pak.build_playable_pak(Path(os.environ["PAK"]), projects, output)
    old_files = pak.CONTROLLER_FILES
    try:
        pak.CONTROLLER_FILES = {s + ext for s in stems for ext in (".umap", ".uexp")}
        _, files = pak.mod_index(output)
    finally:
        pak.CONTROLLER_FILES = old_files

for stem in stems:
    c = pak.CookedBlueprint(files[stem + ".umap"], files[stem + ".uexp"])
    rows = {r[0]: r for r in pak.exports(c)}
    level = next(i for i, r in rows.items() if r[3] < 0 and c.imports[-r[3]-1] == "Level")
    data = pak.payload_at(c, level)
    at = pak.property_list(c, data)[1] + 12
    count, = pak.unpack("i", data, at)
    assert count == len(objects) + 2
    active = pak.unpack(f"{count}i", data, at + 4)[2:]
    tile = read_tile(c, stem + ".umap", None, None, True)
    placements = {o["stockRef"]: o for o in tile["placements"]}
    for i, ref in enumerate(active):
        assert rows[ref][1] == f"POI_Placement_{i}"
        assert placements[ref]["asset"] == objects[i]["asset"]
        if objects[i]["asset"] != secret["asset"]:
            continue
        assert all(placements[ref][k] == objects[i][k] for k in ("x", "y", "z", "yaw"))
        assert [placements[ref]["scale" + axis] for axis in "XYZ"] == [2, 2, 1.5]
        body = pak.payload_at(c, ref)
        props = pak.property_list(c, body)[0]
        root, mesh, box = range(ref + 1, ref + 4)
        assert pak.unpack("4i", body, props["BlueprintCreatedComponents"].value) == (3, root, mesh, box)
        for n in (ref, root, mesh, box):
            assert rows[n][6] == (level if n == ref else ref)
            start, *counts = pak.unpack("5i", c.header, c.export_offset + (n-1)*pak.EXPORT_RECORD_SIZE + 84)
            deps = pak.unpack(f"{sum(counts)}i", c.header, pak.unpack("i", c.header, 189)[0] + start*4)
            assert {d for d in deps if d > 0} == (
                {root, mesh, box, level} if n == ref else {ref} if n == root else {ref, root})
            if n in (mesh, box):
                child = pak.payload_at(c, n)
                parent = pak.property_list(c, child)[0]["AttachParent"]
                assert pak.unpack("i", child, parent.value) == (root,)
    print(stem, "verified mixed placements and independent spawner components")
