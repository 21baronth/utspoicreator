"""Exercise vehicle eligibility and preservation with synthetic GVAS records and a stock PAK."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "Desktop"))
from PakKit import disk_string, pack
from save_objects import (CAR, END, MODELS, SECRET_CLASS, TRAILER, TRAILER_CLASS, VENDING, append_rows,
                          body_parts, car_class, populate_objects, read_list, saved_object)
from save_pois import SAVE_CLASS, fields, save_struct, save_tag


def checkpoint(loop, known=()):
    cars = pack("i", len(known)) + b"".join(disk_string(car_class(name)) for name in known)
    hero = save_tag("FoundedCars", "ArrayProperty", cars, disk_string("ObjectProperty"))
    world = save_tag("WorldLoopNumber_Current", "IntProperty", pack("i", loop))
    return (b"GVAS" + SAVE_CLASS + save_struct("SavedWorld", "STR_SaveWorld", world + END)
            + save_struct("SavedHero", "STR_SaveHero", hero + END) + END + bytes(4))


def check(stock):
    def rows(data, name):
        top, _ = fields(data, data.index(SAVE_CLASS) + len(SAVE_CLASS), len(data))
        return read_list(data, top, name)[0]

    def marker(kind, x):
        return kind, (x, 0, 100), (0, 0, 0, 1)

    for _, model in MODELS:
        assert b"AttachedToSocket" in body_parts(stock, model)
    sites = [marker(CAR, 0), marker(CAR, 800), marker(TRAILER, 1600),
             marker(TRAILER, 2400), marker(VENDING, 3200), marker(VENDING, 3200)]
    report = {}
    early = populate_objects(checkpoint(0), stock, sites, False, report)
    assert rows(early, "SavedCars") == [(car_class("Wrangel"), sites[0][1])]
    assert not rows(early, "SavedTrailers")
    assert len(rows(early, "SavedObjects")) == 1
    assert report["cars"] == report["vending"] == 1 and report["trailers"] == 0
    assert populate_objects(early, stock, sites, False, None) == early
    found = checkpoint(1, ["Wrangel"])
    assert populate_objects(found, stock, sites[:2], False, None) == found
    preview = populate_objects(found, stock, sites, True, report)
    assert report["cars"] == report["trailers"] == 1
    assert rows(preview, "SavedCars")[0][0] != car_class("Wrangel")
    later = populate_objects(checkpoint(3, ["Wrangel"]), stock, sites, False, report)
    assert rows(later, "SavedTrailers") == [(TRAILER_CLASS, sites[2][1])]
    assert rows(later, "SavedCars") == [(car_class("Cobra"), sites[0][1])]
    # Protect an existing trailer and a car elsewhere, even after assigning a new road.
    moved = [marker(CAR, 9000), marker(TRAILER, 11000), marker(VENDING, 0)]
    assert populate_objects(later, stock, moved, False, report) == later
    assert not any(report[key] for key in ("cars", "trailers", "vending"))
    assert len(report["notes"]) == 3
    # Model an in-progress dig, a new marker, a duplicate, and an occupied spot.
    pose = ((4500, 1200, 10), (0, 0, 0, 1), (1, 1, 1))
    partial = pack("ii", 0, 1) + disk_string("ScaleZ") + pack("i", 50)
    record = saved_object(SECRET_CLASS, pose, partial)
    digging = append_rows(later, "SavedObjects", [record])
    new = ((5200, 1200, 10), pose[1], (2, 2, 1.5))
    secrets = [pose, new, new, (sites[0][1], pose[1], pose[2])]
    refreshed = populate_objects(digging, stock, [], False, report, secrets=secrets)
    assert report["secrets"] == 1 and report["vending"] == 0
    assert record in refreshed and saved_object(SECRET_CLASS, new, bytes(8)) in refreshed
    assert populate_objects(refreshed, stock, [], False, report, secrets=secrets) == refreshed
    assert report["secrets"] == 0
    print("Partial digging, duplicate prevention, occupancy and secret transforms passed.")
    print("Vehicle unlocks, discovery, body parts, occupancy and missing save arrays passed.")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
