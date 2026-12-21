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
                window.assetTab=label=>[...el('tabs').children].find(b=>b.textContent===label).click();
                window.folder=label=>[...el('assets').querySelectorAll('summary')].find(s=>s.firstChild.textContent===label);
                window.findAssets=text=>{el('search').value=text;el('search').oninput();};
            """)
            assert js("el('part-categories').getAttribute('aria-pressed')==='true' && !!folder('Building parts')")
            js("assetTab('Props');folder('Furniture & interiors').click();true")
            wait("!!folder('Shelves, cabinets & lockers')")
            js("folder('Shelves, cabinets & lockers').click();true")
            wait("cards().length>0 && !el('part-collapse').disabled")
            assert js("cards().length===Number(folder('Shelves, cabinets & lockers').querySelector('small').textContent)")
            js("el('assets').scrollTop=160;true")
            wait("el('assets').scrollTop===160")
            js("findAssets('chain link');true")
            assert js("cards().length>0 && !el('assets').querySelector('details:not([open])')")
            js("findAssets('');true")
            wait("folder('Furniture & interiors').parentElement.open && el('assets').scrollTop===160")
            js("assetTab('Spawn points');folder('Gameplay spawners').click();true")
            wait("!!folder('Vehicles')")
            js("folder('Vehicles').click();true")
            wait("cards().length>0")
            js("press('part-collapse');assetTab('Props');true")
            assert js("folder('Shelves, cabinets & lockers').parentElement.open && cards().length>0")
            js("press('part-grid');true")
            assert js("!el('assets').querySelector('details') && !!el('assets').querySelector('.more-parts')")
            js("press('part-categories');assetTab('Buildings');true")
            assert js("!el('assets').querySelector('details[open]') && snapshot()===baseline")
            js("""
                findAssets('diner');
                cards()[0].querySelector('.part-star').click();
                cards()[0].querySelector('.part-plus').click();
                el('collection-name').value='Stops';
                el('collection-create').requestSubmit();press('collection-close');
                pick('shelf','favorites');
            """)
            assert js("cards().length===1")
            js("""
              [...document.querySelectorAll('button.object')].find(b=>b.textContent.includes('Diner 01')).click();
              press('interior');true
            """)
            wait("el('room-studio').open && el('room-plan').width>100")
            assert js("el('room-theme').value==='diner' && el('room-zone').options.length>0")
            assert js("el('room-studio').scrollWidth<=el('room-studio').clientWidth+1")
            assert js("el('room-plan').getBoundingClientRect().width>150")
            assert js("!el('room-add').disabled")
            js("press('room-add');press('room-close');el('room-cut').value='1.35';el('room-cut').oninput();true")
            assert js("JSON.parse(snapshot()).objects.length>example.objects.length")
            js("press('undo');press('interior');true")
            assert js("snapshot()===baseline")
            js("window.kit=id=>el('kit-'+id);press('prefabs');true")
            wait("kit('dialog').open && kit('list').querySelectorAll('button').length===5")
            wait("!kit('3d').hidden && kit('3d').width>100")
            assert js("kit('list').querySelectorAll('canvas').length===5")
            js("""
              press('kit-link');kit('columns').value=2;
              kit('spin').value=7;kit('jitter').value=0.1;press('kit-reroll');
              press('kit-center');press('kit-apply');true
            """)
            assert js("new Set(JSON.parse(snapshot()).objects.slice(-10).map(o=>o.kitLink.family)).size===1")
            js("press('undo');press('prefabs');true")
            wait("kit('dialog').open && kit('list').querySelectorAll('button').length===5")
            assert js("snapshot()===baseline")
            js("""
              kit('columns').value=3;kit('rows').value=2;
              press('kit-turn');press('kit-center');true
            """)
            assert js("kit('total').textContent.includes('30 objects') && !kit('map').hidden")
            js("kit('x').value=-21;kit('x').dispatchEvent(new Event('input',{bubbles:true}));true")
            assert js("kit('apply').disabled && !kit('cursor').disabled")
            js("press('kit-center');press('kit-apply');true")
            assert js("JSON.parse(snapshot()).objects.length===example.objects.length+30")
            assert js("new Set(JSON.parse(snapshot()).objects.slice(-30).map(o=>o.group)).size===6")
            js("press('prefabs');true")
            wait("kit('dialog').open && kit('summary').textContent.includes('30 objects')")
            js("kit('name').value='Patio';press('kit-save');true")
            wait("kit('status').textContent.includes('Saved locally')")
            js("press('kit-close');press('undo');true")
            assert js("snapshot()===baseline")
            js("press('prefabs');true")
            wait("kit('dialog').open && kit('list').innerText.includes('Patio')")
            js("""
              press('kit-cursor');
              const map=el('map3d'), rect=map.getBoundingClientRect();
              map.dispatchEvent(new PointerEvent('pointerdown',{button:0,clientX:rect.x+rect.width/2,
                clientY:rect.y+rect.height/2,shiftKey:true,bubbles:true}));
              true
            """)
            assert js("JSON.parse(snapshot()).objects.length===example.objects.length+30 && !poiHandleController.anchor()")
            js("key('Escape');press('undo');true")
            assert js("snapshot()===baseline")
            js("""
              window.access=id=>el('access-'+id);
              window.accessTab=mode=>document.querySelector('#access-tabs [data-mode='+mode+']').click();
              window.mapClick=(x,y)=>{
                const c=access('map'),r=c.getBoundingClientRect(),scale=Math.min((r.width-32)/45,(r.height-32)/60);
                const e={button:0,clientX:r.x+r.width/2+x*scale,clientY:r.y+r.height/2+y*scale};
                const capture=c.setPointerCapture;
                c.setPointerCapture=()=>{};
                try{c.onpointerdown(e);c.onpointerup(e);}finally{c.setPointerCapture=capture;}
              };
              press('access-open');true
            """)
            assert js("access('dialog').open && access('summary').querySelectorAll('button').length===7")
            js("accessTab('drive');press('access-follow');press('access-trailer')")
            assert js("!access('play').disabled && +access('slider').max>100")
            js("press('access-route');mapClick(0,-19);mapClick(-5,-3.982);true")
            assert js("access('routing').hidden && access('waypoint').options.length===3")
            assert js("access('cue').textContent.includes('Right 90°')")
            js("access('compare').open=true;true")
            wait("access('comparisons').querySelectorAll('button:enabled').length===16")
            assert js("access('comparisons').querySelectorAll('[data-review]').length>0")
            js("access('compare').open=false;true")
            js("""
              accessTab('report');
              const download=HTMLAnchorElement.prototype.click;
              try{
                HTMLAnchorElement.prototype.click=function(){
                  fetch(this.href).then(r=>r.text()).then(html=>{
                    window.sheet=new DOMParser().parseFromString(html,'text/html');
                  });
                };
                press('access-html');
              }finally{HTMLAnchorElement.prototype.click=download;}
              true
            """)
            wait("!!window.sheet")
            assert js("sheet.querySelectorAll('#driving table:last-of-type tbody tr').length===16")
            assert js("sheet.querySelector('.site img').src.startsWith('data:image/png') && !sheet.querySelector('script')")
            assert js("Array.from(sheet.links).every(a=>sheet.getElementById(a.hash.slice(1)))")
            js("access('query').value='no such finding';access('query').oninput();true")
            assert js("!access('findings').querySelector('.finding')")
            js("access('query').value='';access('query').oninput();accessTab('drive');true")
            js("press('access-insert');true")
            assert js("access('waypoint').options.length===4 && access('waypoint').value==='1'")
            js("press('access-pop');press('access-pop');true")
            assert js("+access('slider').max>100")
            assert js("!access('elevation').hidden && !access('csv').disabled && access('readout').textContent.includes('% grade')")
            js("pick('access-view','chase');true")
            wait("access('map').hidden && !access('3d').hidden && access('3d').width>300")
            js("press('access-play');true")
            wait("+access('slider').value>0")
            js("press('access-play');pick('access-view','driver');press('access-fit');true")
            assert js("access('view').value==='driver' && access('png').textContent==='Save view'")
            js("press('access-mark');access('start-name').value='Delivery';access('start-name').oninput();press('access-rename');true")
            assert js("access('start-list').options.length===1 && access('start-list').innerText.includes('Delivery')")
            js("accessTab('walk');press('access-start');mapClick(0,-25);mapClick(0,15);true")
            assert js("access('elevation').hidden && access('3d').hidden && !access('map').hidden")
            assert js("access('walk-result').textContent.includes('walking route')")
            js("press('access-reserve');true")
            assert js("!access('reserved').hidden && access('reserved').innerText.includes('Pickup')")
            js("press('access-reserve');true")
            js("press('access-add-stop');mapClick(0,22);press('access-add-stop');press('access-loop');true")
            assert js("access('stops').options.length===2 && !access('walk-csv').disabled")
            js("press('access-earlier');press('access-next-stop');true")
            wait("!access('3d').hidden && access('leg-note').innerText.includes('arrived')")
            js("press('access-overhead');press('access-remove-stops');press('access-clear-goal');mapClick(0,15);true")
            assert js("access('target').options.length>2 && !access('pin').disabled")
            js("press('access-pin');press('access-stroll-play');true")
            wait("!access('3d').hidden && +access('steps').value>0")
            js("press('access-stroll-play');press('access-mark-walk');press('access-overhead');true")
            assert js("access('start-list').options.length===2")
            js("press('access-locate');true")
            assert js("access('summary').querySelectorAll('button').length===8")
            js("press('access-preview');access('start-yaw').value=45;access('start-yaw').oninput();press('access-rename');true")
            assert js("!access('3d').hidden && access('start-note').textContent.includes('45°')")
            js("press('access-preview');true")
            js("""
              pick('access-result','passed');
              access('log-note').value='Walk through garage';
              access('log-note').oninput();
              press('access-next-test');true
            """)
            assert js("access('start-list').value==='0' && access('result').value==='pending'")
            js("press('access-setups');true")
            assert js("access('variant').options.length===16 && access('add-variant').textContent==='Open T1'")
            js("pick('access-variant','14');true")
            assert js("access('variant-check').textContent.includes('Bear solo')")
            js("press('access-close-variants');true")
            assert js("access('start-list').options.length===2 && access('variants').hidden")
            js("pick('access-result','issue');pick('access-start-list','1');true")
            assert js("access('log-count').textContent.includes('1 / 2 passed') && access('log-note').value==='Walk through garage'")
            js("access('start-yaw').value=46;access('start-yaw').oninput();press('access-rename');true")
            assert js("access('result').value==='retest' && access('log-note').value==='Walk through garage'")
            js("access('start-yaw').value=45;access('start-yaw').oninput();press('access-rename');true")
            assert js("access('result').value==='passed'")
            js("window.startXY=()=>['x','y'].map(k=>access('start-'+k).value).join(',');window.priorXY=startXY();press('access-find-start');true")
            assert js("!access('start-alternatives').hidden && access('start-choice').options.length>0 && startXY()===priorXY")
            js("press('access-cancel-position');press('access-find-start');press('access-use-position');true")
            assert js("access('result').value==='retest' && startXY()!==priorXY && access('start-yaw').value==='45'")
            js("press('access-undo-start');true")
            assert js("startXY()===priorXY && access('result').value==='passed'")
            js("accessTab('walk');true")
            assert js("access('3d').hidden && access('pin').textContent==='Pinned'")
            js("press('access-save');true")
            assert js("JSON.parse(snapshot()).access.trailer && JSON.parse(snapshot()).access.entry.y < -24 && JSON.parse(snapshot()).access.goal.y > 14")
            assert js("JSON.parse(snapshot()).access.starts.map(s=>s.kind).join(',')==='drive,walk'")
            assert js("JSON.parse(snapshot()).access.starts.map(s=>s.test.outcome).join(',')==='issue,passed'")
            js("if(el('route-guide').getAttribute('aria-pressed')==='false')press('route-guide');true")
            assert js("!el('draft-overlay').hidden")
            js("press('route-guide');true")
            js("press('undo');true")
            assert js("snapshot()===baseline")
            js("""
              press('access-open');accessTab('park');mapClick(11,24);
              access('count').value=1;press('access-face');
              press('access-pave');press('access-level');press('access-driveway');
              pick('access-marker','car');access('park-tools').oninput();true
            """)
            assert js("!access('place').disabled"), js("access('estimate').textContent")
            js("press('access-place');true")
            assert js("JSON.parse(snapshot()).objects.length===example.objects.length+3 && JSON.parse(snapshot()).access.parking.length===1")
            js("press('undo');true")
            assert js("snapshot()===baseline")
            js("""
              press('access-open');accessTab('park');
              access('count').value=3;press('access-size');
              press('access-level');press('access-pave');press('access-driveway');
              press('access-pair');press('access-find-space');true
            """)
            assert js("!access('place').disabled && !access('spaces').hidden"), js("access('estimate').innerText")
            js("pick('access-marker-2','trailer');access('park-tools').oninput();true")
            assert js("access('place').disabled && access('estimate').textContent.includes('4.5 m')")
            js("press('access-pair');press('access-place');true")
            assert js("JSON.parse(snapshot()).objects.length===example.objects.length+4")
            js("press('access-open');accessTab('drive');true")
            assert js("access('bay-exit').disabled && access('bay-check').textContent.includes('Car marker')")
            js("pick('access-parked','bear');press('access-find-row');true")
            wait("!access('approach-options').hidden || access('approach-status').textContent.includes('No usable')")
            assert js("!access('approach-options').hidden && access('approach-list').selectedOptions[0].textContent.includes('Bay 2')")
            assert js("access('save').disabled && access('download').disabled && access('approach-title').textContent.includes('Bear')")
            js("press('access-approach-use');true")
            assert js("access('bay').value==='0,1' && !access('play').disabled && !access('pop').disabled")
            js("press('access-pop');pick('access-parked','');true")
            assert js("access('play').disabled")
            js("pick('access-bay','0,1');press('access-bay-exit');true")
            assert js("access('start-name').value.includes('Exit row 1')")
            js("press('access-bay-walk');press('access-save');true")
            assert js("!!JSON.parse(snapshot()).access.entry")
            js("press('undo');press('undo');true")
            assert js("snapshot()===baseline")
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
            js("""
              press('construct');press('build-lot');
              window.buildValue=(id,value)=>{
                const input=el('build-'+id);
                input.value=value;input.dispatchEvent(new Event('input'));
              };
              buildValue('gate','2');buildValue('width','100');
            """)
            assert js("el('build-apply').disabled && snapshot()===baseline")
            js("buildValue('width','6')")
            assert js("!el('build-apply').disabled && el('build-message').textContent.includes('6 m opening')")
            assert js("el('build-dialog').scrollWidth<=el('build-dialog').clientWidth && el('build-map').clientHeight>100")
            js("press('build-model')")
            assert js("!el('build-3d').hidden && snapshot()===baseline")
            js("press('build-apply')")
            assert js("JSON.parse(snapshot()).objects.length>example.objects.length+20")
            js("press('undo')")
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
            js("[...document.querySelectorAll('#tabs button')].find(b=>b.textContent==='Props').click();true")
            assert js("document.querySelectorAll('#assets details[open]').length===2 && document.querySelectorAll('.part-card').length>0")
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
    print("Architect library, viewport, terrain, roads, drive paths, walking, parking, spawners, export lineup, save finder handoff and compact panels passed.")


if __name__ == "__main__":
    check(sys.argv[1])
