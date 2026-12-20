"""Round-trip a named export and its nearest-road assignment against a real save.

Usage: python tests/playtest-export.py <stock-pak> <game-save>
"""
import json
import math
import struct
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "Desktop"))

from playable_pak import ITEM_SPAWNER, OUTPUT, build_playable_pak, read_manifest
from save_loot import prepare_save
from save_pois import SAVE_CLASS, field, fields, inspect_with_pak, read_world, rewrite_save, write_playtest_bundle


def check(stock, save):
    first = json.loads((ROOT / "examples/Windmill Yard.uts-poi.json").read_text(encoding="utf-8"))
    second = {**first, "name": "Windmill Yard B"}
    first["objects"].append({**first["objects"][0], "id": "export-test-road", "asset": "uts-poi:street"})
    original = save.read_bytes()
    with tempfile.TemporaryDirectory(prefix="poi-playtest-") as temp:
        output = Path(temp) / OUTPUT
        strict = build_playable_pak(stock, [first, second], output, preserve_slots=False)
        assert not strict["ready"] and not output.exists()
        assert strict["maps"][0]["unsupported"][0]["id"] == "export-test-road"
        result = build_playable_pak(stock, [first, second], output, omit_unsupported=True, preserve_slots=False)
        assert result["ready"] and output.is_file()
        _, manifest = read_manifest(output)
        assert manifest["maps"] == [{"slot": "PLACE_23", "name": first["name"]},
                                    {"slot": "PLACE_24", "name": second["name"]}]
        before = inspect_with_pak(original, stock, output)
        nearest = before["slots"][0]
        assert nearest["route"] and nearest["route"][-1]["road"] == nearest["road"]
        assert nearest["anchor"] and nearest["distance"] >= 0
        target = "PLACE_24" if nearest["place"] == "PLACE_23" else "PLACE_23"
        copy = rewrite_save(original, [{"slot": nearest["slot"], "place": target}],
                            [row["slot"] for row in before["maps"]])
        assert len(copy) == len(original) and save.read_bytes() == original
        after = inspect_with_pak(copy, stock, output)
        assert after["slots"][0] == {**nearest, "place": target}
        changed = [a for a, b in zip(after["slots"], before["slots"]) if a != b]
        assert len(changed) == (2 if any(row["place"] == target for row in before["slots"]) else 1)
        print(f"{target} assigned to {nearest['road']}. Route and POI anchor round-trip passed.")

        bundle = Path(temp) / "playtest.zip"
        assignment = {"slot": nearest["slot"], "place": target}
        plan = write_playtest_bundle(bundle, original, stock, output, save.name, output.name, target, [assignment])
        assert plan["slot"] == nearest["slot"]
        with ZipFile(bundle) as archive:
            assert archive.testzip() is None
            assert archive.read("PAKs/" + output.name) == output.read_bytes()
            assert archive.read("SaveGames/" + save.name) == copy
            guide = archive.read("PLAYTEST.txt").decode()
            assert nearest["road"] in guide and nearest["route"][0]["instruction"] in guide
        repinned = write_playtest_bundle(bundle, copy, stock, output, save.name, output.name, target)
        assert repinned == plan
        with ZipFile(bundle) as archive:
            assert archive.read("SaveGames/" + save.name) == copy
        assert save.read_bytes() == original
        print("Playtest ZIP preserves exact PAK, pinned save and route card.")
        walk = write_playtest_bundle(bundle, original, stock, output, save.name, output.name,
                                     target, [assignment], on_foot=True)
        with ZipFile(bundle) as archive:
            moved = archive.read("SaveGames/" + save.name)
            assert "On-foot start" in archive.read("PLAYTEST.txt").decode()
        template, chunks, position, _ = read_world(moved)
        assert chunks == read_world(copy)[1] and len(moved) == len(copy)
        start = nearest["anchor"]["onFoot"]
        assert walk["walkDistance"] == start["distance"]
        for coord, key in zip(position, "xyz"):
            assert abs(coord-100*start[key]) < .1
        top, _ = fields(moved, moved.index(SAVE_CLASS)+len(SAVE_CLASS), len(moved))
        hero = field(top, "SavedHero", "StructProperty")
        player, _ = fields(moved, hero.value, hero.end)
        transform = field(player, "HeroPosition", "StructProperty", "Transform")
        pose, _ = fields(moved, transform.value, transform.end)
        rotation = field(pose, "Rotation", "StructProperty", "Quat")
        _, _, z, w = struct.unpack_from("<4f", moved, rotation.value)
        assert math.isclose(2*math.atan2(z,w),start["yaw"],abs_tol=1e-6)
        restored = bytearray(moved)
        for name in ("Translation", "Rotation"):
            tag = pose[name]
            restored[tag.value:tag.end] = copy[tag.value:tag.end]
        assert restored == copy and save.read_bytes() == original
        print("The on-foot ZIP only changes the player pose in its copy of the pinned save.")

        loot = dict(asset=ITEM_SPAWNER, x=0, z=.4, yaw=30, scale=1, lootRef=38)
        project = dict(first, objects=[dict(loot, y=i*2, alwaysSpawn=i<2) for i in range(8)])
        assert build_playable_pak(stock, [project], output, preserve_slots=False)["ready"]
        # Keep the target road fixed even if the original save already has PLACE_23.
        road = next((r for r in before["slots"] if r["place"] == "PLACE_23"), nearest)
        job = [{"slot": road["slot"], "place": "PLACE_23"}]
        maps = ["PLACE_23"]
        seeded, count = prepare_save(original, stock, output, job, maps)
        assert count in (5, 6)  # two guaranteed, three ordinary or four with More Items
        assert seeded.count(b"ITEM_WaterBottle_C") == original.count(b"ITEM_WaterBottle_C") + count
        assert prepare_save(seeded, stock, output, job, maps) == (seeded, 0)
        plan = write_playtest_bundle(bundle, original, stock, output, save.name, output.name, "PLACE_23", job)
        assert plan["lootAdded"] == count
        with ZipFile(bundle) as archive:
            assert archive.read("SaveGames/" + save.name) == seeded
        assert original == save.read_bytes()
        print("Mixed loot, same-road refresh, ZIP and duplicate prevention passed.")


if __name__ == "__main__":
    check(*map(Path, sys.argv[1:]))
