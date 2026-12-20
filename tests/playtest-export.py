"""Round-trip a named export and its nearest-road assignment against a real save.

Usage: python tests/playtest-export.py <stock-pak> <game-save>
"""
import hashlib
import json
import math
import struct
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "Desktop"))

from playable_pak import EXTERNAL, ITEM_SPAWNER, OUTPUT, SAND_SECRET, build_playable_pak, read_manifest
from save_loot import prepare_save, seed_loot
from save_pois import (SAVE_CLASS, field, fields, inspect_with_pak, prepare_playtest, read_world,
                       rewrite_save, write_playtest_bundle)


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
        checked = build_playable_pak(stock, [first, second], omit_unsupported=True, preserve_slots=False)
        assert checked["ready"] and "path" not in checked and not output.exists()
        assert [row["sourceIndex"] for row in checked["maps"]] == [0, 1]
        result = build_playable_pak(stock, [first, second], output, omit_unsupported=True,
                                    preserve_slots=False, expected_sha256=checked["sha256"])
        assert result["ready"] and result["verified"] and output.is_file()
        written = output.read_bytes()
        assert len(written) == checked["sizeBytes"] == result["sizeBytes"]
        assert hashlib.sha256(written).hexdigest() == result["sha256"] == checked["sha256"]
        try:
            build_playable_pak(stock, [second, first], output, omit_unsupported=True,
                               preserve_slots=False, expected_sha256=checked["sha256"])
        except ValueError as exc:
            assert "changed since" in str(exc)
        else:
            raise AssertionError("A changed lineup replaced a checked PAK")
        assert output.read_bytes() == written
        # Give the stock archive an isolated Paks folder with our named export.
        isolated = SimpleNamespace(name=stock.name, parent=output.parent, open=stock.open)
        reordered = build_playable_pak(isolated, [second, first], omit_unsupported=True)
        assert reordered["installed"] and reordered["preserved"] == 2
        assert [r["sourceIndex"] for r in reordered["maps"]] == [1, 0]
        assert reordered["maps"][0]["unsupported"][0]["id"] == "export-test-road"
        assert all(r["preserved"] for r in reordered["maps"])
        print("Dry run, verified PAK, stale check rejection and previous file preservation passed.")
        _, manifest = read_manifest(output)
        assert manifest["maps"] == [{"slot": "PLACE_23", "name": first["name"]},
                                    {"slot": "PLACE_24", "name": second["name"]}]
        before = inspect_with_pak(original, stock, output)
        assert before["world"] == read_world(original)[0]
        assert before["player"] == dict(zip("xy", (round(n/100) for n in read_world(original)[2])))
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
        other = next(r for r in before["slots"] if r["slot"] != nearest["slot"])
        moved_test = prepare_playtest(copy, stock, output, save.name, output.name, target,
                                      [{"slot": other["slot"], "place": target}])
        assert moved_test.summary["slot"] == other["slot"]
        assert {r["slot"]: r["after"] for r in moved_test.summary["changes"]} == {
            other["slot"]: target, nearest["slot"]: other["place"]}
        assert moved_test.summary["size"] == len(moved_test.data)
        for _ in range(2):
            moved_test.write(bundle, output)
            with ZipFile(bundle) as archive:
                assert archive.read("SaveGames/" + save.name) == moved_test.data
                assert archive.read("PLAYTEST.txt").decode() == moved_test.card
        print("Explicit road, both sides of the swap and identical checkpoint replays passed.")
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

        # Exercise the same combined object + item checkpoint as the Windows preview.
        points = [dict(asset=asset, x=x, y=y, z=.15, yaw=35, scale=1)
                  for asset, x in zip(EXTERNAL, (-10, 0, 10)) for y in (-10, 10)]
        secret = dict(asset=SAND_SECRET, x=3, y=3, z=0, yaw=15, scale=1)
        project["objects"] = points + [dict(loot, y=0, alwaysSpawn=True), secret, dict(secret, x=9)]
        assert build_playable_pak(stock, [project], output, preserve_slots=False)["ready"]
        pinned = rewrite_save(original, job, maps, allow_unchanged=True)
        report = {}
        preview, n = seed_loot(pinned, stock, output, {road["slot"]}, preview=True, report=report)
        assert n == 1 and report["vending"] == 2
        assert report["secrets"] == 2
        assert preview.count(b"BP_SandSecret_C") == original.count(b"BP_SandSecret_C") + 2
        assert report["trailers"] == int(b"Trailer_Small_C" not in original)
        assert preview.count(b"BP_Vending_C") == original.count(b"BP_Vending_C") + 2
        assert seed_loot(preview, stock, output, {road["slot"]}, preview=True) == (preview, 0)
        normal = {}
        edited, n = prepare_save(original, stock, output, job, maps, report=normal)
        assert n == 1 and normal["vending"] == 2
        assert normal["secrets"] == 2
        if b"WorldLoopNumber_Current" not in original:
            assert normal["trailers"] == 0 and any("loop 3" in note for note in normal["notes"])
        assert prepare_save(edited, stock, output, job, maps) == (edited, 0)
        plan = write_playtest_bundle(bundle, original, stock, output, save.name, output.name, "PLACE_23", job)
        assert plan["objectsAdded"] == normal
        with ZipFile(bundle) as archive:
            assert archive.read("SaveGames/" + save.name) == edited
            assert "Vending machines added 2" in archive.read("PLAYTEST.txt").decode()
            assert "Buried secrets added 2" in archive.read("PLAYTEST.txt").decode()
        assert original == save.read_bytes()
        print("Vehicle and vending markers, preview, progression, duplicate prevention and playtest ZIP passed.")


if __name__ == "__main__":
    check(*map(Path, sys.argv[1:]))
