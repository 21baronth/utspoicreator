"""Read-only checks. Supply the stock PAK, optionally followed by stock game saves."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Desktop"))
from save_pois import (POI, inspect_save, inspect_world, poi_anchors, road_routes,
                       template_headings, terrain_walk_start)


def test_terrain():
    tile = dict(anchors=[[0, 0, 0, 0]], meshes=[], ground=lambda x, y: .01*x)
    assert terrain_walk_start(tile)[:3] == (44, 44, 0)
    tile["meshes"] = [["obstacle", 44, 0, 0, 0, 1, 1]]
    assert terrain_walk_start(tile)[1] > 55
    for ground in (lambda x,y: None, lambda x,y: x, lambda x,y: 8, lambda x,y: float("nan")):
        assert terrain_walk_start(dict(tile,ground=ground)) is None


def test_templates(stock):
    for i, count in enumerate((39, 35, 33, 37), 1):
        roles = {}
        angles = template_headings(stock, f"SHABLON_{i:02d}", roles=roles)
        assert len(angles) == len(roles) == count
        assert sum(v.startswith("END") for v in roles.values()) == 2
        rows = []
        for n, (point, yaw) in enumerate(angles):
            role = roles[point]
            kind = "END" if role.startswith("END") else role.replace("CROSS","CROSS_")
            rows.append(dict(location=(*point,0), slot=n, road=kind+"_BIOM3_01"))
        yaws = {n:a[1] for n,a in enumerate(angles)}
        assert len(road_routes(rows, rows[0]["location"], yaws)) == count
    for biome in (1,3,4):
        rows = [dict(slot=i, location=(0,0,0), road=f"ROAD_BIOM{biome}_{i:02d}") for i in range(1,49)]
        anchors = poi_anchors(stock, rows, {r["slot"]:0 for r in rows})
        assert len(anchors) == len(rows)
        for a in anchors.values():
            walk = a["onFoot"]
            assert 40 <= walk["distance"] <= 160
            assert not walk.get("terrainEstimate") or "roadYaw" not in a


def test_save(stock, source):
    original = source.read_bytes()
    world = inspect_world(original, stock)
    rows = world["chunks"]
    assert sum(len(r["links"]) for r in rows) == 2*(len(rows)-1)
    assert len({r["destination"] for r in rows if r.get("direction")}) == 2
    assert all(r["slot"] in rows[k]["links"] for r in rows for k in r["links"])
    slots = inspect_save(original, stock)
    assert len(slots) == sum(bool(POI.fullmatch(r["place"])) for r in rows)
    assert all(r["route"] and r["anchor"] for r in slots)
    assert source.read_bytes() == original
    print(world["template"], world["biome"], world["loop"], len(slots), "routes and anchors")


if __name__ == "__main__":
    test_terrain()
    pak = Path(sys.argv[1])
    test_templates(pak)
    for filename in sys.argv[2:]:
        test_save(pak, Path(filename))
    print("Four templates, 144 uppercase road names and ground checks passed.")
