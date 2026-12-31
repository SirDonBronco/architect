// Tunde Lakehouse 3D v4.19 – levélkártyás növényzet (gen/plants.py → plants/cards.bin, gen/atlas.py → plants/atlas.webp)
// Egy anyag, rétegenként egy összevont háló; az _obj tárgyszám miatt a szerkesztő ugyanúgy kezeli, mint a modell többi részét.
export async function loadPlants(THREE, liveT, reduce){
 const [j, buf, tex] = await Promise.all([fetch('plants/cards.json').then(r => r.json()), fetch('plants/cards.bin').then(r => r.arrayBuffer()), new THREE.TextureLoader().loadAsync('plants/atlas.webp')]);
 const n = j.n; let o = 0; const take = (T, k) => { const a = new T(buf, o, n * k); o += n * k * T.BYTES_PER_ELEMENT; return a; };
 const B = take(Float32Array, 3), G = take(Uint16Array, 7), O = take(Uint16Array, 1), N = take(Int8Array, 3), C = take(Uint8Array, 3), W = take(Uint8Array, 2), S = take(Uint8Array, 2), hf = THREE.DataUtils.fromHalfFloat;
 tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
 const uW = {value: reduce ? 0 : 1};
 const mt = new THREE.MeshStandardMaterial({map: tex, alphaTest: 0.42, alphaToCoverage: true, vertexColors: true, side: THREE.DoubleSide, roughness: 0.78, metalness: 0, envMapIntensity: 0.9});
 mt.onBeforeCompile = sh => { sh.uniforms.uTime = liveT; sh.uniforms.uWind = uW;
  sh.vertexShader = 'attribute float wnd; uniform float uTime, uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 if (wnd > 0.0){ float g = 0.6 + 0.4 * sin(uTime * 0.37 + position.x * 0.12 + position.z * 0.09); vec2 q = vec2(sin(uTime * 1.25 + position.x * 0.9 + position.y * 0.35) + 0.4 * sin(uTime * 3.1 + position.z * 2.7), cos(uTime * 1.05 + position.z * 0.8 + position.y * 0.3) + 0.4 * sin(uTime * 2.7 + position.x * 3.1)); transformed.xz += uWind * wnd * g * 0.055 * q; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 { vec2 tx = vMapUv * 2048.0; float l = max(0.0, 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx))))); diffuseColor.a *= 1.0 + 0.17 * min(l, 5.0); }`)
   .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };   // a lomb egészének merőlegese: a kártya hátoldala sem fordul el
 mt.customProgramCacheKey = () => 'lomb1';
 const out = [];
 j.tags.forEach((tags, ti) => {
  let nv = 0, nt = 0; for (let i = 0; i < n; i++) if (S[2 * i] === ti){ const s = S[2 * i + 1]; nv += 2 * (s + 1); nt += 2 * s; } if (!nv) return;
  const P = new Float32Array(nv * 3), Nn = new Int8Array(nv * 3), U = new Float32Array(nv * 2), K = new Uint8Array(nv * 3), Wd = new Uint8Array(nv), Ob = new Float32Array(nv), I = new Uint32Array(nt * 3), cards = []; let v = 0, t = 0;
  for (let i = 0; i < n; i++){ if (S[2 * i] !== ti) continue; cards.push(v); const s = S[2 * i + 1], g = []; for (let k = 0; k < 7; k++) g.push(hf(G[7 * i + k])); let c = W[2 * i], x0, y0, sz = 0.25;
   if (c >= 16){ c -= 16; sz = 0.125; x0 = 0.75 + 0.125 * (c % 2); y0 = 0.75 + 0.125 * (c >> 1); } else { x0 = 0.25 * (c % 4); y0 = 0.25 * (c >> 2); } const e = 0.0012;
   for (let r = 0; r <= s; r++) for (let q = 0; q < 2; q++){ const f = r / s, z = q ? 1 : -1;
    P[3 * v] = B[3 * i] + z * g[0] + f * g[3]; P[3 * v + 1] = B[3 * i + 1] + z * g[1] + f * g[4] - f * f * g[6]; P[3 * v + 2] = B[3 * i + 2] + z * g[2] + f * g[5];
    U[2 * v] = x0 + (q ? sz - e : e); U[2 * v + 1] = y0 + e + f * (sz - 2 * e); for (let k = 0; k < 3; k++){ Nn[3 * v + k] = N[3 * i + k]; K[3 * v + k] = C[3 * i + k]; } Wd[v] = f * f * W[2 * i + 1]; Ob[v] = O[i];
    if (r < s && !q){ I[t++] = v; I[t++] = v + 1; I[t++] = v + 3; I[t++] = v; I[t++] = v + 3; I[t++] = v + 2; } v++; } }
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(P, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(Nn, 3, true)); ge.setAttribute('uv', new THREE.BufferAttribute(U, 2)); ge.setAttribute('color', new THREE.BufferAttribute(K, 3, true)); ge.setAttribute('wnd', new THREE.BufferAttribute(Wd, 1, true)); ge.setAttribute('_obj', new THREE.BufferAttribute(Ob, 1)); ge.setIndex(new THREE.BufferAttribute(I, 1));
  const m = new THREE.Mesh(ge, mt); m.name = 'L_' + tags + '__leafcard'; m.userData = {tags: tags.split('+'), mat: 'leafcard', cards}; m.castShadow = m.receiveShadow = true; m.renderOrder = 1; out.push(m); });
 mt.color.setScalar(1.99);   // a színszorzó 128 = 1,0
 return out;
}
