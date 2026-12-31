// Tunde Lakehouse 3D – rögzített, előre kiszámolt nappali fény (ARCHITECT v4.18 próba: nappali-konyha-előtér, 2026-12-31)
// bake/uv.json + uv.bin : a model.json hálóihoz tartozó második UV (fénytérkép); a model.json nem változik.
// bake/lm.jpg           : fénytérkép (Cycles, július 15. 15:00, direkt + szórt fény, 1/2.2 gammával, LM.max szorzóval)
// bake/sky.jpg, env.png : fotózott ég (Poly Haven kloofendal_48d_partly_cloudy_puresky, CC0), a napot a valódi irányba forgatva
// Kikapcsolva (uBake = 0) minden anyag pontosan a v4.17-es, valós idejű megvilágítást adja.
const NOR = { // domborzat: [fájl, minta mérete m-ben, erősség]
 oak: ['n_wood_floor.jpg', 1.6, 0.7], oakfurn: ['n_oak.jpg', 1.2, 0.6], hpl_oak: ['n_oak.jpg', 1.2, 0.4], birch: ['n_plywood.jpg', 1.25, 0.4], teak: ['n_oak.jpg', 0.9, 0.7], door: ['n_oak.jpg', 1.4, 0.4],
 tile60: ['n_plaster.jpg', 1.5, 0.35], bathstone: ['n_plaster.jpg', 1.5, 0.3], microcem: ['n_plaster.jpg', 2.0, 0.5], wallin: ['n_plaster.jpg', 1.6, 0.45], render: ['n_plaster.jpg', 1.6, 0.8],
 stone: ['n_marble.jpg', 0.6, 0.6], ledgestone: ['n_slate.jpg', 0.9, 1.3],
 linen: ['n_linen.jpg', 0.18, 0.8], linensand: ['n_linen.jpg', 0.18, 0.7], fabric2: ['n_linen.jpg', 0.18, 0.8], sandcush: ['n_linen.jpg', 0.2, 0.8],
 ncs_green: ['n_cord.jpg', 0.32, 1.7], boucle: ['n_boucle.jpg', 0.3, 1.2], wool: ['n_fleece.jpg', 0.25, 1.0], rug: ['n_carpet.jpg', 0.6, 1.0], cognac: ['n_leather.jpg', 0.35, 0.7]
};
const DIF = {ncs_green: ['d_cord.jpg', 0.32, 0.55], boucle: ['d_boucle.jpg', 0.3, 0.5]};
const BOX = {a: [-0.05, 0.6, 1.5], b: [7.05, 3.45, 8.42]};                         // a sütött zóna
const PROBE = {a: [0.05, 0.7, 1.55], b: [6.6, 3.2, 7.2], c: [3.3, 1.95, 3.4]};       // tükröződés: a szoba doboza és a felvétel helye
const WIN = [3.5, 2.0, 1.2];                                                           // a fő fényirány (É-i üvegfal közepe)

export async function loadBake(THREE, renderer){
 const j = await (await fetch('bake/uv.json')).json(), buf = await (await fetch('bake/uv.bin')).arrayBuffer();
 const tl = new THREE.TextureLoader(), byName = new Map(j.meshes.map(m => [m.name, m]));
 const one = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); one.needsUpdate = true;
 const maxA = Math.min(8, renderer.capabilities.getMaxAnisotropy());
 const U = {uBake: {value: 0}, uGain: {value: j.gain}, uLMax: {value: j.max}, uLM: {value: null}, uRoom: {value: null}, uRoomI: {value: 0},
  uBA: {value: new THREE.Vector3(...BOX.a)}, uBB: {value: new THREE.Vector3(...BOX.b)}, uPA: {value: new THREE.Vector3(...PROBE.a)}, uPB: {value: new THREE.Vector3(...PROBE.b)}, uPC: {value: new THREE.Vector3(...PROBE.c)}, uWin: {value: new THREE.Vector3(...WIN)}};
 const lm = await tl.loadAsync('bake/lm.jpg'); lm.flipY = true; lm.colorSpace = THREE.NoColorSpace; lm.anisotropy = 4; U.uLM.value = lm;
 const tex = {}, need = [...new Set([...Object.values(NOR), ...Object.values(DIF)].map(x => x[0]))];
 await Promise.all(need.map(f => tl.loadAsync('tex/' + f).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxA; t.colorSpace = f[0] === 'd' ? THREE.SRGBColorSpace : THREE.NoColorSpace; tex[f] = t; }).catch(() => {})));

 // a fénytérkép-UV felvitele: az érintett háromszögek saját csúcsokat kapnak (a BVH építése ELŐTT kell hívni)
 function applyUV(m){
  const h = byName.get(m.userData.bakeName); if (!h) return false; const g = m.geometry;
  if (g.attributes.position.count !== h.vc || g.index.count !== h.ic){ console.warn('bake: a modell megváltozott, fénytérkép kihagyva', h.name); return false; }
  let o = h.o; const vs = new Uint32Array(buf, o, h.nv); o += 4 * h.nv; const uv = new Uint16Array(buf, o, 2 * h.nv); o += 4 * h.nv; const ti = new Uint32Array(buf, o, h.nt); o += 4 * h.nt; const F = new Uint32Array(buf, o, 3 * h.nt);
  for (const [n, at] of Object.entries(g.attributes)){ const s = at.itemSize, src = at.array, st = at.isInterleavedBufferAttribute ? null : src; if (!st) { console.warn('bake: interleaved'); return false; }
   const a = new src.constructor((h.vc + h.nv) * s); a.set(src); for (let i = 0; i < h.nv; i++) for (let k = 0; k < s; k++) a[(h.vc + i) * s + k] = src[vs[i] * s + k];
   g.setAttribute(n, new THREE.BufferAttribute(a, s, at.normalized)); }
  const L = new Float32Array((h.vc + h.nv) * 2); for (let i = 0; i < 2 * h.nv; i++) L[2 * h.vc + i] = 1 + uv[i] / 65535;   // 0 = nincs fénytérkép (az attribútum nélküli hálóknál is)
  g.setAttribute('lmuv', new THREE.BufferAttribute(L, 2));
  const ix = new Uint32Array(g.index.array); for (let t = 0; t < h.nt; t++) for (let k = 0; k < 3; k++) ix[3 * ti[t] + k] = h.vc + F[3 * t + k];
  g.setIndex(new THREE.BufferAttribute(ix, 1)); return true;
 }
 const VPARS = 'attribute vec2 lmuv; varying vec2 vLU; varying vec3 vBP;\n';
 const FPARS = `varying vec2 vLU; varying vec3 vBP; uniform float uBake, uGain, uLMax, uRoomI, uNorS, uNorK, uDifS, uDifK; uniform sampler2D uLM, uNor, uDif; uniform vec3 uDifM;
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
bool bIn(vec3 p){ return all(greaterThan(p, uBA)) && all(lessThan(p, uBB)); }
`;
 const rep = (s, a, b) => { if (!s.includes(a)) console.warn('bake shader: hiányzik', a); return s.replace(a, b); };
 function patch(mt, name){
  if (!mt.isMeshStandardMaterial || mt.userData.bakePatched) return; mt.userData.bakePatched = true;
  const n = NOR[name] && tex[NOR[name][0]] ? NOR[name] : null, d = DIF[name] && tex[DIF[name][0]] ? DIF[name] : null, glass = name === 'glass', tile = name === 'tile60', leaf = name.startsWith('leaf') || name === 'plant';
  const prev = mt.onBeforeCompile, pkey = mt.customProgramCacheKey ? mt.customProgramCacheKey.call(mt) : '';
  let mean = null; if (d){ const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(tex[d[0]].image, 0, 0, 8, 8); const p = x.getImageData(0, 0, 8, 8).data; mean = new THREE.Vector3(); for (let i = 0; i < p.length; i += 4) mean.add(new THREE.Vector3((p[i] / 255) ** 2.2, (p[i + 1] / 255) ** 2.2, (p[i + 2] / 255) ** 2.2)); mean.divideScalar(p.length / 4); }
  mt.onBeforeCompile = (sh, r) => {
   prev && prev.call(mt, sh, r);
   Object.assign(sh.uniforms, U, {uNor: {value: n ? tex[n[0]] : one}, uNorS: {value: n ? n[1] : 1}, uNorK: {value: n ? n[2] : 0}, uDif: {value: d ? tex[d[0]] : one}, uDifS: {value: d ? d[1] : 1}, uDifK: {value: d ? d[2] : 0}, uDifM: {value: mean || new THREE.Vector3(1, 1, 1)}});
   sh.vertexShader = VPARS + rep(sh.vertexShader, '#include <project_vertex>', ' vLU = lmuv; vBP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
   let f = FPARS + sh.fragmentShader;
   f = rep(f, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 bool bkIn = uBake > 0.5 && bIn(vBP); bool bk = bkIn && vLU.x > 0.9; float bkD = 1.0;
 ${glass ? 'bool bkG = uBake > 0.5 && bIn(cameraPosition);' : ''}
 ${n || d ? `if (uBake > 0.5){ vec3 nW = transformNormalByInverseViewMatrix(normal, viewMatrix); vec3 bP = vBP;
  ${tile ? 'vec2 tid = floor(vBP.xz / 0.6); bP += vec3(bh2(tid), bh2(tid + 1.7), bh2(tid + 3.1)) * 7.0;' : ''}
  ${d ? 'diffuseColor.rgb *= mix(vec3(1.0), clamp(bDif(bP, nW) / uDifM, 0.0, 2.5), uDifK);' : ''}
  ${n ? `vec3 nP = bNor(bP, nW); vec3 wl = normalize(uWin - vBP); bkD = clamp((1.0 + 0.85 * dot(nP, wl)) / (1.0 + 0.85 * dot(nW, wl)), 0.35, 1.9);
  normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);` : ''} }` : ''}`);
   f = rep(f, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>
 if (${glass ? 'bk || bkG' : 'bk'}){
  vec3 rV = reflect(-geometryViewDir, geometryNormal); rV = normalize(mix(rV, geometryNormal, pow4(material.roughness)));
  rV = transformDirectionByInverseViewMatrix(rV, viewMatrix);
  vec3 pP = clamp(vBP, uPA + 0.02, uPB - 0.02), iv = 1.0 / (rV + step(abs(rV), vec3(1e-5)) * 1e-5);   // dobozvetített tükröződés
  vec3 t2 = max((uPA - pP) * iv, (uPB - pP) * iv); rV = pP + rV * min(min(t2.x, t2.y), t2.z) - uPC;
  radiance = textureLod(uRoom, rV, roughnessToMip(material.roughness)).rgb * uRoomI;
  ${glass ? '' : `vec3 lmT = pow(texture2D(uLM, vLU - 1.0).rgb, vec3(2.2)) * uLMax * uGain; float lmL = dot(lmT, vec3(0.3, 0.59, 0.11));
  reflectedLight.directDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0);
  irradiance = vec3(0.0); iblIrradiance = lmT * PI * bkD; radiance *= smoothstep(0.0, 0.22, lmL);`}
 }`);
   sh.fragmentShader = f;
  };
  mt.customProgramCacheKey = () => 'bk1|' + pkey + '|' + (n ? 'n' : '') + (d ? 'd' : '') + (glass ? 'g' : '') + (tile ? 't' : '');
  mt.needsUpdate = true;
 }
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
 return {U, applyUV, patch, sky, envTex: et, probe: PROBE, info: j};
}
