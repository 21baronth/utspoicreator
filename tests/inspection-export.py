"""Run with a local stock PAK. Uses private temporary files and never starts the game."""
import sys
import math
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
    for grade in (-30, -8, 10, 30):
        pitched = list(panels(dict(road, grade=grade), uneven=True))
        previous = .04 - grade/10
        for part, _ in pitched:
            pitch = math.radians(part["pitch"])
            length = 5 * part["scaleX"]
            assert math.isclose(length * math.cos(pitch), 5)
            assert abs(part["z"] - length * math.sin(pitch) - previous) < 1e-6
            previous = part["z"]
        assert abs(previous - (.04 + grade/10)) < 1e-6
    for invalid in [dict(grade=31), dict(grade=2, roadShape="tee"), dict(grade=-5, drape=True)]:
        try:
            list(panels(dict(road, **invalid)))
        except ValueError:
            continue
        raise AssertionError("Invalid road passed export checks")
    assert len(list(panels(dict(road, roadShape="cross")))) == 5
    left, right = [list(panels(dict(road, roadShape=shape))) for shape in ("left", "right")]
    assert len(left) == len(right) >= 12
    for (a, _), (b, _) in zip(left, right):
        assert abs(a["x"]+b["x"]) < 1e-6 and abs(a["y"]-b["y"]) < 1e-6
    # The terminal panels overlap a tangent straight by half the width times
    # tan(half a chord angle). Recover the design ends before checking positions.
    extra = road["width"]/2 * math.tan(math.pi/(4*len(left)))
    for bend in (left, right):
        for part, sign in [(bend[0][0], -1), (bend[-1][0], 1)]:
            angle = math.radians(part["yaw"])
            shift = extra if sign > 0 else part["scaleX"]*5 - extra
            assert abs(part["x"] - shift*math.cos(angle)) < 1e-6
            assert abs(part["y"] - shift*math.sin(angle) - sign*10) < 1e-6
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
