// Tunde Lakehouse 3D – anyagrészletek (ARCHITECT v4.6, 2026-12-17; v4.16: fényes/matt PBR-tábla + fotótextúrák; v4.17: fürdőcsempe, kályhafal palakő, 2026-12-20)
// v4.16: a DESIGNER PBR-táblája (designer/vilagitas/3d-vilagitas-dekor-v1.md 7.) szerinti fényesség, és ha van tex/ fájl, triplanáris fotótextúra.
// A modellnek nincs UV-ja, ezért a mintát a világkoordinátából számolja a shader (triplanáris vetítés):
// függőleges homlokzati deszkák, teraszdeszkák illesztéssel, burkolat fugával, gyep- és kőtextúra, fa erezet.
// Olcsó, a Quest 3-on is elfut; minden anyagon egyszer fordul le.
export const KIND = {
 clad: [1, 0.14], cladwood: [1, 0.12], facade: [5, 1], facadeb: [5, 1],
 deck: [2, 0.145], deckz: [2, 0.145], deckj: [2, 0.145], decks: [2, 0.145], deckp: [14, 0.11], cedar: [5, 1], cedarb: [5, 1], cedarc: [5, 1],
 tile60: [3, 0.6], tiles: [3, 0.3], oattile: [3, 0.3], microcem: [7, 1], bathstone: [3, 0.6], ledgestone: [6, 1],
 grass: [4, 1], field: [4, 1],
 oak: [5, 1], oakfurn: [5, 1], hpl_oak: [5, 1], birch: [5, 1], door: [5, 1],
 stone: [6, 1], stonest: [6, 1], concrete: [6, 0.6], gravel: [8, 1], gravel2: [8, 1], plinth: [6, 0.6], slab: [6, 0.8],
 render: [7, 1], wallin: [7, 1], soil: [8, 0.7],
 // v4.8
 teak: [5, 1], aspen: [5, 1], textilene: [10, 0.008], papercord: [10, 0.012], denim: [11, 1], stoneheat: [6, 0.3], sandwall: [7, 1], oat: [7, 1], fencemesh: [9, 0.05], rattan: [9, 0.011], lombmag: [12, 1], bark: [6, 1], barkw: [6, 1], barkp: [6, 1], barkt: [6, 1], barks: [6, 1], limest: [6, 1], stumptop: [6, 1], stumpring: [6, 1], herbsoil: [8, 0.7], ceram: [6, 1], jute: [10, 0.012], wicker: [10, 0.02], rug: [10, 0.008],
 linen: [11, 1], linensand: [11, 1], boucle: [11, 1], wool: [11, 1], ncs_green: [11, 1], sage: [11, 1], weaver: [11, 1], paloma: [11, 1], sandcush: [11, 1], fabric2: [11, 1], greencord: [10, 0.006], bimini: [11, 1], boatdeck: [6, 0.5]
};
// v4.23: a teraszdeszkák iránya felületenként (radián; 99 = a tűzrakó padok körül sugárirányú lécek); DECKS: az erezet a deszka hosszában fut
export const ROT = {deckj: 166.8 * Math.PI / 180, decks: 157.2 * Math.PI / 180, deckp: 99};
export const DECKS = new Set(['deck', 'deckz', 'deckj', 'decks', 'deckp']);
export const GLSL = `
varying vec3 vWP; varying vec3 vWN;
uniform int uKind; uniform float uSz;
uniform sampler2D uTex; uniform float uTexS, uTexK, uTexR, uRot, uGx; uniform vec3 uTexMean;
vec3 triTex(vec3 P, vec3 N){ vec3 w = pow(abs(N), vec3(6.0)); w /= (w.x + w.y + w.z);
 vec3 c = vec3(0.0);
 if (w.x > 0.01) c += texture2D(uTex, P.zy / uTexS).rgb * w.x;
 if (w.y > 0.01) c += texture2D(uTex, (uGx > 0.5 ? P.xz : P.zx) / uTexS).rgb * w.y;
 if (w.z > 0.01) c += texture2D(uTex, P.xy / uTexS).rgb * w.z;
 return c; }
vec3 rotP(vec3 P, float r){ if (r > 90.0){ vec2 d = P.xz - vec2(-0.523, -6.0705); return vec3(length(d), P.y, atan(-d.y, -d.x) * 1.25); } float c = cos(r), s = sin(r); return vec3(P.x * c + P.z * s, P.y, P.z * c - P.x * s); }
vec3 rotN(vec3 P, vec3 N, float r){ float c = cos(r), s = sin(r); if (r > 90.0){ vec2 d = normalize(P.xz - vec2(-0.523, -6.0705)); c = d.x; s = d.y; } return vec3(N.x * c + N.z * s, N.y, N.z * c - N.x * s); }
float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
 return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return 0.5 * vn(p) + 0.3 * vn(p * 2.03 + 7.1) + 0.2 * vn(p * 4.1 + 3.3); }
vec3 detailMul(vec3 P, vec3 N){
 vec3 a = abs(N); bool floorish = a.y > 0.6; bool xwall = a.x > a.z;
 vec2 uv = floorish ? P.xz : vec2(xwall ? P.z : P.x, P.y);
 float m = 1.0;
 if (uKind == 1){ // függőleges deszka
  float u = uv.x / uSz, s = fract(u); float id = floor(u);
  float seam = smoothstep(0.0, 0.05, s) * smoothstep(1.0, 0.95, s);
  m = mix(0.72, 1.0, seam) * (0.9 + 0.18 * h1(id)) * (0.94 + 0.12 * fbm(vec2(u * 2.0, uv.y * 0.8)));
 } else if (uKind == 2 || uKind == 14){ // teraszdeszka
  vec2 q = floorish ? (a.x > 0.0 ? uv : uv) : uv;
  float u = q.y / uSz, s = fract(u), id = floor(u);
  float v = (q.x + h1(id) * 3.0) / 2.4, j = fract(v);
  float seam = smoothstep(0.0, 0.06, s) * smoothstep(1.0, 0.94, s) * (uKind == 14 ? 1.0 : smoothstep(0.0, 0.004, j) * smoothstep(1.0, 0.996, j));
  m = mix(0.62, 1.0, seam) * (0.88 + 0.2 * h1(id + floor(v) * 17.0)) * (0.93 + 0.12 * vn(vec2(q.x * 3.0, u * 4.0)));
 } else if (uKind == 3){ // burkolat fugával
  vec2 g = uv / uSz, f = fract(g), id = floor(g);
  float gr = smoothstep(0.0, 0.012 / uSz * 0.6, f.x) * smoothstep(1.0, 1.0 - 0.012 / uSz * 0.6, f.x) * smoothstep(0.0, 0.012 / uSz * 0.6, f.y) * smoothstep(1.0, 1.0 - 0.012 / uSz * 0.6, f.y);
  m = mix(0.7, 1.0, gr) * (0.95 + 0.08 * h2(id)) * (0.96 + 0.06 * vn(uv * 6.0));
 } else if (uKind == 4){ // gyep
  m = (0.74 + 0.4 * fbm(P.xz * 0.35)) * (0.84 + 0.3 * vn(P.xz * 9.0)) * (0.92 + 0.12 * vn(P.xz * 45.0));
 } else if (uKind == 5){ // fa erezet
  float along = (a.y > 0.6) ? P.x : P.y; float across = (a.y > 0.6) ? P.z : (xwall ? P.z : P.x);
  m = 0.9 + 0.1 * sin(across * 90.0 + 6.0 * fbm(vec2(across * 6.0, along * 1.5))) * 0.8 + 0.08 * (vn(vec2(across * 30.0, along * 2.0)) - 0.5);
 } else if (uKind == 6){ // kő, beton
  m = (0.88 + 0.2 * fbm(uv * 1.5 / uSz)) * (0.94 + 0.1 * vn(uv * 25.0));
 } else if (uKind == 7){ // vakolat
  m = 0.95 + 0.07 * fbm(uv * 3.0);
 } else if (uKind == 8){ // kavics, föld
  m = (0.75 + 0.4 * vn(P.xz * 38.0 / uSz)) * (0.9 + 0.15 * vn(P.xz * 4.0));
 } else if (uKind == 10){ // fonat, juta, kord
  vec2 g = uv / uSz; float w = sin(g.x * 3.1416) * sin(g.y * 3.1416);
  m = 0.82 + 0.18 * abs(w) + 0.06 * (vn(uv * 40.0) - 0.5);
 } else if (uKind == 11){ // textil: finom szövés és gyűrődés
  m = (0.94 + 0.08 * fbm(uv * 9.0)) * (0.97 + 0.04 * sin(uv.x * 900.0) * sin(uv.y * 900.0));
 }
 if (uKind == 12){ vec2 q = floorish ? P.xz : vec2(P.x + P.z, P.y); float a1 = vn(q * 17.0), b1 = vn(q * 41.0 + 3.7); m = 0.34 + 1.4 * smoothstep(0.42, 0.95, a1 * 0.55 + b1 * 0.5); }
 else if (uKind == 13){ vec2 q = vec2((P.x + P.z) * 0.7 + 0.03 * fbm(P.xy * 2.0), P.y); float r1 = abs(vn(vec2(q.x * 22.0, q.y * 2.6)) - 0.5) * 2.0; m = (0.42 + 0.75 * smoothstep(0.05, 0.6, r1)) * (0.8 + 0.4 * vn(vec2(q.x * 60.0, q.y * 14.0))) * (0.85 + 0.3 * fbm(P.xy * 0.8)); }
 return vec3(m);
}
`;
// v4.8: drótfonat (rombusz 5 cm): a szálakon kívül eldobott pixel; távolról rácsos áttetszés
const MESH = ` { vec3 aN = abs(normalize(vWN)); vec2 q = vec2(aN.x > aN.z ? vWP.z : vWP.x, vWP.y) / uSz;
 vec2 d = vec2(q.x + q.y, q.x - q.y) * 0.7071; vec2 fw = max(fwidth(d), vec2(1e-4));
 if (uSz > 0.03){   // v4.22 kerítésháló: pontos területi lefedettség (a drót szélessége a pixelre átlagolva) – távolról egyenletes fátyol, nincs szemcse
  const float w = 0.045; vec2 a = d + 0.5 - fw * 0.5, b = d + 0.5 + fw * 0.5;
  vec2 c = ((floor(b) - floor(a)) * 2.0 * w + clamp(fract(b) - 0.5, -w, w) - clamp(fract(a) - 0.5, -w, w)) / fw;
  diffuseColor.a = clamp(1.0 - (1.0 - c.x) * (1.0 - c.y), 0.0, 1.0); if (diffuseColor.a < 0.01) discard; }
 else { vec2 f = abs(fract(d) - 0.5); float w = 0.2; float cov = max(smoothstep(w + fw.x, w, 0.5 - f.x), smoothstep(w + fw.y, w, 0.5 - f.y));
  if (max(fw.x, fw.y) <= 0.22 && cov < 0.5) discard; } } `;
// v4.16 fényes/matt: [roughness, metalness, envMapIntensity]; null = marad a modell értéke
const GLOSS = {
 tile60: [0.62, 0, 1.0], oattile: [0.28, 0, 1.6], bathstone: [0.5, 0, 1.2], ledgestone: [0.75, 0, 1.0], tiles: [0.7, 0, 1], microcem: [0.62, 0, 1.2],
 oak: [0.55, 0, 1.0], oakfurn: [0.5, 0, 1.1], hpl_oak: [0.5, 0, 1.1], birch: [0.6, 0, 1], door: [0.7, 0, 1], teak: [0.55, 0, 1],
 blackglass: [0.07, 0, 2.5], sanitary: [0.15, 0, 2.0], ceramic: [0.28, 0, 1.8], mug: [0.3, 0, 1.6], mirror: [0.02, 1, 3],
 chrome: [0.07, 1, 3.0], steel: [0.32, 1, 2.0], brass: [0.28, 1, 2.0], alu: [0.42, 0.8, 1.5], blacksteel: [0.55, 0.6, 1.2],
 cognac: [0.45, 0, 1.3], stone: [0.5, 0, 1.3], stonest: [0.75, 0, 1], concrete: [0.88, 0, 1], slab: [0.82, 0, 1],
 deck: [0.78, 0, 1], deckz: [0.78, 0, 1], deckj: [0.78, 0, 1], decks: [0.78, 0, 1], deckp: [0.78, 0, 1], cedar: [0.6, 0, 1], cedarb: [0.6, 0, 1], cedarc: [0.6, 0, 1], greydoor: [0.5, 0, 1], clad: [0.8, 0, 1], cladwood: [0.8, 0, 1], facade: [0.8, 0, 1], facadeb: [0.8, 0, 1], plinth: [0.75, 0, 1], render: [0.92, 0, 1],
 wallin: [0.9, 0, 1], sandwall: [0.9, 0, 1], paintA: [0.9, 0, 1], paintB: [0.9, 0, 1], paintC: [0.9, 0, 1],
 tv: [0.12, 0, 2.0], pv: [0.12, 0.2, 2.0], tesla_w: [0.15, 0.3, 2.5], ranger_g: [0.22, 0.5, 2.2], tint: [0.05, 0.3, 2.5],
 rim: [0.25, 0.9, 2], carwhite: [0.18, 0.35, 2.2], cargrey: [0.2, 0.1, 2.2], carglass: [0.04, 0, 2.5], headl: [0.06, 0.3, 2.5], wheelg: [0.32, 0.7, 1.8], galv: [0.42, 0.85, 1.6], spashell: [0.14, 0, 1.8], antr: [0.55, 0.1, 1.1], white_hull: [0.2, 0, 2], poolwater: [0.05, 0, 2], spawater: [0.08, 0, 2], darkm: [0.5, 0.3, 1.2]
};
// fotótextúrák (CC0) a tex/ mappában: [fájl, minta mérete m-ben, erősség 0–1]
export const TEX = {
 // belső – DESIGNER 3d-texturak-v1.md (2026-12-20)
 oak: ['wood_floor.jpg', 1.6, 0.45], oakfurn: ['wood_fine.jpg', 1.2, 0.35], hpl_oak: ['wood_fine.jpg', 1.2, 0.25], birch: ['plywood.jpg', 1.25, 0.35],
 door: ['wood_fine.jpg', 1.4, 0.3], teak: ['wood_fine.jpg', 0.9, 0.45], aspen: ['wood_fine.jpg', 1.1, 0.35],
 tile60: ['limestone.jpg', 1.5, 0.25], tiles: ['limestone.jpg', 1.2, 0.25], microcem: ['limestone.jpg', 2.0, 0.4],
 wallin: ['roller.jpg', 0.5, 0.55], sandwall: ['roller.jpg', 0.5, 0.55],
 stone: ['soapstone.jpg', 0.6, 0.4], bathstone: ['limestone.jpg', 1.5, 0.25], ledgestone: ['ledgestone.jpg', 0.9, 0.45], linen: ['linen.jpg', 0.15, 0.3], linensand: ['linen.jpg', 0.15, 0.3],
 // kert – GARDENER 3d-texturak-kert-v1.md (2026-12-20)
 deck: ['wood_deck.jpg', 1.2, 0.45], deckz: ['wood_deck.jpg', 1.2, 0.45], deckj: ['wood_deck.jpg', 1.2, 0.45], decks: ['wood_deck.jpg', 1.2, 0.45], deckp: ['wood_deck.jpg', 1.2, 0.45],
 cedar: ['wood_fine.jpg', 0.9, 0.7], cedarb: ['wood_fine.jpg', 1.0, 0.7], cedarc: ['wood_fine.jpg', 1.1, 0.7], clad: ['wood_clad.jpg', 1.0, 0.5], cladwood: ['wood_weath.jpg', 1.24, 0.85], facade: ['wood_weath.jpg', 1.24, 1.0], facadeb: ['wood_weath.jpg', 1.13, 1.0],
 bark: ['bark_b.jpg', 1.5, 0.95], barkw: ['bark_b.jpg', 1.7, 0.95], barkp: ['bark_p.jpg', 0.8, 0.9], barkt: ['bark_t.jpg', 0.7, 0.85], barks: ['bark_s.jpg', 1.2, 0.4], limest: ['limestone.jpg', 0.9, 0.8], ceram: ['concrete_fine.jpg', 0.8, 0.35],
 concrete: ['concrete.jpg', 1.5, 0.35], plinth: ['concrete.jpg', 1.5, 0.3], slab: ['concrete_fine.jpg', 1.0, 0.4], render: ['plaster.jpg', 2.0, 0.5],
 stonest: ['stone_rough.jpg', 1.0, 0.55], boatdeck: ['concrete.jpg', 2.0, 0.4],
 herbsoil: ['soil.jpg', 1.0, 0.9], stumptop: ['wood_fine.jpg', 0.5, 0.3], stumpring: ['wood_fine.jpg', 0.5, 0.3],
 gravel: ['gravel.jpg', 0.8, 0.7], gravel2: ['gravel.jpg', 0.8, 0.7], soil: ['mulch.jpg', 1.5, 0.5], grass: ['grass.jpg', 2.5, 0.35], field: ['grass.jpg', 4.0, 0.35]
};
export const NOISE_KINDS = new Set([4, 5, 6, 7, 8]);   // ezeknél fotótextúra esetén a számolt zaj kimarad
export async function applyDetail(THREE, meshes, opt = {}){
 const done = new WeakSet();
 const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
 const texCache = {}, loader = new THREE.TextureLoader(), maxA = opt.renderer ? opt.renderer.capabilities.getMaxAnisotropy() : 4;
 const want = opt.noTex ? [] : [...new Set(meshes.map(m => TEX[m.userData.mat] && TEX[m.userData.mat][0]).filter(Boolean))];
 await Promise.all(want.map(f => loader.loadAsync('tex/' + f).then(t => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxA);
  // átlagszín: a fotó csak mintát ad, a tervezett színt megtartjuk
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.drawImage(t.image, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4){ r += (d[i] / 255) ** 2.2; gg += (d[i + 1] / 255) ** 2.2; b += (d[i + 2] / 255) ** 2.2; }
  t.userData.mean = new THREE.Vector3(r / 256, gg / 256, b / 256); texCache[f] = t;
 }).catch(() => {})));
 for (const m of meshes){
  const mt = m.material, name = m.userData.mat, k = KIND[name], gl = GLOSS[name];
  if (!mt || done.has(mt) || !mt.isMeshStandardMaterial) continue; done.add(mt);
  if (gl){ mt.roughness = gl[0]; mt.metalness = gl[1]; mt.envMapIntensity = gl[2]; mt.needsUpdate = true; }
  if (!k) continue;
  const tx = TEX[name] && texCache[TEX[name][0]], useTex = !!tx && k[0] !== 9;
  mt.onBeforeCompile = sh => {
   sh.uniforms.uKind = {value: k[0]}; sh.uniforms.uSz = {value: k[1]};
   sh.uniforms.uTex = {value: useTex ? tx : white}; sh.uniforms.uTexS = {value: useTex ? TEX[name][1] : 1};
   sh.uniforms.uTexK = {value: useTex ? TEX[name][2] : 0}; sh.uniforms.uTexMean = {value: useTex ? tx.userData.mean : new THREE.Vector3(1, 1, 1)};
   sh.uniforms.uRot = {value: ROT[name] || 0}; sh.uniforms.uGx = {value: DECKS.has(name) ? 1 : 0};
   sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
   const proc = (useTex && NOISE_KINDS.has(k[0])) ? '' : ' diffuseColor.rgb *= uRot == 0.0 ? detailMul(vWP, normalize(vWN)) : detailMul(rotP(vWP, uRot), rotN(vWP, normalize(vWN), uRot));';
   const tex = useTex ? ` vec3 tP = vWP; if (uKind == 3){ vec2 tid = floor((abs(vWN.y) > 0.6 ? vWP.xz : vWP.xy) / uSz); tP += vec3(h2(tid) * 7.0, h2(tid + 1.7) * 7.0, h2(tid + 3.1) * 7.0); }
 vec3 tC = uRot == 0.0 ? triTex(tP, normalize(vWN)) : triTex(rotP(tP, uRot), rotN(tP, normalize(vWN), uRot)); vec3 tR = clamp(tC / max(uTexMean, vec3(0.02)), 0.0, 2.5);
 diffuseColor.rgb *= mix(vec3(1.0), tR, uTexK); float tL = dot(tR, vec3(0.3, 0.59, 0.11));` : '';
   sh.fragmentShader = GLSL + sh.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n' + (k[0] === 9 ? MESH : tex + proc));
   if (useTex) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>',
    '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * mix(1.0, 1.35 - 0.35 * tL, 0.6 * uTexK), 0.03, 1.0);');
  };
  if (k[0] === 9) mt.side = THREE.DoubleSide;
  if (name === 'fencemesh'){ mt.transparent = true; mt.depthWrite = false; }
  mt.customProgramCacheKey = () => 'tlhd' + k[0] + '_' + k[1] + (useTex ? '_t' + TEX[name][0] : '');
  mt.needsUpdate = true;
 }
}
