"""Run with a local stock PAK. Uses private temporary files and never starts the game."""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Desktop"))

from build_stock_tiles import read_tile
from playable_pak import (CONTENT, CONTROLLER_FILES, ITEM_SPAWNER, MANIFEST, OUTPUT, STOCK_TEMPLATES,
                          CookedBlueprint, build_playable_pak, cook_project, exports, mod_index,
                          payload_at, property_list, read_base_assets, unpack)
from road_export import panels
from save_loot import item_catalog, spawners


def check(stock):
    road = dict(asset="uts-poi:street", x=0, y=0, z=0, length=20, width=6, yaw=90, scale=1)
    loot = dict(asset=ITEM_SPAWNER, x=-3, y=2, z=.45, yaw=60, scale=1, alwaysSpawn=True)
    project = dict(schema="uts-poi", version=1, name="Inspection", plane=dict(width=45, depth=60),
                   objects=[road, dict(road, roadType="dirt", roadShape="tee", x=12), loot])
    pieces = list(panels(road))
    assert len(pieces) == 4
    assert [round(p["y"]) for p, _ in pieces] == [-5, 0, 5, 10]
    assert all(abs(p["x"]) < 1e-6 and p["scaleY"] == .6 for p, _ in pieces)
    assert len(list(panels(dict(road, roadShape="cross")))) == 5
    left, right = [list(panels(dict(road, roadShape=shape))) for shape in ("left", "right")]
    assert len(left) == len(right) >= 12
    for (a, _), (b, _) in zip(left, right):
        assert abs(a["x"]+b["x"]) < 1e-6 and abs(a["y"]-b["y"]) < 1e-6
    assert abs(left[-1][0]["x"]) < 1e-6 and left[-1][0]["y"] == 10
    with tempfile.TemporaryDirectory() as tmp:
        output = Path(tmp) / OUTPUT
        preview = dict(view="camera", camera=dict(x=1, y=-20, z=3, yaw=90, pitch=-8), light="low")
        report = build_playable_pak(stock, [project], output, preview=preview)
        assert report["ready"] and report["controller"] is None
        row = report["maps"][0]
        assert row["roads"] == 2 and row["spawners"] == 1 and not row["unsupported"]
        name = CONTENT + "_MAPS/_PLACES/PLACE_23"
        entries, data = mod_index(output, {name + ".umap", name + ".uexp"})
        assert entries == set(data) | {MANIFEST} and not entries & CONTROLLER_FILES
        c = CookedBlueprint(data[name + ".umap"], data[name + ".uexp"])
        assert {"InspectionStart", "InspectionLight1", "InspectionLight2", "InspectionSky",
                "OverrideMaterials", "MAT_cBrown", "BP_ItemSpawner_C"} <= set(c.names)
        rows = {r[1]: r for r in exports(c)}
        start = payload_at(c, rows["InspectionStart"][0]+1)
        loc = property_list(c, start)[0]["RelativeLocation"]
        assert unpack("3f", start, loc.value) == (150, -2000, 300)
        original = output.read_bytes()
        bad = dict(project, objects=[loot, dict(road, id="slope", pitch=10)])
        failed = build_playable_pak(stock, [bad], output, preview={})
        assert not failed["ready"] and failed["maps"][0]["unsupported"][0]["id"] == "slope"
        assert output.read_bytes() == original
        skipped = build_playable_pak(stock, [bad], output, preview={}, omit_unsupported=True)
        assert skipped["ready"] and skipped["maps"][0]["spawners"] == 1
        assert not build_playable_pak(stock, [dict(project, objects=[dict(loot, lootRef=99999)])], preview={})["ready"]
        print("Inspection map, camera, road panel transforms and strict export passed.")

    total = 0
    classes = set()
    for tile, (_, header, body) in STOCK_TEMPLATES.items():
        stem = CONTENT + tile.removeprefix("/Game/")
        base = read_base_assets(stock, {stem+".umap": header, stem+".uexp": body})
        source = CookedBlueprint(base[stem+".umap"], base[stem+".uexp"])
        table = read_tile(source, stem+".umap", None, None, True)["loot"]
        objects = [dict(loot, lootRef=ref, alwaysSpawn=not item["always"]) for ref, item in table.items()]
        cooked = CookedBlueprint(*cook_project(base, lambda _: None, dict(project, stockTile=tile, objects=objects),
                                                "PLACE_23"))
        assert "InspectionStart" not in cooked.names
        active = list(spawners(cooked))
        assert len(active) == len(table)
        classes.update(item[0] for item in active)
        rows = {r[0]: r for r in exports(cooked)}
        for i, entry in enumerate(table.values()):
            actor = source.export_count + 1 + i * 3
            data = payload_at(cooked, actor)
            props = property_list(cooked, data)[0]
            assert cooked.imports[-unpack("i", data, props["ItemToSpawn"].value)[0]-1] == entry["name"]
            assert props["AlwaysSpawn"].boolean != entry["always"]
            assert unpack("i", data, props["RootComponent"].value)[0] == actor + 1
            assert rows[actor+1][6] == rows[actor+2][6] == actor
            arrow = payload_at(cooked, actor + 2)
            assert unpack("i", arrow, property_list(cooked, arrow)[0]["AttachParent"].value)[0] == actor + 1
            total += 1
    defaults, categories = item_catalog(stock, classes)
    assert categories and all(categories.values())
    assert any(b"Water\0" in params for params in defaults.values())
    print(f"Read back {total} cloned spawners and resolved {len(categories)} loot categories.")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
