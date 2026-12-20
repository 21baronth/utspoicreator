"""Set PAK to the stock WindowsNoEditor archive. No game files are changed."""
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Desktop"))
import playable_pak as pak
from build_stock_tiles import read_tile
from save_loot import spawners
from save_objects import SECRET

bush = dict(asset="/Game/PolygonWestern/Meshes/Props/SM_Prop_Bush_01.SM_Prop_Bush_01",
            x=0, y=0, z=0, yaw=0, scale=1)
secret = dict(asset="/Game/_ITEMS/_ItemSpawner/BP_SandSecret_Spawner.BP_SandSecret_Spawner_C",
              x=2, y=-3, z=1, yaw=45, scale=2, scaleZ=0.75)
objects = [dict(bush, x=i) for i in range(9)] + [
    secret, dict(bush, x=-5), dict(secret, x=-2), dict(secret, x=4)]
for asset in [pak.ITEM, *pak.EXTERNAL]:
    objects.extend([dict(secret, asset=asset), dict(bush, x=-1), dict(secret, asset=asset, x=7)])
projects = [dict(schema="uts-poi", version=1, plane=dict(width=45, depth=60),
                 objects=objects, stockTile=tile, name=tile or "Flat")
            for tile in [None, *(f"/Game/_MAPS/_PLACES/PLACE_{i:02d}" for i in (7,10,11,12))]]
stems = [pak.CONTENT + f"_MAPS/_PLACES/PLACE_{i}" for i in range(23, 28)]
with tempfile.TemporaryDirectory() as directory:
    output = Path(directory) / pak.OUTPUT
    result = pak.build_playable_pak(Path(os.environ["PAK"]), projects, output, preserve_slots=False)
    assert result["ready"], result
    _, files = pak.mod_index(output, {s + ext for s in stems for ext in (".umap", ".uexp")})

for stem in stems:
    c = pak.CookedBlueprint(files[stem + ".umap"], files[stem + ".uexp"])
    rows = {r[0]: r for r in pak.exports(c)}
    level = next(i for i, r in rows.items() if r[3] < 0 and c.imports[-r[3]-1] == "Level")
    data = pak.payload_at(c, level)
    at = pak.property_list(c, data)[1] + 12
    count, = pak.unpack("i", data, at)
    # Original background actors (lights, volumes and foliage) are retained on stock terrain.
    refs = pak.unpack(f"{count}i", data, at + 4)
    active = [ref for ref in refs if rows[ref][1].startswith("POI_Placement_")]
    assert len(active) == len(objects)
    assert all(c.imports[-rows[r][3]-1] in {"WorldSettings", "Landscape", "BlockingVolume",
                "PostProcessVolume", "AudioVolume", "PointLight", "DecalActor", "InstancedFoliageActor"}
               for r in refs if r not in active)
    tile = read_tile(c, stem + ".umap", None, None, True)
    placements = {o["stockRef"]: o for o in tile["placements"]}
    for i, ref in enumerate(active):
        assert rows[ref][1] == f"POI_Placement_{i}"
        assert placements[ref]["asset"] == objects[i]["asset"]
        if objects[i]["asset"] == bush["asset"]:
            continue
        assert all(placements[ref][k] == objects[i][k] for k in ("x", "y", "z", "yaw"))
        assert [placements[ref]["scale" + axis] for axis in "XYZ"] == [2, 2, 1.5]
        body = pak.payload_at(c, ref)
        props = pak.property_list(c, body)[0]
        assert c.imports[-rows[ref][3]-1] == objects[i]["asset"].split(".")[-1]
        at = props["BlueprintCreatedComponents"].value
        size, = pak.unpack("i", body, at)
        assert size == (3 if objects[i]["asset"] in (secret["asset"], *list(pak.EXTERNAL)[:2]) else 2)
        children = pak.unpack(f"{size}i", body, at+4)
        assert children == tuple(range(ref+1, ref+1+size))
        root = children[0]
        assert pak.unpack("i", body, props["RootComponent"].value) == (root,)
        for n in (ref, *children):
            assert rows[n][6] == (level if n == ref else ref)
            start, *counts = pak.unpack("5i", c.header, c.export_offset + (n-1)*pak.EXPORT_RECORD_SIZE + 84)
            deps = pak.unpack(f"{sum(counts)}i", c.header, pak.unpack("i", c.header, 189)[0] + start*4)
            assert {d for d in deps if d > 0} == (
                {*children, level} if n == ref else {ref} if n == root else {ref, root})
            assert rows[n][3] in deps and rows[n][5] in deps
            if n != ref:
                assert pak.unpack("i", body, props[rows[n][1]].value) == (n,)
                child = pak.payload_at(c, n)
                fields = pak.property_list(c, child)[0]
                if n != root:
                    assert pak.unpack("i", child, fields["AttachParent"].value) == (root,)
    print(stem, "verified mixed placements and independent spawner components")

# Only active placements count. Even bases without their own spawner can
# borrow one from PLACE_08. Never pick up unused template actors.
projects = [dict(projects[0], objects=[secret], stockTile=tile, name=tile) for tile in pak.STOCK_TEMPLATES]
with tempfile.TemporaryDirectory() as directory:
    output = Path(directory) / pak.OUTPUT
    result = pak.build_playable_pak(Path(os.environ["PAK"]), projects, output, preserve_slots=False)
    assert result["ready"], result
    for row in result["maps"]:
        stem = pak.CONTENT + "_MAPS/_PLACES/" + row["slot"]
        keys = [stem + ext for ext in (".umap", ".uexp")]
        _, files = pak.mod_index(output, set(keys))
        c = pak.CookedBlueprint(*(files[key] for key in keys))
        markers = []
        assert list(spawners(c, markers)) == []
        assert len(markers) == 1 and markers[0][0] == SECRET
        assert markers[0][2] == (0, 45, 0) and markers[0][3] == (2, 2, 1.5)
    print(f"Verified buried secret markers on {len(projects)} terrain templates.")
