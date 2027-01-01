// Tunde Lakehouse 3D – rögzített, előre kiszámolt nappali fény (ARCHITECT v4.18 próba: egész ház, 2026-12-31)
// bake/uv.json + uv.bin : a model.json hálóihoz tartozó második UV (fénytérkép); a model.json nem változik.
// bake/lm0.jpg, lm1.jpg : fénytérkép-lapok (Cycles, július 15. 15:00, direkt + szórt fény, 1/2.2 gammával, LM.max szorzóval)
// bake/sky.jpg, env.png : fotózott ég (Poly Haven kloofendal_48d_partly_cloudy_puresky, CC0), a napot a valódi irányba forgatva
// Kikapcsolva (uBake = 0) minden anyag pontosan a v4.17-es, valós idejű megvilágítást adja.
export const NOR = { // domborzat: [fájl, minta mérete m-ben, erősség]
 cedar: ['n_oak.jpg', 0.9, 0.7], cedarb: ['n_oak.jpg', 1.0, 0.7], cedarc: ['n_oak.jpg', 1.1, 0.7],
 oak: ['n_wood_floor.jpg', 1.6, 0.7], oakfurn: ['n_oak.jpg', 1.2, 0.6], hpl_oak: ['n_oak.jpg', 1.2, 0.4], birch: ['n_plywood.jpg', 1.25, 0.4], teak: ['n_oak.jpg', 0.9, 0.7], door: ['n_oak.jpg', 1.4, 0.4],
 tile60: ['n_plaster.jpg', 1.5, 0.35], bathstone: ['n_plaster.jpg', 1.5, 0.3], microcem: ['n_plaster.jpg', 2.0, 0.5], wallin: ['n_roller.jpg', 0.5, 0.16], white: ['n_roller.jpg', 0.5, 0.05], sandwall: ['n_roller.jpg', 0.5, 0.16], render: ['n_plaster.jpg', 1.6, 0.8],
 bark: ['n_bark_b.jpg', 1.5, 1.3], barkw: ['n_bark_b.jpg', 1.7, 1.5], barkp: ['n_bark_p.jpg', 0.8, 1.2], barkt: ['n_bark_t.jpg', 0.7, 1.0], barks: ['n_bark_s.jpg', 1.2, 0.35],
 stone: ['n_marble.jpg', 0.6, 0.6], ledgestone: ['n_slate.jpg', 0.9, 1.3],
 linen: ['n_linen.jpg', 0.18, 0.8], linensand: ['n_linen.jpg', 0.18, 0.7], fabric2: ['n_linen.jpg', 0.18, 0.8], sandcush: ['n_linen.jpg', 0.2, 0.8],
 ncs_green: ['n_cord.jpg', 0.32, 1.7], sage: ['n_cord.jpg', 0.20, 1.5], weaver: ['n_fleece.jpg', 0.25, 1.0], paloma: ['n_carpet.jpg', 0.5, 0.8], boucle: ['n_boucle.jpg', 0.3, 1.2], wool: ['n_fleece.jpg', 0.25, 1.0], rug: ['n_carpet.jpg', 0.6, 1.0], cognac: ['n_leather.jpg', 0.35, 0.7], papercord: ['n_cord.jpg', 0.2, 1.3], fabric: ['n_linen.jpg', 0.18, 0.8], sandvase: ['n_plaster.jpg', 0.5, 0.35], granite: ['n_plaster.jpg', 0.25, 0.4]
};
export const DIF = {sage: ['d_cord.jpg', 0.20, 0.45], ncs_green: ['d_cord.jpg', 0.32, 0.55], boucle: ['d_boucle.jpg', 0.3, 0.5]};
const BOX = {a: [-0.05, 0.6, 1.5], b: [7.05, 7.0, 12.2]};                          // a sütött zóna (a loggia és a tetőterasz kimarad)
const PMAX = 8;                                                                      // a tükröződésképek legnagyobb fényessége
// helyiségek: [név, doboz a, doboz b, felvétel helye, fő fényirány] – dobozvetített tükröződés, a kamera helye választ
export const ROOMS = [
 ['nk', [0.05, 0.7, 1.55], [6.65, 3.2, 7.2], [3.3, 1.95, 3.4], [3.5, 2.0, 1.2]],
 ['hall', [0.35, 0.7, 7.2], [2.2, 3.2, 9.25], [1.25, 2.1, 8.1], [0.2, 1.8, 7.7]],
 ['stair', [2.2, 0.7, 7.3], [6.65, 6.0, 8.27], [4.4, 3.9, 7.75], [2.2, 4.5, 7.7]],
 ['hall2', [2.2, 0.7, 8.35], [3.65, 3.2, 9.25], [2.9, 2.1, 8.8], [1.2, 2.0, 8.6]],
 ['guest', [3.65, 0.7, 8.3], [6.65, 3.2, 12.1], [4.9, 2.1, 10.4], [5.1, 2.0, 12.2]],
 ['bath0', [0.35, 0.7, 9.35], [2.25, 3.2, 12.1], [1.2, 2.1, 10.4], [1.0, 2.0, 12.2]],
 ['mech', [2.3, 0.7, 9.35], [3.65, 3.2, 12.1], [2.95, 2.1, 10.3], [2.95, 2.8, 12.2]],
 ['halo', [0.35, 3.45, 1.6], [6.65, 6.4, 5.05], [3.5, 5.0, 2.6], [3.6, 4.9, 1.2]],
 ['robe', [4.5, 3.45, 5.15], [6.65, 6.0, 7.15], [5.4, 4.8, 5.9], [5.4, 5.3, 6.6]],
 ['bath1', [2.5, 3.45, 4.9], [4.45, 6.4, 7.15], [3.4, 4.9, 6.1], [3.5, 5.45, 6.0]],
 ['hall1', [0.35, 3.45, 5.15], [2.45, 6.2, 8.2], [1.5, 4.9, 6.6], [0.0, 5.1, 5.6]],
 ['room5', [0.4, 3.45, 8.28], [6.65, 6.2, 10.6], [3.3, 4.9, 9.5], [2.9, 4.8, 10.7]]
];

// v4.27 este: ami nincs a fénytérképen (gyep, növények, kocsik, apró tárgyak), az a talajtérképből kap fényt
export const NIGHT_REST = name => `if (uBake > 0.5 && uNight > 0.5 && !bk){ vec3 nW2 = transformNormalByInverseViewMatrix(normal, viewMatrix);
  ${name === 'grass' || name === 'field' ? 'reflectedLight.directDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0); irradiance = vec3(0.0); iblIrradiance = bGnd(vBP) * PI;'
  : 'irradiance = vec3(0.0); iblIrradiance = bIn(vBP) ? vec3(0.42, 0.36, 0.28) * PI : mix(uGAmb, bGnd(vBP), exp(-max(0.0, vBP.y - 1.6) * 0.9)) * PI * mix(0.45, 1.0, clamp(nW2.y * 0.5 + 0.5, 0.0, 1.0));'} }`;
export async function loadBake(THREE, renderer){
 const j = await (await fetch('bake/uv.json')).json(), buf = await (await fetch('bake/uv.bin')).arrayBuffer();
 const tl = new THREE.TextureLoader(), byName = new Map(j.meshes.map(m => [m.name, m]));
 const one = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); one.needsUpdate = true;
 const small = /OculusBrowser|Quest/.test(navigator.userAgent) || renderer.capabilities.maxTextureSize < 4096;   // a Quest a 2048-as lapokat kapja
 const maxA = Math.min(8, renderer.capabilities.getMaxAnisotropy());
 const U = {uBake: {value: 0}, uGain: {value: j.gain}, uLMax: {value: j.max}, uLM0: {value: null}, uLM1: {value: null}, uRoom: {value: null}, uRoomI: {value: 0}, uIns: {value: 0}, uNight: {value: 0}, uLM2: {value: null}, uLM3: {value: null}, uGnd: {value: null}, uGMax: {value: 1}, uGAmb: {value: new THREE.Vector3()},
  uBA: {value: new THREE.Vector3(...BOX.a)}, uBB: {value: new THREE.Vector3(...BOX.b)}, uPA: {value: new THREE.Vector3()}, uPB: {value: new THREE.Vector3()}, uPC: {value: new THREE.Vector3()}, uWin: {value: new THREE.Vector3()}};
 await Promise.all([0, 1].map(async i => { const lm = await tl.loadAsync(`bake/lm${Math.min(i, j.pages - 1)}${small ? 's' : ''}.jpg`); lm.flipY = true; lm.colorSpace = THREE.NoColorSpace; lm.anisotropy = 4; U['uLM' + i].value = lm; }));
 const tex = {}, need = [...new Set([...Object.values(NOR), ...Object.values(DIF)].map(x => x[0]))];
 await Promise.all(need.map(f => tl.loadAsync('tex/' + f).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxA; t.colorSpace = f[0] === 'd' ? THREE.SRGBColorSpace : THREE.NoColorSpace; tex[f] = t; }).catch(() => {})));

 // a fénytérkép-UV felvitele: az érintett háromszögek saját csúcsokat kapnak (a BVH építése ELŐTT kell hívni)
 function applyUV(m){
  const h = byName.get(m.userData.bakeName); if (!h) return false; const g = m.geometry;
  if (g.attributes.position.count !== h.vc || g.index.count !== h.ic){ console.warn('bake: a modell megváltozott, fénytérkép kihagyva', h.name); return false; }
  let o = h.o; const vs = new Uint32Array(buf, o, h.nv); o += 4 * h.nv; const uv = new Uint16Array(buf, o, 2 * h.nv); o += 4 * h.nv; const pg = new Uint32Array(buf, o, h.nv); o += 4 * h.nv; const ti = new Uint32Array(buf, o, h.nt); o += 4 * h.nt; const F = new Uint32Array(buf, o, 3 * h.nt);
  for (const [n, at] of Object.entries(g.attributes)){ const s = at.itemSize, src = at.array, st = at.isInterleavedBufferAttribute ? null : src; if (!st) { console.warn('bake: interleaved'); return false; }
   const a = new src.constructor((h.vc + h.nv) * s); a.set(src); for (let i = 0; i < h.nv; i++) for (let k = 0; k < s; k++) a[(h.vc + i) * s + k] = src[vs[i] * s + k];
   g.setAttribute(n, new THREE.BufferAttribute(a, s, at.normalized)); }
  const L = new Float32Array((h.vc + h.nv) * 2); for (let i = 0; i < 2 * h.nv; i++) L[2 * h.vc + i] = 1 + uv[i] / 65535 + (i & 1 ? 0 : 2 * pg[i >> 1]);   // u: +2 laponként   // 0 = nincs fénytérkép (az attribútum nélküli hálóknál is)
  g.setAttribute('lmuv', new THREE.BufferAttribute(L, 2));
  const ix = new Uint32Array(g.index.array); for (let t = 0; t < h.nt; t++) for (let k = 0; k < 3; k++) ix[3 * ti[t] + k] = h.vc + F[3 * t + k];
  g.setIndex(new THREE.BufferAttribute(ix, 1)); return true;
 }
 const VPARS = 'attribute vec2 lmuv; centroid varying vec2 vLU; varying vec3 vBP;\n';
 const FPARS = `centroid varying vec2 vLU; varying vec3 vBP; uniform float uBake, uGain, uLMax, uRoomI, uNorS, uNorK, uDifS, uDifK; uniform float uIns, uNight, uGMax; uniform vec3 uGAmb; uniform sampler2D uLM0, uLM1, uLM2, uLM3, uGnd, uNor, uDif; uniform vec3 uDifM;
uniform samplerCube uRoom; uniform vec3 uBA, uBB, uPA, uPB, uPC, uWin;
float bh2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 bW(vec3 N){ vec3 w = pow(abs(N), vec3(6.0)); return w / (w.x + w.y + w.z); }
vec3 bNor(vec3 P, vec3 N){ vec3 w = bW(N), o = vec3(0.0); vec2 t;
 if (w.x > 0.02){ t = texture2D(uNor, P.zy / uNorS).xy * 2.0 - 1.0; o += w.x * vec3(0.0, t.y, t.x); }
 if (w.y > 0.02){ t = texture2D(uNor, P.zx / uNorS).xy * 2.0 - 1.0; o += w.y * vec3(t.y, 0.0, t.x); }
 if (w.z > 0.02){ t = texture2D(uNor, P.xy / uNorS).xy * 2.0 - 1.0; o += w.z * vec3(t.x, t.y, 0.0); }
 return normalize(N + uNorK * o); }
vec3 bDif(vec3 P, vec3 N){ vec3 w = bW(N), c = vec3(0.0);
 if (w.x > 0.02) c += w.x * texture2D(uDif, P.zy / uDifS).rgb; if (w.y > 0.02) c += w.y * texture2D(uDif, P.zx / uDifS).rgb; if (w.z > 0.02) c += w.z * texture2D(uDif, P.xy / uDifS).rgb; return c; }
bool bIn(vec3 p){ return all(greaterThan(p, uBA)) && all(lessThan(p, uBB)) && (p.y < 3.44 || p.z < 10.7); }
vec3 bLM(vec2 l, vec2 dx, vec2 dy){ return l.x > 6.5 ? textureGrad(uLM3, l - vec2(7.0, 1.0), dx, dy).rgb : l.x > 4.5 ? textureGrad(uLM2, l - vec2(5.0, 1.0), dx, dy).rgb : l.x > 2.5 ? textureGrad(uLM1, l - vec2(3.0, 1.0), dx, dy).rgb : textureGrad(uLM0, l - 1.0, dx, dy).rgb; }
// v4.27 este: a lámpák talajra és a talaj közelébe jutó fénye (felülnézeti térkép)
vec3 bGnd(vec3 p){ vec2 q = (p.xz + vec2(10.0, 22.0)) / vec2(24.0, 96.0); vec3 c = pow(texture2D(uGnd, q).rgb, vec3(2.2)) * uGMax; vec2 e = smoothstep(vec2(0.0), vec2(0.03), q) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - q); return mix(uGAmb, c, e.x * e.y); }
`;
 const rep = (s, a, b) => { if (!s.includes(a)) console.warn('bake shader: hiányzik', a); return s.replace(a, b); };
 function patch(mt, name){
  if (!mt.isMeshStandardMaterial || mt.userData.bakePatched) return; mt.userData.bakePatched = true; mt.dithering = true;
  const n = NOR[name] && tex[NOR[name][0]] ? NOR[name] : null, d = DIF[name] && tex[DIF[name][0]] ? DIF[name] : null, glass = name === 'glass', flat = name === '__flat', tile = name === 'tile60', leaf = name.startsWith('leaf') || name === 'plant';
  const prev = mt.onBeforeCompile, pkey = mt.customProgramCacheKey ? mt.customProgramCacheKey.call(mt) : '';
  let mean = null; if (d){ const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(tex[d[0]].image, 0, 0, 8, 8); const p = x.getImageData(0, 0, 8, 8).data; mean = new THREE.Vector3(); for (let i = 0; i < p.length; i += 4) mean.add(new THREE.Vector3((p[i] / 255) ** 2.2, (p[i + 1] / 255) ** 2.2, (p[i + 2] / 255) ** 2.2)); mean.divideScalar(p.length / 4); }
  mt.onBeforeCompile = (sh, r) => {
   prev && prev.call(mt, sh, r);
   Object.assign(sh.uniforms, U, {uNor: {value: n ? tex[n[0]] : one}, uNorS: {value: n ? n[1] : 1}, uNorK: {value: n ? n[2] : 0}, uDif: {value: d ? tex[d[0]] : one}, uDifS: {value: d ? d[1] : 1}, uDifK: {value: d ? d[2] : 0}, uDifM: {value: mean || new THREE.Vector3(1, 1, 1)}});
   sh.vertexShader = VPARS + (flat ? 'attribute vec3 elight; varying vec3 vEL;\n' : '') + rep(sh.vertexShader, '#include <project_vertex>', (flat ? ' vEL = elight;' : '') + ' vLU = lmuv; vBP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
   let f = FPARS + (flat ? 'varying vec3 vEL;\n' : '') + sh.fragmentShader;
   f = rep(f, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 bool bkIn = uBake > 0.5 && bIn(vBP); bool bkE = uBake > 0.5 && uNight > 0.5 && vLU.x > 4.5; bool bk = bkE || (bkIn${flat ? '' : ' && vLU.x > 0.9 && vLU.x < 4.5'}); float bkD = 1.0;
 ${glass ? 'bool bkG = uBake > 0.5 && uIns > 0.5;' : ''}
 ${n || d ? `if (uBake > 0.5){ vec3 nW = transformNormalByInverseViewMatrix(normal, viewMatrix); vec3 bP = vBP;
  ${tile ? 'vec2 tid = floor(vBP.xz / 0.6); bP += vec3(bh2(tid), bh2(tid + 1.7), bh2(tid + 3.1)) * 7.0;' : ''}
  ${d ? 'diffuseColor.rgb *= mix(vec3(1.0), clamp(bDif(bP, nW) / uDifM, 0.0, 2.5), uDifK);' : ''}
  ${n ? `vec3 nP = bNor(bP, nW); vec3 wl = normalize(uWin - vBP); bkD = clamp((1.0 + 0.85 * dot(nP, wl)) / (1.0 + 0.85 * dot(nW, wl)), 0.35, 1.9);
  normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);` : ''} }` : ''}`);
   f = rep(f, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>
 vec2 bkX = dFdx(vLU), bkY = dFdy(vLU);
 if (${glass ? 'bk || bkG' : 'bk'}){
  if (!bkE){ vec3 rV = reflect(-geometryViewDir, geometryNormal); rV = normalize(mix(rV, geometryNormal, pow4(material.roughness)));
  rV = transformDirectionByInverseViewMatrix(rV, viewMatrix);
  vec3 pP = clamp(vBP, uPA + 0.02, uPB - 0.02), iv = 1.0 / (rV + step(abs(rV), vec3(1e-5)) * 1e-5);   // dobozvetített tükröződés
  vec3 t2 = max((uPA - pP) * iv, (uPB - pP) * iv); rV = pP + rV * min(min(t2.x, t2.y), t2.z) - uPC;
  radiance = textureLod(uRoom, rV, roughnessToMip(material.roughness)).rgb * uRoomI; }
  ${glass ? '' : `vec3 lmT = ${flat ? '(vEL.x > 0.0 ? vEL * uLMax * uGain : vec3(0.50, 0.475, 0.44))' : 'pow(bLM(vLU, bkX, bkY), vec3(2.2)) * uLMax * uGain'}; float lmL = dot(lmT, vec3(0.3, 0.59, 0.11));
  reflectedLight.directDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0);
  irradiance = vec3(0.0); iblIrradiance = lmT * PI * (bkE ? 1.0 : bkD); radiance *= bkE ? 1.0 : smoothstep(0.0, uNight > 0.5 ? 0.10 : 0.22, lmL);`}
 }
 ${glass ? '' : NIGHT_REST(name)}`);
   sh.fragmentShader = f;
  };
  mt.customProgramCacheKey = () => 'bk3|' + pkey + '|' + (n ? 'n' : '') + (d ? 'd' : '') + (glass ? 'g' : '') + (tile ? 't' : '') + (flat ? 'f' : '') + (name === 'grass' || name === 'field' ? 'r' : '');
  mt.needsUpdate = true;
 }
 // v4.26: a villanyszerelvények a mögöttük lévő fal fényét kapják (bake/el.json: szerelvényenként 4 sarok), csúcsonként
 const DIRS = {N: [0, 0, -1], S: [0, 0, 1], E: [1, 0, 0], W: [-1, 0, 0], U: [0, 1, 0], D: [0, -1, 0]};
 let elN = null; const elM = [];
 let elD = null; try { elD = await (await fetch('bake/el.json')).json(); } catch (e) { console.warn('el.json', e); }
 function lightFix(ms, data){ elM.push([ms, data]); return lightFix1(ms, data, elD, 'day'); }
 function lightFix1(ms, data, elD, key){
  if (!elD) return 0; const L = []; for (const k of ['switches', 'sockets', 'lamps', 'fixed', 'lowv']) for (const p of data[k] || []) if (elD[p.id]){ const d = DIRS[p.d], y = Math.abs(d[1]) > 0.5 ? [0, 0, -1] : [0, 1, 0]; L.push({p: [p.x, p.y, p.z], d, y, x: [y[1] * d[2] - y[2] * d[1], y[2] * d[0] - y[0] * d[2], y[0] * d[1] - y[1] * d[0]], e: elD[p.id]}); }
  let n = 0; for (const m of ms){ const P = m.geometry.attributes.position, A = new Float32Array(P.count * 3);
   for (let i = 0; i < P.count; i++){ const X = P.getX(i), Y = P.getY(i), Z = P.getZ(i); let b = null, bd = 0.12;
    for (const l of L){ const q = l.p, d = Math.hypot(X - q[0], Y - q[1], Z - q[2]) - Math.hypot(l.e.s[0], l.e.s[1]); if (d < bd) bd = d, b = l; }
    if (!b) continue; const v = [X - b.p[0], Y - b.p[1], Z - b.p[2]], dt = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], u = Math.min(1, Math.max(0, 0.5 + 0.5 * dt(v, b.x) / b.e.s[0])), w = Math.min(1, Math.max(0, 0.5 + 0.5 * dt(v, b.y) / b.e.s[1])), c = b.e.c; n++;
    for (let k = 0; k < 3; k++) A[3 * i + k] = Math.max(0.0005, (c[0][k] * (1 - u) + c[1][k] * u) * (1 - w) + (c[2][k] * (1 - u) + c[3][k] * u) * w); }
   m.userData['el_' + key] = new THREE.BufferAttribute(A, 3); m.geometry.setAttribute('elight', m.userData['el_' + key]); }
  return n; }
 // fotózott ég
 const st = await tl.loadAsync('bake/sky.jpg'); st.colorSpace = THREE.NoColorSpace; st.wrapS = THREE.RepeatWrapping; st.minFilter = THREE.LinearFilter; st.generateMipmaps = false;
 const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: {t: {value: st}, m: {value: j.skyMax * 1.7}, h: {value: j.skyH}},
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = vec4(p.xy, 0.0, p.w); }',
  fragmentShader: `varying vec3 d; uniform sampler2D t; uniform float m, h; void main(){ vec3 n = normalize(d); float u = atan(n.z, n.x) / 6.2831853 + 0.5, v = acos(clamp(n.y, -1.0, 1.0)) / 3.14159265;
   gl_FragColor = vec4(pow(textureLod(t, vec2(u, 1.0 - min(v / h, 0.999)), 0.0).rgb, vec3(2.2)) * m, 1.0);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`}));
 sky.frustumCulled = false; sky.renderOrder = -1000; sky.visible = false;
 // környezet a kinti tükröződéshez és szórt fényhez
 const ei = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'bake/env.png'; });
 const ec = document.createElement('canvas'); ec.width = ei.width; ec.height = ei.height; const ex = ec.getContext('2d'); ex.drawImage(ei, 0, 0); const ed = ex.getImageData(0, 0, ei.width, ei.height).data, ef = new Float32Array(ed.length);
 for (let y = 0; y < ei.height; y++) for (let x = 0; x < ei.width; x++){ const s = 4 * (y * ei.width + x), q = 4 * ((ei.height - 1 - y) * ei.width + x); for (let k = 0; k < 3; k++) ef[q + k] = (ed[s + k] / 255) ** 2.2 * j.envMax; ef[q + 3] = 1; }
 const et = new THREE.DataTexture(ef, ei.width, ei.height, THREE.RGBAFormat, THREE.FloatType); et.mapping = THREE.EquirectangularReflectionMapping; et.magFilter = et.minFilter = THREE.LinearFilter; et.wrapS = THREE.RepeatWrapping; et.needsUpdate = true;
 // helyiségenkénti tükröződés: előre felvett gömbképek (bake/room_<név>.jpg, 1/2.2 gamma, PMAX)
 async function loadRooms(pmrem, sfx = ''){
  const cv = document.createElement('canvas'), x = cv.getContext('2d', {willReadFrequently: true}), lut = new Uint16Array(256); for (let i = 0; i < 256; i++) lut[i] = THREE.DataUtils.toHalfFloat((i / 255) ** 2.2 * PMAX);
  const im = await Promise.all(ROOMS.map(r => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `bake/room${sfx}_${r[0]}.jpg`; }))), one = THREE.DataUtils.toHalfFloat(1);
  return im.map(i => { if (!i) return null; const w = cv.width = i.width, h = cv.height = i.height; x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, w, h).data, f = new Uint16Array(d.length);
   for (let y = 0; y < h; y++) for (let k = 0; k < w; k++){ const a = 4 * (y * w + k), b = 4 * ((h - 1 - y) * w + k); f[b] = lut[d[a]]; f[b + 1] = lut[d[a + 1]]; f[b + 2] = lut[d[a + 2]]; f[b + 3] = one; }
   const t = new THREE.DataTexture(f, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
   const e = pmrem.fromEquirectangular(t); t.dispose(); return e; });
 }
 // melyik helyiségben van a kamera (−1: kint)
 function roomAt(p){ return ROOMS.findIndex(r => p.x > r[1][0] - 0.1 && p.x < r[2][0] + 0.1 && p.y > r[1][1] - 0.2 && p.y < r[2][1] + 0.15 && p.z > r[1][2] - 0.05 && p.z < r[2][2] + 0.05); }
 function setRoom(i, env){ const r = ROOMS[i]; U.uPA.value.set(...r[1]); U.uPB.value.set(...r[2]); U.uPC.value.set(...r[3]); U.uWin.value.set(...r[4]); if (env) U.uRoom.value = env.texture; }
 // ---- v4.27: esti fénytérkép – csak az első esti váltáskor töltődik le
 const day = {t: [U.uLM0.value, U.uLM1.value], rooms: null}; let nightP = null, night = null;
 const nlm = async f => { const t = await tl.loadAsync('bake/' + f); t.flipY = true; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; };
 function loadNight(pmrem){ return nightP || (nightP = (async () => { const q = small ? 's' : '', n = (j.npages || 2);
   const t = await Promise.all([...Array(n).keys()].map(i => nlm(`lmn${i}${q}.jpg`))), g = await nlm('gndn.jpg'), rooms = await loadRooms(pmrem, 'n'); try { elN = await (await fetch('bake/eln.json')).json(); } catch (e) { console.warn('eln', e); }
   for (const [ms, data] of elM) lightFix1(ms, data, elN, 'night'); for (const [ms] of elM) for (const m of ms) if (m.userData.el_day) m.geometry.setAttribute('elight', m.userData.el_day);
   return night = {t, g, rooms}; })().catch(e => { console.warn('esti fénytérkép', e); nightP = null; return null; })); }
 const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true; U.uLM2.value = U.uLM3.value = U.uGnd.value = black;
 function setNight(v){ v = !!(v && night); if ((U.uNight.value > 0.5) === v) return v; U.uNight.value = v ? 1 : 0; const t = v ? night.t : day.t, N = j.night || {max: j.max, gain: 1};
  U.uLM0.value = t[0]; U.uLM1.value = t[1]; U.uLM2.value = t[2] || black; U.uLM3.value = t[3] || black; U.uGnd.value = v ? night.g : black; U.uLMax.value = v ? N.max : j.max; U.uGain.value = v ? N.gain : j.gain; U.uGMax.value = N.gmax || N.max; if (N.amb) U.uGAmb.value.set(...N.amb);
  for (const [ms] of elM) for (const m of ms){ const a = m.userData[v ? 'el_night' : 'el_day']; if (a) m.geometry.setAttribute('elight', a); }
  if (small) for (const x of (v ? day.t : night.t)) x.dispose();   // a szemüvegen csak az egyik készlet marad a videómemóriában
  return v; }
 // esti ég: sötétkék átmenet, csillagok
 const nsky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: {st: {value: 1}},
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = vec4(p.xy, 0.0, p.w); }',
  fragmentShader: `varying vec3 d; uniform float st; float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  void main(){ vec3 n = normalize(d); float e = max(n.y, 0.0); vec3 c = mix(vec3(0.046, 0.060, 0.100), vec3(0.008, 0.013, 0.030), pow(e, 0.45)); c += vec3(0.045, 0.030, 0.017) * exp(-e * 9.0);
   if (st > 0.5 && n.y > 0.02){ vec3 q = n * 150.0, i = floor(q), f = fract(q) - 0.5; float r = h3(i); if (r > 0.988){ float s = smoothstep(0.30, 0.0, length(f)); c += s * smoothstep(0.02, 0.35, n.y) * (0.15 + 0.7 * h3(i + 3.0)) * mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.92, 0.8), h3(i + 9.0)); } }
   gl_FragColor = vec4(c, 1.0);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`})); nsky.frustumCulled = false; nsky.renderOrder = -1000; nsky.visible = false;
 return {loadNight, setNight, nightRooms: () => night && night.rooms, nsky, U, applyUV, patch, lightFix, sky, envTex: et, info: j, ROOMS, PMAX, loadRooms, roomAt, setRoom};
}
