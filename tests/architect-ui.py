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
            assert js("snapshot()===beforeSwitch")
        except Exception:
            errors.append(traceback.format_exc())
        finally:
            js("window.onbeforeunload=null")
            window.destroy()

    with tempfile.TemporaryDirectory(prefix="architect-check-") as profile:
        webview.start(exercise, gui="edgechromium", private_mode=True, storage_path=profile)
    if errors:
        raise AssertionError(errors[0])
    print("Architect layout, project retention, commands, focus and compact panels passed.")


if __name__ == "__main__":
    check(sys.argv[1])
