"""Run with Python and the index.html created by the Windows exe's --prepare-only option.

Uses a private WebView2 profile and a packaged example. No game save is required.
"""
import json
from pathlib import Path
import sys
import tempfile
import time
import traceback

import webview


def check(entry):
    page = Path(entry).resolve(strict=True)
    project = Path(__file__).resolve().parents[1] / "examples" / "Roadside Diner.uts-poi.json"
    errors = []
    webview.settings["ALLOW_FILE_URLS"] = True
    window = webview.create_window("Architect UI checks", page.as_uri(), width=1450, height=900)
    js = window.evaluate_js

    def wait(expression):
        deadline = time.monotonic() + 12
        while time.monotonic() < deadline:
            if js(expression):
                return
            time.sleep(.1)
        raise AssertionError(expression)

    def exercise():
        try:
            wait("!!window.poiWorkshopProject")
            print("Display scale", js("devicePixelRatio"))
            js("""
                window.el=id=>document.getElementById(id);
                window.press=id=>el(id).click();
                window.layout=name=>{
                  el('layout').value=name;
                  el('layout').dispatchEvent(new Event('change'));
                };
                window.key=(key,options)=>document.body.dispatchEvent(
                  new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...options}));
                window.snapshot=()=>JSON.stringify(poiWorkshopProject.snapshot());
            """)
            assert js("document.body.dataset.layout==='architect'")
            js("window.example=" + json.dumps(json.loads(project.read_text(encoding="utf-8"))) + ";true")
            js("el('file').onchange({target:{files:[{text:async()=>JSON.stringify(example)}]}});true")
            wait("el('title').textContent===example.name")
            js("""
                window.baseline=snapshot();
                window.pick=(id,value)=>{
                  el(id).value=value;
                  el(id).dispatchEvent(new Event('change'));
                };
                window.cards=()=>document.querySelectorAll('.part-card');
                window.dropCenter=id=>{
                  const canvas=el(id), tile=cards()[0].querySelector('.asset');
                  const r=canvas.getBoundingClientRect(), dataTransfer=new DataTransfer();
                  const send=(target,type)=>target.dispatchEvent(new DragEvent(type,{
                    bubbles:true,cancelable:true,dataTransfer,clientX:r.left+r.width/2,clientY:r.top+r.height/2
                  }));
                  send(tile,'dragstart');send(canvas,'dragover');send(canvas,'drop');send(tile,'dragend');
                };
                el('search').value='diner';el('search').oninput();
                cards()[0].querySelector('.part-star').click();
                cards()[0].querySelector('.part-plus').click();
                el('collection-name').value='Stops';
                el('collection-create').requestSubmit();press('collection-close');
                pick('shelf','favorites');
            """)
            assert js("cards().length===1")
            js("pick('shelf','');press('filters');pick('part-support','marker')")
            assert js("cards().length===5")
            js("press('filters');pick('shelf','set:Stops');cards()[0].querySelector('.asset').focus()")
            wait("cards().length===1 && !el('asset-tip').hidden")
            js("press('fit');dropCenter('map3d')")
            js("""
              window.roadAction=label=>[...el('details').querySelectorAll('button')].find(b=>b.textContent===label).click();
              roadAction('Level foundation');true
            """)
            assert js("el('grade-dialog').open && el('grade-b').parentElement.hidden")
            js("el('grade-a').value='1.20';press('grade-apply')")
            assert js("poiWorkshopProject.snapshot().sculpt.some(z=>z===120)")
            js("press('undo')")
            for view in ("perspective", "top", "blueprint"):
                if view != "perspective":
                    js(f"pick('camera-view','{view}');dropCenter('map')")
                data = json.loads(js("snapshot()"))
                assert len(data["objects"]) == js("example.objects.length") + 1
                placed = data["objects"][-1]
                assert "Diner" in placed["asset"] and placed["x"] == placed["y"] == 0, placed
                if view == "perspective":
                    js("pick('camera-view','front')")
                    assert js("poiHandleController.begin('center',250,250)")
                    js("poiHandleController.move(310,190,0,false);poiHandleController.end(false)")
                    moved = json.loads(js("snapshot()"))["objects"][-1]
                    assert moved["x"] > 0 and moved["y"] == 0 and moved["z"] > placed["z"]
                    js("press('undo')")
                    assert json.loads(js("snapshot()")) == data
                js("press('undo');pick('shelf','recent')")
                assert js("cards().length===1 && snapshot()===baseline")
            for face in ("front", "right", "back", "left"):
                js(f"pick('camera-view','{face}');press('fit')")
                assert js(f"el('camera-view').value==='{face}' && !el('map3d').hidden")
            js("""
                pick('camera-view','blueprint');press('fit');key('m');
                for(const x of [0,.1]){
                  const r=el('map').getBoundingClientRect();
                  el('map').dispatchEvent(new PointerEvent('pointerdown',{
                    clientX:r.left+r.width*(.5+x),clientY:r.top+r.height/2,button:0,bubbles:true
                  }));
                }
            """)
            assert js("!el('draft-overlay').hidden")
            assert js("""
                const map=el('map');
                const zoom=Math.min((map.clientWidth-84)/example.plane.width,(map.clientHeight-84)/example.plane.depth);
                Math.abs(parseFloat(el('status').textContent)-map.getBoundingClientRect().width*.1/zoom)<.01
            """)
            js("key('Escape');pick('camera-view','perspective');pick('shelf','')")
            assert js("el('measure').getAttribute('aria-pressed')==='false' && snapshot()===baseline")
            js("press('spawn-report')")
            assert js("el('spawn-dialog').open && el('spawn-rows').children.length===3")
            js("press('spawn-select');press('spawn-always')")
            assert js("JSON.parse(snapshot()).objects.filter(o=>o.alwaysSpawn).length===3")
            js("press('undo');press('spawn-report');el('spawn-rows').firstChild.click()")
            assert js("snapshot()===baseline && el('spawn-item').options.length>1")
            js("press('fit');key('Escape')")
            # Exercise the lineup without installing a PAK or opening a system file dialog.
            js("""
                window.pak=id=>el('pak-export-'+id);
                window.exportClick=id=>pak(id).click();
                window.findSlot=null;
                window.mockBuild=async (projects,options,check)=>{
                  const maps=projects.map((p,i)=>({name:p.name,slot:'PLACE_'+(24-i),sourceIndex:i,
                    retained:0,spawners:3,roads:2,meshes:71,unsupported:[],preserved:true})).reverse();
                  const sha256='a'.repeat(64);
                  if(!check && options.expectedSha256!==sha256)throw Error('Missing build check');
                  return {maps,controller:'Test.pak',ready:true,sizeBytes:3456,sha256,installed:true,preserved:2,
                    filename:'Test.pak',...(!check?{verified:true,path:'Test.pak'}:{})};
                };
                setupPoiExport(mockBuild,(_,next)=>next(JSON.parse(snapshot())),slot=>window.findSlot=slot,
                  ()=>{}, {session:()=>1,assets:new Map(stockCatalog.assets.map(a=>[a.id,a]))});
                press('export-pak');
                const transfer=new DataTransfer();
                transfer.items.add(new File([snapshot()],'duplicate.json'));
                pak('files').files=transfer.files;pak('files').onchange();true
            """)
            wait("pak('projects').children.length===2")
            assert js("pak('check').disabled && pak('write').disabled")
            js("pak('name').value='Second';pak('name').oninput();exportClick('check')")
            wait("!pak('write').disabled")
            assert js("pak('slot').innerText.includes('PLACE_23')")
            js("exportClick('omit')")
            assert js("pak('write').disabled && !pak('report').innerText.includes('SHA-256')")
            js("exportClick('close');press('export-pak')")
            assert js("!pak('omit').checked && pak('projects').children.length===2")
            js("exportClick('check')")
            wait("!pak('write').disabled")
            js("exportClick('write')")
            wait("!pak('find').hidden")
            js("exportClick('find')")
            assert js("findSlot==='PLACE_24' && snapshot()===baseline")
            js("""
                window.sf=id=>el('save-pois-'+id);
                window.sc=id=>sf(id).click();
                const roads=['PLACE_23','PLACE_09','PLACE_05'].map((place,i)=>({
                  place,road:'Road '+i,slot:i,x:i*700,y:0,distance:i===2?null:i*700,route:[],
                  anchor:i===1?{x:740,y:10,onFoot:{x:740,y:-40,distance:50}}:null
                }));
                window.requests=[];
                setupPoiSave({native:true,request:async (action,payload)=>{
                  requests.push({action,payload});
                  if(action==='inspect-save')return {slots:roads,world:'Test',player:{x:0,y:0},
                    maps:[{slot:'PLACE_23',name:'Diner'},{slot:'PLACE_24',name:'Garage'}]};
                  if(action==='prepare-test')return {name:'Garage',place:'PLACE_24',slot:1,road:'Road 1',
                    changes:[{slot:1,road:'Road 1',before:'PLACE_09',after:'PLACE_24'}],
                    walkDistance:50,card:'Reviewed',size:10,canLaunch:true};
                  return {name:action};
                }});
                sc('open');sc('choose-save');true
            """)
            wait("!sf('choose-pak').disabled")
            js("sc('choose-pak')")
            wait("!sf('choices').hidden && !sf('prepare').disabled")
            assert js("sf('road').textContent.includes('#0')")
            js("sc('first');sc('assign')")
            assert js("sf('pending').children.length===2 && !sf('download').disabled")
            js("sc('undo');sf('map').value='PLACE_24';sf('map').onchange();sc('foot');sc('prepare')")
            wait("!sf('review').hidden")
            assert js("requests.at(-1).payload.assignments[0].slot===1 && requests.at(-1).payload.onFoot")
            assert js("!sf('launch').hidden && sf('download').hidden && sf('card').textContent==='Reviewed'")
            js("sc('back');sf('filter').value='walk';sf('filter').onchange()")
            assert js("sf('roads').children.length===1 && sf('bundle').hidden && sf('download').disabled")
            js("sc('close')")
            js("""
              pick('camera-view','top');press('street');press('road-chain');press('road-angle');
              window.roadPoint=(x,y)=>{
                const r=el('map').getBoundingClientRect();
                el('map').dispatchEvent(new PointerEvent('pointerdown',{
                  bubbles:true,button:0,clientX:r.left+r.width/2+x,clientY:r.top+r.height/2+y
                }));
              };
              roadPoint(-65,-50);roadPoint(45,-50);roadPoint(45,60);
              press('road-finish');roadAction('Grade road');true
            """)
            assert js("el('grade-dialog').open && !el('grade-join').parentElement.hidden")
            js("el('grade-b').value='1';press('grade-join');press('grade-apply')")
            assert js("poiWorkshopProject.snapshot().objects.at(-1).grade>0")
            js("press('undo');press('undo');press('undo');pick('camera-view','perspective')")
            assert js("snapshot()===baseline")
            js("window.beforeSwitch=snapshot();press('arch-theme');press('arch-library')")
            for name in ("classic", "studio", "canvas", "survey", "architect"):
                js(f"layout('{name}')")
                assert js(f"document.body.dataset.layout==='{name}' && snapshot()===beforeSwitch")
                assert js("document.querySelectorAll('#generate-open').length===1 && el('view-toggle').isConnected")
            assert js("document.body.dataset.theme==='light' && !el('library-panel').clientWidth")
            js("press('arch-library');key('k',{ctrlKey:true})")
            assert js("el('arch-palette').open")
            js("el('arch-query').value='draw road';el('arch-query').oninput();el('arch-results').firstChild.click()")
            assert js("!el('arch-palette').open && el('street').getAttribute('aria-pressed')==='true'")
            js("press('street');key(' ',{shiftKey:true,code:'Space'})")
            assert js("document.querySelector('.viewport').clientWidth===innerWidth")
            js("key('Escape');press('arch-theme')")
            window.resize(720, 600)
            wait("innerWidth<920 && el('library-panel').clientWidth>0 && !el('scene-panel').clientWidth")
            assert js("document.documentElement.scrollWidth<=innerWidth")
            js("press('toggle-scene')")
            assert js("!el('library-panel').clientWidth && el('scene-panel').clientWidth>0")
            js("press('spawn-report')")
            assert js("el('spawn-dialog').scrollWidth<=el('spawn-dialog').clientWidth")
            js("press('spawn-close')")
            js("press('export-pak')")
            assert js("pak('dialog').scrollWidth<=pak('dialog').clientWidth")
            js("exportClick('close')")
            assert js("snapshot()===beforeSwitch")
            js("""
                el('part-scale').value=140;el('part-scale').onchange();press('markers');
                window.onbeforeunload=null;location.reload();
            """)
            wait("!window.baseline && !!window.poiWorkshopProject")
            assert js("document.getElementById('part-scale').value==='140'")
            assert js("document.getElementById('markers').getAttribute('aria-pressed')==='true'")
            for value in ("favorites", "recent", "set:Stops"):
                js(f"""
                    const shelf=document.getElementById('shelf');
                    shelf.value='{value}';shelf.onchange();
                """)
                assert js("document.querySelectorAll('.part-card').length===1")
                assert js("document.querySelector('.part-card').textContent.includes('Diner')")
        except Exception:
            errors.append(traceback.format_exc())
        finally:
            js("window.onbeforeunload=null")
            window.destroy()

    with tempfile.TemporaryDirectory(prefix="architect-check-") as profile:
        webview.start(exercise, gui="edgechromium", private_mode=True, storage_path=profile)
    if errors:
        raise AssertionError(errors[0])
    print("Architect library, viewport, terrain, roads, spawners, export lineup, save finder handoff and compact panels passed.")


if __name__ == "__main__":
    check(sys.argv[1])
