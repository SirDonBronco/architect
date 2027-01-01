// Tunde Lakehouse 3D – napszakfüggő bel- és kültéri világítás (ARCHITECT v4.8, 2026-12-18)
// DESIGNER 3d-vilagitas-dekor-v1 + GARDENER 3d-vilagitas-novenyek-v1 kapcsolási logikája.
// A lámpatestek a lights.json-ból jönnek (x, y = abszolút magasság, z). Egy kis, állandó méretű PointLight-készlet
// mindig a kamerához legközelebbi égő lámpákra kerül (nincs shader-újrafordítás); a többi lámpa izzó felületként,
// a kerti oszloplámpák fénytócsaként jelennek meg. Árnyékot a lámpák nem vetnek (Quest 3-on is fut).
const NIGHT_IN = new Set(['hall', 'stairs', 'hall1']);            // éjszakai tájékozódó fény 10 %
const MORNING_IN = new Set(['island', 'spots', 'coffee', 'bath0', 'bath1']);   // reggel 70 %
export async function initLights({THREE, scene, camera, meshes, frameHooks, renderer, poolSize}){
 let L; try { L = await (await fetch('lights.json')).json(); } catch (e) { console.warn('lights.json', e); return null; }
 const all = [...L.interior.map(l => ({...l, side: 'in'})), ...L.exterior.map(l => ({...l, side: 'out'}))];
 for (const l of all){ l.level = 0; l.pos = new THREE.Vector3(...l.p); l.col = new THREE.Color(l.c); }
 // izzó anyagok
 const EM = {lampw: [], ricepaper: [], shade: [], ledw: [], lampo: [], ledstrip: [], fire: []};
 const seen = new Set();
 for (const m of meshes){ const k = m.userData.mat; if (!(k in EM) || seen.has(m.material)) continue; seen.add(m.material); EM[k].push(m.material);
  if (k === 'ricepaper' || k === 'shade'){ m.material.emissive = new THREE.Color(k === 'shade' ? 0xffb77a : 0xffd9a8); }
  if (k === 'ledstrip') m.material.emissive = new THREE.Color(0xffc98a), m.material.emissiveIntensity = 0;   // v4.26: lépcsőfokok LED-csíkja
  m.castShadow = m.castShadow && k !== 'lampw' && k !== 'ledw' && k !== 'lampo'; }
 // pontfény-készlet
 const N = Math.min(poolSize || 8, renderer && renderer.capabilities && renderer.capabilities.isWebGL2 ? 8 : 4);   // v4.10: Questen 3
 const pool = []; for (let i = 0; i < N; i++){ const p = new THREE.PointLight(0xffd8a8, 0, 4, 2); p.castShadow = false; scene.add(p); pool.push(p); }
 // fénytócsák (kerti oszloplámpák, súroló spotok): additív, radiális textúra a talajon
 const cv = document.createElement('canvas'); cv.width = cv.height = 64; const cx = cv.getContext('2d');
 const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,160,1)'); gr.addColorStop(0.35, 'rgba(255,200,140,0.45)'); gr.addColorStop(1, 'rgba(255,190,120,0)');
 cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
 const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
 const pools = [];
 for (const l of all) if (l.k === 'pool' || l.k === 'up'){
  const mt = new THREE.MeshBasicMaterial({map: tex, color: l.col, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false});
  const r = l.k === 'up' ? 1.1 : l.d * 0.55;
  const ms = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mt); ms.rotation.x = -Math.PI / 2;
  ms.position.set(l.p[0], l.p[1] - (l.k === 'up' ? 0.13 : 0.48), l.p[2]); ms.renderOrder = 3; ms.userData.tags = ['kert']; ms.visible = false; scene.add(ms); pools.push([l, mt, ms]);
  if (l.k === 'up') l.pos.y += 1.6;   // a fafény a törzset és a korona alját világítja
 }
 let nb = false;   // v4.27: esti fénytérkép – a lámpák fénye már a térképen van, pontfény csak a fákra és a távoli lámpákhoz kell
 const NB = new Set(['uplight', 'gate', 'jetty', 'sauna']);
 let st = {inL: 0, outL: 0, night: false, morning: false};
 function levels(el, h){
  // el: napmagasság fokban, h: helyi óra (tizedes)
  const night = h >= 23.5 || h < 5.5, morning = h >= 5.5 && h < 10 && el < 6;
  let inL = 0, outL = 0;
  if (el > 6) inL = 0; else if (el > -4) inL = 0.6 * (6 - el) / 10; else inL = 1;
  if (el > 0) outL = 0; else if (el > -4) outL = 0.5; else outL = 1;
  for (const l of all){
   let v;
   if (l.side === 'in'){
    v = inL;
    if (night && el < 0) v = NIGHT_IN.has(l.g) ? 0.1 : 0;
    else if (morning) v = Math.max(v * 0.5, MORNING_IN.has(l.g) ? 0.7 : 0);
   } else {
    v = outL;
    if (l.g === 'uplight' || l.g === 'grass') v = el <= 0 ? 1 : 0;
    if (night && el < 0) v = l.g === 'steps' ? 0.1 : 0;   // 23:30 után csak a lépcső, 10 %-on
   }
   l.level = v;
  }
  const stepNight = night && el < 0 ? 0.1 : 0;
  st = {inL: night && el < 0 ? 0.1 : (morning ? Math.max(inL, 0.7) : inL), outL: night && el < 0 ? 0 : outL, step: Math.max(night && el < 0 ? 0 : outL, stepNight), night, morning};
  for (const m of EM.lampw) m.emissiveIntensity = 0.05 + 1.6 * st.inL;
  for (const m of EM.ledw) m.emissiveIntensity = 0.02 + 1.4 * st.inL;
  for (const m of EM.ricepaper) m.emissiveIntensity = 0.45 * st.inL;
  for (const m of EM.shade) m.emissiveIntensity = 0.35 * st.inL;
  for (const m of EM.ledstrip) m.emissiveIntensity = 2.6 * st.step;
  for (const m of EM.lampo) m.emissiveIntensity = 0.05 + 3.0 * st.outL;
  for (const [l, mt, ms] of pools){ mt.opacity = Math.min(1, 0.55 * l.i * l.level); ms.visible = !nb && mt.opacity > 0.002; }
  assign(true);
 }
 let acc = 0; const tmp = new THREE.Vector3();
 function assign(force){
  camera.getWorldPosition(tmp);
  const on = all.filter(l => l.level > 0.01 && l.k !== 'pool' && (!nb || NB.has(l.g)));
  on.sort((a, b) => a.pos.distanceToSquared(tmp) / (a.i * a.level) - b.pos.distanceToSquared(tmp) / (b.i * b.level));
  if (poolSize < 8) for (const p of pool) p.visible = on.length > 0;   // v4.21: szemüvegen nappal egyáltalán nincs pontfény a shaderben
  for (let i = 0; i < pool.length; i++){
   const p = pool[i], l = on[i];
   if (!l){ p.intensity = 0; continue; }
   p.position.copy(l.pos); p.color.copy(l.col); p.distance = l.d * 1.6; p.intensity = (nb ? 1.7 : 2.6) * l.i * l.level;
  }
 }
 frameHooks.push(dt => { acc += dt; if (acc > 0.3){ acc = 0; assign(); } });
 return {update: levels, state: () => st, setBaked: v => { nb = v; }};
}
