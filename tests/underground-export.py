"""Exercise the actual stock POI packages without changing any game files.

Usage: python tests/underground-export.py <path-to-stock-pak>
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Desktop"))
from build_stock_tiles import read_tile
from playable_pak import (CONTENT, CookedBlueprint, STOCK_TEMPLATES,
                          cook_project, exports, payload_at, property_list,
                          read_base_assets, unpack)


def check(pak):
    hashes = {}
    for tile, (_, header, body) in STOCK_TEMPLATES.items():
        stem = CONTENT + tile.removeprefix("/Game/")
        hashes.update({stem+".umap": header, stem+".uexp": body})
    base = read_base_assets(pak, hashes)
    for tile in STOCK_TEMPLATES:
        stem = CONTENT + tile.removeprefix("/Game/")
        name = tile.rsplit("/", 1)[-1]
        original = CookedBlueprint(base[stem+".umap"], base[stem+".uexp"])
        terrain = read_tile(original, stem+".umap", None, None, True)
        placements = terrain["placements"]
        project = dict(schema="uts-poi", version=1, stockTile=tile,
                       plane=dict(width=45, depth=60), objects=placements)
        plain = CookedBlueprint(*cook_project(base, lambda _: None, project, "PLACE_23"))
        assert plain.export_count == original.export_count
        mesh = next(o for o in placements if ".SM_" in o["asset"])
        placements.append(dict(mesh, x=0, y=0, z=-4))
        for bad in (dict(project, holes=[0] if not terrain["holes"] else []), dict(project, stockTile="/Game/unknown")):
            try:
                cook_project(base, lambda _: None, bad, "PLACE_23")
            except ValueError as e:
                assert "terrain" in str(e).lower() or "openings" in str(e)
            else:
                raise AssertionError("Unsupported terrain accepted")

        cooked = CookedBlueprint(*cook_project(base, lambda s: s.split("."), project, "PLACE_23"))
        rows = {r[0]: r for r in exports(cooked)}
        for row in rows.values():
            assert 0 <= row[7] <= row[7]+row[8] <= len(cooked.exports)
        world, = [r for r in rows.values() if r[3]<0 and cooked.imports[-r[3]-1]=="World"]
        assert world[1:3] in (("PLACE", 24), ("PLACE_23", 0))
        rebuilt = read_tile(cooked, stem+".umap", None, None, True)
        assert rebuilt["holes"] == terrain["holes"]
        assert rebuilt["heights"] == terrain["heights"]
        level, = [r[0] for r in rows.values() if r[1]=="PersistentLevel"]
        body = payload_at(cooked, level)
        _, end = property_list(cooked, body)
        count, = unpack("i", body, end+12)
        refs = unpack(f"{count}i", body, end+16)
        assert len(set(refs)) == count
        assert count >= len(placements)+2
        assert all(rows[ref][6] == level for ref in refs)
        for obj in placements[:-1]:
            ref = obj["stockRef"]
            assert ref in refs
            if obj["asset"].endswith("BP_Ladder_C"):
                assert payload_at(cooked, ref) == payload_at(original, ref)
        print(name, "-> PLACE_23,", len(terrain["holes"]), "open cells,", count, "level actors")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
