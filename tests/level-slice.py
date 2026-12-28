"""Headless WebGL regression. Run with Playwright and Chromium installed."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"), headless=True, args=["--enable-unsafe-swiftshader"])
    page = browser.new_page()
    page.set_content('<canvas width="500" height="500"></canvas>')
    for script in ("project.js", "viewport3d.js"):
        page.add_script_tag(path=root / script)
    hits = page.evaluate("""() => {
      window.poiStock = {get: () => null};
      const canvas = document.querySelector("canvas");
      const view = createPoi3D(canvas, new Map(), () => {});
      const slab = z => [[-15,-15,z],[15,-15,z],[15,15,z],[-15,15,z]];
      // One mesh spans the basement and roof. A separate slab sits in between.
      const faces = [[0,1,2],[0,2,3]];
      poiProject.previewGeometry = id => id === "middle"
        ? {points:slab(0),triangles:faces}
        : {points:[...slab(-6),...slab(3)],triangles:[...faces,[4,5,6],[4,6,7]]};
      const objects = ["shell","middle"].map(asset=>({asset,id:asset,x:0,y:0,z:0,scale:1,yaw:0}));
      const scene = {objects,plane:{width:20,depth:20},isolated:true};
      view.fit(scene.plane);
      return [null,-9,-6,-3,0,3,null].map(z=>{
        view.draw(scene,new Set(),[],{minutes:720,textures:false,levelBand:z===null?null:[z-.06,z+2.94]});
        const pixel = new Uint8Array(4), gl = canvas.getContext("webgl2");
        gl.readPixels(250,250,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return [view.pick(250,250,objects)?.id ?? null, Array.from(pixel)];
      });
    }""")
    browser.close()
    assert [obj for obj, _ in hits] == ["shell", None, "shell", None, "middle", "shell", "shell"], hits
    background = hits[1][1]
    assert all((pixel == background) == (obj is None) for obj, pixel in hits), hits
