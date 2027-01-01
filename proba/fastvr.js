// Tunde Lakehouse 3D v4.21 – gyors rajzolás VR-ben (Quest 3)
// 1. Minden átlátszatlan anyag egyetlen közös shaderrel rajzolódik (anyagtábla + textúratömb), cellánként egy hálóba összevonva: kevés rajzolási hívás.
// 2. Láthatósági tábla (vr/cells.json, s/vrdata.py): a mostani helyről takarásban lévő cellák nem rajzolódnak.
// 3. A távoli cellák egyszerűsített, csúcsszínes változata (vr/hlod.bin) rajzolódik; a levélkártyákból távol kevesebb, nagyobb látszik.
// Az eredeti hálók a sugárkövetéshez (teleport, ajtók, ütközés) változatlanul megmaradnak, csak nem rajzolódnak.
import {KIND, TEX, NOISE_KINDS, GLSL, ROT, DECKS} from './detail.js';
import {NOR, DIF} from './bake.js';
// ezek saját anyaggal maradnak (áttetsző, mozgó, vagy a lámpák vezérlik)
const OWN = new Set(['glass', 'frosted', 'smoke', 'water', 'poolwater', 'spawater', 'langlap', 'fencemesh', 'art', 'leafcard', 'lampw', 'ricepaper', 'shade', 'ledw', 'lampo', 'ledstrip', 'fire', 'redled', 'redline']);
export function roomOf(x, y, z){
 if (y < 3.42) return z < 7.22 ? 'nk' : z < 8.27 ? (x < 3.37 ? 'hall' : 'nk') : z < 9.3 && x < 3.65 ? 'hall' : x >= 3.65 ? 'guest' : x < 2.3 ? 'bath0' : 'mech';
 return z < 5.05 ? 'halo' : x < 2.45 && z < 8.2 ? 'hall1' : z < 7.17 ? (x < 4.5 ? 'bath1' : 'robe') : z < 8.22 ? 'hall1' : 'room5';
}
export function outOf(x, y, z){
 if (x > -0.2 && x < 7.2 && y > 3.3 && z < 1.65 && z > -0.6) return 'LG';
 if (x > -0.2 && x < 7.2 && y > 3.3 && z > 10.6 && z < 12.6) return 'RT';
 if (x > -0.2 && x < 7.2 && z > 1.5 && z < 12.4) return 'HS';
 if (x > -4.2 && x < 10 && z > -19.5 && z < 60){
  if (z < -10.5) return 'JT'; if (z < -4.5) return 'FL'; if (z < 1.65) return 'NT';
  if (z < 12.4) return x < 0 ? 'WS' : 'ES';
  if (z < 36) return x < 2.4 ? 'SW' : z < 20.65 ? 'SD' : z < 29.3 ? 'SH' : 'SB';
  return 'PK'; }
 return 'f' + (Math.floor((Math.atan2(z - 14, x - 3.5) + Math.PI) / (2 * Math.PI) * 8) % 8) + (Math.hypot(x - 3.5, z - 14) < 55 ? 'n' : 'f');
}
export const spaceOf = (tags, x, y, z) => { const o = outOf(x, y, z); return tags.includes('terep') ? (o[0] === 'f' ? o : 'T') : tags.includes('butor') ? (o === 'LG' || o === 'RT' ? o : roomOf(x, y, z))
 : tags === 'fak+kornyezet' ? (Math.hypot(x - 3.5, z - 14) < 55 ? 'g' + Math.floor(x / 16) + '_' + Math.floor(z / 16) : o) : /haz|emelet|teto|padlas/.test(tags) ? 'H' : o; };
// a néző helye: ugyanazok a nevek; null = szabad magasság (nincs takarásvizsgálat)
export function zoneOf(x, y, z){
 if (x > 0.05 && x < 6.95 && z > 1.6 && z < 12.1 && y < (z < 10.7 ? 6.6 : 3.3) && y > 0.6) return roomOf(x, y > 3.3 ? Math.max(y, 3.5) : y, z);
 if (x > 5.0 && x < 7.1 && z > 20.85 && z < 27.2 && y < 2.6) return z < 23.37 ? 'SAUNA' : 'SHED';
 if (y > 3.4){ const o = outOf(x, y, z); return o === 'LG' || o === 'RT' ? o : null; }
 const o = outOf(x, y, z); return o === 'HS' ? 'NT' : o;
}
const VARY = 'flat varying vec4 vM0, vM1, vM2, vM3, vM4, vM5; flat varying vec4 vM6;\n';
export async function buildFast({THREE, scene, meshes, bake, camera, renderer, isBaked}){
 const [cj, hb] = await Promise.all([fetch('vr/cells.json').then(r => r.json()), fetch('vr/hlod.bin').then(r => r.arrayBuffer())]);
 const img = f => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'tex/' + f; });
 const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const cx = cv.getContext('2d', {willReadFrequently: true}), means = {};
 async function texArray(files, srgb){
  const D = new Uint8Array(N * N * 4 * files.length), im = await Promise.all(files.map(img));
  im.forEach((i, k) => { if (!i) return; cx.setTransform(1, 0, 0, -1, 0, N); cx.drawImage(i, 0, 0, N, N); const d = cx.getImageData(0, 0, N, N).data; D.set(d, k * N * N * 4);
   const m = [0, 0, 0]; for (let q = 0; q < d.length; q += 52) for (let c = 0; c < 3; c++) m[c] += (d[q + c] / 255) ** 2.2; means[files[k]] = m.map(v => v / Math.ceil(d.length / 52)); });
  const t = new THREE.DataArrayTexture(D, N, N, files.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
 }
 const src = meshes.filter(m => !m.userData.itemPart && m.geometry.index && !Array.isArray(m.material)), uber = src.filter(m => m.material.isMeshStandardMaterial && !OWN.has(m.userData.mat));
 const mats = [...new Set(uber.map(m => m.material))], mname = new Map(uber.map(m => [m.material, m.userData.mat]));
 const cf = [...new Set(mats.map(m => TEX[mname.get(m)] && TEX[mname.get(m)][0]).filter(Boolean).concat(mats.map(m => DIF[mname.get(m)] && DIF[mname.get(m)][0]).filter(Boolean)))], nf = [...new Set(mats.map(m => NOR[mname.get(m)] && NOR[mname.get(m)][0]).filter(Boolean))];
 const [cT, nT] = await Promise.all([texArray(cf, true), texArray(nf, false)]);
 // anyagtábla: 7 képpont anyagonként
 const W = 7, TB = new Float32Array(mats.length * W * 4), mi = new Map();
 mats.forEach((m, i) => { mi.set(m, i); const n = mname.get(m), k = KIND[n] || [0, 1], t = TEX[n], nr = NOR[n], d = DIF[n], o = i * W * 4, kind = k[0] === 9 ? 10 : k[0], noProc = t && NOISE_KINDS.has(kind);
  TB.set([m.color.r, m.color.g, m.color.b, m.roughness, m.metalness, noProc || !kind ? 0 : 1, kind, k[1], t ? cf.indexOf(t[0]) : -1, t ? t[1] : 1, t ? t[2] : 0, (n === 'tile60' ? 1 : 0) + (m.flatShading ? 2 : 0) + (DECKS.has(n) ? 4 : 0) + (n === 'grass' || n === 'field' ? 8 : 0), ...(t ? means[t[0]] || [1, 1, 1] : [1, 1, 1]), nr ? nf.indexOf(nr[0]) : -1,
   nr ? nr[1] : 1, nr ? nr[2] : 0, d ? cf.indexOf(d[0]) : -1, d ? d[1] : 1, ...(d ? means[d[0]] || [1, 1, 1] : [1, 1, 1]), d ? d[2] : 0, m.emissive.r * m.emissiveIntensity, m.emissive.g * m.emissiveIntensity, m.emissive.b * m.emissiveIntensity, ROT[n] || 0], o); });
 const tb = new THREE.DataTexture(TB, W, mats.length, THREE.RGBAFormat, THREE.FloatType); tb.needsUpdate = true;
 // ---- közös anyag
 const mt = new THREE.MeshStandardMaterial({side: THREE.DoubleSide, dithering: true}); mt.name = 'vrUber';
 const U = {uMT: {value: tb}, uCA: {value: cT}, uNA: {value: nT}, uOut: {value: 0}};
 const G = GLSL.replace('uniform int uKind; uniform float uSz;', '').replace(/uniform sampler2D uTex;[^\n]*\n/, '').replace(/vec3 triTex[\s\S]*?return c; \}/, '');
 const need = (s, a, b) => { if (!s.includes(a)) console.warn('fastvr shader: hiányzik', a); return s.replace(a, b); };
 mt.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, U, bake ? bake.U : {});
  sh.vertexShader = `attribute float mid; attribute vec2 lmuv; uniform sampler2D uMT; varying vec3 vWP, vWN; centroid varying vec2 vLU;\n` + VARY + need(sh.vertexShader, '#include <project_vertex>', `
 vWP = transformed; vWN = objectNormal; vLU = lmuv; int mr = int(mid + 0.5);
 vM0 = texelFetch(uMT, ivec2(0, mr), 0); vM1 = texelFetch(uMT, ivec2(1, mr), 0); vM2 = texelFetch(uMT, ivec2(2, mr), 0); vM3 = texelFetch(uMT, ivec2(3, mr), 0); vM4 = texelFetch(uMT, ivec2(4, mr), 0); vM5 = texelFetch(uMT, ivec2(5, mr), 0); vM6 = texelFetch(uMT, ivec2(6, mr), 0);
#include <project_vertex>`);
  let f = VARY + `precision highp sampler2DArray; uniform sampler2DArray uCA, uNA; centroid varying vec2 vLU; uniform float uBake, uGain, uLMax, uRoomI, uIns, uNight, uGMax; uniform vec3 uGAmb; uniform sampler2D uLM0, uLM1, uLM2, uLM3, uGnd; uniform samplerCube uRoom; uniform vec3 uBA, uBB, uPA, uPB, uPC, uWin;
#define uKind int(vM1.z + 0.5)
#define uSz vM1.w
` + G + `
vec3 tW(vec3 N){ vec3 w = pow(abs(N), vec3(6.0)); return w / (w.x + w.y + w.z); }
float gGx = 0.0;
vec3 tri(vec3 P, vec3 w, float s, float l){ vec3 c = vec3(0.0); if (w.x > 0.02) c += w.x * texture(uCA, vec3(P.zy / s, l)).rgb; if (w.y > 0.02) c += w.y * texture(uCA, vec3((gGx > 0.5 ? P.xz : P.zx) / s, l)).rgb; if (w.z > 0.02) c += w.z * texture(uCA, vec3(P.xy / s, l)).rgb; return c / max(0.9, dot(step(vec3(0.02), w), w)); }
vec3 triN(vec3 P, vec3 N, vec3 w){ vec3 o = vec3(0.0); vec2 t; float s = vM4.x, l = vM3.w;
 if (w.x > 0.02){ t = texture(uNA, vec3(P.zy / s, l)).xy * 2.0 - 1.0; o += w.x * vec3(0.0, t.y, t.x); }
 if (w.y > 0.02){ t = texture(uNA, vec3(P.zx / s, l)).xy * 2.0 - 1.0; o += w.y * vec3(t.y, 0.0, t.x); }
 if (w.z > 0.02){ t = texture(uNA, vec3(P.xy / s, l)).xy * 2.0 - 1.0; o += w.z * vec3(t.x, t.y, 0.0); }
 return normalize(N + vM4.y * o); }
bool bIn(vec3 p){ return all(greaterThan(p, uBA)) && all(lessThan(p, uBB)) && (p.y < 3.44 || p.z < 10.7); }
vec3 bLM(vec2 l, vec2 dx, vec2 dy){ return l.x > 6.5 ? textureGrad(uLM3, l - vec2(7.0, 1.0), dx, dy).rgb : l.x > 4.5 ? textureGrad(uLM2, l - vec2(5.0, 1.0), dx, dy).rgb : l.x > 2.5 ? textureGrad(uLM1, l - vec2(3.0, 1.0), dx, dy).rgb : textureGrad(uLM0, l - 1.0, dx, dy).rgb; }
// v4.27 este: a lámpák talajra és a talaj közelébe jutó fénye (felülnézeti térkép)
vec3 bGnd(vec3 p){ vec2 q = (p.xz + vec2(10.0, 22.0)) / vec2(24.0, 96.0); vec3 c = pow(texture2D(uGnd, q).rgb, vec3(2.2)) * uGMax; vec2 e = smoothstep(vec2(0.0), vec2(0.03), q) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - q); return mix(uGAmb, c, e.x * e.y); }
` + sh.fragmentShader;
  f = need(f, '#include <color_fragment>', ` diffuseColor.rgb = vM0.rgb; vec3 gN = normalize(vWN), gW = tW(gN); vec3 tP = vWP; float tL = 1.0; int mf = int(vM2.w + 0.5); vec2 tQ = vWP.xz; float cD = length(cameraPosition - vWP);
 if ((mf & 1) == 1){ vec2 tid = floor((abs(gN.y) > 0.6 ? vWP.xz : vWP.xy) / uSz); tP += vec3(h2(tid), h2(tid + 1.7), h2(tid + 3.1)) * 7.0; }
 vec3 dP = vWP, dN = gN; if ((mf & 4) == 4){ gGx = 1.0; if (vM6.w != 0.0){ dP = rotP(vWP, vM6.w); dN = rotN(vWP, gN, vM6.w); tP = dP; gW = tW(dN); } }
 if (vM2.x > -0.5){ vec3 tR = clamp(tri(tP, gW, vM2.y, vM2.x) / max(vM3.rgb, vec3(0.02)), 0.0, 2.5); diffuseColor.rgb *= mix(vec3(1.0), tR, vM2.z); tL = dot(tR, vec3(0.3, 0.59, 0.11)); }
 if (vM1.y > 0.5 && cD < 14.0) diffuseColor.rgb *= detailMul(dP, dN);`);
  f = need(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = vM0.w; if (vM2.x > -0.5) roughnessFactor = clamp(roughnessFactor * mix(1.0, 1.35 - 0.35 * tL, 0.6 * vM2.z), 0.03, 1.0);');
  f = need(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = vM1.x;');
  f = need(f, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += vM6.rgb;');
  f = need(f, '#include <normal_fragment_maps>', ` if ((mf & 2) == 2) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
 bool bkE = uBake > 0.5 && uNight > 0.5 && vLU.x > 4.5; bool bk = bkE || (uBake > 0.5 && vLU.x > 0.9 && vLU.x < 4.5 && bIn(vWP)); float bkD = 1.0;
 if (uBake > 0.5 && cD < 9.0){ vec3 nW = transformNormalByInverseViewMatrix(normal, viewMatrix);
  if (vM4.z > -0.5) diffuseColor.rgb *= mix(vec3(1.0), clamp(tri(tP, tW(nW), vM4.w, vM4.z) / vM5.rgb, 0.0, 2.5), vM5.w);
  if (vM3.w > -0.5){ vec3 nP = triN(tP, nW, tW(nW)); vec3 wl = normalize(uWin - vWP); bkD = clamp((1.0 + 0.85 * dot(nP, wl)) / (1.0 + 0.85 * dot(nW, wl)), 0.35, 1.9); normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz); } }`);
  f = need(f, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>
 vec2 bkX = dFdx(vLU), bkY = dFdy(vLU);
 if (bk){
  if (!bkE){ vec3 rV = reflect(-geometryViewDir, geometryNormal); rV = normalize(mix(rV, geometryNormal, pow4(material.roughness))); rV = transformDirectionByInverseViewMatrix(rV, viewMatrix);
  vec3 pP = clamp(vWP, uPA + 0.02, uPB - 0.02), iv = 1.0 / (rV + step(abs(rV), vec3(1e-5)) * 1e-5); vec3 t2 = max((uPA - pP) * iv, (uPB - pP) * iv); rV = pP + rV * min(min(t2.x, t2.y), t2.z) - uPC;
  radiance = textureLod(uRoom, rV, roughnessToMip(material.roughness)).rgb * uRoomI; } vec3 lmT = pow(bLM(vLU, bkX, bkY), vec3(2.2)) * uLMax * uGain; float lmL = dot(lmT, vec3(0.3, 0.59, 0.11));
  reflectedLight.directDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0); irradiance = vec3(0.0); iblIrradiance = lmT * PI * (bkE ? 1.0 : bkD); radiance *= bkE ? 1.0 : smoothstep(0.0, uNight > 0.5 ? 0.10 : 0.22, lmL); }
 else if (uBake > 0.5 && uNight > 0.5){ irradiance = vec3(0.0); if ((mf & 8) == 8){ reflectedLight.directDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0); iblIrradiance = bGnd(vWP) * PI; }
  else { vec3 nW2 = transformNormalByInverseViewMatrix(normal, viewMatrix); iblIrradiance = bIn(vWP) ? vec3(0.42, 0.36, 0.28) * PI : mix(uGAmb, bGnd(vWP), exp(-max(0.0, vWP.y - 1.6) * 0.9)) * PI * mix(0.45, 1.0, clamp(nW2.y * 0.5 + 0.5, 0.0, 1.0)); } }`);
  sh.fragmentShader = f;
 };
 mt.customProgramCacheKey = () => 'vrUber3';
 const far = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide}), farIn = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide}); farIn.color.setScalar(cj.lmScale || 1);
 if (bake) bake.patch(far, 'vrfar');
 // ---- cellák összeállítása
 const cells = new Map(), grow = (a, n) => { if (n <= a.length) return a; const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };
 const cellFor = (tags, sp, kind) => { const key = kind + '|' + tags + '|' + sp; let c = cells.get(key); if (!c) cells.set(key, c = {key, tags, tl: tags.split('+'), sp, kind, P: new Float32Array(3072), Q: new Int16Array(4096), L: new Float32Array(2048), M: new Uint8Array(1024), I: new Uint32Array(3072), T: new Uint16Array(1024), nv: 0, nt: 0}); return c; };
 const base = new Map();   // forrásháló → a benne lévő tárgyak
 for (const m of uber){
  const g = m.geometry, P = g.attributes.position.array, Nn = g.attributes.normal, lm = g.attributes.lmuv && g.attributes.lmuv.array, ob = g.attributes._obj, ix = g.index.array, id = mi.get(m.material), tags = m.userData.tags.join('+'), cn = new Map(), its = new Set();
  const map = new Int32Array(P.length / 3).fill(-1), own = new Array(P.length / 3);
  for (let t = 0; t < ix.length; t += 3){
   const a = ix[t], b = ix[t + 1], c = ix[t + 2], sp = spaceOf(tags, (P[3 * a] + P[3 * b] + P[3 * c]) / 3, (P[3 * a + 1] + P[3 * b + 1] + P[3 * c + 1]) / 3, (P[3 * a + 2] + P[3 * b + 2] + P[3 * c + 2]) / 3);
   let C = cn.get(sp); if (!C) cn.set(sp, C = cellFor(tags, sp, 'u')); const it = ob ? Math.round(ob.getX(a)) : 0; its.add(it);
   C.I = grow(C.I, 3 * C.nt + 3); C.T = grow(C.T, C.nt + 1);
   for (let k = 0; k < 3; k++){ const v = ix[t + k]; let w = own[v] === C ? map[v] : -1;
    if (w < 0){ w = C.nv++; C.P = grow(C.P, 3 * C.nv); C.Q = grow(C.Q, 4 * C.nv); C.L = grow(C.L, 2 * C.nv); C.M = grow(C.M, C.nv); C.P.set([P[3 * v], P[3 * v + 1], P[3 * v + 2]], 3 * w); C.Q.set([Nn.getX(v) * 32767, Nn.getY(v) * 32767, Nn.getZ(v) * 32767, 0], 4 * w); if (lm){ C.L[2 * w] = lm[2 * v]; C.L[2 * w + 1] = lm[2 * v + 1]; } C.M[w] = id; own[v] = C; map[v] = w; }
    C.I[3 * C.nt + k] = w; }
   C.T[C.nt++] = it; }
  base.set(m, its);
 }
 // a távolság a kilógó szélek nélküli (2–98 %) dobozhoz mérve
 const tight = g => { const P = g.attributes.position.array, n = P.length / 3, st = Math.max(1, n >> 11), b = new THREE.Box3(); for (let k = 0; k < 3; k++){ const v = []; for (let i = 0; i < n; i += st) v.push(P[3 * i + k]); v.sort((x, y) => x - y); b.min.setComponent(k, v[Math.floor(v.length * 0.02)]); b.max.setComponent(k, v[Math.ceil(v.length * 0.98) - 1]); } return b; };
 const mk = (g, mat, c, extra) => { const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; m.visible = false; m.userData = {tags: c.tl, mat: 'vr', vrFast: true}; Object.assign(m, extra || {}); g.computeBoundingSphere(); g.computeBoundingBox(); scene.add(m); return m; };
 for (const c of cells.values()){
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.P.slice(0, 3 * c.nv), 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.Q.slice(0, 4 * c.nv), 4, true)); g.setAttribute('lmuv', new THREE.BufferAttribute(c.L.slice(0, 2 * c.nv), 2)); g.setAttribute('mid', new THREE.BufferAttribute(c.M.slice(0, c.nv), 1));
  c.I = c.nv < 65536 ? new Uint16Array(c.I.subarray(0, 3 * c.nt)) : c.I.slice(0, 3 * c.nt); c.T = c.T.slice(0, c.nt); c.items = new Set(c.T); g.setIndex(new THREE.BufferAttribute(c.I, 1)); c.P = c.Q = c.L = c.M = null;
  c.full = mk(g, mt, c, {castShadow: !c.tl.includes('terep')}); c.box = tight(g); c.dirty = false; }
 // levélkártyák: cellánként teljes és ritkított változat
 // (a kártya háromszögeit a csúcsok sorrendjéből vesszük: a BVH az indexet átrendezi)
 const leaf = src.filter(m => m.userData.mat === 'leafcard'), leafIx = new Map();
 function buildLeaf(m){
  for (const c of [...cells.values()]) if (c.srcMesh === m){ for (const o of [c.full, c.lod]) if (o){ scene.remove(o); o.geometry.dispose(); } cells.delete(c.key); }
  const g = m.geometry, A = g.attributes, ix = g.index.array, st = m.userData.cards, tags = m.userData.tags.join('+'), P = A.position.array, by = new Map(), used = new Uint8Array(P.length / 3); leafIx.set(m, g.index); for (let k = 0; k < ix.length; k++) used[ix[k]] = 1;
  for (let i = 0; i < st.length; i++){ const v0 = st[i], v1 = i + 1 < st.length ? st[i + 1] : A.position.count; if (!used[v0]) continue; const sp = spaceOf(tags, P[3 * v0], P[3 * v0 + 1], P[3 * v0 + 2]); let c = by.get(sp); if (!c) by.set(sp, c = []); c.push([v0, v1]); }
  const sub = (cards, sc) => { let n = 0, t = 0; for (const [a, b] of cards){ n += b - a; t += 3 * (b - a - 2); } const o = new THREE.BufferGeometry(), I = n < 65536 ? new Uint16Array(t) : new Uint32Array(t); t = 0;
   for (const [nm, at] of Object.entries(A)){ if (nm === '_obj') continue; const s = at.itemSize, B = new at.array.constructor(n * s); let w = 0; for (const [a, b] of cards){ B.set(at.array.subarray(a * s, b * s), w); w += (b - a) * s; } o.setAttribute(nm, new THREE.BufferAttribute(B, s, at.normalized)); }
   const Z = o.attributes.position.array; let w = 0; for (const [a, b] of cards){ const k = b - a; for (let r = 0; r + 3 < k; r += 2){ I[t++] = w + r; I[t++] = w + r + 1; I[t++] = w + r + 3; I[t++] = w + r; I[t++] = w + r + 3; I[t++] = w + r + 2; }
    if (sc) for (let q = 0; q < 3; q++){ let x = 0; for (let v = w; v < w + k; v++) x += Z[3 * v + q]; x /= k; for (let v = w; v < w + k; v++) Z[3 * v + q] = x + (Z[3 * v + q] - x) * sc; } w += k; }
   o.setIndex(new THREE.BufferAttribute(I, 1)); return o; };
  for (const [sp, C] of by){ const c = {key: 'l|' + tags + '|' + sp, tags, tl: tags.split('+'), sp, kind: 'l', items: null, srcMesh: m, far: tags === 'fak+kornyezet' && sp[0] === 'f' ? -1 : 14}, fr = c.far < 0 ? 0.33 : 0.5, keep = C.filter((q, i) => (i * 0.6180339887) % 1 < fr);
   c.full = mk(sub(C), m.material, c, {castShadow: true, renderOrder: 1}); c.box = tight(c.full.geometry); if (keep.length > 8) c.lod = mk(sub(keep, c.far < 0 ? 1.65 : 1.4), m.material, c, {renderOrder: 1}); cells.set(c.key, c); }
 }
 leaf.forEach(buildLeaf);
 // távoli, csúcsszínes változatok
 for (const h of cj.hlod){ const c = cells.get('u|' + h.k); if (!c) continue; const g = new THREE.BufferGeometry(); let o = h.o; const n = h.nv, p = new Uint16Array(hb, o, 3 * n), I = new Uint16Array(hb, o += 6 * n, 3 * h.nt), q = new Int8Array(hb, o += 6 * h.nt, 3 * n), k = new Uint8Array(hb, o += 3 * n, 3 * n), P = new Float32Array(3 * n), Q = new Int8Array(4 * n), K = new Uint16Array(4 * n);
  for (let i = 0; i < n; i++){ for (let a = 0; a < 3; a++){ P[3 * i + a] = h.p[a] + p[3 * i + a] * h.p[3]; Q[4 * i + a] = q[3 * i + a]; K[4 * i + a] = Math.round((k[3 * i + a] / 255) ** 2 * 65535); } K[4 * i + 3] = 65535; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(K, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1));
  if (h.nc){ const k2 = new Uint8Array(hb, h.nc, 3 * n), K2 = new Uint16Array(4 * n); for (let i = 0; i < n; i++){ for (let a = 0; a < 3; a++) K2[4 * i + a] = Math.round((k2[3 * i + a] / 255) ** 2 * 65535); K2[4 * i + 3] = 65535; } c.colD = g.attributes.color; c.colN = new THREE.BufferAttribute(K2, 4, true); }
  c.lod = mk(g, h.lm ? farIn : far, c); c.lm = h.lm; c.far = h.d; }
 const Z = new Map(cj.zones.map((z, i) => [z, i])), vis = cj.vis;   // vis[cella] = zónák bitmaszkja
 const FAR = new THREE.Sphere(new THREE.Vector3(0, -1e7, 0), 0), special = src.filter(m => !base.has(m) && m.userData.mat !== 'leafcard');
 // saját anyagú hálók: a teljes háló dobozával; a belsők csak a helyiségükből nézve
 for (const m of special) m.geometry.computeBoundingBox();
 const hidden = [...base.keys(), ...src.filter(m => m.userData.mat === 'leafcard')], ixs = new Map(hidden.map(m => [m, m.geometry.index])), gone = new Set(), p = new THREE.Vector3(), bx = new THREE.Vector3();
 let live = false, force = 0, zone = null, stat = {};
 function syncItems(){   // kinyitott, elmozdított, törölt tárgyak kikerülnek a cellákból
  let ch = false;
  for (const m of base.keys()){ if (m.geometry.index === ixs.get(m)) continue; ixs.set(m, m.geometry.index); const now = new Set(), ob = m.geometry.attributes._obj, a = m.geometry.index.array; for (let t = 0; t < a.length; t += 3) now.add(Math.round(ob.getX(a[t]))); for (const i of base.get(m)) if (!now.has(i) && !gone.has(i)){ gone.add(i); ch = true; } }
  if (!ch) return; for (const c of cells.values()){ if (c.kind !== 'u') continue; let h = false; for (const i of gone) if (c.items.has(i)){ h = true; c.items.delete(i); } if (!h) continue; const o = new c.I.constructor(c.I.length); let n = 0; for (let t = 0; t < c.nt; t++) if (!gone.has(c.T[t])){ o[n++] = c.I[3 * t]; o[n++] = c.I[3 * t + 1]; o[n++] = c.I[3 * t + 2]; }
   c.full.geometry.setIndex(new THREE.BufferAttribute(o.subarray(0, n), 1)); c.I = o.slice(0, n); c.T = c.T.filter(i => !gone.has(i)); c.nt = n / 3; if (!c.lm && !c.tags.startsWith('butor')) c.dirty = c.tags === 'kert' && c.sp !== 'HS'; }
 }
 const parts = new Map(); let ntWas = false;
 function update(on, shadow){
  if (!live) return; camera.updateWorldMatrix(true, false); p.setFromMatrixPosition(camera.matrixWorld); syncItems();
  const nt = !!(bake && bake.U.uNight.value > 0.5); if (nt !== ntWas){ ntWas = nt; for (const c of cells.values()) if (c.colN && c.lod) c.lod.geometry.setAttribute('color', nt ? c.colN : c.colD); }
  const whole = on.haz === false || on.emelet === false || on.teto === false; zone = whole ? null : zoneOf(p.x, p.y, p.z); const zb = zone !== null && Z.has(zone) ? Z.get(zone) : -1, baked = isBaked();
  const seen = k => zb < 0 || vis[k] === undefined || ((vis[k] / 2 ** zb) & 1) === 1;
  for (const c of cells.values()){
   const lay = c.tl.every(t => on[t] !== false); if (!lay || (!shadow && !seen((c.kind === 'l' ? 'l|' : '') + c.tags + '|' + c.sp))){ c.full.visible = false; if (c.lod) c.lod.visible = false; continue; }
   let f = false; if (c.lod && !c.dirty && !shadow && (!c.lm || baked)){ const d = c.box.distanceToPoint(p); f = d > c.far * (c.isFar ? 0.88 : 1); } c.isFar = f; c.full.visible = !f; if (c.lod) c.lod.visible = f; }
  for (const m of special){ const g = m.geometry.boundingBox; let v = true; if (!shadow && m.userData.tags.includes('butor') && zb >= 0){ const k = m.userData.tags.join('+') + '|*'; v = seen(k); } if (v) delete m.boundingSphere; else m.boundingSphere = FAR; }
  for (const m of meshes){ if (!m.userData.itemPart) continue; let q = parts.get(m); if (!q){ m.geometry.computeBoundingBox(); parts.set(m, q = new THREE.Vector3()); m.geometry.boundingBox.getCenter(q); q.applyMatrix4(m.matrixWorld); const tg = m.userData.tags.join('+'); m.userData.vrCell = tg + '|' + spaceOf(tg, q.x, q.y, q.z); }
   const d = q.distanceTo(p), k = m.userData.vrCell; if (shadow || (d < 26 && seen(k))) delete m.boundingSphere; else m.boundingSphere = FAR; }
 }
 function setOn(v, on){ live = v; if (v) for (const m of leaf) if (leafIx.get(m) !== m.geometry.index) buildLeaf(m); for (const m of hidden) if (v) m.boundingSphere = FAR; else delete m.boundingSphere; if (!v){ for (const c of cells.values()){ c.full.visible = false; if (c.lod) c.lod.visible = false; } for (const m of special) delete m.boundingSphere; for (const m of meshes) if (m.userData.itemPart) delete m.boundingSphere; } else update(on); }
 return {setOn, update, cells, mt, far, tb, zone: () => zone, live: () => live};
}
