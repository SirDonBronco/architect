// Tunde Lakehouse 3D – anyagrészletek textúrafájlok nélkül (ARCHITECT v4.6, 2026-12-17)
// A modellnek nincs UV-ja, ezért a mintát a világkoordinátából számolja a shader (triplanáris vetítés):
// függőleges homlokzati deszkák, teraszdeszkák illesztéssel, burkolat fugával, gyep- és kőtextúra, fa erezet.
// Olcsó, a Quest 3-on is elfut; minden anyagon egyszer fordul le.
const KIND = {
 clad: [1, 0.14], cladwood: [1, 0.12],
 deck: [2, 0.145], deckz: [2, 0.145],
 tile60: [3, 0.6], tiles: [3, 0.3], oattile: [3, 0.3], microcem: [7, 1],
 grass: [4, 1], field: [4, 1],
 oak: [5, 1], oakfurn: [5, 1], hpl_oak: [5, 1], birch: [5, 1], door: [5, 1],
 stone: [6, 1], stonest: [6, 1], concrete: [6, 0.6], gravel: [8, 1], gravel2: [8, 1], plinth: [6, 0.6], slab: [6, 0.8],
 render: [7, 1], wallin: [7, 1], soil: [8, 0.7],
 // v4.8
 teak: [5, 1], sandwall: [7, 1], oat: [7, 1], fencemesh: [9, 0.05], jute: [10, 0.012], wicker: [10, 0.02], rug: [10, 0.008],
 linen: [11, 1], linensand: [11, 1], boucle: [11, 1], wool: [11, 1], ncs_green: [11, 1], sandcush: [11, 1], fabric2: [11, 1], greencord: [10, 0.006], bimini: [11, 1], boatdeck: [6, 0.5]
};
const GLSL = `
varying vec3 vWP; varying vec3 vWN;
uniform int uKind; uniform float uSz;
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
 } else if (uKind == 2){ // teraszdeszka
  vec2 q = floorish ? (a.x > 0.0 ? uv : uv) : uv;
  float u = q.y / uSz, s = fract(u), id = floor(u);
  float v = (q.x + h1(id) * 3.0) / 2.4, j = fract(v);
  float seam = smoothstep(0.0, 0.06, s) * smoothstep(1.0, 0.94, s) * smoothstep(0.0, 0.004, j) * smoothstep(1.0, 0.996, j);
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
 return vec3(m);
}
`;
// v4.8: drótfonat (rombusz 5 cm): a szálakon kívül eldobott pixel; távolról rácsos áttetszés
const MESH = ` { vec3 aN = abs(normalize(vWN)); vec2 q = vec2(aN.x > aN.z ? vWP.z : vWP.x, vWP.y) / uSz;
 vec2 d = vec2(q.x + q.y, q.x - q.y) * 0.7071; vec2 f = abs(fract(d) - 0.5); vec2 fw = fwidth(d);
 float w = 0.06; float cov = max(smoothstep(w + fw.x, w, 0.5 - f.x), smoothstep(w + fw.y, w, 0.5 - f.y));
 if (max(fw.x, fw.y) > 0.35){ float r = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); if (r > 0.22) discard; }
 else if (cov < 0.5) discard; } `;
export function applyDetail(THREE, meshes){
 const done = new WeakSet();
 for (const m of meshes){
  const mt = m.material, k = KIND[m.userData.mat];
  if (!k || !mt || done.has(mt) || !mt.isMeshStandardMaterial) continue; done.add(mt);
  mt.onBeforeCompile = sh => {
   sh.uniforms.uKind = {value: k[0]}; sh.uniforms.uSz = {value: k[1]};
   sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
   sh.fragmentShader = GLSL + sh.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n' + (k[0] === 9 ? MESH : ' diffuseColor.rgb *= detailMul(vWP, normalize(vWN));'));
  };
  if (k[0] === 9) mt.side = THREE.DoubleSide;
  mt.customProgramCacheKey = () => 'tlhd' + k[0] + '_' + k[1];
  mt.needsUpdate = true;
 }
}
