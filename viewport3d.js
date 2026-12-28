(() => {
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const unit = p => {
    const length = Math.hypot(...p) || 1;
    return p.map(x => x / length);
  };
  const radians = angle => angle * Math.PI / 180;
  const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
  const mix = (from, to, weight) => from.map((n,i) => n + (to[i]-n)*weight);
  function daylight(minutes) {
    const phase = (minutes - 360) * Math.PI / 720;
    const elevation = Math.sin(phase);
    const day = clamp((elevation + .10) / .65, 0, 1);
    return {
      direction: unit([Math.cos(phase), -.42, elevation]),
      ambient: mix([.28,.36,.53], [.60,.59,.56], day),
      direct: mix([.40,.20,.09], [.46,.45,.43], day).map(n => n * clamp(elevation * 4, 0, 1))
    };
  }
  const palette = [[.78,.64,.47], [.57,.68,.56], [.67,.49,.36], [.62,.68,.69]];
  const box = {
    points: [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],
    faces: [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],
            [2,3,7],[2,7,6],[3,0,4],[3,4,7]]
  };
  const marker = {
    points: [[-.5,0,.65],[0,-.5,.65],[.5,0,.65],[0,.5,.65],[0,0,0],[0,0,1.4]],
    faces: [[0,1,5],[1,2,5],[2,3,5],[3,0,5],[1,0,4],[2,1,4],[3,2,4],[0,3,4]]
  };

  // Two-sided Möller–Trumbore test, called only after the bounds test.
  function meshHit({points,triangles},origin,dir,exit,limit,scaleZ,base,enter) {
    let best=Infinity;
    for (const [ia,ib,ic] of triangles) {
      const a=points[ia],edge1=sub(points[ib],a),edge2=sub(points[ic],a);
      const normal=cross(dir,edge2);
      const det=dot(edge1,normal);
      if (Math.abs(det)<1e-10) continue;
      const offset=sub(origin,a),u=dot(offset,normal)/det;
      if (u<0 || u>1) continue;
      const q=cross(offset,edge1),v=dot(dir,q)/det;
      if (v<0 || u+v>1) continue;
      const t=dot(edge2,q)/det;
      const height=(origin[2]+t*dir[2])*scaleZ;
      if (t>0 && t>=enter-1e-6 && t<=exit+1e-6 && t<best && height>=base && height<=limit) best=t;
    }
    return best;
  }

  function create(canvas, assets, redraw) {
    const gl = canvas.getContext("webgl2", {antialias: true});
    if (!gl) return null;
    const vertex = `#version 300 es
      in vec3 point, normal, color, roadUV;
      uniform vec3 eye, right, up, forward, translation, stretch;
      uniform vec2 rotation, lens, clip;
      uniform float orthoSpan;
      uniform mat3 tilt;
      uniform vec3 sunDirection, ambientLight, directLight;
      out vec3 world, tint;
      out vec3 streetCoord;
      out float localHeight;
      out vec3 lighting;
      void main() {
        mat2 yaw = mat2(rotation.x, rotation.y, -rotation.y, rotation.x);
        vec3 local = tilt * (point * stretch);
        streetCoord = roadUV;
        localHeight = point.z * stretch.z;
        world = vec3(yaw * local.xy, local.z) + translation;
        vec3 delta = world - eye;
        float depth = dot(delta, forward);
        gl_Position = vec4(dot(delta,right)*lens.x, dot(delta,up)*lens.y,
                           clip.x*depth + clip.y, depth);
        if (orthoSpan>0.) {
          gl_Position.xy/=orthoSpan;
          gl_Position.w=1.;
        }
        vec3 tilted = normalize(tilt * (normal * sign(stretch) / max(abs(stretch), vec3(.00001))));
        vec3 n = vec3(yaw * tilted.xy, tilted.z);
        lighting = ambientLight + directLight * max(0.0, dot(n, sunDirection));
        tint = color;
      }`;
    const fragment = `#version 300 es
      precision highp float;
      in vec3 world, tint;
      in vec3 streetCoord;
      in float localHeight;
      in vec3 lighting;
      uniform int mode;
      uniform bool textures, stockTexturesReady;
      uniform highp sampler2DArray stockTextures;
      uniform vec2 levelBand;
      uniform float opacity, stepSize, cutHeight, cutBase;
      uniform vec2 halfPlane;
      out vec4 pixel;
      float grain(vec3 p) {
        // Fade fine detail as it falls below the displayed pixel size.
        float visible = 1. - smoothstep(.35, 1.1, length(fwidth(p)));
        vec3 cell = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        vec4 offsets = vec4(0., 1., 57., 58.);
        float index = dot(cell, vec3(1., 57., 113.));
        vec4 a = fract(sin(index + offsets) * 43758.5453);
        vec4 b = fract(sin(index + offsets + 113.) * 43758.5453);
        vec4 v = mix(a, b, f.z);
        return (mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y) - .5) * visible;
      }
      void main() {
        if (world.z < levelBand.x || world.z >= levelBand.y) discard;
        if (localHeight > cutHeight || localHeight < cutBase) discard;
        if (mode == 10 || mode == 11) {
          pixel = vec4(mode == 11 ? mix(tint,vec3(1.,.79,.44),.32) : tint, opacity);
          return;
        }
        vec3 rgb = tint;
        if (mode == 1) {
          vec2 p = world.xy / stepSize;
          vec2 delta = abs(fract(p + .5) - .5) / max(fwidth(p), vec2(.000001));
          float grid = 1. - min(1., min(delta.x,delta.y));
          vec2 axis = abs(world.xy) / max(fwidth(world.xy), vec2(.000001));
          vec2 edge = (halfPlane - abs(world.xy)) / max(fwidth(world.xy), vec2(.000001));
          rgb = vec3(.25,.215,.155) + grid * vec3(.09,.076,.05);
          rgb = mix(rgb, vec3(.49,.40,.28), 1. - min(1., min(axis.x,axis.y)));
          rgb = mix(rgb, vec3(.68,.53,.34), 1. - min(1., min(edge.x,edge.y) * .5));
        } else if (mode == 9 || mode == 13) {
          rgb = mix(tint,vec3(.43,.34,.22),.32);
        } else if (mode >= 3) {
          float side = abs(streetCoord.y);
          float edge = smoothstep(.88,.93,side) * streetCoord.z;
          float center = (1. - smoothstep(.01,.04,side)) * streetCoord.z;
          float dash = step(.5, fract(streetCoord.x / 5.));
          if (mode >= 7) {
            float track = (1. - smoothstep(.075,.19,abs(side - .48))) * streetCoord.z;
            rgb = mix(vec3(.59,.445,.30),vec3(.45,.32,.215),track * .63 + edge * .25);
          } else if (mode >= 5) {
            rgb = mix(vec3(.30,.32,.31),vec3(.48,.49,.44),edge * .55);
          } else {
            rgb = mix(vec3(.23,.25,.24), vec3(.67,.67,.57), edge);
            rgb = mix(rgb, vec3(.86,.67,.36), center * dash);
          }
          if (mode % 2 == 0) rgb = mix(rgb, vec3(.83,.69,.45), .24);
        }
        if (textures) {
          if (mode == 1 || mode == 9 || mode == 13) {
            float sand = grain(vec3(world.xy * .19, 0.)) * .23 +
                         grain(vec3(world.xy * vec2(2.8, 7.), 0.)) * .16;
            rgb *= 1. + sand;
          } else if (mode >= 3) {
            rgb *= 1. + grain(world * 6.) * .19;
          } else if (stockTexturesReady && streetCoord.z >= 1.) {
            rgb = texture(stockTextures, vec3(streetCoord.xy, streetCoord.z - 1.)).rgb;
          }
        }
        if (mode == 13) {
          float bands = world.z * 2.;
          float w = max(fwidth(bands), .001);
          float line = 1. - smoothstep(.1,1.1,abs(fract(bands+.5)-.5)/w);
          vec3 hue = world.z > 0. ? vec3(.95,.63,.26) : vec3(.20,.55,.63);
          rgb = mix(rgb,hue,min(.75,abs(world.z)*.35));
          rgb = mix(rgb,vec3(1.,.91,.69),line*.74*smoothstep(.05,.18,abs(world.z)));
        }
        rgb *= lighting;
        if (mode == 2) rgb = mix(rgb,vec3(1.,.79,.44),.32);
        pixel = vec4(rgb, opacity);
      }`;
    function shader(type, source) {
      const result = gl.createShader(type);
      gl.shaderSource(result, source);
      gl.compileShader(result);
      if (!gl.getShaderParameter(result, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(result));
      return result;
    }
    const program = gl.createProgram();
    const vert = shader(gl.VERTEX_SHADER, vertex), frag = shader(gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const attributes = ["point", "normal", "color", "roadUV"].map(key => gl.getAttribLocation(program, key));
    const uniforms = Object.fromEntries(
      ["eye","right","up","forward","translation","stretch","rotation","lens","clip","mode",
       "levelBand","opacity","cutHeight","cutBase","stepSize","halfPlane","tilt","orthoSpan",
       "textures","stockTexturesReady","stockTextures","sunDirection","ambientLight","directLight"].map(key => [key, gl.getUniformLocation(program, key)]));
    const sceneData = window.poiMeshes || {meshes: {}, aliases: {}};
    const buffers = new Map(), roadBuffers = new Map();
    const previewKey = Symbol("road preview");
    const identity = [1,0,0,0,1,0,0,0,1];
    let stockBuffers = null, terrainTile, cutaway = false;
    let slice=null, band=null;
    const cutBase = obj => slice && slice.id===obj.id ? slice.bottom : -1e6;
    const cutHeight = obj => slice && slice.id===obj.id ? slice.top :
      cutaway && assets.get(obj.asset)?.category === "Buildings" ? .7 * Math.abs(poiProject.scaleOf(obj)[2]) : 1e6;

    const textureArray = gl.createTexture();
    const stockMaterials = window.poiMaterials;
    const layerCount = Math.min(stockMaterials?.layers.length ?? 0, gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS));
    const textureSize = layerCount ? stockMaterials.size : 1;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, textureArray);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1 + Math.floor(Math.log2(textureSize)), gl.RGBA8,
      textureSize, textureSize, Math.max(1, layerCount));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(uniforms.stockTextures, 0);
    async function loadLayer(layer) {
      const image = new Image();
      image.src = `data:image/${stockMaterials.format === "png" ? "png" : "webp"};base64,${stockMaterials.layers[layer]}`;
      try { await image.decode(); }
      catch { return; }
      if (gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, textureArray);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, textureSize, textureSize, 1,
        gl.RGBA, gl.UNSIGNED_BYTE, image);
    }
    let stockTexturesReady = false;
    if (layerCount) {
      Promise.all(Array.from({length:layerCount}, (_, layer) => loadLayer(layer))).then(() => {
        if (gl.isContextLost()) return;
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, textureArray);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        stockTexturesReady = true;
        redraw();
      });
    }

    function upload(points, faces, colors, uv, upward = false, geometry = null) {
      const vertices = new Float32Array(faces.length * 36);
      let index = 0;
      const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
      for (const [faceIndex, face] of faces.entries()) {
        const [a,b,c] = face.slice(0,3).map(i => points[i]);
        const normal = unit(cross(sub(b,a), sub(c,a))).map(value => -value);
        if (upward && normal[2] < 0) normal.forEach((value, axis) => { normal[axis] = -value; });
        const color = colors[(face[3] || 0) % colors.length];
        const layer = geometry?.materials?.[face[3]];
        for (const [corner, vertexId] of face.slice(0,3).entries()) {
          const p = points[vertexId];
          for (let axis = 0; axis < 3; axis++) {
            min[axis] = Math.min(min[axis], p[axis]);
            max[axis] = Math.max(max[axis], p[axis]);
          }
          vertices.set(p, index);
          vertices.set(normal, index + 3);
          vertices.set(color, index + 6);
          if (uv) vertices.set(uv[vertexId], index + 9);
          else if (geometry?.uv && Number.isInteger(layer) && layer < layerCount) {
            const offset = (faceIndex * 3 + corner) * 4;
            vertices.set([geometry.uv.getFloat16(offset,true),geometry.uv.getFloat16(offset+2,true),layer+1], index+9);
          }
          index += 12;
        }
      }
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      return {buffer, count: vertices.length / 12, bounds: [min,max]};
    }

    function meshFor(id) {
      const reference = sceneData.aliases[id] || id;
      if (buffers.has(reference)) return buffers.get(reference);
      const geometry = poiProject.previewGeometry(id);
      if (!geometry) return null;
      const result = upload(geometry.points, geometry.triangles, palette, null, false, geometry);
      buffers.set(reference, result);
      return result;
    }

    const ground = upload([[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]], [[0,1,2],[0,2,3]], palette, null, true);
    const fallback = upload(box.points, box.faces, [[.65,.65,.51]]);
    const pin = upload(marker.points, marker.faces, [[.32,.76,.84]]);
    const anchorPin = upload(marker.points,marker.faces,[[.99,.71,.31]]);
    gl.enable(gl.DEPTH_TEST);

    let target = [0,0,0], azimuth = -.68, pitch = .67, distance = 100;
    const tan = Math.tan(radians(43) / 2);
    let walker=null, mirrorSign=1, face=null, standOff=250, perspective;
    const angles={front:0,right:Math.PI/2,back:Math.PI,left:-Math.PI/2};
    function setElevation(name,plane) {
      if (!Object.hasOwn(angles,name)) {
        if(face)[azimuth,pitch]=perspective;
        face=null;
        return;
      }
      if(!face)perspective=[azimuth,pitch];
      face=name;
      pitch=0;
      azimuth=angles[name];
      standOff=Math.max(250,2*Math.hypot(plane.width,plane.depth));
    }
    function walk(position,dx=0,dy=0) {
      if (!position) { walker=null; return; }
      if (!walker) walker={heading:azimuth,tilt:.08};
      walker.eye=position;
      walker.heading+=mirrorSign*dx*.005;
      walker.tilt=clamp(walker.tilt+dy*.005,-1.45,1.45);
      return walker.heading;
    }
    function camera() {
      if (walker) {
        const {eye,heading,tilt}=walker;
        const forward=[-Math.sin(heading)*Math.cos(tilt),Math.cos(heading)*Math.cos(tilt),-Math.sin(tilt)];
        const right=unit(cross(forward,[0,0,1]));
        return {eye,forward,right:right.map(n=>n*mirrorSign),up:cross(right,forward),aspect:canvas.clientWidth/Math.max(1,canvas.clientHeight)};
      }
      const vertical = Math.sin(pitch), horizontal = Math.cos(pitch);
      const offset = [Math.sin(azimuth)*horizontal, -Math.cos(azimuth)*horizontal, vertical];
      const eye = target.map((v, i) => v + offset[i] * (face?standOff:distance));
      const forward = offset.map(v => -v);
      const right = unit(cross(forward, [0,0,1])), up = cross(right, forward);
      const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
      return {eye, forward, right:right.map(n=>n*mirrorSign), up, aspect};
    }
    // Reflect the camera basis before both rasterization and ray casting.
    // Projected handles and drag rays consequently share exactly the same view.
    function handleAxes() {
      const {right,forward}=camera();
      return {x:right,y:unit([-forward[0],-forward[1],0]),z:[0,0,1],yaw:mirrorSign};
    }
    function fit(plane, center = [0,0,0]) {
      face=null;
      azimuth = -.68;
      pitch = .67;
      target = [...center];
      const radius = Math.hypot(plane.width, plane.depth) / 2;
      const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
      distance = radius * 1.15 / Math.sin(Math.atan(tan * Math.min(1, aspect || 1)));
    }
    function centerOn(obj) {
      const {x,y,z}=handleCenter(obj);
      target=[x,y,z];
    }
    function orbit(dx, dy,focus) {
      face=null;
      if (focus) centerOn(focus);
      azimuth -= mirrorSign * dx * .008;
      pitch = clamp(pitch + dy * .007, .13, 1.51);
    }
    function pan(dx, dy) {
      const {right, forward,up} = camera();
      const horizontal = unit([forward[0],forward[1],0]);
      const scale = distance * tan * 2 / Math.max(1,canvas.clientHeight);
      for (let i = 0; i < (face?3:2); i++) target[i] += (-right[i] * dx + (face?up:horizontal)[i] * dy) * scale;
    }
    function zoom(delta) {
      distance = clamp(distance * Math.exp(clamp(delta * .0015, -.5,.5)), .18, 700000);
    }
    function ray(x, y) {
      const {eye, right, up, forward, aspect} = camera();
      const nx = (2*x/canvas.clientWidth - 1) * tan * aspect;
      const ny = (1 - 2*y/canvas.clientHeight) * tan;
      if (face && !walker) return {origin:eye.map((v,i)=>v+distance*(nx*right[i]+ny*up[i])),direction:forward};
      return {origin: eye, direction: unit(forward.map((v, i) => v + nx*right[i] + ny*up[i]))};
    }
    function pointOnPlane(x, y, height = 0) {
      const {origin, direction} = ray(x, y);
      if (Math.abs(direction[2]) < 1e-8) return null;
      const t = (height - origin[2]) / direction[2];
      return t < 0 ? null : {x: origin[0] + direction[0]*t, y: origin[1] + direction[1]*t};
    }
    function elevationPoint(x,y) {
      const {origin,direction}=ray(x,y);
      const [px,py,z]=origin.map((v,i)=>v+direction[i]*standOff);
      return {x:px,y:py,z};
    }

    function pointOnTerrain(tile, x, y) {
      const {origin,direction} = ray(x,y);
      const min=[-tile.width/2,-tile.depth/2,tile.zRange[0]-.1];
      const max=[tile.width/2,tile.depth/2,tile.zRange[1]+.1];
      let enter=0, exit=Infinity;
      for (let i=0;i<3;i++) {
        if (Math.abs(direction[i])<1e-9) {
          if (origin[i]<min[i] || origin[i]>max[i]) return null;
        } else {
          const a=(min[i]-origin[i])/direction[i], b=(max[i]-origin[i])/direction[i];
          enter=Math.max(enter,Math.min(a,b));
          exit=Math.min(exit,Math.max(a,b));
        }
      }
      if (exit<enter || !Number.isFinite(exit)) return null;
      function sample(t) {
        const x=clamp(origin[0]+direction[0]*t,min[0],max[0]);
        const y=clamp(origin[1]+direction[1]*t,min[1],max[1]);
        return {x,y,delta:origin[2]+direction[2]*t-poiStock.height(tile,x,y)};
      }
      const step=Math.min(tile.width/(tile.cols-1),tile.depth/(tile.rows-1))*.5;
      let lo=enter;
      for (let hi=Math.min(enter+step,exit); ; hi=Math.min(hi+step,exit)) {
        const hit=sample(hi);
        if (hit.delta<=0) {
          for (let i=0;i<12;i++) {
            const middle=(lo+hi)/2;
            if (sample(middle).delta>0) lo=middle; else hi=middle;
          }
          const {x,y}=sample(hi);
          return {x,y};
        }
        if (hi>=exit) break;
        lo=hi;
      }
      return null;
    }
    function describe(object) {
      if (object.asset === poiProject.street) {
        const key = object.id || previewKey;
        const tile=object.drape ? terrainTile : null;
        const signature = [object.roadShape,object.length,object.width,object.grade,
          tile?.id,tile && object.x,tile && object.y,tile && object.yaw].join("/");
        let cached = roadBuffers.get(key);
        if (cached?.signature !== signature) {
          if (cached) gl.deleteBuffer(cached.mesh.buffer);
          const [cos,sin]=yawOf(object);
          const elevation=tile ? (x,y)=>(poiStock.height(tile,object.x+x*cos-y*sin,object.y+x*sin+y*cos) ?? 0)+.17 : null;
          const {points,faces,uv} = poiRoads.mesh(object,elevation);
          cached = {signature,mesh: upload(points,faces,palette,uv,true)};
          roadBuffers.set(key,cached);
        }
        return {mesh: cached.mesh, offset: [0,0,.04], scale: [1,1,1]};
      }
      const mesh = meshFor(object.asset);
      if (mesh) return {mesh, offset: [0,0,0], scale: [1,1,1], bounds: mesh.bounds};
      const raw = assets.get(object.asset)?.bounds;
      if (raw) {
        const min = raw.map(v => v[0]/100), size = raw.map(v => Math.max(.04,(v[1]-v[0])/100));
        return {mesh: fallback, offset: min, scale: size, bounds: [min,min.map((v,i) => v+size[i])]};
      }
      const size = Math.max(.32, distance * .012);
      return {mesh: pin, offset: [0,0,0], scale: [size,size,size],
              bounds: [[-size/2,-size/2,0],[size/2,size/2,size*1.4]]};
    }
    function yawOf(obj) {
      const angle = radians(obj.yaw);
      return [Math.cos(angle), Math.sin(angle)];
    }
    function pick(x, y, objects) {
      const {origin, direction} = ray(x,y);
      // Keep the same world-space interval for every mesh, including tilted models.
      let nearZ=0, farZ=Infinity;
      if (band) {
        if (Math.abs(direction[2])<1e-10) {
          if (origin[2]<band[0] || origin[2]>=band[1]) return null;
        } else {
          const a=(band[0]-origin[2])/direction[2], b=(band[1]-1e-5-origin[2])/direction[2];
          nearZ=Math.max(0,Math.min(a,b));
          farZ=Math.max(a,b);
          if (farZ<nearZ) return null;
        }
      }
      const hits=[];
      for (const obj of objects) {
        const [c,s] = yawOf(obj);
        const tilt=poiProject.tiltMatrix(obj.pitch,obj.roll);
        const inverse = ([x,y,z]) => {
          const u=c*x+s*y, v=-s*x+c*y;
          return [tilt[0]*u+tilt[1]*v+tilt[2]*z,
            tilt[3]*u+tilt[4]*v+tilt[5]*z,tilt[6]*u+tilt[7]*v+tilt[8]*z];
        };
        const start = inverse(sub(origin, [obj.x,obj.y,obj.z]));
        const step = inverse(direction);
        if (obj.asset === poiProject.street) {
          const hit=obj.drape && terrainTile ? pointOnTerrain(terrainTile,x,y) : null;
          const slope=(obj.grade??0)/100;
          const at=hit ? ((hit.x-origin[0])*direction[0]+(hit.y-origin[1])*direction[1])/
            (direction[0]**2+direction[1]**2 || 1) : (.04+slope*start[0]-start[2])/(step[2]-slope*step[0]);
          if (at >= nearZ && at <= farZ && Number.isFinite(at) && poiRoads.contains(obj,start[0]+at*step[0],start[1]+at*step[1])) {
            hits.push({obj,at});
          }
          continue;
        }
        const {bounds} = describe(obj);
        const scales = poiProject.scaleOf(obj);
        let enter = nearZ, exit = farZ;
        for (let i = 0; i < 3; i++) {
          const [lo, top] = [bounds[0][i]*scales[i],bounds[1][i]*scales[i]].sort((a,b)=>a-b);
          const hi = Math.min(top, i === 2 ? cutHeight(obj) : Infinity);
          if (hi < lo) {
            exit = -1;
            break;
          }
          if (Math.abs(step[i]) < 1e-8) {
            if (start[i] < lo || start[i] > hi) exit = -1;
            continue;
          }
          const a = (lo - start[i]) / step[i], b = (hi - start[i]) / step[i];
          enter = Math.max(enter, Math.min(a,b));
          exit = Math.min(exit, Math.max(a,b));
        }
        if (enter>exit) continue;
        // Intersect both faces of the actual preview mesh. Keep the ray parameter
        // in world metres even on non-uniformly scaled and mirrored instances.
        const geometry=poiProject.previewGeometry(obj.asset);
        const localStart=start.map((v,i)=>v/scales[i]);
        const localStep=step.map((v,i)=>v/scales[i]);
        const at=geometry ? meshHit(geometry,localStart,localStep,exit,cutHeight(obj),scales[2],cutBase(obj),enter) : enter;
        if (!Number.isFinite(at)) continue;
        const contains=point=>{
          const relative=inverse([point.x-obj.x,point.y-obj.y,point.z-obj.z]);
          return relative.every((v,i)=>v/scales[i]>=bounds[0][i]-.02 && v/scales[i]<=bounds[1][i]+.02);
        };
        hits.push({obj,at,contains,exit});
      }
      hits.sort((a,b)=>a.at-b.at);
      const first=hits[0];
      if (!first) return null;
      if (assets.get(first.obj.asset)?.category==="Buildings") {
        // Only look through the shell for an actual hit inside its volume.
        // The owner tag also covers generated interiors with unusual mesh pivots.
        for (const hit of hits.slice(1)) {
          if (hit.obj.asset===poiProject.street) continue;
          if (hit.obj.owner===first.obj.id) return hit.obj;
          if (hit.at<=first.exit+.02 && assets.get(hit.obj.asset)?.category!=="Buildings" &&
              first.contains(handleCenter(hit.obj))) return hit.obj;
        }
      }
      return first.obj;
    }

    function renderMesh(mesh, translation, scale, rotation, mode, opacity, tilt = identity, height = 1e6, base = -1e6) {
      gl.uniformMatrix3fv(uniforms.tilt, false, tilt);
      gl.uniform3fv(uniforms.translation, translation);
      gl.uniform3fv(uniforms.stretch, scale);
      gl.uniform2fv(uniforms.rotation, rotation);
      gl.uniform1i(uniforms.mode, mode);
      gl.uniform1f(uniforms.opacity, opacity);
      gl.uniform1f(uniforms.cutHeight, height);
      gl.uniform1f(uniforms.cutBase, base);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
      attributes.forEach((attribute, index) => {
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute, 3, gl.FLOAT, false, 48, index * 12);
      });
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
    function drawObject(obj, mode, opacity) {
      const {mesh, offset, scale} = describe(obj);
      const [c,s] = yawOf(obj);
      const tilt=poiProject.tiltMatrix(obj.pitch,obj.roll);
      const scales = poiProject.scaleOf(obj);
      const [x,y,z] = poiProject.transform(tilt,offset.map((v,i)=>v*scales[i]));
      if (obj.asset === poiProject.street) {
        const base = obj.roadType === "dirt" ? 7 : obj.roadType === "town" ? 5 : 3;
        mode = base + Number(mode === 2);
      } else if (mesh === pin) {
        mode = mode === 2 ? 11 : 10;
      }
      renderMesh(mesh, [obj.x+c*x-s*y,obj.y+s*x+c*y,obj.z+z],
                 scale.map((v,i) => v*scales[i]), [c,s], mode, opacity, tilt, cutHeight(obj)-z,cutBase(obj)-z);
    }
    function drawTile(tile,contours) {
      if (stockBuffers?.tile !== tile) {
        if (stockBuffers) {
          gl.deleteBuffer(stockBuffers.terrain.buffer);
          if (stockBuffers.road) gl.deleteBuffer(stockBuffers.road.buffer);
        }
        const {points,faces,paths,roadFaces,uv}=poiStock.mesh(tile);
        stockBuffers={tile,terrain:upload(points,faces,[[.52,.42,.285]],null,true),
          road:roadFaces.length ? upload(paths,roadFaces,palette,uv,true) : null};
      }
      renderMesh(stockBuffers.terrain,[0,0,0],[1,1,1],[1,0],tile.flatMesh ? 1 : contours ? 13 : 9,1);
      if (stockBuffers.road) renderMesh(stockBuffers.road,[0,0,0],[1,1,1],[1,0],3,1);
      for (const [asset,x,y,z,yaw,sx,sy,sz,pitch,roll] of tile.meshes) {
        const mesh=meshFor(asset);
        if (!mesh) continue;
        const tilt=poiProject.tiltMatrix(pitch,roll);
        renderMesh(mesh,[x,y,z],[sx,sy,sz],yawOf({yaw}),0,1,tilt);
      }
      const size=Math.max(1,Math.min(6,distance*.009));
      for (const [x,y,z,yaw] of tile.anchors)
        renderMesh(anchorPin,[x,y,z],[size,size,size],yawOf({yaw}),11,1);
    }
    // A path replay supplies its own camera and temporary geometry. Keep
    // these out of the scene, selection, stock mesh cache and picking.
    const previewMeshes=new Map();
    function clearPreview(keep){
      for(const [shape,mesh] of previewMeshes)if(!keep?.has(shape)){
        gl.deleteBuffer(mesh.buffer);previewMeshes.delete(shape);
      }
    }
    function draw(scene, selected, ghost, {cutaway: showCutaway, textures, minutes, mirror, replay,section,levelBand}) {
      slice=section;
      band=replay ? null : levelBand;
      mirrorSign=mirror ? -1 : 1;
      cutaway = showCutaway;
      if (!canvas.clientWidth || !canvas.clientHeight || gl.isContextLost()) return;
      const dpr = Math.min(devicePixelRatio, 2);
      const width = Math.round(canvas.clientWidth*dpr), height = Math.round(canvas.clientHeight*dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const roadKeys = new Set(scene.objects.filter(obj => obj.asset === poiProject.street).map(obj => obj.id));
      const ghosts=Array.isArray(ghost) ? ghost : ghost ? [ghost] : [];
      for (const item of ghosts) if (item.asset===poiProject.street) roadKeys.add(item.id || previewKey);
      for (const [key, entry] of roadBuffers) {
        if (!roadKeys.has(key)) {
          gl.deleteBuffer(entry.mesh.buffer);
          roadBuffers.delete(key);
        }
      }
      gl.uniform2fv(uniforms.levelBand,band ?? [-1e6,1e6]);
      const light = daylight(minutes);
      gl.uniform3fv(uniforms.sunDirection, light.direction);
      gl.uniform3fv(uniforms.ambientLight, light.ambient);
      gl.uniform3fv(uniforms.directLight, light.direct);
      gl.uniform1i(uniforms.textures, Number(textures));
      gl.uniform1i(uniforms.stockTexturesReady, Number(stockTexturesReady));
      if (document.body.dataset.layout!=="architect") gl.clearColor(.19, .19, .19, 1);
      else if (document.body.dataset.theme==="light") gl.clearColor(.84,.867,.85,1);
      else gl.clearColor(.063,.137,.22,1);
      gl.viewport(0,0,width,height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const {eye, right, up, forward, aspect} = replay?{...replay.camera,aspect:canvas.clientWidth/canvas.clientHeight}:camera();
      for (const [key,value] of Object.entries({eye,right,up,forward})) gl.uniform3fv(uniforms[key],value);
      const near = walker||replay ? .025 : Math.max(.012, distance * .0003);
      const tile=scene.sculpt ? poiSculpt.tile(scene) : poiStock.get(scene.stockTile);
      terrainTile=tile;
      const far = Math.max(250, distance * 12, Math.max(scene.plane.width,scene.plane.depth)*3);
      const span=replay?Math.tan(radians(replay.camera.verticalFov)/2):tan;
      gl.uniform2f(uniforms.lens, 1/(span*aspect), 1/span);
      const parallel=face&&!walker;
      gl.uniform1f(uniforms.orthoSpan,parallel?distance:0);
      if(parallel)gl.uniform2f(uniforms.clip,1/standOff,-1);
      else gl.uniform2f(uniforms.clip, (far+near)/(far-near), -2*far*near/(far-near));
      const half = [scene.plane.width/2,scene.plane.depth/2];
      gl.uniform2fv(uniforms.halfPlane, half);
      gl.uniform1f(uniforms.stepSize, 10 ** Math.floor(Math.log10(distance / 7)));
      const surface=scene.workZ==null ? (window.poiTerrain ? poiTerrain.display(scene) : tile) : null;
      if (!scene.isolated) {
        if (surface) drawTile(surface,scene.sculpt && scene.contours);
        else renderMesh(ground, [0,0,scene.workZ==null ? -.005 : scene.workZ-.06], [...half,1], [1,0], 1, 1);
      }
      for(const object of scene.objects){
        if(replay?.hiddenMarkers?.has(object.id))continue;
        drawObject(object, (selected instanceof Set ? selected.has(object.id) : object.id===selected) ? 2 : 0, 1);
      }
      if(replay){
        clearPreview(new Set(replay.parts.map(p=>p.shape)));
        for(const {shape,position,yaw=0,tilt,scale} of replay.parts){
          if(!previewMeshes.has(shape))previewMeshes.set(shape,upload(shape.points,shape.faces,shape.colors));
          if(shape.opacity){
            gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
          }
          renderMesh(previewMeshes.get(shape),position,scale??[1,1,1],[Math.cos(yaw),Math.sin(yaw)],shape.flat?10:0,shape.opacity??1,tilt);
          if(shape.opacity){gl.depthMask(true);gl.disable(gl.BLEND);}
        }
      }
      if (ghosts.length) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        for (const item of ghosts) drawObject(item,2,.56);
        gl.disable(gl.BLEND);
      }
    }
    // The UE origin is often on the floor or at one end of the model.
    // Use the same local bounds, tilt and scale as the displayed geometry.
    function handleCenter(obj) {
      if (obj.asset===poiProject.street) {
        const tile=obj.drape && terrainTile;
        const z=tile ? (poiStock.height(tile,obj.x,obj.y) ?? 0)+.17 : 0;
        return {x:obj.x,y:obj.y,z:obj.z+z+.04};
      }
      const {bounds:[min,max]}=describe(obj);
      const scales=poiProject.scaleOf(obj);
      const middle=min.map((lo,i)=>{
        const a=lo*scales[i], b=max[i]*scales[i];
        const hi=i===2 ? Math.min(Math.max(a,b),cutHeight(obj)) : Math.max(a,b);
        return (Math.min(a,b)+hi)/2;
      });
      const [dx,dy,dz]=poiProject.transform(poiProject.tiltMatrix(obj.pitch,obj.roll),middle);
      const [c,s]=yawOf(obj);
      return {x:obj.x+c*dx-s*dy,y:obj.y+s*dx+c*dy,z:obj.z+dz};
    }
    function project(obj) {
      const {eye,forward,right,up,aspect}=camera();
      const delta=sub([obj.x,obj.y,obj.z],eye);
      const dot=v=>v.reduce((sum,n,i)=>sum+n*delta[i],0);
      const z=(face&&!walker?distance:dot(forward))*tan;
      return z>0 ? [(1+dot(right)/(aspect*z))*canvas.clientWidth/2,(1-dot(up)/z)*canvas.clientHeight/2] : null;
    }
    function gameCamera() {
      const {eye:[x,y,z], forward:[dx,dy,dz]} = camera();
      return {x,y,z, yaw:Math.atan2(dy,dx)*180/Math.PI, pitch:Math.atan2(dz,Math.hypot(dx,dy))*180/Math.PI};
    }
    return {draw,clearPreview,targetZ:()=>target[2],focusZ:z=>{target[2]=z;},fit,centerOn,orbit,pan,zoom,handleAxes,pointOnPlane,pointOnTerrain,pick,walk,project,handleCenter,gameCamera,
      setElevation,elevation:()=>walker?null:face,elevationPoint,basis:camera};
  }

  window.createPoi3D = create;
})();
