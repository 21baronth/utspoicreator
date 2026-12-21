"""Read-only integration checks. Run with a stock PAK and an on-foot, trailer-free stock save."""
import hashlib
import json
import math
import struct
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "Desktop"))

from drive_test import MODELS, driving_checkpoint, path_start, walking_checkpoint, named_start
from inspection import Inspection
from playable_pak import build_playable_pak, OUTPUT
from save_loot import seed_loot
from save_objects import read_list, car_class, TRAILER_CLASS
from save_pois import (SAVE_CLASS, fields, field, rewrite_save, text_value, read_world,
                       roadside_start)


def root(data):
    return fields(data, data.index(SAVE_CLASS)+len(SAVE_CLASS), len(data))[0]


def check(stock, source):
    before = hashlib.sha256(source.read_bytes()).digest()
    inspection = Inspection()
    info = inspection.load_save(stock, source)
    assert info["hasTrailer"] is False
    road = info["roads"][0]
    slot = road["slot"]
    original = inspection.checkpoint
    work = rewrite_save(original, [{"slot":slot, "place":"PLACE_23"}], ["PLACE_23"], allow_unchanged=True)
    existing = read_list(work, root(work), "SavedCars")[0]
    assert not read_list(work, root(work), "SavedTrailers")[0], "Use a test save without trailers"
    assert roadside_start({"anchors":[[0,0]],"roads":[[[50,-3,0,50,3,0]]]}) == (50,50,0,0)
    assert roadside_start({"anchors":[[0,0]],"roads":[[[50,-3,0,50,3,0]]]},with_heading=True)[4] == 0
    for model in MODELS:
        test = driving_checkpoint(work, stock, road, {"vehicle":model, "hitchTrailer":True})
        cars = read_list(test, root(test), "SavedCars")[0]
        trailers, tags = read_list(test, root(test), "SavedTrailers")
        assert len(trailers)==1 and trailers[0][0]==TRAILER_CLASS
        row = fields(test, tags[1].value, tags[1].end)[0]
        assert field(row,"Hitched","BoolProperty").flag
        assert [item for item in existing if item[0]!=car_class(model)] == [item for item in cars if item[0]!=car_class(model)]
        mine=[p for k,p in cars if k==car_class(model)]
        assert len(mine)==1 and 175 < math.dist(mine[0],trailers[0][1]) < 350
        hero = field(root(test),"SavedHero","StructProperty")
        seated = fields(test,hero.value,hero.end)[0]
        assert text_value(test,field(seated,"InCar","ObjectProperty")) == car_class(model)
        assert test.count(b"socTire")>=4 and test.count(b"WheelFL")>=1
        assert math.dist(read_world(test)[2],mine[0])<100
    hill=json.loads((ROOT/"examples/Hillside Bend.uts-poi.json").read_text())
    hill["access"]=dict(profile="pickup",trailer=True,parking=[],entry=None,
                        route=[dict(x=-14,y=-10),dict(x=2.25,y=-10)])
    a,b=[path_start(work,stock,slot,hill,reverse,"Pickup") for reverse in (False,True)]
    span=16.25-2*1.39
    assert abs(math.hypot(a["x"]-b["x"],a["y"]-b["y"])-span)<.001
    assert abs(b["z"]-a["z"]-span*2.4/16.25)<.015
    assert abs(math.cos(a["yaw"]-b["yaw"])+1)<.001
    hill["access"]["entry"] = {"x": -14 + 1.39, "y": -10}
    hill["access"]["goal"] = {"x": 2, "y": -10}
    seated = driving_checkpoint(work, stock, road, dict(vehicle="Pickup"))
    walking = walking_checkpoint(seated, stock, road, hill)
    assert math.dist(read_world(walking)[2], [100*a[k] for k in ("x","y","z")]) < 1
    assert read_list(walking, root(walking), "SavedCars")[0] == read_list(seated, root(seated), "SavedCars")[0]
    hero = field(root(walking), "SavedHero", "StructProperty")
    player = fields(walking, hero.value, hero.end)[0]
    transform = field(player, "HeroPosition", "StructProperty")
    rotation = field(fields(walking, transform.value, transform.end)[0], "Rotation", "StructProperty")
    quat = struct.unpack_from("<4f", walking, rotation.value)
    assert abs(math.cos(2 * math.atan2(quat[2], quat[3]) - a["yaw"]) - 1) < 1e-6
    assert not field(fields(walking, hero.value, hero.end)[0], "InCar", "ObjectProperty", optional=True)
    assert walking_checkpoint(walking, stock, road, hill) == walking
    loop = {**hill, "access": {**hill["access"], "walkStops": [hill["access"]["entry"], hill["access"]["goal"]],
                               "goal": {"x": -15, "y": 13}}}
    assert walking_checkpoint(seated, stock, road, loop) == walking
    for stops in [None, [None], [{"x": 0, "y": math.nan}], [hill["access"]["goal"], {"x": 0, "y": 35}],
                  [hill["access"]["entry"]] * 13]:
        try:
            walking_checkpoint(seated, stock, road, {**hill, "access": {**hill["access"], "walkStops": stops}})
        except ValueError:
            pass
        else:
            raise AssertionError("Invalid walking stops accepted")
    starts = [dict(kind="drive", name="At hill", x=-14, y=-10, yaw=0, profile="pickup", trailer=False),
              dict(kind="walk", name="At crest", **hill["access"]["entry"], yaw=0)]
    saved = {**hill, "access": {"starts": starts}}
    assert walking_checkpoint(seated, stock, road, saved, 1) == walking
    assert driving_checkpoint(work, stock, road, dict(vehicle="Pickup", testStart=0), saved) == (
        driving_checkpoint(work, stock, road, dict(vehicle="Pickup", direction="path"), hill))
    turn = {**hill, "access": {"starts": [{**starts[1], "yaw": 67.8}]}}
    pose = named_start(work, stock, slot, turn, 0)
    assert abs(pose["yaw"]-a["yaw"]-math.radians(67.8)) < .00001
    for index, model, rows in [(1, "Pickup", starts), (0, None, starts), (2, None, starts),
                               (True, None, starts), (-1, None, starts),
                               (0, None, [{**starts[1], "yaw": math.nan}]),
                               (0, "Pickup", [{**starts[0], "x": 22}])]:
        try:
            named_start(work, stock, slot, {**hill, "access": {"starts": rows}}, index, model)
        except ValueError:
            pass
        else:
            raise AssertionError("Malformed test start accepted")
    assert walking_checkpoint(work, stock, road) != walking_checkpoint(work, stock, road, hill)
    for project in [{}, {**hill,"holes":[2]}, {**hill,"access":{"entry":{"x":24,"y":3}}},
                    {**hill,"access":{**hill["access"],"goal":{"x":1,"y":31}}}]:
        try:
            walking_checkpoint(work, stock, road, project)
        except ValueError:
            pass
        else:
            raise AssertionError("Invalid walking start accepted")
    for direction,p in [("path",a),("path-end",b)]:
        args=dict(vehicle="Pickup",direction=direction)
        test=driving_checkpoint(work,stock,road,args,hill)
        assert test==driving_checkpoint(work,stock,road,args,hill)
        assert math.dist(read_world(test)[2], [100*p[k] for k in ("x","y","z")])<1
        assert test==driving_checkpoint(test,stock,road,args,hill)
    for invalid in [dict(vehicle="Modded"),dict(vehicle="Pickup",direction="bogus"),
                    dict(vehicle="Pickup",direction="path"),dict(vehicle="Pickup",parkTrailer=True,hitchTrailer=True)]:
        try:
            driving_checkpoint(work,stock,road,invalid)
        except ValueError:
            pass
        else:
            raise AssertionError(invalid)
    test=driving_checkpoint(work,stock,road,dict(vehicle="Pickup",direction="reverse",parkTrailer=True))
    car=next(p for k,p in read_list(test,root(test),"SavedCars")[0] if k==car_class("Pickup"))
    trailer=read_list(test,root(test),"SavedTrailers")[0][0][1]
    assert abs(math.dist(car,trailer)-700)<1
    try:
        driving_checkpoint(test,stock,road,dict(vehicle="Pickup",hitchTrailer=True))
    except ValueError as exc:
        assert "trailer" in str(exc)
    else:
        raise AssertionError("Second trailer was allowed")
    with TemporaryDirectory() as folder:
        output=Path(folder)/OUTPUT
        snapshot=Path(folder)/"trailer.sav"
        snapshot.write_bytes(test)
        assert Inspection().load_save(stock,snapshot)["hasTrailer"] is True
        diner=json.loads((ROOT/"examples/Roadside Diner.uts-poi.json").read_text())
        first=build_playable_pak(stock,[diner],output)
        diner["access"]=hill["access"]
        second=build_playable_pak(stock,[diner],output)
        assert first["ready"] and second["ready"] and first["sha256"]==second["sha256"]
        copy,count=seed_loot(test,stock,output,{slot},preview=True,report={})
        assert count and read_list(copy,root(copy),"SavedTrailers")[0]
    assert original==source.read_bytes() and hashlib.sha256(original).digest()==before
    print("F6 tests passed · equipment, seat, heading, trailer, saved poses, walking, loot and source preservation.")


if __name__=="__main__":
    check(Path(sys.argv[1]), Path(sys.argv[2]))
