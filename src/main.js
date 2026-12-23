import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10191c);
scene.fog = new THREE.FogExp2(0x85959f, 0.023);
const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.05, 240);
camera.rotation.order = 'YXZ';
const probe = document.createElement('canvas');
const glContext = probe.getContext('webgl2', {
  powerPreference: 'high-performance',
  antialias: false,
  alpha: false,
});
if (!glContext || !glContext.getExtension('EXT_color_buffer_float')) {
  $('start-button').disabled = true;
  $('start-button').textContent = '需要 WebGL2 硬件加速';
  $('preview').disabled = true;
  $('options').disabled = true;
  $('toast').textContent = '请用支持浮点颜色缓冲的桌面浏览器，打开硬件加速后重新加载。';
  $('toast').classList.add('show');
  throw new Error('WebGL2 / EXT_color_buffer_float unavailable');
}
const renderer = new THREE.WebGLRenderer({
  canvas: probe,
  context: glContext,
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
$('game').appendChild(renderer.domElement);
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new RoomEnvironment();
const envTarget = pmrem.fromScene(envScene, 0.04);
scene.environment = envTarget.texture;
envScene.dispose();
pmrem.dispose();
scene.environmentIntensity = 0.36;
const composer = new EffectComposer(renderer);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.52, 0.72, 0.86);
bloomPass.threshold = 1.15;
bloomPass.strength = 0.58;
bloomPass.radius = 0.7;
const FilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.008 },
    uVignette: { value: 0.32 },
  },
  vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uTime;uniform float uGrain;uniform float uVignette;varying vec2 vUv;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;float n=(hash(vUv*vec2(1920.,1080.)+uTime)-.5)*uGrain;float d=distance(vUv,vec2(.5));float v=1.-smoothstep(.32,.78,d)*uVignette;c*=v;c+=n*min(vec3(1.),c*9.);c=mix(c,vec3(dot(c,vec3(.21,.71,.08))),.068);gl_FragColor=vec4(c,1.);}`,
};
const clock = new THREE.Clock();
const colliders = [];
const enemies = [];
const explosions = [];
const volatileDevices = [];
const heatSources = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
const worldLights = [];
const materials = {
  concrete: new THREE.MeshStandardMaterial({
    color: 0x4a5353,
    roughness: 0.92,
    metalness: 0.08,
    envMapIntensity: 0.24,
  }),
  concreteDark: new THREE.MeshStandardMaterial({
    color: 0x2c3435,
    roughness: 0.96,
    metalness: 0.04,
    envMapIntensity: 0.18,
  }),
  wetAsphalt: new THREE.MeshPhysicalMaterial({
    color: 0x101819,
    roughness: 0.3,
    metalness: 0.43,
    clearcoat: 0.52,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.8,
  }),
  rust: new THREE.MeshStandardMaterial({
    color: 0x59433a,
    roughness: 0.76,
    metalness: 0.7,
    envMapIntensity: 0.55,
  }),
  metal: new THREE.MeshStandardMaterial({
    color: 0x596265,
    roughness: 0.38,
    metalness: 0.86,
    envMapIntensity: 0.95,
  }),
  darkMetal: new THREE.MeshStandardMaterial({
    color: 0x1e2628,
    roughness: 0.3,
    metalness: 0.92,
    envMapIntensity: 0.75,
  }),
  blackMetal: new THREE.MeshStandardMaterial({
    color: 0x0d1315,
    roughness: 0.22,
    metalness: 0.94,
    envMapIntensity: 0.7,
  }),
  amber: new THREE.MeshStandardMaterial({
    color: 0xd66b23,
    roughness: 0.42,
    metalness: 0.7,
    emissive: 0x4a1605,
    emissiveIntensity: 1.3,
  }),
  emissiveCyan: new THREE.MeshStandardMaterial({
    color: 0x7bd8cd,
    emissive: 0x1bc4bc,
    emissiveIntensity: 2.4,
    roughness: 0.25,
    metalness: 0.26,
  }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x121717, roughness: 0.95, metalness: 0.03 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x82b8b6,
    emissive: 0x153b3e,
    emissiveIntensity: 0.45,
    roughness: 0.08,
    metalness: 0.28,
    transmission: 0,
    transparent: true,
    opacity: 0.72,
  }),
};
function addEmissiveLight(position, color, intensity, distance, decay = 2) {
  const light = new THREE.PointLight(color, intensity, distance, decay);
  light.position.set(...position);
  scene.add(light);
  worldLights.push(light);
  return light;
}
function seededRandom(seed) {
  let v = seed | 0;
  return () => {
    v = (v * 1664525 + 1013904223) | 0;
    return (v >>> 0) / 4294967296;
  };
}
function createScorchTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(128, 128, 16, 128, 128, 120);
  g.addColorStop(0, 'rgba(6,8,8,.92)');
  g.addColorStop(0.38, 'rgba(12,12,11,.83)');
  g.addColorStop(0.7, 'rgba(36,23,15,.48)');
  g.addColorStop(1, 'rgba(25,18,13,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 38; i++) {
    const a = rand(0, TAU),
      r = rand(35, 116),
      sx = 128 + Math.cos(a) * r,
      sy = 128 + Math.sin(a) * r;
    x.strokeStyle = `rgba(8,9,8,${rand(0.12, 0.55)})`;
    x.lineWidth = rand(1, 5);
    x.beginPath();
    x.moveTo(128, 128);
    x.lineTo(sx, sy);
    x.stroke();
  }
  return new THREE.CanvasTexture(c);
}
const scorchTexture = createScorchTexture();
const player = {
  position: new THREE.Vector3(0, 0, 22),
  velocity: new THREE.Vector3(),
  velocityY: 0,
  onGround: true,
  crouch: false,
  sprint: false,
  health: 100,
  shield: 100,
  energy: 60,
  shootCooldown: 0,
  recoil: 0,
  focus: false,
  headBob: 0,
  stepTimer: 0,
  shake: 0,
  yaw: 0,
  pitch: -0.05,
};
const weapon = new THREE.Group();
camera.add(weapon);
weapon.position.set(0.42, -0.38, -0.72);
weapon.rotation.set(-0.04, -0.08, 0.02);
let keys = {},
  state = 'menu',
  score = 0,
  wave = 1,
  waveDelay = 0,
  fpsFrames = 0,
  fpsTimer = 0,
  fps = 60,
  mouseDelta = new THREE.Vector2();
const settings = { shake: 0.58, blur: true, quality: 'high', fps: false };
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 1900);
}
function hitConfirm() {
  const el = $('hit-marker');
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(hitConfirm.timer);
  hitConfirm.timer = setTimeout(() => el.classList.remove('show'), 150);
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  P = Math.PI,
  { sin, cos, abs, max, min, exp } = Math,
  M = materials,
  R = seededRandom(397),
  range = (a, b) => a + (b - a) * R(),
  fade = (k, dt) => 1 - exp(-dt * k);
const assets = import.meta.glob('./art/*.{webp,png}', { eager: true, query: '?url', import: 'default' }),
  loader = new THREE.TextureLoader();
function tex(name, repeat = 1, srgb = false) {
  const t = loader.load(
    assets['./art/' + name],
    () => {},
    undefined,
    () => console.error('Texture', name),
  );
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rain = tex('rain.webp'),
  clouds = tex('storm.webp'),
  volume = tex('plume.png');
volume.generateMipmaps = false;
volume.minFilter = THREE.LinearFilter;
volume.anisotropy = 1;
function coat(m, name, n, strength = 0.7) {
  const orm = tex(name + '-orm.webp', n);
  Object.assign(m, {
    map: tex(name + '.webp', n, true),
    roughnessMap: orm,
    aoMap: orm,
    metalnessMap: orm,
    normalMap: tex(name + '-n.webp', n),
    roughness: 1,
    metalness: 1,
  });
  m.normalScale.setScalar(strength);
  return m;
}
const tint = (m, c) => {
    const b = m.clone();
    b.color.set(c);
    return b;
  },
  std = (color, roughness = 0.5, metalness = 0.6) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness }),
  lit = (color, g = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(g) });
coat(M.metal, 'alloy', 1, 0.36);
M.metal.color.set(0xa2adb4);
M.darkMetal = tint(M.metal, 0x4a5155);
M.blackMetal = tint(M.metal, 0x292d31);
M.rust = tint(M.metal, 0x934633);
M.amber = tint(M.metal, 0xfda13e);
coat(M.concrete, 'wall', 1);
M.concrete.color.set(0x93999d);
M.concreteDark = tint(M.concrete, 0x626d77);
M.clad = coat(std(0x81919c), 'clad', 1);
M.cream = tint(M.metal, 0xe9ddbf);
M.fire = lit(0xff6421, 4);
M.warm = lit(0xffb463, 3);
M.cool = lit(0x89d5ff, 2.4);
M.red = lit(0xff2d09, 5);
const geos = new Map(),
  shapes = new THREE.BoxGeometry(),
  plane = new THREE.PlaneGeometry(),
  circle = new THREE.CircleGeometry(1, 32),
  up = V(0, 1, 0);
function geom(key, f) {
  if (!geos.has(key)) geos.set(key, f());
  return geos.get(key);
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}
function mesh(g, geo, m, x, y, z) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = !m.transparent && !m.isMeshBasicMaterial;
  o.receiveShadow = true;
  g.add(o);
  return o;
}
function B(g, m, x, y, z, w, h, d, k = 0) {
  let geo = k ? geom([w, h, d, k].join(), () => new RoundedBoxGeometry(w, h, d, 1, k)) : shapes;
  const o = mesh(g, geo, m, x, y, z);
  if (!k) o.scale.set(w, h, d);
  return o;
}
function C(g, m, x, y, z, r, h, axis = 'y', s = 24, t = 1) {
  let o = mesh(
    g,
    geom('c' + s + ':' + t, () => new THREE.CylinderGeometry(t, 1, 1, s)),
    m,
    x,
    y,
    z,
  );
  o.scale.set(r, h, r);
  if (axis === 'z') o.rotation.x = P / 2;
  if (axis === 'x') o.rotation.z = P / 2;
  return o;
}
function rod(g, m, a, b, r, s = 10) {
  let A = V(...a),
    D = V(...b).sub(A),
    p = A.addScaledVector(D, 0.5);
  let o = C(g, m, ...p.toArray(), r, D.length(), 'y', s);
  o.quaternion.setFromUnitVectors(up, D.normalize());
  return o;
}
function wire(g, m, a, b, sag, r = 0.024) {
  let v = Array.from({ length: 9 }, (_, i) =>
    V(...a)
      .lerp(V(...b), i / 8)
      .addScaledVector(up, -sin((P * i) / 8) * sag),
  );
  return mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), 18, r, 6, false), m, 0, 0, 0);
}
function ring(g, m, x, y, z, r, t, axis = 'z') {
  const o = mesh(
    g,
    geom('r' + r + ':' + t, () => new THREE.TorusGeometry(r, t, 8, 36)),
    m,
    x,
    y,
    z,
  );
  if (axis === 'y') o.rotation.x = P / 2;
  if (axis === 'x') o.rotation.y = P / 2;
  return o;
}
function panel(g, m, x, y, z, w, h, ang = 0) {
  const o = mesh(g, plane, m, x, y, z);
  o.scale.set(w, h, 1);
  o.rotation.y = ang;
  return o;
}
function canvasMap(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const ink = new Map();
function stencil(g, text, x, y, z, w, h, rot = 0, col = '#e4decc') {
  let key = text + col;
  if (!ink.has(key)) {
    const map = canvasMap(512, 192, (ctx, w, h) => {
      ctx.fillStyle = col;
      ctx.font = '900 164px Arial';
      ctx.textAlign = 'center';
      ctx.save();
      ctx.scale(495 / ctx.measureText(text).width, 1.4);
      ctx.fillText(text, ((w / 2) * ctx.measureText(text).width) / 495, 125);
      ctx.restore();
      for (let i = 0; i < 3600; i++) ctx.clearRect(R() * w, R() * h, range(1, 4), range(1, 4));
    });
    ink.set(
      key,
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
  }
  return panel(g, ink.get(key), x, y, z, w, h, rot);
}
const shadowMap = canvasMap(128, 128, (c) => {
    const a = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    a.addColorStop(0, '#000e');
    a.addColorStop(0.5, '#0008');
    a.addColorStop(1, '#0000');
    c.fillStyle = a;
    c.fillRect(0, 0, 128, 128);
  }),
  shadowMat = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false });
function contact(g, x, z, w, d) {
  const o = panel(g, shadowMat, x, 0.021, z, w, d);
  o.rotation.x = -P / 2;
  o.renderOrder = 2;
  return o;
}
function batch(g) {
  g.updateWorldMatrix(true, true);
  let parts = new Map(),
    inv = g.matrixWorld.clone().invert();
  g.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.material.visible && !o.material.transparent && !o.userData.keep) {
      const id = o.geometry.uuid + o.material.uuid;
      if (!parts.has(id)) parts.set(id, []);
      parts.get(id).push(o);
    }
  });
  for (let items of parts.values()) {
    if (items.length < 3) continue;
    let a = items[0],
      b = new THREE.InstancedMesh(a.geometry, a.material, items.length);
    b.castShadow = a.castShadow;
    b.receiveShadow = true;
    items.forEach((o, i) => {
      b.setMatrixAt(i, inv.clone().multiply(o.matrixWorld));
      o.removeFromParent();
    });
    b.computeBoundingSphere();
    g.add(b);
  }
  return g;
}
const world = group(scene),
  fxScene = new THREE.Scene(),
  hands = new THREE.Scene(),
  viewCam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.01, 4);
hands.environment = scene.environment;
hands.environmentIntensity = 0.7;
hands.add(viewCam);
viewCam.add(weapon);
const proxyMat = new THREE.MeshBasicMaterial({ visible: false }),
  worldTargets = [],
  banners = [],
  vents = [],
  lamps = [],
  glassPanels = [];
function solid(g, x, y, z, w, h, d, type = 'metal', blocks = true) {
  const o = B(g, proxyMat, x, y, z, w, h, d);
  o.castShadow = false;
  o.userData.type = type;
  worldTargets.push(o);
  if (blocks) {
    o.updateWorldMatrix(true, false);
    const bb = new THREE.Box3().setFromObject(o);
    colliders.push({ mesh: o, min: bb.min, max: bb.max });
  }
  return o;
}

// Forward HDR, depth-aware compositing, separate view model and atmospheric layers.
const time = { value: 0 },
  sunDir = V(0.21, 0.16, -1).normalize(),
  sunU = { value: sunDir },
  rings = { value: new THREE.Vector4(0, 0, 10, 0) };
const sky = mesh(
  scene,
  new THREE.SphereGeometry(154, 48, 28),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { storm: { value: clouds }, sun: sunU, tm: time },
    vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 dir;uniform sampler2D storm;uniform vec3 sun;uniform float tm;
void main(){vec3 v=normalize(dir);float h=max(0.,v.y),d=distance(v,sun);vec2 uv=v.xz/(h+.09)*.104+vec2(.36+tm*.0008,.36);vec3 a=texture2D(storm,uv).rgb;float cover=smoothstep(.19,.8,a.r*.85+a.b*.16+h*.35-.19*exp(-d*4.));
vec3 stormC=mix(vec3(.15,.25,.32),vec3(.026,.05,.083),cover);vec3 horizon=mix(vec3(.82,.53,.31),vec3(.14,.30,.46),smoothstep(.0,.45,h));vec3 c=mix(horizon,stormC,cover*.94);c+=vec3(1.,.348,.092)*(1.1*exp(-d*1.95)+2.6*exp(-d*5.7)+15.*exp(-d*22.))*(1.-.89*cover);c+=vec3(12.,7.,3.)*(1.-smoothstep(.021,.024,d));c=mix(vec3(.41,.42,.43),c,smoothstep(-.12,.056,v.y));gl_FragColor=vec4(c,1.);}`,
  }),
  0,
  0,
  0,
);
sky.castShadow = false;
sky.renderOrder = -99;
const skyLight = new THREE.HemisphereLight(0xd0e7ff, 0x61544e, 1.35),
  sun = new THREE.DirectionalLight(0xffab62, 3.95);
sun.position.copy(sunDir).multiplyScalar(84);
scene.add(skyLight, sun, sun.target);
scene.fog.color.set(0x81909d);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -33, right: 33, top: 26, bottom: -26, near: 2, far: 170 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.00019;
sun.shadow.normalBias = 0.026;
const ground = mesh(scene, new THREE.PlaneGeometry(150, 150), coat(M.wetAsphalt, 'tar', 19, 0.73), 0, 0, 0);
ground.rotation.x = -P / 2;
ground.castShadow = false;
ground.material.color.set(0xb5bcc5);
ground.material.clearcoat = 0.14;
ground.material.clearcoatRoughness = 0.6;
ground.userData.type = 'concrete';
worldTargets.push(ground);
const mirror = new Reflector(new THREE.PlaneGeometry(138, 138), {
  clipBias: 0.002,
  textureWidth: 768,
  textureHeight: 432,
  multisample: 0,
});
mirror.rotation.x = -P / 2;
mirror.position.y = 0.009;
scene.add(mirror);
mirror.material.transparent = true;
mirror.material.depthWrite = false;
mirror.renderOrder = -5;
Object.assign(mirror.material.uniforms, { mask: { value: rain }, tm: time, rip: rings });
mirror.material.vertexShader = mirror.material.vertexShader
  .replace('void main()', 'varying vec2 coord;void main()')
  .replace('vUv =', 'coord=vec2(position.x,-position.y);vUv =');
mirror.material.fragmentShader = `uniform sampler2D tDiffuse,mask;uniform float tm;uniform vec4 rip;varying vec4 vUv;varying vec2 coord;
void main(){vec3 m=texture2D(mask,coord*vec2(.084,.16)).rgb;float pool=smoothstep(.44,.63,m.x+m.z*.14);vec2 uv=vUv.xy/vUv.w;float g=length(cameraPosition.xz-coord);vec2 n=(texture2D(mask,coord*.65).gb-.5)*vec2(.008,.1);vec2 d=coord-rip.xy;float dis=length(d);float a=rip.z;float wave=sin(dis*41.-a*26.)*(1.-smoothstep(.0,.34,abs(dis-a*1.4)))*(1.-smoothstep(.1,1.3,a));uv+=n*(1.08-.91*pool)+wave*normalize(d+.001)*.022;vec3 c=texture2D(tDiffuse,uv).rgb;float z=.003+.019*(1.-pool);c=(c*2.+texture2D(tDiffuse,uv+vec2(0.,z)).rgb+texture2D(tDiffuse,uv-vec2(0.,z)).rgb)*.25;gl_FragColor=vec4(c*vec3(.67,.72,.8),(.115+.54*pool)*smoothstep(.13,6.,g));}`;
const buffer = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(2, 2),
  }),
  depth = { value: buffer.depthTexture },
  pixels = { value: new THREE.Vector2() },
  vp = { value: new THREE.Matrix4() },
  inv = { value: new THREE.Matrix4() };
const screenVS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const resolve = new ShaderPass({
  uniforms: {
    src: { value: null },
    dep: { value: null },
    px: pixels,
    inverseVP: inv,
    viewProj: vp,
    level: { value: 2 },
    eye: { value: V() },
    lightPos: { value: new THREE.Vector3() },
  },
  vertexShader: screenVS,
  fragmentShader: `uniform sampler2D src,dep,cloudTex;uniform float tm;uniform vec2 px;uniform mat4 inverseVP,viewProj;uniform int level;uniform vec3 eye,lightPos;varying vec2 vUv;
vec3 at(vec2 u){vec4 v=inverseVP*vec4(u*2.-1.,texture2D(dep,u).r*2.-1.,1.);return v.xyz/v.w;}
void main(){vec2 u=vUv;vec3 c=texture2D(src,u).rgb,p=at(u),v=p-eye;float dist=length(v);
if(level>0 && dist<44.){vec3 normal=normalize(cross(dFdx(p),dFdy(p)));float ao=0.;vec2 d=vec2(1.,0.);for(int i=0;i<10;i++){d=mat2(-.737,.676,-.676,-.737)*d;vec3 off=at(u+px*d*(1.6+float(i)*min(5.,18./dist)))-p;float l=length(off);ao+=max(dot(normal,off)/max(l,.001)-.12,0.)*(1.-smoothstep(.15,1.28,l));}c*=1.-min(.38,ao*.09);
if(level>=2 && abs(p.y)<.009){vec3 q=p,rd=reflect(normalize(v),vec3(0.,1.,0.));for(int i=0;i<20;i++){q+=rd*(.17+.063*float(i));vec4 nd=viewProj*vec4(q,1.);vec2 st=nd.xy/nd.w*.5+.5;if(any(greaterThan(abs(st-.5),vec2(.499))))break;float diff=length(q-eye)-length(at(st)-eye);if(diff>.03&&diff<.62){c=mix(c,texture2D(src,st).rgb,.10*(1.-smoothstep(.36,.5,length(st-.5))));break;}}}}
if(lightPos.z>0.){vec2 path=(lightPos.xy-u);float halo=exp(-length(path)*3.95);float rays=0.;for(int i=0;i<14;i++){vec2 uv=u+path*(float(i)*.047);float z=texture2D(dep,clamp(uv,.001,.999)).x;rays+=smoothstep(.99935,.9999,z);}c+=vec3(1.,.459,.143)*halo*(.105+.021*rays);}
if(dist>3.&&level>0){float fog=0.;for(int j=0;j<6;j++){vec3 fpos=eye+v*(float(j)+.5)/6.;float dens=texture2D(cloudTex,fpos.xz*.021+vec2(tm*.002,0.)).r;fog+=dens*exp(-max(fpos.y,0.)*.37);}c=mix(c,vec3(.21,.24,.26),.15*(1.-exp(-fog*min(dist,60.)*.005)));}gl_FragColor=vec4(c,1.);}`,
});
const heatPass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    tm: time,
    blast: { value: heatSources },
    aspect: { value: 1 },
    shift: { value: new THREE.Vector2() },
    mask: { value: rain },
  },
  vertexShader: screenVS,
  fragmentShader: `uniform sampler2D tDiffuse,mask;uniform vec4 blast[4];uniform vec2 shift;uniform float aspect,tm;varying vec2 vUv;
void main(){vec2 uv=vUv;for(int i=0;i<4;i++){vec4 b=blast[i];if(b.w<=0.)continue;vec2 d=(uv-b.xy)*vec2(aspect,1.);float t=length(d)/b.z;vec2 n=texture2D(mask,uv*vec2(2.,1.5)-vec2(.1,.5)*tm).gb-.5;uv+=b.w*(.009*n*(1.-smoothstep(.0,1.1,t))+.004*normalize(d+.0001)*exp(-abs(t-.93)*28.));}vec3 c=texture2D(tDiffuse,uv).rgb;if(length(shift)>0.00001){c=(c*2.+texture2D(tDiffuse,uv+shift).rgb+texture2D(tDiffuse,uv-shift).rgb)*.25;}gl_FragColor=vec4(c,1.);}`,
});
const filmPass = new ShaderPass(FilmShader),
  edgeAA = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(1, 1) } },
    vertexShader: screenVS,
    fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 resolution;varying vec2 vUv;void main(){vec2 e=resolution*.85;vec3 c=textureLod(tDiffuse,vUv,0.).rgb;vec3 a=textureLod(tDiffuse,vUv+vec2(e.x,0.),0.).rgb;vec3 b=textureLod(tDiffuse,vUv-vec2(e.x,0.),0.).rgb;vec3 d=textureLod(tDiffuse,vUv+vec2(0.,e.y),0.).rgb;vec3 f=textureLod(tDiffuse,vUv-vec2(0.,e.y),0.).rgb;float L=dot(c,vec3(.2126,.7152,.0722)),lo=min(min(dot(a,vec3(.2126,.7152,.0722)),dot(b,vec3(.2126,.7152,.0722))),min(dot(d,vec3(.2126,.7152,.0722)),dot(f,vec3(.2126,.7152,.0722))));float hi=max(max(dot(a,vec3(.2126,.7152,.0722)),dot(b,vec3(.2126,.7152,.0722))),max(dot(d,vec3(.2126,.7152,.0722)),dot(f,vec3(.2126,.7152,.0722))));float edge=smoothstep(max(.04,L*.115),max(.11,L*.34),hi-lo);vec3 avg=(a+b+d+f)*.25;gl_FragColor=vec4(mix(c,c*.64+avg*.36,edge),1.);}`,
  });
bloomPass.threshold = 1.32;
bloomPass.strength = 0.185;
bloomPass.radius = 0.36;
composer.addPass(resolve);
composer.addPass({
  enabled: true,
  needsSwap: false,
  setSize() {},
  render(r, w, b) {
    r.setRenderTarget(b);
    r.autoClear = false;
    r.clearDepth();
    r.render(fxScene, camera);
    r.autoClear = true;
  },
});
composer.addPass(heatPass);
composer.addPass({
  enabled: true,
  needsSwap: false,
  setSize() {},
  render(r, w, b) {
    if (state === 'playing' || state === 'end' || state === 'paused') {
      r.setRenderTarget(b);
      r.autoClear = false;
      r.clearDepth();
      r.render(hands, viewCam);
      r.autoClear = true;
    }
  },
});
composer.addPass(bloomPass);
composer.addPass(filmPass);
composer.addPass(new OutputPass());
composer.addPass(edgeAA);
function applyQuality() {
  const level = ['low', 'medium', 'high', 'ultra'].indexOf(settings.quality),
    f = [0.66, 0.82, 1, 1.24][level] * min(devicePixelRatio, 1.25, 2100 / max(innerHeight, innerWidth));
  const w = Math.ceil(innerWidth * f),
    h = Math.ceil(innerHeight * f);
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(1);
  composer.setSize(w, h);
  buffer.setSize(w, h);
  pixels.value.set(1 / w, 1 / h);
  edgeAA.uniforms.resolution.value.set(1 / w, 1 / h);
  for (let c of [camera, viewCam]) {
    c.aspect = innerWidth / innerHeight;
    c.updateProjectionMatrix();
  }
  heatPass.uniforms.aspect.value = camera.aspect;
  resolve.uniforms.level.value = level;
  mirror
    .getRenderTarget()
    .setSize(Math.round(w * [0.3, 0.42, 0.55, 0.75][level]), Math.round(h * [0.3, 0.42, 0.55, 0.75][level]));
  bloomPass.enabled = level > 0;
  sun.castShadow = level > 0;
  renderer.shadowMap.enabled = level > 0;
}
function renderFrame() {
  sky.position.copy(camera.position);
  camera.updateMatrixWorld();
  vp.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  inv.value.copy(vp.value).invert();
  resolve.uniforms.inverseVP.value.copy(inv.value);
  resolve.uniforms.viewProj.value.copy(vp.value);
  resolve.uniforms.eye.value.copy(camera.position);
  let s = sunDir.clone().multiplyScalar(120).add(camera.position).project(camera);
  resolve.uniforms.lightPos.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, s.z > 1 ? -1 : 1);
  renderer.setRenderTarget(buffer);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  composer.render();
}
// ShaderPass clones uniforms. Reconnect the live frame buffers after construction.
Object.assign(resolve.uniforms, {
  cloudTex: { value: clouds },
  tm: time,
  src: { value: buffer.texture },
  dep: depth,
  px: pixels,
  inverseVP: inv,
  viewProj: vp,
});
Object.assign(heatPass.uniforms, { tm: time, blast: { value: heatSources }, mask: { value: rain } });

// Sector 07: the gantry joins two maintenance bays and the northern pumping station.
const glassMat = std(0x162733, 0.14, 0.58),
  coldGlass = std(0x384650, 0.27, 0.48),
  orange = tint(M.clad, 0xff7a34),
  blue = tint(M.clad, 0x367997),
  worn = tint(M.clad, 0xba4429),
  conduit = std(0x52565c, 0.52, 0.66);
const glows = canvasMap(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 1, 64, 64, 64);
  g.addColorStop(0, '#ffffffe8');
  g.addColorStop(0.09, '#ffffff70');
  g.addColorStop(0.32, '#ffffff25');
  g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
function glow(g, x, y, z, color, w, h = w, opacity = 0.62) {
  const o = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glows,
      color,
      opacity,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  o.position.set(x, y, z);
  o.scale.set(w, h, 1);
  g.add(o);
  return o;
}
function fence(g, x, y, z, w) {
  for (let i = 0; i <= Math.ceil(w / 1.6); i++)
    B(g, M.amber, x + (i * w) / Math.ceil(w / 1.6) - w / 2, y + 0.54, z, 0.046, 1.12, 0.046);
  for (let dy of [0.52, 1.07]) B(g, M.amber, x, y + dy, z, w, 0.046, 0.046);
}
function truss(g, x, y, z, w, h) {
  for (let d of [-1, 1]) B(g, M.darkMetal, x, y + h * 0.5 * d, z, w, 0.13, 0.16);
  for (let i = 0; i < w - 1; i += 2)
    for (let j of [0, 1])
      rod(
        g,
        M.darkMetal,
        [x - w / 2 + i + j, y + h * (j - 0.5), z],
        [x - w / 2 + i + j + 1, y + h * (0.5 - j), z],
        0.065,
        6,
      );
}
function warehouse(x, z, w, d, h, angle, id) {
  let g = group(world, x, 0, z);
  g.rotation.y = angle;
  solid(g, 0, h / 2, -d / 2, w, h, d, 'concrete');
  B(g, M.concreteDark, 0, h / 2, -d / 2, w, h, d);
  B(g, M.clad, 0, h * 0.67, -d * 0.5, w + 0.25, h * 0.65, d + 0.3);
  B(g, M.darkMetal, 0, h, -d / 2, w + 0.88, 0.36, d + 0.88);
  B(g, M.metal, 0, h + 0.27, -d / 2, w + 0.64, 0.2, d + 0.67);
  for (let i = 0; i < w; i += 4) {
    const a = -w / 2 + i + 2;
    B(g, M.concrete, a, 1.92, 0.1, 3.92, 3.84, 0.22);
    B(g, M.darkMetal, a - 2, h / 2, 0.25, 0.22, h, 0.37);
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 2; k++)
        B(
          g,
          R() < 0.1 ? M.warm : R() < 0.5 ? glassMat : coldGlass,
          a - 1.38 + j * 0.925,
          h - 2.24 + k * 0.91,
          0.23,
          0.88,
          0.83,
          0.084,
        );
    B(g, M.darkMetal, a, h - 2.78, 0.26, 4, 0.16, 0.34);
    if (R() < 0.62) {
      B(g, M.clad, a, h + 0.84, -3.8, 3.7, 1.55, 4);
      for (let j = 0; j < 6; j++) B(g, M.darkMetal, a, h + 0.31 + 0.19 * j, -1.76, 3.3, 0.12, 0.09);
    }
  }
  for (let s of [-1, 1]) {
    B(g, s < 0 ? worn : M.clad, s * 4, 2.58, 0.34, 6.23, 5.17, 0.23);
    for (let i = 0; i < 21; i++) B(g, M.darkMetal, s * 4, 0.1 + i * 0.245, 0.485, 6.2, 0.035, 0.067);
    B(g, M.darkMetal, s * 4, 5.34, 0.84, 6.96, 0.22, 1.87);
    B(g, M.warm, s * 4, 5.13, 1.34, 1.86, 0.094, 0.12);
    glow(g, s * 4, 5, 1.42, 0xff852a, 4, 2);
    for (let j of [-1, 1]) B(g, M.amber, s * 4 + j * 3.1, 1.08, 0.71, 0.12, 2.16, 0.18);
  }
  const signX = w * 0.5 - 3.2;
  B(g, orange, signX, h * 0.39, 0.42, 5.69, h * 0.75, 0.32);
  stencil(g, id, signX, h * 0.44, 0.59, 4.5, 3.65);
  stencil(g, 'SECTOR  /  INDUSTRIAL', signX, h * 0.44 - 2.2, 0.6, 4.25, 0.37);
  stencil(g, 'NORTH   •   TRANSIT', -3, 6.42, 0.49, 6.2, 0.59);
  for (let dx of [0, 0.7, 1.4]) {
    let px = -w / 2 + 0.49 + dx;
    C(g, dx === 0.7 ? M.rust : M.metal, px, h / 2, 0.91, 0.27, h + 1);
    for (let u = 1; u < h; u += 2.4) C(g, M.darkMetal, px, u, 0.91, 0.32, 0.14);
  }
  B(g, M.darkMetal, 0, 3.95, 0.3, w, 0.18, 0.4);
  for (let i = 0; i < 7; i++) {
    let a = -w / 2 + i * 3.8;
    C(g, M.rust, a, h + 0.84, -0.38, 0.044, 1.62);
  }
  fence(g, 0, h + 0.31, -0.4, w - 0.32);
  B(g, M.concreteDark, 0, 0.11, 0.38, w, 0.22, 0.84);
  contact(g, 0, 0.24, w + 2, 4);
  batch(g);
  return g;
}
function stack(x, z, r, h) {
  let g = group(world, x, 0, z);
  C(g, M.concrete, 0, h / 2, 0, r, h, 'y', 32, 0.63);
  for (let k = 0; k < 4; k++) {
    const t = 0.68 + 0.085 * k;
    C(g, k % 2 ? M.cream : M.rust, 0, t * h, 0, r * (1.029 - t * 0.37), h * 0.085, 'y', 32, 0.97);
  }
  for (let j of [0.28, 0.56, 0.88, 1]) {
    C(g, M.darkMetal, 0, h * j, 0, r * (1.17 - 0.37 * j), 0.18);
    ring(g, M.darkMetal, 0, h * j + 0.69, 0, r * (1.17 - 0.37 * j), 0.04, 'y');
    for (let k = 0; k < 14; k++)
      C(
        g,
        M.darkMetal,
        cos((k * TAU) / 14) * r * (1.17 - 0.37 * j),
        h * j + 0.4,
        sin((k * TAU) / 14) * r * (1.17 - 0.37 * j),
        0.029,
        0.74,
      );
  }
  C(g, M.red, 0, h + 0.47, 0, 0.1, 0.35);
  glow(g, 0, h + 0.62, 0, 0xff2408, 1.6);
  vents.push(V(x, h + 0.9, z));
  solid(g, 0, h / 2, 0, r * 2, h, r * 2, 'concrete');
  batch(g);
}
function container(x, z, a, m, y = 0) {
  const g = group(world, x, y, z);
  g.rotation.y = a;
  solid(g, 0, 1.35, 0, 6.5, 2.7, 2.56);
  B(g, m, 0, 1.35, 0, 6.45, 2.62, 2.49);
  for (let s of [-1, 1]) {
    const f = group(g);
    f.rotation.y = s === 1 ? 0 : P;
    for (let j of [0, 1]) {
      B(f, M.darkMetal, 0, 0.08 + 2.54 * j, 1.25, 6.5, 0.16, 0.13);
      B(f, M.darkMetal, j * 6.26 - 3.13, 1.36, 1.24, 0.21, 2.7, 0.2);
    }
    for (let j = 0; j < 22; j++) B(f, m, -2.94 + j * 0.28, 1.33, 1.26, 0.096, 2.42, 0.081);
    stencil(f, m === blue ? 'S / 04' : m === worn ? 'H / 09' : 'N / 12', -1.94, 1.57, 1.311, 1.84, 0.79);
    stencil(f, 'HZC   30782', 2.38, 2.12, 1.318, 1.04, 0.215);
    for (let dx of [-0.85, -0.26, 0.26, 0.85]) {
      C(f, M.metal, 3.28, 1.35, dx, 0.04, 2.57);
      for (let dy of [0.45, 1.92]) B(f, M.blackMetal, 3.29, dy, dx, 0.09, 0.12, 0.2);
    }
  }
  contact(g, 0, 0, 9, 4.6);
  batch(g);
}
function car(x, z, a) {
  let g = group(world, x, 0, z);
  g.rotation.y = a;
  solid(g, 0, 0.69, 0, 5.2, 1.38, 2.28);
  solid(g, -0.45, 1.84, 0, 2.53, 0.94, 2.06, 'glass');
  B(g, M.darkMetal, 0, 0.84, 0, 5.31, 1.02, 2.21, 0.18);
  B(g, M.rust, -0.4, 1.39, 0, 2.96, 0.48, 2.21, 0.09);
  B(g, glassMat, -0.4, 1.87, 0, 2.58, 0.69, 2.07, 0.17);
  B(g, M.metal, -0.42, 2.22, 0, 2.77, 0.168, 2.21, 0.08);
  for (let s of [-1, 1]) {
    for (let u of [-1, 1]) {
      B(g, M.blackMetal, s * 2.6, 0.6, u * 0.81, 0.28, 0.29, 0.53);
      B(g, u < 0 ? M.red : M.cream, s * 2.63, 1.12, u * 0.72, 0.08, 0.12, 0.51);
      C(g, M.rubber, s * 1.66, 0.5, u * 1.1, 0.536, 0.34, 'z');
      C(g, M.darkMetal, s * 1.66, 0.5, u * 1.28, 0.29, 0.038, 'z');
      ring(g, M.metal, s * 1.66, 0.5, u * 1.301, 0.183, 0.023);
      for (let i = 0; i < 6; i++) B(g, M.blackMetal, s * 2.674, 0.72 + 0.064 * i, 0, 0.03, 0.038, 1.25);
    }
    for (let k of [-1.68, -0.6, 0.85]) B(g, M.rust, k, 1.81, s * 1.056, 0.12, 0.8, 0.1).rotation.z = k * 0.17;
    B(g, M.amber, -0.46, 1.51, s * 1.113, 3.01, 0.065, 0.04);
    for (let u of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const a = (j * TAU) / 8;
        C(g, M.metal, u * 1.66 + cos(a) * 0.119, 0.5 + sin(a) * 0.119, s * 1.308, 0.021, 0.023, 'z', 6);
        B(
          g,
          M.blackMetal,
          u * 1.66 + 0.347 * cos(a),
          0.5 + 0.347 * sin(a),
          s * 1.281,
          0.103,
          0.041,
          0.022,
        ).rotation.z = a;
      }
      C(g, M.rust, u * 1.66, 0.5, s * 1.313, 0.077, 0.028, 'z', 8);
      B(g, M.darkMetal, u * 1.66, 1.115, s * 1.143, 1.25, 0.138, 0.174, 0.051);
    }
    B(g, M.blackMetal, -0.35, 0.49, s * 1.144, 1.37, 0.154, 0.111);
    B(g, M.metal, -0.35, 0.527, s * 1.188, 1.26, 0.044, 0.12);
    B(g, M.blackMetal, -0.59, 1.032, s * 1.12, 0.025, 0.717, 0.03);
    for (const j of [-1.03, 0.18]) {
      B(g, M.rust, j, 1.19, s * 1.119, 0.286, 0.108, 0.038, 0.034);
      B(g, M.metal, j, 1.209, s * 1.15, 0.193, 0.031, 0.039);
    }
    for (let i = 0; i < 6; i++) B(g, M.blackMetal, 1.96 - i * 0.12, 1.36, s * 0.686, 0.074, 0.042, 0.404);
    B(g, M.blackMetal, 0.672, 1.71, s * 1.21, 0.064, 0.064, 0.394);
    B(g, M.rust, 0.721, 1.82, s * 1.387, 0.175, 0.233, 0.288, 0.047);
    B(g, M.darkMetal, -0.409, 2.357, s * 0.956, 2.55, 0.09, 0.062);
  }
  contact(g, 0, 0, 7.6, 4.6);
  batch(g);
}
const platforms = [];
function stair(x, z, a) {
  const g = group(world, x, 0, z);
  g.rotation.y = a;
  for (let i = 0; i < 16; i++) {
    B(g, M.metal, 0, i * 0.2 + 0.113, -i * 0.36, 2.35, 0.16, 0.37);
    solid(g, 0, i * 0.2 + 0.113, -i * 0.36, 2.35, 0.16, 0.37, 'metal', false);
  }
  for (let side of [-1, 1]) {
    for (let i of [0, 4, 8, 12, 15]) C(g, M.rust, side * 1.13, 0.72 + i * 0.2, -i * 0.36, 0.049, 1.05);
    for (let dy of [0, 0.72, 1.18]) rod(g, M.amber, [side * 1.13, dy, 0], [side * 1.13, dy + 3, -5.4], 0.052);
    for (let p of [-5.95, -9.35]) B(g, M.darkMetal, side * 1.13, 1.6, p, 0.17, 3.2, 0.17);
  }
  B(g, M.darkMetal, 0, 3.08, -7.6, 2.6, 0.24, 4.08);
  fence(g, 0, 3.18, -9.62, 2.58);
  platforms.push(g);
  solid(g, 0, 3.08, -7.6, 2.6, 0.24, 4.08, 'metal', false);
  batch(g);
}
function core(x, z) {
  const g = group(scene, x, 0, z),
    orb = group(g, 0, 1.45, 0),
    core = C(orb, M.emissiveCyan, 0, 0, 0, 0.47, 1.57, 'y', 12),
    light = addEmissiveLight([x, 1.38, z], 0x45ccff, 5.6, 5);
  const target = solid(g, 0, 1.28, 0, 1.76, 2.56, 1.76);
  const device = { group: g, core, orb, light, position: V(x, 1.4, z), triggered: false, target };
  target.userData.device = device;
  volatileDevices.push(device);
  for (let i = 0; i < 5; i++)
    C(g, i % 2 ? M.amber : M.darkMetal, 0, 0.075 + 0.144 * i, 0, 1.05 - 0.06 * i, 0.145, 'y', 12);
  for (let j of [-1, 1]) {
    C(orb, M.darkMetal, 0, j * 0.88, 0, 0.76, 0.32, 'y', 12);
    ring(orb, M.emissiveCyan, 0, j * 0.719, 0, 0.586, 0.037, 'y');
    ring(orb, M.amber, 0, j * 0.96, 0, 0.727, 0.06, 'y');
  }
  for (let k = 0; k < 6; k++) {
    const f = group(orb);
    f.rotation.y = (k * P) / 3;
    B(f, M.blackMetal, 0, 0, 0.66, 0.19, 1.84, 0.22, 0.034);
    B(f, M.amber, 0, 0.04, 0.78, 0.136, 1.27, 0.08, 0.03);
    for (let i = 0; i < 3; i++) B(f, M.darkMetal, 0, -0.46 + i * 0.09, 0.825, 0.137, 0.033, 0.01);
  }
  glow(orb, 0, 0, 0.75, 0x46ceff, 2.75, 3, 0.41);
  contact(g, 0, 0, 4.8, 4.8);
  batch(orb);
}
function lampPost(x, z, s) {
  const g = group(world, x, 0, z);
  C(g, M.metal, 0, 3.6, 0, 0.097, 7.2);
  C(g, M.amber, 0, 0.65, 0, 0.181, 1.3);
  rod(g, M.metal, [0, 7, 0], [s * 1.4, 7.6, 0], 0.081);
  B(g, M.darkMetal, s * 1.81, 7.54, 0, 1.3, 0.19, 0.56);
  B(g, M.warm, s * 1.81, 7.41, 0, 1.16, 0.081, 0.47);
  let o = glow(g, s * 1.81, 7.32, 0, 0xff892d, 4.5, 3.5, 0.7);
  lamps.push(o);
  solid(g, 0, 3.6, 0, 0.3, 7.2, 0.3);
  if (lamps.length < 3) o.userData.light = addEmissiveLight([x + s * 1.81, 6.7, z], 0xff982f, 46, 10);
}
function buildWorld() {
  warehouse(-17, -11, 20, 17, 11, 0, '07');
  warehouse(19, -17, 24, 16, 14, 0, '09');
  warehouse(-14, 8, 24, 15, 10, P / 2, '03');
  warehouse(14, 5, 24, 14, 12, -P / 2, '04');
  warehouse(14, 30, 32, 16, 9, P, '05');
  warehouse(-18, 32, 28, 19, 13, P, '06');
  warehouse(-11, -31, 20, 14, 8, 0, '12');
  container(-6.8, 4, 0.07, worn);
  container(-7.54, 4, 0.07, blue, 2.7);
  container(8.7, -3, 0.12, blue);
  container(9.6, 15, -P / 2, orange);
  container(-9.1, 21, 0.07, blue);
  container(-1.8, -17, 0.35, worn);
  container(19, 23, 0.56, M.clad);
  container(-18, 25, -0.6, worn);
  car(-6, 13, 0.29);
  car(8.3, 7, -0.38);
  car(4.6, -11, -0.9);
  stair(-11.13, 18, 0);
  stair(11.68, -5, P);
  core(0, 8);
  core(-4.4, -6);
  core(4, 23);
  for (let s of [-1, 1]) {
    lampPost(s * 6.4, s > 0 ? 18 : 8, -s);
    lampPost(s * 7.7, s > 0 ? -7 : 24, -s);
  }
  const g = group(world);
  for (let z of [-9, 26]) {
    for (let s of [-1, 1]) {
      B(g, M.darkMetal, s * 7.5, 3.6, z, 0.48, 7.2, 0.58);
      solid(g, s * 7.5, 3.6, z, 0.48, 7.2, 0.58);
      rod(g, M.darkMetal, [s * 5.3, 6.9, z], [s * 7.5, 4.6, z], 0.147);
    }
    truss(g, 0, 7.2, z, 16, 1.03);
    fence(g, 0, 7.75, z, 16);
    for (let i = 0; i < 3; i++)
      rod(
        g,
        i === 1 ? M.rust : M.metal,
        [-13, 6.61 + i * 0.48, z - 0.54],
        [13, 6.61 + i * 0.48, z - 0.54],
        0.23,
      );
    for (let i = -6; i <= 6; i += 3) B(g, M.warm, i, 6.57, z, 0.96, 0.056, 0.07);
    for (let i = 0; i < 4; i++)
      wire(
        g,
        M.blackMetal,
        [-14, 10.1 + i * 0.27, z - 2],
        [14, 9.56 + i * 0.16, z - 3],
        1.77 + i * 0.16,
        0.032,
      );
  }
  for (let side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      let x = side * (12.7 - j * 0.44);
      rod(g, j % 2 ? M.rust : M.metal, [x, 4.81, -6.8], [x, 4.81, 18], 0.19);
      for (let k = -6; k < 18; k += 2.7) C(g, M.darkMetal, x, 4.81, k, 0.22, 0.085, 'z');
    }
    for (let i = 0; i < 6; i++)
      wire(
        g,
        M.blackMetal,
        [side * (6.32 + i * 0.11), 7.1, 25],
        [side * (7.48 + i * 0.14), 8.91, -11],
        2.1 + R() * 1.8,
        0.017 + R() * 0.031,
      );
    for (let j = -3; j < 8; j++) {
      B(g, M.amber, side * 3.57, 0.012, j * 4, 0.105, 0.008, 2.5);
      for (let k = 0; k < 4; k++) B(g, M.concreteDark, side * 4.8, 0.013, j * 4 + k, 0.11, 0.013, 0.95);
    }
    for (let i = 0; i < 2; i++) {
      let x = side * (8.9 + i * 1.2),
        z = -6;
      const shutter = panel(scene, glassMat, x, 1.5, z, 1.17, 2.52);
      shutter.material = glassMat.clone();
      shutter.material.side = THREE.DoubleSide;
      shutter.userData.type = 'glass';
      glassPanels.push(shutter);
      worldTargets.push(shutter);
      B(g, M.darkMetal, x - 0.59, 0.98, z, 0.087, 3.6, 0.097);
      B(g, M.darkMetal, x, 2.8, z, 1.2, 0.087, 0.1);
      B(g, M.concrete, side * 9.5, 0.23, z, 2.51, 0.46, 0.5);
    }
    solid(g, side * 9.5, 0.23, -6, 2.51, 0.46, 0.5, 'concrete');
    for (let i = 0; i < 3; i++) {
      const x = side * (4.7 + i * 0.4);
      B(g, M.amber, x, 0.016, 1, 0.18, 0.006, 1.25).rotation.y = 0.5;
    }
  }
  for (let i = 0; i < 12; i++) {
    let z = range(-12, 25),
      x = (i % 2 ? 1 : -1) * range(5, 11);
    C(g, M.rust, x, 0.48, z, 0.335, 0.96);
    for (let k of [0.08, 0.37, 0.66, 0.89]) C(g, M.darkMetal, x, k, z, 0.351, 0.047);
    solid(g, x, 0.47, z, 0.69, 0.94, 0.69);
    contact(g, x, z, 1.9, 1.5);
  }
  for (let i = 0; i < 24; i++) {
    let x = range(-39, 39),
      z = i % 2 ? range(-52, -39) : range(43, 57),
      h = range(7, 27);
    if (Math.abs(x - 10) < 11 && z < 0) continue;
    B(g, M.concreteDark, x, h / 2, z, range(4, 10), h, 9);
    for (let j = 0; j < 6; j++)
      B(g, j % 2 ? M.metal : M.darkMetal, x + j * 0.64, h + R(), z, 0.48, range(1, 8), 0.48);
  }
  for (let x of [-35, 37]) {
    for (let i = 0; i < 8; i++) {
      let z = -33 + 9 * i,
        h = range(12, 26);
      B(g, M.concreteDark, x, h * 0.5, z, 9, h, 9);
      C(g, M.rust, x, h, z, 1, range(5, 18));
    }
  }
  for (let v of [
    [-10, -17, 1.46, 22],
    [-5, -29, 0.85, 16],
    [15, -16, 1.62, 25],
    [22, -29, 1.8, 31],
    [7, -37, 0.57, 19],
    [-18, 5, 1.15, 24],
    [18, 26, 1.3, 23],
  ])
    stack(...v);
  const crane = group(g, -3, 0, -24);
  for (let s of [-1, 1]) B(crane, M.darkMetal, s * 0.78, 8, 0, 0.25, 16, 0.3);
  for (let i = 0; i < 10; i++) rod(crane, M.rust, [-0.78, 1.6 * i, 0], [0.78, 1.6 * i + 1.6, 0], 0.093);
  truss(crane, 3, 15, 0, 18, 0.97);
  B(crane, M.rust, -3, 15, 0, 3, 2, 2);
  B(crane, M.darkMetal, 0, 16.4, 0, 0.27, 4.7, 0.26);
  for (let x of [-5, 6, 11]) rod(crane, M.blackMetal, [0, 18.7, 0], [x, 15.3, 0], 0.057);
  for (let x of [8, 8.25]) C(crane, M.blackMetal, x, 12.29, 0, 0.027, 5.1);
  B(crane, M.amber, 8.13, 9.73, 0, 0.5, 0.53, 0.56);
  for (let [x, z] of [
    [-12, 11],
    [11, -7],
    [-5, 26],
  ]) {
    const o = mesh(
      scene,
      new THREE.PlaneGeometry(1.4, 3, 10, 20),
      new THREE.MeshStandardMaterial({ color: 0xb63a18, side: THREE.DoubleSide, roughness: 0.91 }),
      x,
      5.05,
      z,
    );
    o.rotation.y = 0.75;
    rod(g, M.metal, [x - 1, 6.56, z + 1], [x + 1, 6.56, z - 1], 0.058);
    banners.push(o);
  }
  for (let i = 0; i < 8; i++) {
    let x = (i % 2 ? 1 : -1) * range(5, 11),
      z = range(-16, 21);
    let o = mesh(
      g,
      geom('soil', () => new THREE.SphereGeometry(1, 24, 12)),
      tint(M.concrete, 0x594131),
      x,
      -0.04,
      z,
    );
    o.scale.set(1.7, 0.117, 1.24);
    o.userData.type = 'soil';
    o.userData.keep = true;
    worldTargets.push(o);
  }
  const geo = geom('rocks', () => new THREE.DodecahedronGeometry(0.14, 0));
  for (let i = 0; i < 750; i++) {
    const x = range(-13, 13),
      z = range(-18, 28);
    const o = mesh(g, geo, i % 3 ? M.concreteDark : M.concrete, x, 0.024, z);
    o.rotation.set(R(), R(), R());
    o.scale.setScalar(R() ** 4 * (abs(x) < 3 ? 0.41 : 1.14) + 0.1);
    o.scale.y *= 0.45;
  }
  for (let i = 0; i < 62; i++) {
    const o = panel(g, M.cream, range(-12, 12), 0.035, range(-18, 27), 0.24, 0.34);
    o.rotation.set(-P / 2, 0, R() * TAU);
  }
  batch(g);
  const lod = new THREE.LOD(),
    fan = group(world);
  for (let i = 0; i < 12; i++) {
    let f = group(fan);
    f.rotation.z = (i * TAU) / 12;
    B(f, M.darkMetal, 0, 0.79, 0, 0.29, 1.58, 0.11).rotation.y = 0.52;
  }
  ring(fan, M.metal, 0, 0, 0, 1.69, 0.17);
  C(fan, M.blackMetal, 0, 0, -0.18, 1.7, 0.14, 'z');
  C(fan, M.rust, 0, 0, 0.1, 0.36, 0.4, 'z');
  batch(fan);
  lod.addLevel(fan, 0);
  lod.addLevel(C(world, M.darkMetal, 0, 0, 0, 1.77, 0.25, 'z'), 29);
  lod.position.set(-15, 8.5, -10.1);
  scene.add(lod);
}
buildWorld();

// ARC-9 induction assembly. Separate view lighting preserves the readout during flashes.
const key = new THREE.DirectionalLight(0xffc087, 3.3),
  rim = new THREE.DirectionalLight(0xabddff, 2.65),
  shootLamp = new THREE.PointLight(0x7cefff, 0, 2),
  handLight = new THREE.PointLight(0xff9a42, 0, 2);
key.position.set(2, 4, -5);
rim.position.set(-4, 3, 1);
hands.add(key, rim, shootLamp, handLight, new THREE.HemisphereLight(0xddefff, 0x544242, 0.77));
const readout = canvasMap(256, 128, () => {}),
  displayMat = new THREE.MeshBasicMaterial({ map: readout }),
  lead = group(weapon),
  muzzle = group(weapon, 0, 0.004, -0.66),
  bars = [];
function display(n) {
  const c = readout.image.getContext('2d');
  c.fillStyle = '#06181d';
  c.fillRect(0, 0, 256, 128);
  c.fillStyle = n > 9 ? '#9bfffb' : '#ff8c3b';
  c.font = 'bold 92px Consolas';
  c.fillText(String(n).padStart(2, '0'), 15, 87);
  c.font = 'bold 22px Consolas';
  c.fillText('ARC / 9', 139, 45);
  c.fillText('PULSE', 139, 77);
  for (let i = 0; i < n / 4; i++) c.fillRect(17 + i * 15, 103, 12, 8);
  readout.needsUpdate = true;
  bars.forEach((o, i) => (o.visible = n > i * 7.5));
}
function buildWeapon() {
  let g = lead;
  B(g, M.blackMetal, 0, -0.018, -0.13, 0.178, 0.183, 0.62, 0.03);
  B(g, M.darkMetal, 0, 0.03, -0.068, 0.192, 0.156, 0.406, 0.025);
  C(g, M.metal, 0, 0.004, -0.446, 0.077, 0.347, 'z', 12);
  C(g, M.emissiveCyan, 0, 0, -0.486, 0.08, 0.145, 'z');
  for (let i = 0; i < 8; i++)
    C(g, i % 3 ? M.blackMetal : M.metal, 0, 0, -0.615 + i * 0.034, 0.087, 0.018, 'z', 12);
  for (let s of [-1, 1]) {
    B(g, M.cream, s * 0.093, 0.013, -0.177, 0.042, 0.163, 0.328, 0.017);
    B(g, M.amber, s * 0.096, 0.012, -0.039, 0.053, 0.168, 0.049, 0.008);
    B(g, M.blackMetal, s * 0.118, -0.01, -0.189, 0.015, 0.069, 0.224, 0.005);
    for (let i = 0; i < 8; i++) {
      B(g, M.metal, s * 0.125, -0.011, -0.285 + i * 0.026, 0.006, 0.057, 0.014).rotation.x = -0.35;
      if (s < 0) bars.push(B(g, M.emissiveCyan, s * 0.116, 0.071, -0.297 + i * 0.023, 0.008, 0.013, 0.015));
    }
    for (let j = 0; j < 4; j++) {
      C(g, M.blackMetal, s * 0.116, j < 2 ? 0.065 : -0.054, -0.067 - (j % 2) * 0.25, 0.007, 0.006, 'x', 8);
    }
    B(g, M.metal, s * 0.061, 0.01, -0.508, 0.05, 0.129, 0.257, 0.012);
    B(g, M.amber, s * 0.062, 0.018, -0.609, 0.057, 0.125, 0.039, 0.008);
    B(g, M.emissiveCyan, s * 0.089, 0.037, -0.48, 0.006, 0.008, 0.16);
    B(g, M.darkMetal, s * 0.068, 0.115, -0.208, 0.027, 0.082, 0.071, 0.006).rotation.z = s * 0.19;
    B(g, M.warm, s * 0.067, 0.155, -0.182, 0.008, 0.01, 0.01);
    wire(g, M.blackMetal, [s * 0.11, -0.062, 0.08], [s * 0.119, -0.034, -0.338], 0.056, 0.012);
    wire(g, M.rust, [s * 0.12, -0.074, 0.08], [s * 0.11, -0.041, -0.328], 0.06, 0.006);
  }
  B(g, M.metal, 0, 0.111, -0.056, 0.143, 0.035, 0.264, 0.009);
  for (let j = 0; j < 7; j++) B(g, M.blackMetal, 0, 0.129, -0.14 + j * 0.026, 0.112, 0.012, 0.015, 0.004);
  B(g, M.blackMetal, 0, 0.039, 0.142, 0.179, 0.166, 0.098, 0.021);
  let ui = group(g, 0, 0.065, 0.19);
  ui.rotation.x = -0.45;
  B(ui, M.metal, 0, 0, 0, 0.172, 0.099, 0.036, 0.013);
  B(ui, M.blackMetal, 0, 0, 0.018, 0.161, 0.084, 0.01, 0.006);
  panel(ui, displayMat, 0, 0, 0.024, 0.145, 0.073);
  for (let s of [-1, 1]) C(ui, M.cream, s * 0.078, 0, 0.024, 0.003, 0.003, 'z', 6);
  B(g, M.amber, 0, -0.046, 0.185, 0.126, 0.034, 0.036, 0.006);
  C(g, M.blackMetal, 0, -0.051, 0.223, 0.072, 0.089, 'z', 10);
  B(g, M.darkMetal, 0, -0.12, 0.283, 0.151, 0.145, 0.186, 0.03);
  stencil(g, '09', -0.125, 0.046, -0.073, 0.062, 0.024, -P / 2);
  B(g, M.blackMetal, 0, 0.102, -0.39, 0.12, 0.044, 0.21, 0.014);
  B(g, M.emissiveCyan, 0, 0.123, -0.391, 0.014, 0.006, 0.15);
  C(g, M.darkMetal, 0, 0.098, -0.512, 0.035, 0.055, 'z', 8);
  ring(g, M.emissiveCyan, 0, 0.098, -0.482, 0.023, 0.003);
  const weave = canvasMap(128, 128, (c) => {
    c.fillStyle = '#20272a';
    c.fillRect(0, 0, 128, 128);
    for (let j = 0; j < 32; j++)
      for (let i = 0; i < 32; i++) {
        c.fillStyle = (j + i) % 2 ? '#384042' : '#262b2d';
        c.fillRect(i * 4, j * 4, 3, 4);
      }
  });
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(4, 4);
  const sleeve = new THREE.MeshStandardMaterial({
    map: weave,
    roughness: 0.91,
    bumpMap: weave,
    bumpScale: 0.001,
  });
  for (let u = 0; u < 3; u++)
    rod(
      g,
      u === 1 ? M.darkMetal : M.rubber,
      [-0.255 + 0.015 * u, -0.277 + 0.019 * u, -0.01 - 0.04 * u],
      [-0.245 + 0.015 * u, -0.263 + 0.019 * u, -0.035 - 0.04 * u],
      0.102,
      24,
    );
  for (const k of [-1, 1]) {
    for (const j of [0, 1, 2]) {
      C(g, M.darkMetal, k * 0.126, -0.046 + 0.057 * j, -0.037, 0.004, 0.004, 'x', 8);
      C(g, M.metal, k * 0.128, -0.046 + 0.057 * j, -0.037, 0.002, 0.004, 'x', 6);
    }
    for (let i = 0; i < 4; i++)
      B(g, M.blackMetal, k * 0.096, 0.045, 0.05 + 0.022 * i, 0.006, 0.055, 0.012, 0.002).rotation.x = 0.39;
  }
  rod(g, sleeve, [-0.32, -0.37, 0.16], [-0.135, -0.124, -0.324], 0.096, 16);
  rod(g, M.blackMetal, [-0.195, -0.192, -0.205], [-0.143, -0.126, -0.294], 0.099, 12);
  B(g, M.rubber, -0.088, -0.104, -0.33, 0.134, 0.118, 0.174, 0.044);
  for (let k = 0; k < 4; k++)
    B(g, M.darkMetal, -0.147, -0.073, -0.396 + k * 0.044, 0.048, 0.093, 0.042, 0.018).rotation.z = -0.26;
  B(g, M.rubber, -0.13, -0.036, -0.28, 0.066, 0.067, 0.139, 0.029).rotation.x = 0.52;
  display(60);
}
buildWeapon();
const burst = glow(muzzle, 0, 0, -0.03, 0x8bfaff, 0.7, 0.68, 0),
  burstStar = glow(muzzle, 0, 0, -0.04, 0xb6edff, 1.8, 0.084, 0);
// Gait pivots and opposing stabilizers share the same rig for game and title view.
const armor = tint(M.metal, 0x707778),
  paint = tint(M.metal, 0xe98136),
  sensors = lit(0xff3311, 8);
function buildUnit(type) {
  let drone = type === 'drone',
    g = group(scene),
    torso = group(g, 0, drone ? 0 : 1.56, 0),
    legs = [],
    arms = [];
  const face = group(torso, 0, 0.12, drone ? 0 : 0.235);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++)
      C(face, M.darkMetal, s * 0.286, -0.091 + i * 0.074, 0.482, 0.013, 0.022, 'z', 6);
    for (let j = 0; j < 4; j++)
      B(torso, M.blackMetal, s * (0.203 + j * 0.065), 0.316, 0.246, 0.04, 0.127, 0.05, 0.008).rotation.z =
        -0.19;
  }
  B(torso, M.blackMetal, 0, 0, -0.04, 1.04, 0.71, 0.78, 0.145);
  B(torso, armor, 0, 0.26, -0.13, 1.1, 0.34, 0.74, 0.083);
  B(torso, M.darkMetal, 0, -0.25, 0.035, 0.9, 0.37, 0.77, 0.071);
  B(face, M.metal, 0, 0, 0.166, 0.76, 0.51, 0.51, 0.12);
  B(face, M.blackMetal, 0, 0.025, 0.391, 0.69, 0.36, 0.171, 0.066);
  B(face, armor, 0, 0.21, 0.356, 0.739, 0.085, 0.238, 0.03).rotation.x = 0.09;
  for (let i = 0; i < 4; i++)
    C(
      face,
      [M.darkMetal, M.metal, M.blackMetal, sensors][i],
      0,
      0.036,
      0.483 + i * 0.026,
      [0.178, 0.144, 0.117, 0.088][i],
      0.04,
      'z',
      24,
    );
  ring(face, M.fire, 0, 0.036, 0.558, 0.123, 0.008);
  glow(face, 0, 0.036, 0.59, 0xff3108, 0.99, 0.85, 0.79);
  glow(face, 0, 0.036, 0.602, 0xff3214, 1.71, 0.085, 0.86);
  for (let i = 0; i < 6; i++) B(face, M.blackMetal, -0.126 + i * 0.052, -0.179, 0.426, 0.027, 0.087, 0.051);
  for (let s of [-1, 1]) {
    B(torso, paint, s * 0.455, 0.026, 0.343, 0.16, 0.511, 0.19, 0.042).rotation.z = -s * 0.18;
    B(torso, M.metal, s * 0.248, -0.231, 0.417, 0.39, 0.11, 0.117, 0.032).rotation.z = s * 0.28;
    for (let j = 0; j < 3; j++)
      B(torso, M.blackMetal, s * 0.46, -0.045 + j * 0.061, 0.446, 0.081, 0.031, 0.038);
    C(torso, M.blackMetal, s * 0.422, 0.27, -0.314, 0.087, 0.75);
    C(torso, M.red, s * 0.422, 0.655, -0.314, 0.045, 0.066);
    C(torso, M.darkMetal, s * 0.389, 0.73, -0.324, 0.016, 0.53);
    for (let j = 0; j < 4; j++)
      B(torso, M.darkMetal, s * 0.351, 0.418, -0.38 + 0.108 * j, 0.21, 0.066, 0.054);
    if (drone) {
      const rotor = group(torso, s * 0.91, 0, 0);
      rotor.rotation.z = s * 0.235;
      C(rotor, M.blackMetal, 0, 0, 0, 0.394, 0.219, 'y', 24);
      ring(rotor, armor, 0, 0.108, 0, 0.35, 0.076, 'y');
      ring(rotor, paint, 0, -0.112, 0, 0.375, 0.038, 'y');
      C(rotor, M.fire, 0, -0.14, 0, 0.31, 0.03);
      C(rotor, M.darkMetal, 0, 0.145, 0, 0.118, 0.136);
      B(rotor, M.cream, 0, 0.17, 0, 0.73, 0.038, 0.047);
      B(rotor, M.cream, 0, 0.17, 0, 0.047, 0.038, 0.73);
      glow(rotor, 0, -0.19, 0, 0xff4418, 0.87, 0.51);
      B(torso, M.metal, s * 0.523, -0.276, 0, 0.11, 0.61, 0.198, 0.03).rotation.z = s * 0.36;
      continue;
    }
    let arm = group(torso, s * 0.712, 0.137, 0);
    for (const dx of [-0.176, 0.176])
      for (const dy of [-0.044, 0.23]) C(arm, M.blackMetal, dx, dy, 0.353, 0.021, 0.018, 'z', 6);
    for (let j = 0; j < 4; j++)
      B(arm, M.blackMetal, s * 0.198, 0.13 - j * 0.044, -0.136, 0.071, 0.017, 0.28).rotation.x = 0.18;
    for (let j = 0; j < 3; j++)
      B(arm, M.amber, (j - 1) * 0.07, -0.615, 0.411, 0.042, 0.089, 0.009, 0.004).rotation.z = -0.4;
    B(arm, M.metal, s * 0.14, -0.63, 0.411, 0.04, 0.23, 0.015);
    arms.push(arm);
    C(arm, M.blackMetal, 0, 0, 0, 0.235, 0.446, 'x', 14);
    B(arm, s > 0 ? paint : armor, 0, 0.094, -0.046, 0.49, 0.4, 0.782, 0.083).rotation.z = -s * 0.148;
    B(arm, M.blackMetal, 0, 0.163, 0.358, 0.369, 0.128, 0.05, 0.015);
    B(arm, M.warm, 0, 0.163, 0.386, 0.228, 0.034, 0.012);
    B(arm, M.darkMetal, 0, -0.314, 0, 0.275, 0.524, 0.346, 0.045);
    C(arm, M.metal, 0, -0.503, 0, 0.171, 0.369, 'x');
    B(arm, armor, 0, -0.662, 0.158, 0.422, 0.46, 0.535, 0.086);
    B(arm, M.blackMetal, 0, -0.642, 0.408, 0.321, 0.305, 0.096, 0.04);
    for (let j = 0; j < 3; j++) {
      B(arm, M.darkMetal, (j - 1) * 0.121, -0.9, 0.289, 0.097, 0.245, 0.216, 0.025);
      B(arm, paint, (j - 1) * 0.121, -0.847, 0.394, 0.079, 0.081, 0.02);
    }
    wire(arm, M.blackMetal, [s * 0.148, -0.05, -0.31], [s * 0.175, -0.719, -0.094], 0.23, 0.038);
    const leg = group(g, s * 0.333, 1.09, 0);
    legs.push(leg);
    C(leg, M.darkMetal, 0, 0, 0, 0.19, 0.38, 'x', 12);
    B(leg, armor, 0, -0.245, 0.032, 0.34, 0.444, 0.43, 0.063).rotation.x = -0.22;
    C(leg, M.blackMetal, 0, -0.46, 0.086, 0.18, 0.471, 'x');
    B(leg, paint, 0, -0.446, 0.238, 0.33, 0.255, 0.16, 0.037);
    B(leg, M.darkMetal, 0, -0.766, 0, 0.385, 0.496, 0.45, 0.066).rotation.x = 0.19;
    B(leg, armor, 0, -0.79, 0.208, 0.284, 0.428, 0.097, 0.032).rotation.x = 0.19;
    B(leg, M.blackMetal, 0, -0.99, 0.104, 0.472, 0.21, 0.701, 0.057);
    for (let k = 0; k < 3; k++) B(leg, M.metal, (k - 1) * 0.146, -0.983, 0.409, 0.113, 0.136, 0.154, 0.022);
  }
  if (!drone) {
    B(g, M.blackMetal, 0, 1.126, 0, 0.873, 0.305, 0.614, 0.064);
    for (let j = 0; j < 3; j++) B(g, armor, 0, 1.064 + 0.087 * j, 0.316, 0.371, 0.055, 0.128);
    stencil(torso, '07', 0.697, 0.098, 0.357, 0.253, 0.135);
  }
  const proxy = B(g, proxyMat, 0, drone ? 0 : 1.14, 0, drone ? 2.35 : 1.87, drone ? 1.07 : 2.32, 1.09);
  const shadow = contact(scene, 0, 0, 3.7, 2.2);
  batch(torso);
  const e = { type, group: g, proxy, legs, arms, torso, face, shadow, phase: rand(0, TAU), drone };
  proxy.userData.enemy = e;
  return e;
}
// Debris has a fixed allocation per unit. Each detach copies the original rig pose.
function prepareWreck(e) {
  const bank = [];
  e.group.traverse((obj) => {
    if (
      !obj.isMesh ||
      obj.isInstancedMesh ||
      obj.material.transparent ||
      obj === e.proxy ||
      !obj.material.visible
    )
      return;
    const geo = obj.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    let extent = geo.boundingBox.getSize(V()).multiply(obj.scale);
    let longest = max(extent.x, extent.y, extent.z);
    if (longest > 0.21 && longest < 0.84) bank.push(obj);
  });
  const step = max(1, Math.floor(bank.length / 9));
  e.wreck = bank
    .filter((o, i) => i % step === 0)
    .slice(0, 10)
    .map((src) => {
      const piece = new THREE.Mesh(src.geometry, src.material);
      piece.visible = false;
      piece.receiveShadow = true;
      piece.castShadow = true;
      scene.add(piece);
      return { src, piece, start: V(), axis: V(), velocity: V(), scale: V(), q: new THREE.Quaternion() };
    });
  e.breakTime = 10;
}
function fracture(e, center) {
  e.group.updateWorldMatrix(true, true);
  e.breakTime = 0;
  for (const f of e.wreck) {
    f.src.matrixWorld.decompose(f.start, f.q, f.scale);
    f.axis.randomDirection();
    f.velocity.copy(f.start).sub(center).multiplyScalar(4.1);
    f.velocity.add(V(rand(-2.1, 2.1), rand(2.1, 5.3), rand(-2, 2)));
    f.spin = rand(3, 12);
    f.end = rand(3.1, 4.45);
    const vy = f.velocity.y;
    f.land = (vy + Math.sqrt(vy * vy + 20 * max(0, f.start.y - 0.11))) / 10;
  }
}
function updateWrecks(dt) {
  for (const e of roster) {
    if (e.breakTime >= 5) continue;
    const t = (e.breakTime += dt);
    for (const f of e.wreck) {
      const o = f.piece;
      o.visible = t < f.end;
      if (!o.visible) continue;
      const air = min(t, f.land),
        after = t - air;
      o.position.copy(f.start).addScaledVector(f.velocity, (1 - exp(-1.3 * t)) / 1.3);
      o.position.y =
        f.start.y + f.velocity.y * air - 5 * air * air + 0.32 * abs(sin(after * 11.7)) * exp(-after * 3.6);
      o.quaternion.copy(f.q);
      o.rotateOnWorldAxis(f.axis, (air + 0.33 * (1 - exp(-after * 4))) * f.spin);
      o.scale.copy(f.scale).multiplyScalar(min(1, (f.end - t) * 1.65));
    }
  }
}
const roster = Array.from({ length: 8 }, (_, i) => buildUnit(i % 2 ? 'drone' : 'heavy'));
roster.forEach(prepareWreck);
function pose(e, dt, moving = false) {
  let { group: g, drone, shadow, torso, legs, arms } = e;
  e.phase += dt * (moving ? 7 : 1.55);
  let p = e.phase;
  shadow.position.set(g.position.x, 0.026, g.position.z);
  shadow.visible = g.visible;
  torso.position.y = (drone ? 0 : 1.56) + sin(p) * (drone ? 0.109 : 0.032);
  torso.rotation.z = 0.034 * sin(p);
  legs.forEach((l, i) => {
    l.rotation.x = (i ? 1 : -1) * sin(p) * (moving ? 0.43 : 0.078);
    arms[i].rotation.x = -(0.165 + l.rotation.x * 0.85);
    arms[i].rotation.z = (i ? 1 : -1) * 0.125;
  });
  e.face.rotation.y = 0.1 * cos(p * 0.5);
  if (e.drone) torso.rotation.x = sin(p) * 0.12;
}
function titleCast() {
  roster.forEach((e, i) => {
    e.group.visible = e.shadow.visible = i < 3;
    if (i >= 3) return;
    e.group.position.set(
      ...[
        [1.93, 0, 13.96],
        [-1.32, 3.86, 10.7],
        [5.71, 0, 1.6],
      ][i],
    );
    e.group.rotation.y = [-0.69, 0.21, -0.61][i];
    e.group.scale.setScalar([1.82, 0.87, 1.14][i]);
    e.dead = false;
  });
}

// Temperatures are sampled independently of optical depth. R extinction, G incident light, B heat.
const softGL = `uniform sampler2D dep;uniform vec2 px;
float soft(float radius){float z=texture2D(dep,gl_FragCoord.xy*px).r;float gap=12./(240.-z*239.95)-1./gl_FragCoord.w;return smoothstep(.0,radius,gap);}`;
const fogVS = `attribute vec4 origin;attribute vec4 motion;attribute vec4 life;uniform float age;uniform float power;uniform float baseY;varying vec4 attr;varying vec2 coord;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.53+noise(p*2.03)*.27+noise(p*4.07)*.13+noise(p*8.21)*.07;}
vec2 curlNoise(vec2 p){vec2 e=vec2(.06,0);return vec2(fbm(p+e.yx)-fbm(p-e.yx),fbm(p-e)-fbm(p+e))*3.7;}
void main(){float mode=life.w,t=max(0.,age-life.x),k=t/life.y,seed=life.z;float f=clamp(k,0.,1.);float a=seed*6.28+t*(seed-.5)*1.86;
vec3 p=origin.xyz;float size=origin.w;float opacity=step(life.x,age)*(1.-smoothstep(.56,1.,f));
if(mode<.5){float j=1.-exp(-t*9.);p+=motion.xyz*j;p.y+=t*(1.12+seed*.82);size*=.11+j*.99+f*.33;opacity*=smoothstep(.0,.049,t);}
else if(mode<1.5){float j=1.-exp(-t*1.87);p+=motion.xyz*j;p.y+=t*(.405+seed*.32);p.x+=.39*t+sin(t+seed*10.)*.24;size*=.33+sqrt(f)*1.57+.27*j;opacity*=smoothstep(0.,.39,t);}
else if(mode<2.5){p+=motion.xyz*(1.-exp(-t*2.9));p.y=-baseY/power+.22+.29*t;size*=.6+1.5*f;opacity*=.68*smoothstep(.0,.16,t);}
else if(mode<3.5){p+=motion.xyz*t;size*=.15+.87*f;opacity*=sin(f*3.14159)*.62;}
else {p+=motion.xyz*(1.-exp(-t*4.));size*=.55+f*1.48;opacity*=smoothstep(0.,.042,t);}
vec2 curl=curlNoise(motion.xz+vec2(seed*19.,t*.5));p.xz+=curl*min(t,.84)*.45;vec4 mv=modelViewMatrix*vec4(p*power,1.);vec2 q=position.xy;coord=mat2(cos(a),sin(a),-sin(a),cos(a))*q+.5;mv.xy+=q*size*power*vec2(1.,motion.w);attr=vec4(f,opacity,seed,mode);gl_Position=projectionMatrix*mv;}`;
const fogFS =
  softGL +
  `uniform sampler2D atlas,mask;uniform float age;varying vec2 coord;varying vec4 attr;
vec3 frame(vec2 uv,float i){vec2 cell=vec2(mod(i,6.),5.-floor(i/6.));return texture2D(atlas,(cell+clamp(uv,.008,.992))/6.).rgb;}
void main(){if(attr.y<=.002)discard;vec2 st=coord-.5;float f=attr.x,s=attr.z,mode=attr.w;float edge=1.-smoothstep(.384,.499,length(st));if(edge<=0.)discard;
vec2 noise=texture2D(mask,coord*.51+vec2(s,-age*.121)).gb-.5;vec2 uv=coord+noise*.046;float i=min(34.99,34.*f*(.72+s*.28)+s*.75);vec3 sampleV=mix(frame(uv,floor(i)),frame(uv,ceil(i)),fract(i));float a=sampleV.r;vec3 c=sampleV/max(.005,a);float alpha=a*attr.y*edge*soft(mode<1.5?.57:.19);float light=c.g;float heat=clamp(.265+c.b*.91-f*.93+noise.r*.31-s*.14,0.,1.);vec3 soot=vec3(.014,.016,.022)+vec3(.158,.161,.166)*pow(light,1.44);
if(mode<.5){vec3 ember=mix(soot,vec3(.53,.041,.004),smoothstep(.08,.39,heat));ember=mix(ember,vec3(2.6,.32,.013),smoothstep(.32,.64,heat));ember=mix(ember,vec3(4.85,1.44,.113),smoothstep(.63,.93,heat));ember+=vec3(2.,1.4,.58)*smoothstep(.91,1.,heat);c=ember*(.52+.52*a+.14*light);alpha*=.96;}
else if(mode<1.5){c=soot+vec3(.79,.114,.006)*max(0.,1.-age*.78)*(.23+c.b)*(.32+light);alpha*=.70;}
else if(mode<2.5){c=vec3(.16,.135,.099)*(.29+light)+vec3(1.,.24,.031)*max(0.,.6-age);alpha*=.59;}
else if(mode<3.5){c=vec3(.084,.098,.116)+.22*soot;alpha*=.68;}
else if(mode<4.5){c=vec3(.37,.35,.32)*(.35+light);alpha*=.68;}
else if(mode<5.5){c=vec3(.184,.094,.042)*(.29+light);alpha*=.85;}
else {c=vec3(.35,.47,.53)*(.4+light);alpha*=.57;}
if(alpha<.004) discard;gl_FragColor=vec4(c,alpha);}`;
function layer(g, n, vs, fs, order, add = false) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  geo.setAttribute('uv', plane.attributes.uv);
  geo.instanceCount = n;
  for (let key of ['origin', 'motion', 'life'])
    geo.setAttribute(
      key,
      new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage),
    );
  const mat = new THREE.ShaderMaterial({
    vertexShader: vs,
    fragmentShader: fs,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      dep: depth,
      px: pixels,
      atlas: { value: volume },
      mask: { value: rain },
      age: { value: 0 },
      baseY: { value: 0 },
      power: { value: 1 },
    },
  });
  const o = mesh(g, geo, mat, 0, 0, 0);
  o.frustumCulled = false;
  o.renderOrder = order;
  o.load = (rows) => {
    geo.instanceCount = rows.length;
    for (let [i, r] of rows.entries()) {
      geo.attributes.origin.setXYZW(i, ...r[0]);
      geo.attributes.motion.setXYZW(i, ...r[1]);
      geo.attributes.life.setXYZW(i, ...r[2]);
    }
    for (let key of ['origin', 'motion', 'life']) geo.attributes[key].needsUpdate = true;
  };
  return o;
}
const sparksVS = `attribute vec4 origin,motion,life;uniform float age,power,baseY;varying vec2 v;varying vec4 attr;
void main(){float t=max(0.,age-life.x),q=t/life.y,s=life.z,k=life.w;float drag=k==1.?1.36:.68;float f=(1.-exp(-t*drag))/drag;vec3 p=origin.xyz+motion.xyz*f;float g=k==1.?1.02:6.1;p.y-=g*t*t;if(k==1.)p+=vec3(.28*t+sin(t*3.+s*6.)*.25,.96*t,0.);float h=p.y+baseY/power;if(h<0.)p.y-=1.055*h;
vec4 mv=modelViewMatrix*vec4(p*power,1.);vec3 vel=motion.xyz*exp(-t*drag);vel.y-=2.*g*t;if(h<0.)vel.y*=-.2;vec2 u=(modelViewMatrix*vec4(vel,0.)).xy;vec2 d=normalize(u+vec2(.0001));float w=origin.w*power,l=w+power*min(.92,length(u)*motion.w);if(k>1.){l=w*(1.+s*2.);d=vec2(cos(t*10.+s*6.),sin(t*10.+s*6.));}mv.xy+=w*vec2(d.y,-d.x)*position.x+l*d*position.y;v=uv;attr=vec4(s,k,q,step(life.x,age)*(1.-smoothstep(.52,1.,q)));gl_Position=projectionMatrix*mv;}`;
const sparksFS =
  softGL +
  `varying vec2 v;varying vec4 attr;void main(){float s=attr.x,k=attr.y,q=attr.z;float a=attr.w*soft(.05);if(a<.004)discard;float l=length(v-.5);vec3 c=mix(vec3(6.,3.,.98),vec3(1.,.037,.003),min(1.,s*.43+q*1.36));if(k<1.5){a*=1.-smoothstep(.015,.5,l);c*=1.4;if(k>.5){c*=vec3(1.,.51,.16);a*=.63+.37*cos(q*49.+s*6.);}}else{if(v.x+v.y>1.32)discard;c=k<2.5?vec3(.13,.15,.17):k<3.5?vec3(.44,.7,.81):k<4.5?vec3(.098,.063,.025):vec3(.45,.65,.75);c*=.5+.45*sin(q*32.+s*7.);if(k>4.5){a*=1.-smoothstep(.25,.49,l);c+=.6;}else if(k>2.5&&k<3.5){vec2 uv=gl_FragCoord.xy*px;c+=texture2D(bg,uv+(v-.5)*.035).rgb*.66;a*=.8;}}gl_FragColor=vec4(c,a);}`.replace(
    'varying vec2 v;',
    'uniform sampler2D bg; varying vec2 v;',
  );
function motes(g, n, add = true) {
  const o = layer(g, n, sparksVS, sparksFS, add ? 12 : 10, add);
  o.material.uniforms.bg = { value: buffer.texture };
  return o;
}
const trail = layer(fxScene, 42, fogVS, fogFS, 1);
const ventRows = [];
for (let p of vents.slice(0, 6))
  for (let i = 0; i < 7; i++)
    ventRows.push([
      [p.x, p.y, p.z, range(5, 12)],
      [1.25, 1.37, 0.06, 0.87],
      [-i * 1.41, 10, R(), 3],
    ]);
trail.load(ventRows);
trail.material.vertexShader = fogVS.replace('float a=seed', 't=mod(t,life.y);f=t/life.y;float a=seed');
const dustGeo = new THREE.BufferGeometry(),
  dustPos = new Float32Array(1300 * 3);
for (let i = 0; i < dustPos.length; i += 3) {
  dustPos[i] = range(-15, 15);
  dustPos[i + 1] = range(0.06, 10);
  dustPos[i + 2] = range(-13, 30);
}
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({
    size: 0.022,
    transparent: true,
    opacity: 0.46,
    color: 0xffc679,
    depthWrite: false,
    map: glows,
    blending: THREE.AdditiveBlending,
  }),
);
scene.add(dust);
const pulseLights = Array.from({ length: 2 }, () => addEmissiveLight([0, 0, 0], 0xff8029, 0, 18)),
  gunLamp = addEmissiveLight([0, 0, 0], 0x5bbfff, 0, 5);
const scorchMat = new THREE.MeshBasicMaterial({
    map: scorchTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.94,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  }),
  markPool = Array.from({ length: 64 }, () => {
    let m = panel(scene, scorchMat, 0, -30, 0, 1, 1);
    m.renderOrder = 3;
    m.visible = false;
    return m;
  });
let markIndex = 0;
function mark(p, n, size) {
  const m = markPool[markIndex++ % markPool.length];
  m.position.copy(p).addScaledVector(n, 0.026);
  m.quaternion.setFromUnitVectors(V(0, 0, 1), n);
  m.rotateZ(rand(0, TAU));
  m.scale.set(size, size * rand(0.76, 1.07), 1);
  m.visible = true;
  return m;
}
const waveMat = new THREE.ShaderMaterial({
  uniforms: { opacity: { value: 0 } },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 v;uniform float opacity;void main(){float d=length(v-.5);float s=exp(-abs(d-.47)*131.);gl_FragColor=vec4(1.,.6,.29,s*opacity);}`,
});
const chipGeo = new RoundedBoxGeometry(0.18, 0.27, 0.157, 1, 0.022),
  dummy = new THREE.Object3D();
// Mirror-only instances reuse the live vertex buffers, uniforms and flipbook clock.
mirror.camera.layers.enable(4);
function mirroredPlume(src) {
  const mat = new THREE.ShaderMaterial({
    uniforms: src.material.uniforms,
    vertexShader: fogVS,
    fragmentShader: fogFS.replace(softGL, 'float soft(float r){return 1.;}'),
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const o = new THREE.Mesh(src.geometry, mat);
  o.layers.set(4);
  o.frustumCulled = false;
  o.renderOrder = src.renderOrder;
  o.visible = false;
  scene.add(o);
  return o;
}
class ExplosionFX {
  constructor() {
    const g = (this.group = group(fxScene));
    this.cloud = layer(g, 64, fogVS, fogFS, 5);
    this.fire = layer(g, 40, fogVS, fogFS, 6);
    this.sparks = motes(g, 360);
    this.solid = motes(g, 80, false);
    this.layers = [this.cloud, this.fire, this.sparks, this.solid];
    this.reflected = [mirroredPlume(this.cloud), mirroredPlume(this.fire)];
    this.shards = new THREE.InstancedMesh(chipGeo, M.darkMetal, 19);
    this.shards.frustumCulled = false;
    scene.add(this.shards);
    this.shock = panel(scene, waveMat.clone(), 0, 0.04, 0, 1, 1);
    this.shock.rotation.x = -P / 2;
    this.flash = glow(scene, 0, 0, 0, 0xffb85a, 5);
    this.flash.material.depthTest = true;
    this.flash.material.color.setRGB(2.1, 1.33, 0.58);
    this.stop();
  }
  stop() {
    this.reflected.forEach((o) => (o.visible = false));
    this.group.visible = this.shards.visible = this.flash.visible = this.shock.visible = false;
    this.age = 13;
  }
  seed(p, power) {
    this.position = p.clone();
    this.power = power;
    this.age = 0;
    this.group.visible = true;
    this.group.position.copy(p);
    this.reflected.forEach((o) => o.position.copy(p));
    this.flash.position.copy(p);
    this.shock.position.set(p.x, 0.06, p.z);
    this.scorch = mark(V(p.x, 0.012, p.z), up, 7.4 * power);
    this.scorch.visible = false;
    this.debris = Array.from({ length: 19 }, () => [
      V(rand(-6, 6), rand(2, 9), rand(-6, 6)),
      rand(0.5, 1.8),
      rand(1, 10),
    ]);
    const rows = [],
      hot = [],
      chips = [],
      shower = [],
      shift = rand(-0.77, 0.77),
      wind = rand(-0.29, 0.29);
    for (let i = 0; i < 24; i++) {
      let a = rand(0, TAU),
        r = rand(0.27, 2.61),
        dy = rand(-0.6, 2.19),
        s = rand(2.15, 4.96),
        delay = i < 6 ? rand(0, 0.038) : rand(0.03, 0.33);
      hot.push([
        [0, 0, 0, s],
        [cos(a) * r + shift, dy, sin(a) * r, rand(0.76, 1.41)],
        [delay, rand(0.6, 1.47), Math.random(), 0],
      ]);
      rows.push([
        [0, -0.15, 0, s * 1.14],
        [cos(a) * r * 1.19 + wind, dy * 0.91, sin(a) * r, rand(0.89, 1.27)],
        [rand(0.11, 0.87), rand(7.4, 11.13), Math.random(), 1],
      ]);
    }
    for (let i = 0; i < 11; i++) {
      let a = rand(0, TAU),
        dist = rand(1.62, 3.1);
      hot.push([
        [0, 0, 0, rand(0.8, 2.18)],
        [cos(a) * dist, rand(-0.4, 2.9), sin(a) * dist, 1.35],
        [rand(0.035, 0.24), rand(0.39, 1.06), Math.random(), 0],
      ]);
    }
    for (let i = 0; i < 34; i++) {
      let a = (i * TAU) / 34,
        r = rand(3.2, 6.8);
      rows.push([
        [0, 0, 0, rand(2.3, 4.9)],
        [cos(a) * r, 0, sin(a) * r, rand(0.24, 0.54)],
        [rand(0.072, 0.34), rand(1.16, 2.96), Math.random(), 2],
      ]);
    }
    for (let i = 0; i < 406; i++) {
      let a = rand(0, TAU),
        s = rand(2, 22),
        ash = i > 194,
        metal = i < 63;
      let v = [s * cos(a), rand(-5, 19), sin(a) * s, rand(0.018, 0.059)];
      if (ash) v = [rand(-4, 4), rand(1.9, 5.8), rand(-4, 4), 0.011];
      (metal ? chips : shower).push([
        [
          rand(-0.3, 0.3),
          rand(-0.26, 0.49),
          rand(-0.2, 0.2),
          metal ? rand(0.034, 0.147) : rand(0.021, 0.058),
        ],
        v,
        [
          ash ? rand(0.1, 2.3) : rand(0, 0.146),
          ash ? rand(1.7, 4.45) : rand(0.41, 1.57),
          Math.random(),
          metal ? 2 : ash ? 1 : 0,
        ],
      ]);
    }
    this.cloud.load(rows);
    this.fire.load(hot);
    this.sparks.load(shower);
    this.solid.load(chips);
    for (let o of this.layers) {
      o.material.uniforms.baseY.value = p.y;
      o.material.uniforms.power.value = power;
    }
    this.first = true;
    this.update(0);
    return this;
  }
  update(dt) {
    let t = (this.age += dt),
      p = this.position,
      w = this.power;
    for (let o of this.layers) o.material.uniforms.age.value = t;
    this.fire.visible = t < 1.88;
    this.reflected[0].visible = settings.quality !== 'low' && t < 9.8;
    this.reflected[1].visible = this.fire.visible && settings.quality !== 'low';
    this.sparks.visible = t < 6.8;
    this.solid.visible = t < 1.84;
    this.scorch.visible = t > 0.12;
    this.flash.visible = t < 0.18;
    this.flash.scale.setScalar((6 + 16 * t) * w);
    this.flash.material.opacity = 5.65 * exp(-t * 27);
    this.light =
      w * (t < 0.05 ? 1480 * exp(-t * 14) : 627 * exp(-(t - 0.05) * 3.49)) * (1 + 0.13 * sin(t * 37));
    this.shock.visible = t > 0.04 && t < 0.72;
    this.shock.material.uniforms.opacity.value = 0.32 * max(0, 1 - t / 0.72);
    this.shock.scale.setScalar(w * 19 * (1 - exp(-t * 3.8)));
    this.shards.visible = t > 0.042 && t < 3.5;
    if (this.shards.visible) {
      this.debris.forEach(([v, s, k], i) => {
        dummy.position.copy(p).addScaledVector(v, ((1 - exp(-t * 0.91)) / 0.91) * w);
        dummy.position.y -= 5.6 * t * t;
        if (dummy.position.y < 0.07) dummy.position.y = 0.08 + 0.19 * abs(sin(13 * t + k)) * max(0, 1.84 - t);
        dummy.rotation.set(t * k, t * s * 4, t * k * 0.52);
        dummy.scale.set(s, 0.65 * s, 1.42 * s).multiplyScalar(w * min(1, 3.5 - t));
        dummy.updateMatrix();
        this.shards.setMatrixAt(i, dummy.matrix);
      });
      this.shards.instanceMatrix.needsUpdate = true;
    }
    if (t >= 12) {
      this.stop();
      return false;
    }
    return true;
  }
}
const blastPool = Array.from({ length: 9 }, () => new ExplosionFX());
function createExplosion(pos, power = 1) {
  const e = blastPool.find((e) => e.age >= 12) || blastPool.reduce((a, b) => (a.age > b.age ? a : b));
  if (!explosions.includes(e)) explosions.push(e);
  e.seed(pos, power);
  audio.explosion(pos, power);
  return e;
}
const impactPool = Array.from({ length: 16 }, () => {
  let g = group(fxScene);
  g.visible = false;
  return { g, cloud: layer(g, 8, fogVS, fogFS, 8), chips: motes(g, 38, false), sparks: motes(g, 23), t: 4 };
});
let impactId = 0;
const cracks = new THREE.MeshBasicMaterial({
  map: canvasMap(256, 256, (c) => {
    c.lineWidth = 1.2;
    c.strokeStyle = '#daf7ffca';
    for (let j = 0; j < 15; j++) {
      let a = (j * TAU) / 15;
      c.beginPath();
      c.moveTo(128, 128);
      for (let k = 0; k < 12; k++) {
        a += rand(-0.12, 0.12);
        c.lineTo(128 + cos(a) * k * 10, 128 + sin(a) * k * 10);
      }
      c.stroke();
    }
  }),
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
});
for (let o of glassPanels) {
  const f = panel(scene, cracks, 0, 0, 0, 0.88, 0.96);
  f.visible = false;
  o.userData.crack = f;
}
function impactEffect(p, n, kind, object) {
  const metal = kind === 'metal',
    water = kind === 'water',
    glass = kind === 'glass',
    dirt = kind === 'soil',
    f = impactPool[impactId++ % impactPool.length];
  f.g.position.copy(p);
  f.g.visible = true;
  f.t = 0;
  const rows = [],
    chip = [],
    sparks = [];
  for (let i = 0; i < (glass ? 37 : 15); i++) {
    let v = V(rand(-2, 2), rand(0.6, 3.8), rand(-2, 2)).addScaledVector(n, rand(0.18, 2.7));
    const t = rand(0.31, 1.09);
    chip.push([
      [0, 0, 0, rand(0.017, glass ? 0.119 : 0.063)],
      [...v.toArray(), 0.017],
      [rand(0, 0.073), t, Math.random(), water ? 5 : glass ? 3 : dirt ? 4 : 2],
    ]);
    if (metal)
      sparks.push([
        [0, 0, 0, rand(0.013, 0.035)],
        [...v.multiplyScalar(2.28).toArray(), 0.052],
        [0, rand(0.12, 0.43), Math.random(), 0],
      ]);
    if (i < 6) {
      rows.push([
        [0, 0, 0, rand(0.34, 1.04) * (metal ? 0.52 : 1)],
        [v.x * 0.185, rand(0.15, 0.68), v.z * 0.185, water ? 1.87 : 1],
        [rand(0, 0.059), rand(0.52, 1.87), Math.random(), dirt ? 5 : water || glass ? 6 : 4],
      ]);
    }
  }
  f.cloud.load(rows);
  f.sparks.load(sparks);
  f.chips.load(chip);
  for (let o of [f.cloud, f.sparks, f.chips]) {
    o.material.uniforms.age.value = 0;
    o.material.uniforms.baseY.value = p.y;
  }
  if (water) rings.value.set(p.x, p.z, 0, 1);
  else if (glass && object?.userData.crack) {
    const c = object.userData.crack;
    if (c.visible) c.visible = object.visible = false;
    else {
      c.visible = true;
      c.position.copy(p).addScaledVector(n, 0.009);
      c.quaternion.setFromUnitVectors(V(0, 0, 1), n);
    }
  } else if (!object?.userData.enemy) mark(p, n, dirt ? 0.71 : 0.32);
  audio.impact(kind, p);
}
const beamPool = Array.from({ length: 16 }, () => {
  let mat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    line = C(scene, mat, 0, 0, 0, 1, 1, 'y', 6);
  line.visible = false;
  return { line, mat, t: 1 };
});
let beamId = 0;
function beam(a, b, hostile = false, width = 0.011) {
  let e = beamPool[beamId++ % beamPool.length],
    d = b.clone().sub(a);
  e.line.position.copy(a).addScaledVector(d, 0.5);
  e.line.scale.set(width, d.length(), width);
  e.line.quaternion.setFromUnitVectors(up, d.normalize());
  e.line.visible = true;
  e.mat.color.set(hostile ? 0xff4812 : 0x7feeff).multiplyScalar(3.5);
  e.t = 0;
  e.mat.opacity = 1;
}
const ionFlecks = motes(fxScene, 18);
ionFlecks.visible = false;
ionFlecks.material.fragmentShader = sparksFS
  .replace('vec3(6.,3.,.98)', 'vec3(1.9,5.1,7.)')
  .replace('vec3(1.,.037,.003)', 'vec3(.042,.47,1.45)');
const residue = layer(fxScene, 9, fogVS, fogFS, 9);
let puff = 1;
residue.visible = false;
function pulse(p) {
  puff = 0;
  burstStar.scale.set(rand(1.12, 1.97), rand(0.044, 0.11), 1);
  burst.material.rotation = rand(0, TAU);
  ionFlecks.position.copy(p);
  ionFlecks.material.uniforms.baseY.value = p.y;
  ionFlecks.load(
    Array.from({ length: 16 }, () => {
      const a = rand(0, TAU),
        r = rand(0.66, 1.94);
      const d = V(cos(a) * r, sin(a) * r, rand(-5.6, -1.22)).applyQuaternion(camera.quaternion);
      return [
        [0, 0, 0, rand(0.0035, 0.011)],
        [...d.toArray(), rand(0.012, 0.052)],
        [rand(0, 0.024), rand(0.078, 0.2), Math.random(), 0],
      ];
    }),
  );
  residue.visible = true;
  residue.position.copy(p);
  residue.load(
    Array.from({ length: 9 }, () => [
      [0, 0, 0, rand(0.061, 0.126)],
      [rand(-0.079, 0.079), rand(0.029, 0.19), rand(-0.18, 0.06), 1],
      [rand(0, 0.067), rand(0.16, 0.62), Math.random(), 6],
    ]),
  );
  burst.scale.set(rand(0.35, 0.78), rand(0.32, 0.61), 1);
  burstStar.material.rotation = rand(-0.39, 0.39);
  gunLamp.position.copy(p);
  shootLamp.position.copy(muzzle.getWorldPosition(V()));
}
function updateEffects(dt) {
  updateWrecks(dt);
  rings.value.z += dt;
  puff += dt;
  ionFlecks.visible = puff < 0.23;
  ionFlecks.material.uniforms.age.value = puff;
  residue.visible = puff < 0.74;
  residue.material.uniforms.age.value = puff;
  gunLamp.intensity = max(0, 1 - puff / 0.117) * 24;
  shootLamp.intensity = gunLamp.intensity * 0.088;
  burst.material.opacity = burstStar.material.opacity = max(0, 1 - puff / 0.087) * 1.73;
  for (let o of beamPool)
    if (o.line.visible) {
      o.t += dt;
      o.line.visible = o.t < 0.125;
      o.mat.opacity = 1 - o.t / 0.125;
    }
  for (let f of impactPool)
    if (f.g.visible) {
      f.t += dt;
      for (let o of [f.cloud, f.chips, f.sparks]) o.material.uniforms.age.value = f.t;
      f.g.visible = f.t < 2.04;
    }
  heatSources.forEach((h) => h.set(0, 0, 0.1, 0));
  pulseLights.forEach((o) => (o.intensity = 0));
  let hi = 0,
    intensity = 0;
  for (let i = explosions.length - 1; i >= 0; i--) {
    let e = explosions[i];
    if (!e.update(e.first ? min(dt, 0.022) : dt)) {
      explosions.splice(i, 1);
      continue;
    }
    e.first = false;
    let t = e.age,
      p = e.position.clone().project(camera),
      dist = camera.position.distanceTo(e.position);
    if (t > 1.96) continue;
    const light = pulseLights[hi];
    if (light) {
      light.position.copy(e.position);
      light.intensity = e.light;
    }
    if (hi < 4 && p.z < 1 && p.z > 0)
      heatSources[hi].set(
        0.5 + p.x * 0.5,
        0.5 + p.y * 0.5,
        min(1.4, ((0.4 + 6 * (1 - exp(-5 * t))) * e.power) / dist),
        max(0, 1 - t / 1.48),
      );
    hi++;
    intensity = max(intensity, e.light / (1 + 0.16 * dist));
    if (t < 0.75 && state === 'playing')
      player.shake = max(
        player.shake,
        ((0.063 * exp(-4.2 * t) + 0.036 * exp(-70 * (t - 0.245) ** 2)) * e.power) / (1 + dist * 0.11),
      );
  }
  if (hi < 4 && puff < 0.34) {
    const v = muzzle.getWorldPosition(V()).project(viewCam);
    heatSources[hi].set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, 0.091, 0.54 * (1 - puff / 0.34));
  }
  handLight.position.set(0, 0.05, -1.17);
  handLight.intensity = intensity * 0.01;
  renderer.toneMappingExposure = 1.02 + min(0.175, intensity * 0.00044);
}
function clearFX() {
  audio.flush();
  for (const e of roster) {
    e.breakTime = 10;
    for (const f of e.wreck) f.piece.visible = false;
  }
  for (let e of blastPool) e.stop();
  explosions.length = 0;
  for (let o of markPool) o.visible = false;
  for (let f of impactPool) f.g.visible = false;
  for (let o of beamPool) o.line.visible = false;
  for (let o of glassPanels) {
    o.visible = true;
    o.userData.crack.visible = false;
  }
  rings.value.z = 12;
  puff = 1;
  updateEffects(0);
}

class AudioSystem {
  constructor() {
    this.oneshots = new Set();
    this.muted = false;
    this.timer = 0;
    this.counter = 0;
  }
  ensure() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    let c = (this.ctx = new AudioContext()),
      gain = (v, dst) => {
        let g = c.createGain();
        g.gain.value = v;
        g.connect(dst);
        return g;
      };
    const limiter = c.createDynamicsCompressor();
    limiter.connect(c.destination);
    this.master = gain(this.muted ? 0 : 0.64, limiter);
    this.analyser = c.createAnalyser();
    this.master.connect(this.analyser);
    this.sfx = gain(+$('sfx-volume').value, this.master);
    this.amb = gain(+$('amb').value, this.master);
    this.dry = gain(1, this.sfx);
    this.wet = gain(0.14, this.sfx);
    let cv = c.createConvolver(),
      ir = c.createBuffer(2, c.sampleRate * 1.7, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      let d = ir.getChannelData(k);
      for (let i = 0; i < d.length; i++) d[i] = rand(-1, 1) * (1 - i / d.length) ** 4 * (i < 500 ? 0 : 1);
    }
    cv.buffer = ir;
    this.dry.connect(cv);
    cv.connect(this.wet);
    let bank = (this.bank = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)),
      d = bank.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rand(-1, 1);
    for (let f of [125, 640]) {
      const w = c.createBufferSource();
      w.buffer = bank;
      w.loop = true;
      let filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = f;
      w.connect(filter).connect(gain(f === 125 ? 0.83 : 0.077, this.amb));
      w.start();
    }
    for (let f of [49, 73, 98.4]) {
      let o = c.createOscillator();
      o.frequency.value = f;
      o.connect(gain(0.033, this.amb));
      o.start();
    }
  }
  watch(o) {
    this.oneshots.add(o);
    o.onended = () => {
      o.disconnect();
      this.oneshots.delete(o);
    };
  }
  flush() {
    for (const o of this.oneshots) {
      o.stop();
      o.disconnect();
    }
    this.oneshots.clear();
  }
  spatial(p, dst = this.dry) {
    if (!p) return dst;
    const o = this.ctx.createPanner();
    o.panningModel = 'equalpower';
    o.refDistance = 5.6;
    o.rolloffFactor = 0.75;
    o.positionX.value = p.x;
    o.positionY.value = p.y;
    o.positionZ.value = p.z;
    o.connect(dst);
    return o;
  }
  tone(f, end, t, v, dest = this.dry, at = 0, type = 'sine') {
    let c = this.ctx,
      a = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, a);
    o.frequency.exponentialRampToValueAtTime(end, a + t);
    g.gain.setValueAtTime(0.0001, a);
    g.gain.linearRampToValueAtTime(v, a + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, a + t);
    o.connect(g).connect(dest);
    o.start(a);
    this.watch(o);
    o.stop(a + t + 0.01);
    this.counter++;
  }
  noise(f, t, v, dest = this.dry, at = 0) {
    let c = this.ctx,
      a = c.currentTime + at,
      o = c.createBufferSource(),
      g = c.createGain(),
      b = c.createBiquadFilter();
    o.buffer = this.bank;
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = 0.72;
    g.gain.setValueAtTime(v, a);
    g.gain.exponentialRampToValueAtTime(0.0001, a + t);
    o.connect(b).connect(g).connect(dest);
    o.start(a, rand(0, 1));
    this.watch(o);
    o.stop(a + t + 0.01);
  }
  update(dt) {
    if (!this.ctx) return;
    const p = camera.position,
      d = camera.getWorldDirection(V()),
      l = this.ctx.listener;
    for (let k of ['X', 'Y', 'Z']) {
      l['position' + k].value = p[k.toLowerCase()];
      l['forward' + k].value = d[k.toLowerCase()];
    }
    this.wet.gain.value = abs(p.x) > 8 || abs(p.z + 9) < 3 ? 0.34 : 0.116;
    if ((this.timer -= dt) < 0) {
      this.timer = rand(0.55, 2.4);
      const h = this.spatial(V(rand(-7, 7), 2, p.z + rand(-5, 5)), this.amb);
      this.tone(rand(626, 965), 1800, 0.093, 0.054, h);
      this.noise(2200, 0.27, 0.038, h);
      this.noise(160, 1.93, 0.17, h, 0.53);
    }
  }
  shoot() {
    this.tone(rand(180, 205), 42, 0.21, 0.69);
    this.noise(1270, 0.156, 0.86);
    this.noise(5100, 0.069, 0.37);
    this.tone(rand(1200, 1600), 168, 0.148, 0.14, this.dry, 0, 'triangle');
    this.noise(2890, 0.091, 0.14, this.dry, 0.077);
  }
  impact(m, p) {
    let out = this.spatial(p);
    this.noise(m === 'metal' ? 3300 : m === 'water' ? 1500 : 466, 0.27, 0.49, out);
    if (m === 'metal' || m === 'glass')
      for (let i = 0; i < 3; i++) this.tone(rand(941, 4510), rand(1600, 2476), 0.162, 0.102, out, i * 0.049);
  }
  explosion(p, power) {
    let out = this.spatial(p);
    this.tone(146, 26, 1.18, 1.48 * power, out);
    this.tone(62, 32, 2.12, 1.05, out, 0.086);
    this.noise(176, 2.68, 3.87, out);
    this.noise(841, 0.66, 1.57, out);
    this.noise(2460, 0.246, 1.22, out);
    for (let j = 0; j < 14; j++)
      this.noise(rand(637, 4690), rand(0.064, 0.34), rand(0.07, 0.41), out, rand(0.19, 1.45));
    this.tone(3368, 3106, 1.39, 0.043 * power, out, 0.27);
  }
  footstep(m) {
    this.noise(m === 'metal' ? 1360 : 296, 0.17, 0.36);
    this.tone(rand(93, 116), 41, 0.122, 0.16);
    if (m === 'water') this.noise(2045, 0.216, 0.158, this.dry, 0.048);
  }
  reload() {
    this.noise(970, 0.25, 0.39);
    this.tone(153, 963, 0.77, 0.144);
    this.noise(2960, 0.19, 0.26, this.dry, 0.68);
    this.tone(725, 1333, 0.21, 0.123, this.dry, 0.69);
  }
  hurt() {
    this.noise(311, 0.29, 0.7);
    this.tone(156, 55, 0.25, 0.22);
  }
}
const audio = new AudioSystem();

// Game loop and collision. A shared navigation field keeps the sentries on walkable ground.
const bounds = [-12.5, 12.5, -22.5, 28.5],
  walker = V(),
  targets = new THREE.Raycaster(),
  turn = new THREE.Vector2();
let firing = false,
  locked = false,
  buttonDrag = false,
  bob = 0,
  elapsed = 0,
  pending = 0,
  demo = null,
  frozen = false,
  previewT = 0;
const down = (k) => !!keys[k];
function blocked(x, y, z, r = 0.39, h = 1.72) {
  if (x < bounds[0] + r || x > bounds[1] - r || z < bounds[2] + r || z > bounds[3] - r) return true;
  for (let { min: a, max: b, mesh: o } of colliders) {
    if (o.userData.device?.triggered) continue;
    if (x + r > a.x && x - r < b.x && z + r > a.z && z - r < b.z && y < b.y - 0.002 && y + h > a.y + 0.01)
      return true;
  }
  return false;
}
function floorAt(x, z) {
  let y = 0;
  for (let g of platforms) {
    const a = abs(x - g.position.x),
      b = (g.position.z - z) * cos(g.rotation.y);
    if (a < 1.18 && b > -0.15 && b < 9.62) y = clamp((b + 0.16) * 0.55556, 0.04, 3.2);
  }
  return y;
}
function move(p, dx, dz, r, h) {
  if (!blocked(p.x + dx, p.y, p.z, r, h)) p.x += dx;
  if (!blocked(p.x, p.y, p.z + dz, r, h)) p.z += dz;
}
const grid = new Int16Array(27 * 53),
  queue = new Int16Array(grid.length);
const cell = (x, z) => Math.round(x + 13) + Math.round(z + 23) * 27;
function navigate() {
  grid.fill(-1);
  let start = cell(player.position.x, player.position.z);
  queue[0] = start;
  grid[start] = 0;
  let n = 1;
  for (let i = 0; i < n; i++) {
    let id = queue[i];
    for (let j of [id + 27, id - 27, id - 1, id + 1])
      if (grid[j] === -1 && !blocked((j % 27) - 13, 0, Math.floor(j / 27) - 23, 0.56, 2)) {
        queue[n++] = j;
        grid[j] = grid[id] + 1;
      }
  }
}
function visible(a, b) {
  let d = b.clone().sub(a),
    len = d.length();
  d.normalize();
  targets.set(a, d);
  targets.far = len - 0.06;
  targets.near = 0.035;
  return !targets
    .intersectObjects(worldTargets, false)
    .some((h) => h.object.visible && !h.object.userData.device?.triggered);
}
function updatePlayer(dt) {
  const p = player,
    dir = walker
      .set(Number(down('KeyD')) - Number(down('KeyA')), 0, Number(down('KeyS')) - Number(down('KeyW')))
      .normalize()
      .applyAxisAngle(up, p.yaw);
  p.crouch = down('ControlLeft') || down('ControlRight') || down('KeyC');
  p.sprint = (down('ShiftLeft') || down('ShiftRight')) && !!dir.lengthSq() && !p.crouch && !p.focus;
  const speed = p.crouch ? 2.34 : p.focus ? 3 : p.sprint ? 8.1 : 5.2;
  p.velocity.lerp(dir.multiplyScalar(speed), fade(p.onGround ? 13 : 4, dt));
  let prev = p.position.clone();
  move(p.position, p.velocity.x * dt, p.velocity.z * dt, 0.37, p.crouch ? 1.13 : 1.7);
  let floor = floorAt(p.position.x, p.position.z);
  if (p.onGround && floor - p.position.y > 0.51) p.position.copy(prev);
  floor = floorAt(p.position.x, p.position.z);
  if (down('Space') && p.onGround) {
    p.velocityY = 6.3;
    p.onGround = false;
    keys.Space = false;
  }
  p.velocityY -= 18.5 * dt;
  p.position.y += p.velocityY * dt;
  if (p.position.y <= floor) {
    if (!p.onGround && p.velocityY < -2) {
      p.land = min(0.14, -p.velocityY * 0.012);
      audio.footstep(floor ? 'metal' : isPuddle(p.position.x, p.position.z) ? 'water' : 'concrete');
    }
    p.position.y = floor;
    p.velocityY = 0;
    p.onGround = true;
  } else if (p.position.y > floor + 0.17) p.onGround = false;
  p.speed = Math.hypot(p.position.x - prev.x, p.position.z - prev.z) / max(0.00001, dt);
  p.headBob += p.speed * dt * 1.84;
  p.stepTimer -= dt;
  if (p.onGround && p.speed > 1.2 && p.stepTimer <= 0) {
    audio.footstep(floor ? 'metal' : isPuddle(p.position.x, p.position.z) ? 'water' : 'concrete');
    p.stepTimer = p.sprint ? 0.315 : p.crouch ? 0.56 : 0.429;
  }
  p.shootCooldown = max(0, p.shootCooldown - dt);
  if (p.charge > 0) {
    p.charge = max(0, p.charge - dt);
    if (!p.charge) {
      p.energy = 60;
      display(60);
    }
  }
  p.sinceHit += dt;
  if (p.sinceHit > 4) p.shield = min(100, p.shield + dt * 8.5);
  if (firing || pending > 0) shoot();
  pending = max(0, pending - dt);
}
function updateCamera(dt) {
  const p = player,
    s = p.shake * settings.shake;
  p.shake *= exp(-dt * 11);
  p.land *= exp(-dt * 10);
  p.eye = lerp(p.eye, p.crouch ? 1.04 : 1.65, fade(13, dt));
  bob = lerp(bob, p.onGround ? p.speed * 0.004 : 0, fade(9, dt));
  const factor = fade(15, dt),
    zoom = p.focus ? 1 : 0,
    breath = sin(elapsed * 1.67);
  p.recoil *= exp(-dt * 14);
  p.zoom = lerp(p.zoom, zoom, factor);
  camera.position.copy(p.position);
  camera.position.y += p.eye + sin(p.headBob * 2) * bob + breath * 0.004 - p.land;
  camera.rotation.set(
    p.pitch + s * rand(-0.37, 0.37) + p.recoil * 0.011,
    p.yaw + s * rand(-0.45, 0.45),
    s * rand(-0.21, 0.21) + cos(p.headBob) * bob * 0.198,
  );
  camera.fov = lerp(camera.fov, p.focus ? 43 : p.sprint ? 77 : 69, factor);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  turn.lerp(mouseDelta, fade(16, dt));
  const swayX = clamp(turn.x * 0.0008, -0.036, 0.036),
    swayY = clamp(turn.y * 0.0008, -0.035, 0.035),
    R = p.charge ? sin((P * p.charge) / 0.86) : 0;
  let x = min(0.253, camera.aspect * 0.175);
  weapon.position.set(
    x * (1 - 0.58 * p.zoom) + swayX + cos(p.headBob) * bob * 0.6,
    -0.241 +
      0.039 * p.zoom +
      breath * 0.003 -
      swayY -
      0.083 * R +
      sin(2 * p.headBob) * bob * 0.55 -
      (p.sprint ? 0.045 : 0),
    -0.654 + 0.053 * p.recoil + 0.041 * R,
  );
  weapon.rotation.set(
    -0.059 + p.recoil * 0.113 + swayY + R * 0.35,
    0.167 + swayX + 0.37 * R - 0.085 * p.zoom,
    -0.068 + p.roll * p.recoil - swayX * 0.6 + R * 0.68,
  );
  weapon.updateWorldMatrix(true, true);
  heatPass.uniforms.shift.value.set(
    settings.blur ? clamp(mouseDelta.x * 0.000049, -0.005, 0.005) : 0,
    settings.blur ? clamp(-mouseDelta.y * 0.00005, -0.005, 0.005) : 0,
  );
  mouseDelta.set(0, 0);
}
function recharge() {
  if (player.charge > 0 || player.energy === 60) return;
  player.charge = 0.86;
  audio.reload();
}
// Sample the same coverage field as the planar water surface, including WebGL's Y flip.
let waterMap;
function isPuddle(x, z) {
  if (!rain.image) return false;
  if (!waterMap) {
    const c = document.createElement('canvas');
    c.width = rain.image.width;
    c.height = rain.image.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(rain.image, 0, 0);
    waterMap = ctx.getImageData(0, 0, c.width, c.height);
  }
  const { width, height, data } = waterMap;
  const i =
    (Math.floor(((((x * 0.084) % 1) + 1) % 1) * width) +
      (height - 1 - Math.floor(((((z * 0.16) % 1) + 1) % 1) * height)) * width) *
    4;
  return data[i] + 0.14 * data[i + 2] > 132;
}
function shoot() {
  const p = player;
  if (state !== 'playing' || p.shootCooldown > 0 || p.charge > 0) return;
  if (!p.energy) {
    recharge();
    return;
  }
  pending = 0;
  p.energy--;
  display(p.energy);
  p.shootCooldown = 0.134;
  p.shake = max(p.shake, 0.021);
  p.recoil = rand(0.85, 1.16);
  p.roll = rand(-0.064, 0.064);
  audio.shoot();
  const start = camera.position.clone(),
    dir = camera.getWorldDirection(V()),
    m = muzzle.getWorldPosition(V()),
    out = m.clone().applyQuaternion(camera.quaternion).add(start);
  pulse(out);
  targets.set(start, dir);
  targets.near = 0.04;
  targets.far = 91;
  const all = worldTargets.concat(enemies.filter((e) => !e.dead).map((e) => e.proxy));
  const hit = targets
    .intersectObjects(all, false)
    .find((h) => h.object.visible && !h.object.userData.device?.triggered);
  let end = hit ? hit.point : start.clone().addScaledVector(dir, 76);
  beam(out, end, false, 0.013);
  if (!hit) return;
  const o = hit.object,
    data = o.userData,
    n = hit.face.normal.clone().transformDirection(o.matrixWorld);
  if (n.dot(dir) > 0) n.negate();
  if (data.enemy) damageEnemy(data.enemy, p.focus ? 54 : 37, end);
  else if (data.device) trigger(data.device);
  else impactEffect(end, n, o === ground && isPuddle(end.x, end.z) ? 'water' : data.type || 'metal', o);
}
function trigger(d) {
  if (d.triggered) return;
  d.triggered = true;
  d.group.visible = false;
  d.light.intensity = 0;
  createExplosion(d.position, 1.24);
  score += 250;
  hitConfirm();
  toast('核心过载   +250');
  for (let e of enemies)
    if (!e.dead && e.group.position.distanceTo(d.position) < 6.5)
      damageEnemy(e, 160, e.group.position.clone().addScaledVector(up, 1));
  if (player.position.distanceTo(d.position) < 3.6) takeDamage(22, d.position);
}
function damageEnemy(e, amt, p) {
  if (e.dead) return;
  e.health -= amt;
  e.alert = 0.11;
  e.state = 'alert';
  hitConfirm();
  impactEffect(p, up, 'metal', e.proxy);
  let t = p.clone();
  for (let k = 0; k < 5; k++) {
    const end = p.clone().add(V(rand(-0.5, 0.5), rand(-0.5, 0.5), rand(-0.4, 0.4)));
    beam(t, end, false, 0.018);
    t = end;
  }
  if (e.health > 0) return;
  e.dead = true;
  e.group.visible = e.shadow.visible = false;
  let v = e.group.position.clone().addScaledVector(up, e.drone ? 0 : 1.23);
  fracture(e, v);
  createExplosion(v, e.drone ? 0.49 : 0.76);
  let pts = e.drone ? 120 : 220;
  score += pts;
  toast(`${e.drone ? '巡航机' : '重装机甲'} 已解体　+${pts}`);
}
function takeDamage(amount, pos) {
  if (state !== 'playing') return;
  let p = player,
    shield = min(amount, p.shield);
  p.shield -= shield;
  p.health = max(0, p.health - amount + shield);
  p.sinceHit = 0;
  p.shake = max(p.shake, 0.055);
  p.bearing = Math.atan2(pos.x - p.position.x, p.position.z - pos.z) + p.yaw;
  audio.hurt();
  if (p.health <= 0) finish(false);
}
let navTimer = 0;
function updateEnemies(dt) {
  navTimer -= dt;
  if (navTimer < 0) {
    navigate();
    navTimer = 0.41;
  }
  for (let e of enemies) {
    if (e.dead || state !== 'playing') continue;
    let p = e.group.position,
      f = player.position,
      toward = f.clone().sub(p);
    toward.y = 0;
    let distance = toward.length(),
      origin = p.clone().addScaledVector(up, e.drone ? 0 : 1.64);
    e.vision -= dt;
    if (e.vision <= 0) {
      e.sees = visible(origin, camera.position);
      e.vision = 0.154;
    }
    if (e.state === 'patrol' && (e.sees || elapsed - e.born > 4.6)) {
      e.state = 'alert';
      e.alert = 0.79;
    }
    if (e.state === 'alert' && (e.alert -= dt) <= 0) e.state = 'chase';
    let d = toward.clone().normalize(),
      v = V();
    if (e.state === 'patrol') v.set(cos(e.phase * 0.29), 0, sin(e.phase * 0.29));
    if (e.state === 'chase') {
      if (!e.sees) {
        let index = cell(p.x, p.z),
          best = 1e4;
        for (let k of [-27, 1, 27, -1]) {
          let j = index + k;
          if (grid[j] >= 0 && grid[j] < best) {
            best = grid[j];
            v.set((j % 27) - 13 - p.x, 0, Math.floor(j / 27) - 23 - p.z).normalize();
          }
        }
      } else if (distance > (e.drone ? 6 : 3.1)) v.copy(d);
      else v.set(d.z, 0, -d.x).multiplyScalar(0.61 * sin(e.phase * 0.33));
      for (let a of enemies)
        if (a !== e && !a.dead) {
          let r = p.clone().sub(a.group.position);
          r.y = 0;
          if (r.length() < 2.05) v.addScaledVector(r.normalize(), 1.29);
        }
      v.clampLength(0, 1).multiplyScalar((e.drone ? 3.49 : 1.95) + wave * 0.27);
    }
    e.velocity.lerp(v, fade(6, dt));
    move(p, e.velocity.x * dt, e.velocity.z * dt, 0.51, e.drone ? 0.96 : 2.22);
    p.y = e.drone ? 3.29 + 0.38 * cos(elapsed * 1.27 + e.phase * 0.12) : floorAt(p.x, p.z);
    let target = Math.atan2(d.x, d.z) - e.group.rotation.y;
    e.group.rotation.y += Math.atan2(sin(target), cos(target)) * fade(7, dt);
    pose(e, dt, e.velocity.lengthSq() > 0.12);
    e.attack -= dt;
    if (e.attack < 0.34 && e.sees && e.state === 'chase') e.face.rotation.z = sin(elapsed * 36) * 0.11;
    else e.face.rotation.z = 0;
    if (e.attack < 0 && e.state === 'chase' && e.sees && distance < 24) {
      e.attack = rand(2.72, 3.86) - wave * 0.14;
      const end = camera.position.clone().addScaledVector(up, -0.23);
      if (player.speed > 3.4 && Math.random() < 0.71) end.x += rand(0.6, 1.28);
      else takeDamage((e.drone ? 7 : 10) + wave, e.group.position);
      beam(origin, end, true, 0.021);
      audio.tone(390, 54, 0.21, 0.33, audio.spatial(origin), 0, 'triangle');
    }
  }
}
function spawnWave() {
  const slots = [
    [-3.58, 5],
    [3.75, 8],
    [3.78, -3],
    [-3.84, 16],
    [-1, -8],
    [5.8, 19],
    [1.71, 13],
    [-4.25, -2],
  ];
  enemies.length = 0;
  for (let [i, e] of roster.entries()) {
    e.group.visible = e.shadow.visible = i < 2 + 2 * wave;
    if (!e.group.visible) continue;
    let [x, z] = slots[i];
    for (
      let j = 0;
      j < 30 &&
      (blocked(x, e.drone ? 3.34 : 0, z, 0.58, e.drone ? 1 : 2.21) ||
        // Keep the opening sight line to the first core clear and separate spawn points.
        (wave === 1 && z > 5 && Math.abs(x) < 1.9) ||
        enemies.some(({ group }) => Math.hypot(group.position.x - x, group.position.z - z) < 2.2) ||
        Math.hypot(x - player.position.x, z - player.position.z) < 4.2);
      j++
    ) {
      x = rand(-7.4, 7.4);
      z = rand(-10, 19);
    }
    e.group.position.set(x, e.drone ? 3.34 : 0, z);
    e.group.scale.setScalar(1);
    e.group.rotation.y = 0;
    Object.assign(e, {
      health: e.drone ? 67 : wave === 3 ? 168 : 135,
      state: 'patrol',
      vision: 0,
      attack: rand(2.4, 5.1),
      dead: false,
      velocity: V(),
      born: elapsed,
    });
    pose(e, 0);
    enemies.push(e);
  }
  navTimer = 0;
  toast(`第 ${wave} 波　/　清除机械单位`);
}
function updateWave(dt) {
  if (enemies.some((e) => !e.dead)) return;
  if ((waveDelay += dt) > 3.5) {
    if (wave === 3) {
      finish(true);
      return;
    }
    wave++;
    waveDelay = 0;
    player.shield = min(100, player.shield + 45);
    player.health = min(100, player.health + 23);
    spawnWave();
  }
}
function updateHUD() {
  const p = player;
  for (let key of ['health', 'shield', 'energy']) {
    if (key !== 'energy') $(key + '-fill').style.width = p[key] + '%';
    $(key + '-value').textContent = String(Math.ceil(p[key])).padStart(3, '0');
  }
  $('score-label').textContent = String(score).padStart(6, '0');
  $('wave-label').textContent = `WAVE 0${wave} / 03`;
  $('weapon-state').textContent = p.charge ? '充能中' : !p.energy ? 'R 充能' : p.focus ? '聚焦' : '就绪';
  $('crosshair').style.transform =
    `translate(-50%,-50%) scale(${0.85 + 0.41 * p.recoil + 0.034 * p.speed - 0.26 * p.zoom})`;
  $('damage-vignette').style.opacity = max(0, 1 - p.sinceHit * 2.9);
  $('bearing').style.cssText = `opacity:${max(0, 1 - p.sinceHit * 1.51)};transform:rotate(${p.bearing}rad)`;
  let left = enemies.filter((e) => !e.dead).length;
  $('objective').lastElementChild.textContent = left
    ? `清除机械单位　${enemies.length - left} / ${enemies.length}`
    : wave === 3
      ? '区域已肃清'
      : `下一波　${Math.ceil(3.5 - waveDelay)} 秒`;
}
const canvas = renderer.domElement,
  show = (id, visible) => $(id).classList.toggle('hidden', !visible);
function mode(next) {
  state = next;
  keys = {};
  pending = 0;
  fpsFrames = fpsTimer = 0;
  firing = player.focus = buttonDrag = false;
  turn.set(0, 0);
  mouseDelta.set(0, 0);
  heatPass.uniforms.shift.value.set(0, 0);
  for (let [id, ok] of Object.entries({
    'start-screen': next === 'menu',
    hud: next === 'playing',
    'pause-screen': next === 'paused' || next === 'options',
    'gameover-screen': next === 'end',
    viewer: next === 'preview',
    retry: next === 'paused',
    back: next === 'paused',
  }))
    show(id, ok);
  $('pause-screen').querySelector('h2').textContent = next === 'paused' ? '作战暂停' : '操作与设置';
  $('resume-button').firstElementChild.textContent = next === 'paused' ? '恢复行动' : '返回主菜单';
  if (next !== 'playing' && document.pointerLockElement) document.exitPointerLock();
  if (next !== 'playing') $('toast').classList.remove('show');
  if (next === 'paused' || next === 'menu' || next === 'options') audio.ctx?.suspend();
  else if (audio.ctx) audio.ctx.resume();
  clock.getDelta();
}
function askLock() {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) return;
  if (document.pointerLockElement === canvas || lockUnavailable) return;
  if (!canvas.requestPointerLock) return fallback();
  try {
    canvas.requestPointerLock()?.catch(fallback);
  } catch {
    fallback();
  }
}
let lockUnavailable = false;
function fallback() {
  if (lockUnavailable) return;
  lockUnavailable = true;
  if (state === 'playing' && !locked) toast('按住鼠标拖动视角，或使用方向键');
}
function resetCore() {
  for (let d of volatileDevices) {
    d.triggered = false;
    d.group.visible = true;
    d.light.intensity = 5.6;
  }
}
function resetGame() {
  lockUnavailable = false;
  weapon.visible = true;
  audio.ensure();
  clearFX();
  resetCore();
  mode('playing');
  score = 0;
  wave = 1;
  waveDelay = elapsed = 0;
  player.position.set(0, 0, 20);
  player.velocity.set(0, 0, 0);
  Object.assign(player, {
    speed: 0,
    velocityY: 0,
    onGround: true,
    health: 100,
    shield: 100,
    energy: 60,
    yaw: 0,
    pitch: -0.009,
    recoil: 0,
    roll: 0,
    shake: 0,
    sinceHit: 7,
    bearing: 0,
    land: 0,
    eye: 1.65,
    charge: 0,
    shootCooldown: 0,
    stepTimer: 0,
    headBob: 0,
    zoom: 0,
    sprint: false,
    crouch: false,
  });
  display(60);
  bob = 0;
  camera.fov = 69;
  updateCamera(0);
  spawnWave();
  scene.updateMatrixWorld(true);
  updateHUD();
  askLock();
}
function goHome() {
  mode('menu');
  resetCore();
  clearFX();
  titleCast();
  camera.fov = 59;
  camera.updateProjectionMatrix();
  weapon.visible = false;
  enemies.length = 0;
  audio.ctx?.suspend();
}
function finish(win) {
  mode('end');
  $('gameover-screen').querySelector('h2').textContent = win ? '战区肃清' : '战区失守';
  $('gameover-screen').querySelector('.brand-kicker').textContent = win ? 'MISSION COMPLETE' : 'SIGNAL LOST';
  $('gameover-copy').textContent =
    `波次 0${wave} / 03　　得分 ${String(score).padStart(6, '0')}　　过载核心 ${volatileDevices.filter((o) => o.triggered).length} / 3`;
}
function resume() {
  if (state === 'options') return goHome();
  mode('playing');
  lockUnavailable = false;
  askLock();
}
function preview() {
  audio.ensure();
  mode('preview');
  roster.forEach((e) => (e.shadow.visible = e.group.visible = false));
  clearFX();
  resetCore();
  const d = volatileDevices[0];
  d.triggered = true;
  d.group.visible = false;
  d.light.intensity = 0;
  camera.position.set(-0.8, 1.57, camera.aspect < 1 ? 25.9 : 19.35);
  camera.lookAt(0, 2.36, 8);
  camera.fov = camera.aspect < 1 ? 80 : 60;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  audio.update(0);
  demo = createExplosion(d.position, 1.23);
  previewT = 0;
  frozen = false;
  $('freeze').textContent = '定格';
}
function seek() {
  audio.flush();
  previewT = +$('timeline').value;
  frozen = true;
  $('freeze').textContent = '播放';
  demo.age = previewT;
  demo.group.visible = true;
  if (!explosions.includes(demo)) explosions.push(demo);
  updateEffects(0);
}
$('freeze').onclick = () => {
  if (previewT >= 12) {
    preview();
    return;
  }
  frozen = !frozen;
  $('freeze').textContent = frozen ? '播放' : '定格';
  if (frozen) audio.ctx.suspend();
  else {
    audio.ctx.resume();
    if (previewT < 0.055) audio.explosion(demo.position, demo.power);
  }
};
$('timeline').oninput = () => {
  audio.ctx.suspend();
  seek();
};
$('preview').onclick = $('replay').onclick = preview;
$('leave').onclick = $('exit').onclick = $('back').onclick = goHome;
$('options').onclick = () => mode('options');
$('resume-button').onclick = resume;
$('retry').onclick =
  $('restart-button').onclick =
  $('start-button').onclick =
    () => {
      weapon.visible = true;
      resetGame();
    };
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast('此窗口不支持全屏');
  }
};
$('mute').onclick = () => {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.64;
  $('mute').classList.toggle('muted', audio.muted);
  $('mute').setAttribute('aria-pressed', audio.muted);
};
$('quality-select').onchange = (e) => {
  settings.quality = e.target.value;
  applyQuality();
};
$('sfx-volume').oninput = (e) => {
  if (audio.sfx) audio.sfx.gain.value = +e.target.value;
};
$('amb').oninput = (e) => {
  if (audio.amb) audio.amb.gain.value = +e.target.value;
};
$('shake-toggle').oninput = (e) => (settings.shake = +e.target.value);
$('blur').onchange = (e) => (settings.blur = e.target.checked);
$('fps-toggle').onchange = (e) => {
  settings.fps = e.target.checked;
  show('fps-monitor', settings.fps);
};
function escape() {
  if (state === 'playing') mode('paused');
  else if (state === 'options' || state === 'preview') goHome();
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    escape();
    return;
  }
  if (state !== 'playing') return;
  if (
    [
      'Space',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ControlLeft',
      'ControlRight',
      'KeyC',
      'KeyR',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ].includes(e.code)
  )
    e.preventDefault();
  if (!e.repeat) keys[e.code] = true;
  if (e.code === 'KeyR') recharge();
});
addEventListener('keyup', (e) => (keys[e.code] = false));
addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (state !== 'playing') return;
  buttonDrag = true;
  if (!locked && !lockUnavailable) askLock();
  if (e.button === 0) {
    firing = true;
    pending = 0.09;
    shoot();
    updateHUD();
  }
  if (e.button === 2) player.focus = true;
});
addEventListener('mouseup', (e) => {
  buttonDrag = Boolean(e.buttons);
  if (e.button === 0) firing = false;
  if (e.button === 2) player.focus = false;
});
addEventListener('mousemove', (e) => {
  if (state !== 'playing' || (!locked && !buttonDrag)) return;
  let k = player.focus ? 0.0011 : 0.00204;
  mouseDelta.x += e.movementX;
  mouseDelta.y += e.movementY;
  player.yaw -= e.movementX * k;
  player.pitch = clamp(player.pitch - e.movementY * k, -1.43, 1.43);
});
document.addEventListener('pointerlockchange', () => {
  let prev = locked;
  locked = document.pointerLockElement === canvas;
  if (locked && state !== 'playing') {
    document.exitPointerLock();
    return;
  }
  if (prev && !locked && state === 'playing') mode('paused');
});
document.addEventListener('pointerlockerror', fallback);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'playing') mode('paused');
});
addEventListener('blur', () => {
  keys = {};
  if (state === 'playing') mode('paused');
});
addEventListener('resize', applyQuality);
function environment(dt) {
  let t = (time.value += dt);
  trail.material.uniforms.age.value = t;
  dust.position.x = 2.2 * sin(t * 0.29);
  dust.position.y = 0.46 * sin(t * 0.72);
  for (let [i, l] of lamps.entries()) {
    let f = 0.79 + 0.2 * sin(t * 2.11 + i) + 0.09 * sin(t * 23.1);
    if (i === 1 && sin(t * 3.8) > 0.89) f *= 0.34;
    l.material.opacity = f;
    if (l.userData.light) l.userData.light.intensity = 42 * f;
  }
  for (let o of banners) {
    let a = o.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i),
        y = a.getY(i);
      a.setZ(i, (1.5 - y) * (0.13 * sin(t * 2.4 + x * 3.6 + y) + 0.045 * sin(t * 4.13 + y * 8)));
    }
    a.needsUpdate = true;
  }
  for (let d of volatileDevices) {
    d.orb.rotation.y += dt * 0.51;
    d.orb.position.y = 1.45 + 0.055 * sin(t * 2);
    if (!d.triggered) d.light.intensity = 8 + 3 * sin(t * 3);
  }
}
let lastRender = 0;
function animate(now) {
  requestAnimationFrame(animate);
  if (document.hidden) return;
  if (state !== 'playing' && state !== 'preview' && now - lastRender < 32) return;
  lastRender = now;
  const raw = clock.getDelta(),
    dt = min(raw, 0.09);
  let play = state === 'playing',
    menu = state === 'menu' || state === 'options';
  if (menu) {
    const tall = camera.aspect < 1;
    camera.position.set(tall ? 0.36 : -0.5, 1.59, 20 + 0.13 * sin(time.value * 0.44));
    camera.rotation.set(tall ? 0.185 : 0.123, tall ? -0.13 : 0.163 + sin(time.value * 0.17) * 0.019, 0);
    for (let e of roster) if (e.group.visible) pose(e, dt);
  }
  if (play) {
    elapsed += dt;
    player.yaw += (+down('ArrowLeft') - down('ArrowRight')) * dt * 1.55;
    player.pitch = clamp(player.pitch + (+down('ArrowUp') - down('ArrowDown')) * dt * 1.19, -1.43, 1.43);
    updatePlayer(dt);
    updateCamera(dt);
    updateEnemies(dt);
    if (state === 'playing') updateWave(dt);
    updateHUD();
  }
  const view = state === 'preview',
    step = view ? (frozen ? 0 : min(0.12, raw)) : play ? dt : 0;
  if (view) {
    previewT = min(12, previewT + (demo.first ? min(step, 0.022) : step));
    $('timeline').value = previewT;
    $('stage').textContent = previewT.toFixed(2) + ' s';
    if (previewT >= 12) {
      frozen = true;
      $('freeze').textContent = '播放';
    }
  }
  if (menu || step > 0) environment(menu ? dt : step);
  if (play || view) {
    updateEffects(step);
    if (step) audio.update(step);
  }
  filmPass.uniforms.uTime.value = time.value;
  renderFrame();
  fpsFrames++;
  fpsTimer += raw;
  if (fpsTimer > 0.48) {
    fps = Math.round(fpsFrames / fpsTimer);
    fpsTimer = fpsFrames = 0;
    $('fps-monitor').textContent = `${fps} FPS`;
  }
}
function shutdown() {
  const resources = new Set([envTarget, buffer, mirror.getRenderTarget(), composer]);
  for (const pass of composer.passes) if (pass.dispose) resources.add(pass);
  for (const t of [volume, rain, clouds]) resources.add(t);
  for (const root of [scene, fxScene, hands])
    root.traverse((o) => {
      if (o.isInstancedMesh) resources.add(o);
      if (o.geometry) resources.add(o.geometry);
      if (o.shadow) resources.add(o.shadow);
      if (o.material)
        for (const m of [o.material].flat()) {
          resources.add(m);
          for (const value of Object.values(m))
            if (value?.isTexture && !value.isRenderTargetTexture) resources.add(value);
        }
    });
  for (const obj of resources) obj.dispose?.();
  renderer.dispose();
  audio.ctx?.close();
}
addEventListener('pagehide', (e) => {
  if (!e.persisted) shutdown();
});
applyQuality();
show('fps-monitor', false);
goHome();
requestAnimationFrame(animate);

// Optional browser integration tests, run only by Vite dev from ?qa=1.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) {
  const out = document.createElement('pre'),
    run = document.createElement('button');
  out.style =
    'position:fixed;top:16%;left:4%;z-index:80;color:#ffe6c5;background:#0a1119dd;padding:16px;pointer-events:none;line-height:1.6;font:14px Consolas;max-height:76vh;overflow:auto';
  run.style = 'position:fixed;right:5%;top:12%;z-index:99;background:#fcad40;padding:16px;color:black';
  run.textContent = '运行关卡回归测试';
  document.body.append(out, run);
  out.textContent = 'WebGL2 · ' + buffer.width + ' × ' + buffer.height + '\n';
  const test = (name, pass, data = '') => {
    out.textContent += `${pass ? 'PASS' : 'FAIL'}   ${name} ${data}\n`;
  };
  const wait = (ms) =>
    new Promise((done) => {
      if (state !== 'playing') {
        setTimeout(done, ms);
        return;
      }
      const goal = elapsed + ms * 0.001;
      const tick = () => {
        if (state !== 'playing' || elapsed >= goal) done();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  run.onclick = async () => {
    run.hidden = true;
    resetGame();
    await wait(340);
    let audioData = new Float32Array(audio.analyser.fftSize);
    const signal = () => {
      audio.analyser.getFloatTimeDomainData(audioData);
      return audioData.reduce((v, a) => max(v, Math.abs(a)), 0);
    };
    test('WebGL2', renderer.getContext() instanceof WebGL2RenderingContext);
    keys.KeyW = true;
    await wait(470);
    keys.KeyW = false;
    test('W 前进', player.position.z < 19.75, player.position.z.toFixed(2));
    keys.Space = true;
    await wait(230);
    test('起跳', player.position.y > 0);
    await wait(660);
    test('落地', player.onGround);
    keys.ControlLeft = true;
    await wait(230);
    test('下蹲', player.eye < 1.25);
    keys.ControlLeft = false;
    keys.KeyW = true;
    await wait(2500);
    keys.KeyW = false;
    test('核心碰撞', player.position.z > 9.23 && player.position.z < 9.94, player.position.z.toFixed(2));
    // Start a fresh encounter so a moving sentry cannot obstruct the core after the collision walk.
    resetGame();
    player.focus = true;
    await wait(390);
    test('聚焦', camera.fov < 47, camera.fov.toFixed(2));
    player.focus = false;
    let idx = audio.counter;
    shoot();
    await wait(110);
    test('命中核心', volatileDevices[0].triggered && score >= 250 && player.energy === 59, score);
    const peak = signal();
    test(
      'Web Audio 输出',
      audio.ctx.state === 'running' && peak > 0.002 && audio.counter > idx,
      peak.toFixed(4),
    );
    recharge();
    await wait(1150);
    test('补充能量', player.energy === 60);
    mode('paused');
    let et = elapsed;
    await wait(260);
    test('暂停', elapsed === et && state === 'paused' && audio.ctx.state === 'suspended');
    resume();
    takeDamage(500, V(2, 0, 9));
    test('失败结算', state === 'end');
    resetGame();
    test(
      '重开重置',
      player.health === 100 &&
        player.energy === 60 &&
        score === 0 &&
        wave === 1 &&
        !explosions.length &&
        !volatileDevices[0].triggered,
    );
    for (let [i, k] of ['concrete', 'soil', 'water', 'glass', 'metal'].entries()) {
      impactEffect(V(i - 2, 0.1, 16), up, k, k === 'glass' ? glassPanels[0] : null);
      await wait(90);
    }
    test(
      '五类命中特效',
      impactPool.filter((f) => f.g.visible).length >= 4 && glassPanels[0].userData.crack.visible,
    );
    const t0 = performance.now();
    let last = t0,
      frames = 0,
      timings = [],
      samples = [],
      prevWave = 0,
      highest = 0,
      mon = 0;
    const check = () => {
      const now = performance.now();
      if (now - last < 200) timings.push(now - last);
      last = now;
      frames++;
      if (wave !== prevWave) {
        out.textContent += `波次 ${wave}   敌人 ${enemies.length}　\n`;
        prevWave = wave;
      }
      if (now - t0 > 1600 && now - t0 < 6300) samples.push(now);
      if (now - t0 > 6300 && !mon) {
        mon = 1;
        out.textContent += `实测 ${buffer.width}×${buffer.height} 帧率 ${Math.round(((samples.length - 1) * 1000) / (samples.at(-1) - samples[0]))} FPS\n`;
      }
      if (state === 'playing' && now - t0 < 54000) {
        const eligible = enemies
          .filter((e) => !e.dead)
          .sort(
            (a, b) =>
              a.group.position.distanceTo(player.position) - b.group.position.distanceTo(player.position),
          );
        let e = eligible.find((k) =>
          visible(camera.position, k.group.position.clone().addScaledVector(up, k.drone ? 0 : 1.4)),
        );
        if (e) {
          let target = e.group.position.clone().addScaledVector(up, e.drone ? 0 : 1.31);
          camera.lookAt(target);
          player.yaw = camera.rotation.y;
          player.pitch = camera.rotation.x;
          camera.updateMatrixWorld();
          if (!player.shootCooldown) shoot();
        } else if (eligible.length) {
          let v = eligible[0].group.position.clone().sub(player.position);
          player.yaw = Math.atan2(-v.x, -v.z);
          keys.KeyW = true;
        }
        if (e || !eligible.length) keys.KeyW = false;
        requestAnimationFrame(check);
        return;
      }
      test(
        '三波胜利',
        state === 'end' && player.health > 0 && wave === 3,
        score + ' ' + state + ' ' + player.health,
      );
      test('GL 错误检查', renderer.getContext().getError() === 0);
      out.textContent += '回归结束　' + Math.round((now - t0) / 100) / 10 + ' s';
    };
    requestAnimationFrame(check);
  };
}
