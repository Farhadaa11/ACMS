// Lightweight WebGL (v1) waving-flag renderer: a subdivided cloth mesh displaced in the
// vertex shader by layered travelling waves (pinned at the pole), lit per-pixel with
// analytic normals (diffuse + soft sheen + fold self-shadowing), seen from a slowly
// drifting, distant, perspective camera. No third-party dependency.

export type FlagGL = { destroy(): void; setPaused(p: boolean): void };

export type FlagGLOptions = {
  canvas: HTMLCanvasElement;
  textureUrl: string;
  /** Lower mesh density and 30 fps cap for small / low-power screens. */
  lowPower: boolean;
  /** CSS-pixel band (relative to the canvas) in which the flag must sit; the camera fits the flag into it. */
  getBand?: () => { top: number; bottom: number } | null;
  onReady?: () => void;
  onFail?: (why: string) => void;
};

const VERT = `
attribute vec2 aUv;            // 0..1 across the cloth (x from pole, y from top)
uniform float uTime;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec2 uSize;            // cloth width/height in world units
varying vec2 vUv;
varying vec3 vN;
varying float vFold;

float h(vec2 uv, float t){
  float env = pow(uv.x, 1.15);                       // pinned at the pole, free at the fly end
  float a = sin(uv.x*8.0 - t*2.1 + uv.y*1.3) * 0.15;
  float b = sin(uv.x*15.0 - t*3.3 + uv.y*3.1) * 0.04;
  float c = sin(uv.y*4.0 + uv.x*5.0 - t*1.4) * 0.05;
  float gust = 0.75 + 0.25*sin(t*0.45 + uv.x*2.0);   // slow gusting
  return (a+b+c) * env * gust * uSize.x;
}

void main(){
  vec2 uv = aUv;
  float e = 0.002;
  float z  = h(uv, uTime);
  float zx = h(uv+vec2(e,0.0), uTime);
  float zy = h(uv+vec2(0.0,e), uTime);
  // the cloth is shortened slightly where it folds, so it reads as fabric, not a rigid sheet
  float pull = 1.0 - 0.055*abs(z)/uSize.x*10.0*uv.x;
  vec3 p = vec3((uv.x*pull - 0.5)*uSize.x, (0.5-uv.y)*uSize.y + 0.015*uSize.y*sin(uTime*1.7+uv.x*6.0)*uv.x, z);
  vec3 dx = vec3(uSize.x*e, 0.0, zx - z);
  vec3 dy = vec3(0.0, -uSize.y*e, zy - z);
  vN = normalize(cross(dx, dy));
  vFold = z / (0.24*uSize.x);
  vUv = uv;
  gl_Position = uProj * uView * vec4(p, 1.0);
}`;

const FRAG = `
precision mediump float;
uniform sampler2D uTex;
uniform vec3 uLight;
varying vec2 vUv;
varying vec3 vN;
varying float vFold;

void main(){
  vec3 n = normalize(gl_FrontFacing ? vN : -vN);
  vec3 L = normalize(uLight);
  float ndl = dot(n, L);
  float diff = max(ndl, 0.0);
  float wrap = max(ndl*0.5+0.5, 0.0);               // soft wrap lighting (fabric)
  vec3 V = vec3(0.0,0.0,1.0);
  vec3 Hh = normalize(L+V);
  float spec = pow(max(dot(Hh, n), 0.0), 26.0) * 0.20;   // silk sheen (warm)
  float rim = pow(1.0 - max(n.z, 0.0), 2.5) * 0.10;      // faint edge light on steep folds
  float back = pow(max(-ndl, 0.0), 2.0) * 0.07;           // light glowing through thin cloth
  vec4 tex = texture2D(uTex, vec2(vUv.x, vUv.y));
  float shade = 0.50 + 0.50*mix(diff, wrap, 0.55);
  shade *= 1.0 - 0.24*smoothstep(0.30, 1.0, abs(vFold)) * (1.0 - diff); // deeper fold self-shadow
  vec3 col = tex.rgb * shade + vec3(1.0,0.93,0.76)*spec + vec3(0.80,0.88,1.0)*rim + vec3(1.0,0.96,0.86)*back;
  col = mix(col, vec3(0.62,0.70,0.80), 0.04);        // a touch of atmosphere only
  gl_FragColor = vec4(col, 1.0);
}`;

const POLE_VERT = `
attribute vec3 aPos; uniform mat4 uProj; uniform mat4 uView; varying float vS; varying float vY;
void main(){ vS = aPos.x; vY = aPos.y; gl_Position = uProj*uView*vec4(aPos,1.0); }`;
const POLE_FRAG = `
precision mediump float; uniform vec3 uTint; varying float vS; varying float vY;
void main(){
  float k = 0.55 + 0.45*smoothstep(-1.0, 1.0, vS);
  float glint = 0.10*pow(max(sin(vY*5.0), 0.0), 6.0);
  gl_FragColor = vec4(uTint*k + glint, 1.0);
}`;

function perspective(fovy: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}

function lookAt(ex: number, ey: number, ez: number, tx: number, ty: number, tz: number): Float32Array {
  // forward axis (camera looks down -z in view space)
  let zx = ex - tx, zy = ey - ty, zz = ez - tz; const zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
  // x = up(0,1,0) x z
  let xx = zz, xy = 0, xz = -zx; const xl = Math.hypot(xx, xy, xz); xx /= xl; xy /= xl; xz /= xl;
  // y = z x x
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * ex + xy * ey + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1]);
}

function compile(gl: WebGLRenderingContext, vs: string, fs: string): WebGLProgram {
  const mk = (type: number, src: string) => {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  };
  const p = gl.createProgram()!; gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  return p;
}

export function webglSupported(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl') || c.getContext('experimental-webgl'));
  } catch { return false; }
}

export function startFlagGL(o: FlagGLOptions): FlagGL | null {
  const { canvas } = o;
  let gl: WebGLRenderingContext | null = null;
  try { gl = canvas.getContext('webgl', { antialias: true, alpha: true, powerPreference: 'low-power' }) as WebGLRenderingContext | null; } catch { /* noop */ }
  if (!gl) { o.onFail?.('no-webgl'); return null; }
  const g = gl;

  let prog: WebGLProgram, pole: WebGLProgram;
  try { prog = compile(g, VERT, FRAG); pole = compile(g, POLE_VERT, POLE_FRAG); } catch (e) { o.onFail?.('shader:' + String(e)); return null; }

  // mesh
  const NX = o.lowPower ? 40 : 72, NY = o.lowPower ? 20 : 36;
  const uvs = new Float32Array((NX + 1) * (NY + 1) * 2);
  let k = 0; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { uvs[k++] = i / NX; uvs[k++] = j / NY; }
  const idx: number[] = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const uvBuf = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, uvBuf); g.bufferData(g.ARRAY_BUFFER, uvs, g.STATIC_DRAW);
  const idxBuf = g.createBuffer()!; g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, idxBuf); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);

  // pole (thin box, drawn as triangles)
  const W = 3.0, H = 1.5; // cloth world size: exactly 2:1 like the flag asset (no stretching)
  const px = -W / 2 - 0.035, r = 0.028, top = H / 2 + 0.28, bot = -H / 2 - 3.2;
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => [
    x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y0, z1, x1, y1, z1, x0, y1, z1,
    x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y0, z0, x0, y1, z0, x1, y1, z0,
    x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y0, z0, x0, y1, z1, x0, y1, z0,
    x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y0, z1, x1, y1, z0, x1, y1, z1];
  const poleVerts = new Float32Array(box(px - r, px + r, bot, top, -r, r));
  const poleBuf = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, poleBuf); g.bufferData(g.ARRAY_BUFFER, poleVerts, g.STATIC_DRAW);
  // gold finial: small UV sphere on top of the pole
  const ball: number[] = []; const SR = 0.085, SLAT = 10, SLON = 16, cy = top + SR * 0.8;
  const sp = (la: number, lo: number) => [px + SR * Math.cos(la) * Math.cos(lo), cy + SR * Math.sin(la), SR * Math.cos(la) * Math.sin(lo)];
  for (let i = 0; i < SLAT; i++) for (let j = 0; j < SLON; j++) {
    const la0 = -Math.PI / 2 + Math.PI * i / SLAT, la1 = -Math.PI / 2 + Math.PI * (i + 1) / SLAT;
    const lo0 = 2 * Math.PI * j / SLON, lo1 = 2 * Math.PI * (j + 1) / SLON;
    ball.push(...sp(la0, lo0), ...sp(la0, lo1), ...sp(la1, lo1), ...sp(la0, lo0), ...sp(la1, lo1), ...sp(la1, lo0));
  }
  const ballVerts = new Float32Array(ball);
  const ballBuf = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, ballBuf); g.bufferData(g.ARRAY_BUFFER, ballVerts, g.STATIC_DRAW);

  // texture
  const tex = g.createTexture()!; let texReady = false; let destroyed = false;
  const img = new Image();
  img.onload = () => {
    if (destroyed) return;
    try {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
      const cx = c.getContext('2d')!; cx.fillStyle = '#fff'; cx.fillRect(0, 0, 1024, 512); cx.drawImage(img, 0, 0, 1024, 512);
      g.bindTexture(g.TEXTURE_2D, tex);
      g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, 0);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      texReady = true; o.onReady?.();
    } catch (e) { o.onFail?.('texture:' + String(e)); }
  };
  img.onerror = () => o.onFail?.('texture-load');
  img.src = o.textureUrl;

  const uni = (p: WebGLProgram, n: string) => g.getUniformLocation(p, n);
  const U = { time: uni(prog, 'uTime'), proj: uni(prog, 'uProj'), view: uni(prog, 'uView'), size: uni(prog, 'uSize'), tex: uni(prog, 'uTex'), light: uni(prog, 'uLight') };
  const UP = { proj: uni(pole, 'uProj'), view: uni(pole, 'uView'), tint: uni(pole, 'uTint') };
  const aUv = g.getAttribLocation(prog, 'aUv'), aPos = g.getAttribLocation(pole, 'aPos');

  const dpr = Math.min(window.devicePixelRatio || 1, o.lowPower ? 1.25 : 1.75);
  const resize = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.viewport(0, 0, canvas.width, canvas.height);
  };

  let bandS: { top: number; bottom: number } | null = null;
  let raf = 0, paused = false, last = 0, t0 = performance.now(), contextLost = false;
  const minDt = o.lowPower ? 1000 / 30 : 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (paused || contextLost || !texReady || document.hidden) return;
    if (now - last < minDt) return; last = now;
    resize();
    const t = (now - t0) / 1000;
    g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.enable(g.DEPTH_TEST);
    const aspect = canvas.width / canvas.height;
    // Large hero flag, fitted to the free band between the verse (top) and the welcome text (bottom).
    // The band is re-measured every frame and eased, so it also glides when the text height changes between languages.
    const Hpx = Math.max(1, canvas.clientHeight);
    const raw = o.getBand?.() ?? { top: Hpx * 0.28, bottom: Hpx * 0.62 };
    if (!bandS) bandS = { ...raw }; else { bandS.top += (raw.top - bandS.top) * 0.08; bandS.bottom += (raw.bottom - bandS.bottom) * 0.08; }
    const FOV = 0.5, tanH = Math.tan(FOV / 2);
    const flagPx = Math.max(40, (bandS.bottom - bandS.top) * 0.86);   // on-screen height the cloth should have
    const distH = (H * Hpx / flagPx) / (2 * tanH);                    // distance that gives that height
    const distW = (W / 0.80) / (2 * tanH * aspect);                   // never wider than 80% of the screen
    const dist = Math.max(distH, distW);
    const half = dist * tanH;                                         // half of the visible height at the flag plane
    const ndcY = 1 - (bandS.top + bandS.bottom) / Hpx;                // where the flag centre must appear (-1..1)
    const ty = -ndcY * half;
    const ex = Math.sin(t * 0.07) * 0.16 * dist, ey = ty + 0.15 + Math.sin(t * 0.05 + 1) * 0.10, ez = dist + Math.sin(t * 0.04) * 0.25;
    const proj = perspective(FOV, aspect, 0.1, 80);
    const view = lookAt(ex, ey, ez, 0, ty, 0);

    g.useProgram(pole); g.uniformMatrix4fv(UP.proj, false, proj); g.uniformMatrix4fv(UP.view, false, view);
    g.enableVertexAttribArray(aPos);
    g.bindBuffer(g.ARRAY_BUFFER, poleBuf); g.vertexAttribPointer(aPos, 3, g.FLOAT, false, 0, 0);
    g.uniform3f(UP.tint, 0.74, 0.70, 0.60);
    g.drawArrays(g.TRIANGLES, 0, poleVerts.length / 3);
    g.bindBuffer(g.ARRAY_BUFFER, ballBuf); g.vertexAttribPointer(aPos, 3, g.FLOAT, false, 0, 0);
    g.uniform3f(UP.tint, 0.95, 0.76, 0.30);
    g.drawArrays(g.TRIANGLES, 0, ballVerts.length / 3);
    if (aPos >= 0) g.disableVertexAttribArray(aPos);

    g.useProgram(prog); g.uniformMatrix4fv(U.proj, false, proj); g.uniformMatrix4fv(U.view, false, view);
    g.uniform1f(U.time, t); g.uniform2f(U.size, W, H); g.uniform3f(U.light, -0.45, 0.55, 0.7);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex); g.uniform1i(U.tex, 0);
    g.bindBuffer(g.ARRAY_BUFFER, uvBuf); g.enableVertexAttribArray(aUv); g.vertexAttribPointer(aUv, 2, g.FLOAT, false, 0, 0);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, idxBuf); g.drawElements(g.TRIANGLES, idx.length, g.UNSIGNED_SHORT, 0);
    g.disableVertexAttribArray(aUv);
  };

  const lost = (e: Event) => { e.preventDefault(); contextLost = true; o.onFail?.('context-lost'); };
  canvas.addEventListener('webglcontextlost', lost);
  raf = requestAnimationFrame(frame);

  return {
    setPaused(p) { paused = p; },
    destroy() {
      destroyed = true; cancelAnimationFrame(raf); canvas.removeEventListener('webglcontextlost', lost);
      try {
        g.deleteTexture(tex); g.deleteBuffer(uvBuf); g.deleteBuffer(idxBuf); g.deleteBuffer(poleBuf); g.deleteBuffer(ballBuf); g.deleteProgram(prog); g.deleteProgram(pole);
        g.getExtension('WEBGL_lose_context')?.loseContext();
      } catch { /* noop */ }
    },
  };
}
