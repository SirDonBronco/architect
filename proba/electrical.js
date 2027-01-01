// Tunde Lakehouse 3D – villanyszerelési réteg (ELECTRICAL v1): lámpák, kapcsolók, aljzatok, fix bekötések.
// Önálló modul, a model.json-hoz nem nyúl. Adat: electrical.json (generator/pontok.py + build.py).
// Két új réteg: „Villany” (valós méretű szerelvények) és „Villany kiemelése” (színes keretek; körbejárásnál pöttyök).
// Kattintás egy szerelvényre: leírás; kapcsolónál vonal az általa kapcsolt lámpákhoz.
const COL = {switches: 0x2f7de1, sockets: 0xe8590c, lamps: 0xf2b705, fixed: 0xc2255c, lowv: 0x2b9a66};
const TIT = {switches: 'Kapcsoló', sockets: 'Aljzat', lamps: 'Lámpa', fixed: 'Fix bekötés', lowv: 'Gyengeáram'};
const PL = 0.071;
export async function initElectrical({THREE, scene, camera, renderer, on, store, poke, frameHooks, url = 'electrical.json', level, levelOut}){
 const E = await (await fetch(url)).json(), V = THREE.Vector3;
 const all = []; for (const k of Object.keys(COL)) for (const p of E[k]) all.push({...p, cat: k, up: p.room[0] === '1'});
 const byId = new Map(all.map(p => [p.id, p]));
 const DIR = {N: [0, 0, -1], S: [0, 0, 1], E: [1, 0, 0], W: [-1, 0, 0], U: [0, 1, 0], D: [0, -1, 0]};
 const mat = {
  white: new THREE.MeshStandardMaterial({color: 0xf1f0ec, roughness: 0.38}), rocker: new THREE.MeshStandardMaterial({color: 0xf8f7f4, roughness: 0.3}),
  dark: new THREE.MeshStandardMaterial({color: 0x2a2b2c, roughness: 0.6}), gap: new THREE.MeshStandardMaterial({color: 0xb9b7b0, roughness: 0.7}),
  black: new THREE.MeshStandardMaterial({color: 0x1e1e1e, roughness: 0.5, metalness: 0.4}), steel: new THREE.MeshStandardMaterial({color: 0xb8bcbf, roughness: 0.35, metalness: 0.8}),
  blk: new THREE.MeshStandardMaterial({color: 0x232323, roughness: 0.55}), blk2: new THREE.MeshStandardMaterial({color: 0x2e2e2e, roughness: 0.5}),
  ledo: new THREE.MeshStandardMaterial({color: 0xfff3e0, emissive: 0xffc98a, emissiveIntensity: 0.05, roughness: 0.5}),   // kültéri LED: a kinti fényszintet követi
  led: new THREE.MeshStandardMaterial({color: 0xfff3e0, emissive: 0xffc98a, emissiveIntensity: 0.05, roughness: 0.5})};
 const halo = {}; for (const k in COL) halo[k] = new THREE.MeshBasicMaterial({color: COL[k], toneMapped: false});
 const buf = [{}, {}], hbuf = [{}, {}], root = [new THREE.Group(), new THREE.Group()], hroot = [new THREE.Group(), new THREE.Group()], picks = [];
 const M4 = new THREE.Matrix4(), glow = [[], []];   // glow: a LED-csíkok súroló fénye a mögöttük lévő burkolaton (additív sáv)
 const put = (store, key, geo, m) => { const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m); (store[key] = store[key] || []).push(g); };
 for (const p of all){
  // helyi keret: X = oldalra, Y = fel, Z = kifelé a falból
  const z = new V(...DIR[p.d]), y = Math.abs(z.y) > 0.5 ? new V(0, 0, -1) : new V(0, 1, 0), x = new V().crossVectors(y, z), o = new V(p.x, p.y, p.z), f = p.up ? 1 : 0;
  const F = new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
  const cm = k => p.col === 'black' ? ({white: 'blk', rocker: 'blk2', gap: 'dark', dark: 'steel'}[k] || k) : k;
  const box = (k, a, b, c, w, h, d) => put(buf[f], cm(k), new THREE.BoxGeometry(w, h, d), M4.makeTranslation(a, b, c).premultiply(F));
  const cyl = (k, a, b, c, r, d, r2 = r, s = 24) => put(buf[f], cm(k), new THREE.CylinderGeometry(r2, r, d, s).rotateX(Math.PI / 2), M4.makeTranslation(a, b, c).premultiply(F));
  let W = 0.10, H = 0.10, D = 0.03;
  if (p.cat === 'switches' || p.cat === 'sockets'){
   const n = p.m || p.n, cols = p.vert ? 1 : n, rows = p.vert ? n : 1; W = 0.08 + PL * (cols - 1); H = 0.08 + PL * (rows - 1); D = 0.012;
   const fr = p.d === 'U' ? 'steel' : 'white'; box(fr, 0, 0, 0.004, W, H, 0.008);
   for (let i = 0; i < n; i++){ const a = p.vert ? 0 : (i - (n - 1) / 2) * PL, b = p.vert ? ((n - 1) / 2 - i) * PL : 0;
    box('gap', a, b, 0.0085, 0.057, 0.057, 0.001);
    if (p.cat === 'switches') box('rocker', a, b, 0.0105, 0.055, 0.055, 0.005);
    else { box('white', a, b, 0.0095, 0.055, 0.055, 0.002); const t = p.kinds[i];
     if (t === '230'){ cyl('gap', a, b, 0.0107, 0.0205, 0.0006); cyl('white', a, b, 0.0112, 0.0185, 0.0004); cyl('dark', a - 0.0095, b, 0.0116, 0.0026, 0.0005); cyl('dark', a + 0.0095, b, 0.0116, 0.0026, 0.0005); }
     else if (t === 'USB'){ box('dark', a, b + 0.009, 0.0107, 0.010, 0.0036, 0.0006); box('dark', a, b - 0.009, 0.0107, 0.010, 0.0036, 0.0006); }
     else if (t === 'TV') cyl('steel', a, b, 0.0115, 0.006, 0.002); else { box('dark', a - 0.011, b, 0.0107, 0.013, 0.011, 0.0006); box('dark', a + 0.011, b, 0.0107, 0.013, 0.011, 0.0006); } } }
   if (p.ip) box('white', 0, H / 2 + 0.004, 0.014, W, 0.008, 0.028);
  } else if (p.cat === 'lamps'){
   if (p.form === 'spot'){ cyl('white', 0, 0, 0.004, 0.045, 0.008); cyl('led', 0, 0, 0.0085, 0.032, 0.002); }
   else if (p.form === 'disc'){ cyl('white', 0, 0, 0.015, 0.20, 0.03, 0.20, 40); cyl('led', 0, 0, 0.040, 0.19, 0.02, 0.17, 40); W = H = 0.4; }
   else if (p.form === 'step'){ box('black', 0, 0, 0.004, 0.08, 0.08, 0.008); box('led', 0, -0.012, 0.0085, 0.055, 0.03, 0.002); }
   else if (p.form === 'wall'){ box('black', 0, 0, 0.04, 0.10, 0.20, 0.08); box('ledo', 0, -0.1005, 0.04, 0.07, 0.002, 0.05); H = 0.2; }
   else if (p.form === 'read'){ box('black', 0, 0, 0.012, 0.07, 0.10, 0.024); box('black', 0, 0.02, 0.11, 0.012, 0.012, 0.20); cyl('black', 0, 0.0, 0.21, 0.035, 0.07); box('led', 0, -0.036, 0.21, 0.04, 0.002, 0.04); D = 0.25; }
   else if (p.form === 'strip'){ const w = p.ax === 'z' ? [0.012, 0.012, p.len] : [p.len, 0.012, 0.012]; put(buf[f], 'led', new THREE.BoxGeometry(...w), M4.makeTranslation(p.x, p.y, p.z).clone()); W = p.len; }
   else if (p.form === 'updown'){ box('black', 0, 0, 0.045, 0.09, 0.20, 0.09); box('ledo', 0, -0.1005, 0.05, 0.06, 0.002, 0.05); box('ledo', 0, 0.1005, 0.05, 0.06, 0.002, 0.05); W = 0.09; H = 0.2; D = 0.09; }
   else if (p.form === 'line'){ for (const s of p.segs) for (let i = 1; i < s.length; i++){ const a = new V(...s[i - 1]), b = new V(...s[i]), dir = new V().subVectors(b, a), len = dir.length();   // LED-csík: töröttvonal, 10 × 10 mm
     const q = new THREE.Quaternion().setFromUnitVectors(new V(1, 0, 0), dir.normalize()), m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new V(1, 1, 1));
     put(buf[f], 'ledo', new THREE.BoxGeometry(len + 0.006, 0.010, 0.010), m.clone());
     const w = new V(...(p.gw || [0, 0, 1])), nn = new V().crossVectors(dir, w), c = a.clone().add(b).multiplyScalar(0.5); if (nn.dot(new V(...p.gt).sub(c)) < 0) nn.negate();
     c.addScaledVector(nn, 0.014); const e = len / 2, hw = 0.16, K = (s, t) => c.clone().addScaledVector(dir, s * e).addScaledVector(w, t * hw), A = K(-1, -1), B = K(1, -1), C = K(1, 1), D0 = K(-1, 1);
     glow[f].push([A, B, C, D0]);
     const ms = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05)); ms.applyMatrix4(m); ms.updateMatrixWorld(true); ms.userData.p = p; picks.push(ms); } }
   else D = 0.0;   // a lámpatest már a modellben van
  } else if (p.cat === 'lowv'){
   if (p.form === 'det'){ cyl('white', 0, 0, 0.018, 0.05, 0.036, 0.042); cyl('dark', 0, 0, 0.0365, 0.006, 0.001); }
   else if (p.form === 'ap'){ cyl('white', 0, 0, 0.018, 0.10, 0.036, 0.09, 36); W = H = 0.2; }
   else if (p.form === 'panel'){ box('white', 0, 0, 0.01, 0.13, 0.18, 0.02); box('dark', 0, 0.025, 0.0205, 0.11, 0.08, 0.001); H = 0.18; W = 0.13; }
   else { box('white', 0, 0, 0.018, 0.12, 0.08, 0.036); W = 0.12; }
  } else if (p.id !== 'F08' && p.form !== 'none'){ box('gap', 0, 0, 0.004, 0.08, 0.08, 0.008); cyl('dark', 0, 0, 0.012, 0.012, 0.01); }
  // színes keret (kiemelés) és láthatatlan kattintófelület
  if (p.form !== 'none' && p.form !== 'strip' && p.form !== 'line' && p.id !== 'F08'){ const hw = W / 2, hh = H / 2, t = 0.012; for (const [a, b, w, h] of [[0, hh + t, W + 4 * t, 2 * t], [0, -hh - t, W + 4 * t, 2 * t], [-hw - t, 0, 2 * t, H], [hw + t, 0, 2 * t, H]])
    put(hbuf[f], p.cat, new THREE.BoxGeometry(w, h, 0.004), M4.makeTranslation(a, b, 0.003).premultiply(F)); }
  if (p.form !== 'none' && p.form !== 'line' && p.id !== 'F08'){ const st = p.form === 'strip', g = st ? new THREE.BoxGeometry(...(p.ax === 'z' ? [0.05, 0.05, p.len] : [p.len, 0.05, 0.05])) : new THREE.BoxGeometry(W, H, Math.max(D, 0.02));
   const ms = new THREE.Mesh(g); if (st) ms.position.copy(o); else { ms.applyMatrix4(F); ms.position.addScaledVector(z, Math.max(D, 0.02) / 2); } ms.updateMatrixWorld(true); ms.userData.p = p; picks.push(ms); }
 }
 const gc = document.createElement('canvas'); gc.width = 4; gc.height = 64; const gx = gc.getContext('2d'), gg = gx.createLinearGradient(0, 0, 0, 64); for (const [t, a] of [[0, 0], [0.25, 0.08], [0.42, 0.35], [0.5, 1], [0.58, 0.35], [0.75, 0.08], [1, 0]]) gg.addColorStop(t, `rgba(255,190,120,${a})`); gx.fillStyle = gg; gx.fillRect(0, 0, 4, 64);
 const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace; const glowMat = new THREE.MeshBasicMaterial({map: gt, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false});
 const merge = gs => { let n = 0; for (const g of gs) n += g.attributes.position.count; const P = new Float32Array(n * 3), Q = new Float32Array(n * 3); let i = 0;
  for (const g of gs){ P.set(g.attributes.position.array, i); Q.set(g.attributes.normal.array, i); i += g.attributes.position.count * 3; g.dispose(); }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); return r; };
 for (const f of [0, 1]){ for (const k in buf[f]) root[f].add(new THREE.Mesh(merge(buf[f][k]), mat[k])); for (const k in hbuf[f]) hroot[f].add(new THREE.Mesh(merge(hbuf[f][k]), halo[k]));
  if (glow[f].length){ const P = [], U = [], ix = []; glow[f].forEach((k, i) => { k.forEach((v, n) => { P.push(v.x, v.y, v.z); U.push(0.5, n < 2 ? 0 : 1); }); ix.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3); });
   const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(ix); const ms = new THREE.Mesh(g, glowMat); ms.renderOrder = 4; root[f].add(ms); }
  root[f].name = 'EL_' + f; scene.add(root[f], hroot[f]); }
 // körbejárásnál (messziről) pöttyök a falakon át, szintenként
 const dots = [0, 1].map(f => { const ps = all.filter(p => p.up === !!f && p.form !== 'det'), g = new THREE.BufferGeometry(), c = new THREE.Color(), C = [];
  g.setAttribute('position', new THREE.Float32BufferAttribute(ps.flatMap(p => [p.x, p.y, p.z]), 3)); for (const p of ps){ c.set(COL[p.cat]); C.push(c.r, c.g, c.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(16, 16, 15, 0, 7); cx.fill();
  const m = new THREE.PointsMaterial({size: 9, sizeAttenuation: false, vertexColors: true, map: new THREE.CanvasTexture(cv), alphaTest: 0.5, transparent: true, depthTest: false, depthWrite: false, toneMapped: false});
  const o = new THREE.Points(g, m); o.renderOrder = 20; o.frustumCulled = false; scene.add(o); return o; });
 // rétegkapcsolók
 const st = Object.assign({villany: true, villanyjel: false}, store ? store.get('villany', {}) : {}), box0 = document.getElementById('layers');
 for (const [id, t, s] of [['villany', 'Villany', 'kapcsolók, aljzatok, új lámpák, bekötések'], ['villanyjel', 'Villany kiemelése', 'kék: kapcsoló · narancs: aljzat · sárga: lámpa · bordó: fix bekötés · zöld: gyengeáram']]){
  const l = document.createElement('label'); l.className = 'lay'; l.innerHTML = `<input type="checkbox" id="L_${id}"><span>${t}<small>${s}</small></span>`; box0.appendChild(l);
  const c = l.firstChild; c.checked = st[id]; c.addEventListener('change', () => { st[id] = c.checked; if (store) store.set('villany', st); sync(); poke(); }); }
 const link = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color: 0xffd23f, depthTest: false, transparent: true, toneMapped: false})); link.renderOrder = 21; link.frustumCulled = false; link.visible = false; scene.add(link);
 const isWalk = () => document.body.classList.contains('walk') || renderer.xr.isPresenting;
 function sync(){ const w = isWalk(); for (const f of [0, 1]){ const v = st.villany && (!f || on.emelet); root[f].visible = v; hroot[f].visible = v && st.villanyjel && w; dots[f].visible = v && st.villanyjel && !w && (f ? on.emelet : !on.emelet); } if (!st.villany) link.visible = false;
  if (level) { mat.led.emissiveIntensity = 0.05 + 1.6 * level(); const o = (levelOut || level)(); mat.ledo.emissiveIntensity = 0.05 + 3.0 * o; glowMat.opacity = 0.55 * o; glowMat.visible = o > 0.01; } }
 frameHooks.push(sync); sync();
 // kattintás
 const names = ids => ids.map(i => E.groups[i] ? byId.get(E.groups[i][0]).name : (byId.get(i) || {name: i}).name).filter((v, i, a) => a.indexOf(v) === i).join(', ');
 const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
 function info(p){ let t = `<b>${esc(p.id)} · ${esc(p.cat === 'lamps' || p.cat === 'fixed' || p.cat === 'lowv' ? p.name : TIT[p.cat])}</b> · ${p.d === 'U' ? 'padlóban' : Math.round(p.h * 100) + ' cm magasan'}`;
  if (p.gangs) t += '<br>' + p.gangs.map((g, i) => `${i + 1}. gomb: ${esc(names(g))}`).join('<br>');
  if (p.kinds) t += '<br>' + esc(p.kinds.map(k => k === '230' ? '230 V' : k).join(' + ')) + (p.ip ? ', ' + p.ip : '');
  if (p.circ && E.circuits[p.circ]) t += '<br>Áramkör: ' + esc(E.circuits[p.circ]); if (p.note) t += '<br>' + esc(p.note); return t; }
 function select(p){ const e = document.getElementById('toast'); e.innerHTML = info(p); e.hidden = false; clearTimeout(e._t); e._t = setTimeout(() => { e.hidden = true; link.visible = false; poke(); }, 9000);
  const pts = []; for (const g of p.gangs || []) for (const i of g) for (const j of E.groups[i] || [i]){ const q = byId.get(j); if (q) pts.push(p.x, p.y, p.z, q.x, q.y, q.z); }
  link.visible = pts.length > 0; if (pts.length){ link.geometry.dispose(); link.geometry = new THREE.BufferGeometry(); link.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); } poke(); }
 const ray = new THREE.Raycaster(); let dn = null;
 const solid = []; const hitTest = ev => { const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1), camera);
  const h = ray.intersectObjects(picks, false).filter(h => !h.object.userData.p.up || on.emelet)[0]; if (!h || h.distance > 9) return null;
  if (!solid.length) scene.traverse(o => { if (o.isMesh && o.userData.mat && !/glass/.test(o.userData.mat)) solid.push(o); });
  const w = ray.intersectObjects(solid.filter(o => o.visible), false)[0]; return w && w.distance < h.distance - 0.03 ? null : h.object.userData.p; };
 renderer.domElement.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY]; }, true);
 renderer.domElement.addEventListener('pointerup', e => { const c = document.body.classList; if (!st.villany || !dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 5 || c.contains('editing') || c.contains('measuring') || c.contains('pinning')) return; const p = hitTest(e); if (p) select(p); }, true);
 return {data: E, select: id => select(byId.get(id)), setLayer: (k, v) => { st[k] = v; document.getElementById('L_' + k).checked = v; sync(); poke(); }, state: st, counts: Object.fromEntries(Object.keys(COL).map(k => [k, E[k].length]))};
}
