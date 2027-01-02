// Tunde Lakehouse 3D – szerkesztés (csoportok), mérés, pillanatkép + rajz, megjegyzések (ARCHITECT v4.0, 2026-12-13)
// A tárgyak a modell _obj csúcsattribútumából jönnek (0 = rögzített elem). A változások helyben (localStorage) és
// – ha az oldal fut Claude-ban – a közös adatbázisban (db) tárolódnak, a MANAGER onnan olvassa őket.
import * as THREE from './lib3d.js';
const {TransformControls} = THREE;

export function initEditor(ctx){
 const {scene, camera, renderer, controls, meshes, applyLayers, store, $, getMode, goCam, on, setLayer} = ctx;
 const ITEMS = ctx.items || [null];
 const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
 const fmtCm = v => (v >= 0 ? '+' : '−') + Math.abs(Math.round(v * 100)) + ' cm';
 let db = null, assets = null;


 // ---------- saját párbeszédablak (a beágyazott nézőben a böngésző felugró ablakai le vannak tiltva)
 function ask(title, {input = null, area = null, ok = 'OK', cancel = 'Mégse', extra = null} = {}){
  return new Promise(res => {
   const w = document.createElement('div');
   w.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:60;display:flex;align-items:center;justify-content:center';
   const b = document.createElement('div');
   b.style.cssText = 'background:var(--pan,#1d2228);color:inherit;border:1px solid var(--acc2,#5a8);border-radius:12px;padding:16px;width:min(460px,92vw);font-size:14px;display:flex;flex-direction:column;gap:10px;box-shadow:0 10px 40px rgba(0,0,0,.4)';
   const h = document.createElement('div'); h.style.whiteSpace = 'pre-wrap'; h.textContent = title; b.appendChild(h);
   let f = null;
   if (input !== null || area !== null){ f = document.createElement(area !== null ? 'textarea' : 'input'); f.value = area !== null ? area : input;
    f.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;padding:6px 8px;border-radius:8px;border:1px solid #888;background:rgba(255,255,255,.95);color:#111' + (area !== null ? ';height:160px' : '');
    b.appendChild(f); }
   const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap';
   const done = v => { w.remove(); res(v); };
   const mk = (t, v, prim) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.style.cssText = 'padding:6px 12px;border-radius:8px;cursor:pointer;font:inherit;' + (prim ? 'background:var(--acc2,#5a8);color:#fff;border:0' : 'background:transparent;color:inherit;border:1px solid #888'); x.onclick = () => done(v()); row.appendChild(x); return x; };
   if (cancel) mk(cancel, () => null);
   for (const [t, v] of (extra || [])) mk(t, () => v);
   const okb = ok ? mk(ok, () => f ? f.value : true, true) : null;
   b.appendChild(row); w.appendChild(b); document.body.appendChild(w);
   w.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') done(null); if (e.key === 'Enter' && f && area === null) done(f.value); });
   w.addEventListener('pointerdown', e => e.stopPropagation()); w.addEventListener('pointerup', e => e.stopPropagation());
   setTimeout(() => (f || okb)?.focus(), 30);
  });
 }
 // ---------- tárgyak indexe: azonosító → [{mesh, tris}]
 const idx = new Map();
 for (const m of meshes){
  const a = m.geometry.getAttribute('_obj'); if (!a) continue;
  const ix = m.geometry.index; const n = ix ? ix.count / 3 : a.count / 3;
  const per = new Map();
  for (let t = 0; t < n; t++){
   const v = ix ? ix.getX(3 * t) : 3 * t; const id = Math.round(a.getX(v)); if (!id) continue;
   let l = per.get(id); if (!l) per.set(id, l = []); l.push(t);
  }
  for (const [id, l] of per){ let e = idx.get(id); if (!e) idx.set(id, e = []); e.push({mesh: m, tris: l}); }
 }
 const itemObj = new Map();   // id (szám vagy 'd…') → THREE.Group
 const removed = new Map();   // mesh → Set(tri)
 function itemOfHit(h){
  let o = h.object; while (o && !o.userData.itemKey && o.parent) o = o.parent;
  if (o && o.userData.itemKey) return o.userData.itemKey;
  const a = h.object.geometry.getAttribute('_obj'); if (!a || h.face == null) return 0;
  return Math.round(a.getX(h.face.a));
 }
 // v4 javítás („tárgyak eltűnnek kijelölés után”): a háromszögszámok az EREDETI indexre vonatkoznak; egy korábbi kivétel után a
 // geometria indexe már átrendezett (BVH) és rövidebb, ezért mindig az eredeti indexből olvasunk
 function vix(mesh){ const g = mesh.geometry; if (!g.userData.origIndex) g.userData.origIndex = g.index ? g.index.array.slice() : null; const oi = g.userData.origIndex; return oi ? (i => oi[i]) : (i => i); }
 function extract(id){
  if (itemObj.has(id)) return itemObj.get(id);
  const parts = idx.get(id); if (!parts) return null;
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const {mesh, tris} of parts){ const p = mesh.geometry.attributes.position, ix = vix(mesh);
   for (const t of tris) for (let k = 0; k < 3; k++){ v.fromBufferAttribute(p, ix(3 * t + k)); box.expandByPoint(v); } }
  const piv = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
  const g = new THREE.Group(); g.position.copy(piv); g.userData.itemKey = id; g.userData.pivot = piv.clone();
  for (const {mesh, tris} of parts){
   const src = mesh.geometry, p = src.attributes.position, nr = src.attributes.normal, lu = src.attributes.lmuv, ix = vix(mesh);
   const P = new Float32Array(tris.length * 9), N = new Float32Array(tris.length * 9), LU = lu ? new Float32Array(tris.length * 6) : null; let o = 0, ol = 0;
   for (const t of tris) for (let k = 0; k < 3; k++){ const vi = ix(3 * t + k);
    P[o] = p.getX(vi) - piv.x; P[o + 1] = p.getY(vi) - piv.y; P[o + 2] = p.getZ(vi) - piv.z;
    N[o] = nr.getX(vi); N[o + 1] = nr.getY(vi); N[o + 2] = nr.getZ(vi); o += 3; if (LU){ LU[ol++] = lu.getX(vi); LU[ol++] = lu.getY(vi); } }
   const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (LU) geo.setAttribute('lmuv', new THREE.BufferAttribute(LU, 2));
   if (mesh.userData.mat === 'art' && src.attributes.uv){ const uv = src.attributes.uv, UV = new Float32Array(tris.length * 6); let q = 0; for (const t of tris) for (let k = 0; k < 3; k++){ const vi = ix(3 * t + k); UV[q++] = uv.getX(vi); UV[q++] = uv.getY(vi); } geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); }
   geo.computeBoundsTree && geo.computeBoundsTree();
   const nm = new THREE.Mesh(geo, mesh.material); nm.castShadow = mesh.castShadow; nm.receiveShadow = true; nm.renderOrder = mesh.renderOrder;
   nm.userData = {tags: mesh.userData.tags, mat: mesh.userData.mat, solid: mesh.userData.solid, itemPart: true};
   g.add(nm); meshes.push(nm);
   let s = removed.get(mesh); if (!s) removed.set(mesh, s = new Set()); for (const t of tris) s.add(t);
  }
  for (const {mesh} of parts) rebuildIndex(mesh);
  scene.add(g); itemObj.set(id, g); applyLayers();
  return g;
 }
 function rebuildIndex(mesh){
  const geo = mesh.geometry, s = removed.get(mesh); if (!s) return;
  if (!geo.userData.origIndex) geo.userData.origIndex = geo.index ? geo.index.array.slice() : null;
  const oi = geo.userData.origIndex, n = oi ? oi.length / 3 : geo.attributes.position.count / 3;
  const out = new Uint32Array((n - s.size) * 3); let o = 0;
  for (let t = 0; t < n; t++){ if (s.has(t)) continue; out[o++] = oi ? oi[3 * t] : 3 * t; out[o++] = oi ? oi[3 * t + 1] : 3 * t + 1; out[o++] = oi ? oi[3 * t + 2] : 3 * t + 2; }
  geo.setIndex(new THREE.BufferAttribute(out, 1));
  geo.computeBoundsTree && geo.computeBoundsTree();
 }
 function info(key){
  if (typeof key === 'number') return ITEMS[key] || {label: 'Tárgy #' + key};
  const d = state.dups.find(x => x.key === key); const b = d && info(d.src);
  return {label: (b ? b.label : 'Tárgy') + ' (másolat)'};
 }

 // ---------- állapot: {items:{id:{p,r,del}}, dups:[{key,src,p,r,del}]}
 const EK = 'edits.' + (ctx.modelVer || 'v40'); // modellenként külön: a v3.2 tárgyszámai nem érvényesek a v4 modellre
 let state = store.get(EK, {items: {}, dups: [], groups: []}); if (!state.groups) state.groups = [];
 // v3.2 → v4.0: a korábban itt (el nem küldött) szerkesztések átvétele az új tárgyszámokra (címke + hely szerinti párosítás)
 const MAP32 = /*MAP32*/{"1":1,"2":2,"3":3,"4":4,"5":5,"6":6,"7":7,"8":8,"9":9,"17":22,"18":23,"19":24,"21":25,"22":26,"23":27,"24":28,"25":29,"26":30,"27":31,"28":32,"29":33,"30":34,"31":35,"32":36,"33":37,"34":38,"35":39,"36":40,"37":41,"38":42,"39":43,"40":44,"45":50,"46":51,"48":61,"52":70,"54":65,"55":66,"57":68,"58":69,"61":77,"62":78,"63":79,"64":80,"65":81,"66":82,"67":83,"68":85,"69":86,"70":87,"71":88,"72":89,"73":90,"76":91,"77":92,"78":93,"80":95,"81":96,"82":97,"83":98,"84":99,"85":100,"87":101,"88":102,"89":103,"90":104,"91":105,"92":106,"93":107,"94":108,"95":109,"98":110,"99":111,"110":125,"111":127,"112":128,"113":129,"114":130,"115":131,"116":132,"117":133,"118":134,"119":135,"120":136,"121":137,"123":139,"124":140,"125":141,"126":142,"127":143,"128":144,"129":145,"130":146,"131":147,"132":148,"133":149,"134":150,"135":151,"136":152,"137":153,"138":154,"139":155,"140":156,"141":157,"142":158,"143":159,"144":160,"145":161,"146":162,"147":163,"148":164,"149":165,"150":166,"151":167,"152":168,"153":169,"154":170,"155":171,"156":172,"157":173,"158":174,"159":175,"160":176,"161":177,"162":178,"163":179,"164":180,"165":181,"166":182,"167":183,"169":184,"170":185,"171":186,"172":187,"173":188,"174":189,"175":190,"176":191,"177":192,"178":193,"179":194,"180":195,"181":196,"182":197,"183":198}/*END*/; let migrated = 0;
 if (!store.get(EK, null)){ const old = store.get('edits', null);
  if (old && (Object.keys(old.items || {}).length || (old.dups || []).length)){
   const mp = k => MAP32[k] != null ? MAP32[k] : null;
   for (const [k, v] of Object.entries(old.items || {})){ const n = mp(k); if (n != null){ state.items[n] = v; migrated++; } }
   for (const d of old.dups || []){ const n = mp(d.src); if (n != null){ state.dups.push({...d, src: n}); migrated++; } }
   if (migrated) store.set(EK, state); } }
 const hist = []; const fut = [];
 const snap = () => JSON.stringify(state);
 function commit(){ hist.push(lastSaved); if (hist.length > 80) hist.shift(); fut.length = 0; lastSaved = snap(); store.set(EK, state); renderList(); }
 let lastSaved = snap();
 function rec(key){ const g = itemObj.get(key); if (!g) return;
  const base = g.userData.pivot, r = Math.round(THREE.MathUtils.radToDeg(g.rotation.y) * 10) / 10;
  const p = [+(g.position.x - (typeof key === 'number' ? base.x : 0)).toFixed(3), +(g.position.y - (typeof key === 'number' ? base.y : 0)).toFixed(3), +(g.position.z - (typeof key === 'number' ? base.z : 0)).toFixed(3)];
  if (typeof key === 'number'){ const it = state.items[key] || (state.items[key] = {}); it.p = p; it.r = r; if (!it.p.some(x => Math.abs(x) > 1e-4) && !it.r && !it.del) delete state.items[key]; }
  else { const d = state.dups.find(x => x.key === key); if (d){ d.p = [g.position.x, g.position.y, g.position.z].map(x => +x.toFixed(3)); d.r = r; } }
 }
 function applyState(){
  for (const [k, g] of itemObj){ if (typeof k === 'number'){ g.position.copy(g.userData.pivot); g.rotation.set(0, 0, 0); g.traverse(m => m.isMesh && (m.userData.deleted = false)); } }
  for (const [k, g] of [...itemObj]) if (typeof k === 'string' && !state.dups.find(d => d.key === k)){ dropGroup(g); itemObj.delete(k); }
  for (const [id, it] of Object.entries(state.items)){ const g = extract(+id); if (!g) continue;
   const P = it.p || [0, 0, 0]; g.position.set(g.userData.pivot.x + P[0], g.userData.pivot.y + P[1], g.userData.pivot.z + P[2]); g.rotation.y = THREE.MathUtils.degToRad(it.r || 0);
   g.traverse(m => m.isMesh && (m.userData.deleted = !!it.del)); }
  for (const d of state.dups){ let g = itemObj.get(d.key); if (!g){ g = cloneItem(d.src, d.key); if (!g) continue; }
   g.position.set(...d.p); g.rotation.y = THREE.MathUtils.degToRad(d.r || 0); g.traverse(m => m.isMesh && (m.userData.deleted = !!d.del)); }
  applyLayers(); if (multi.length){ const k = multi.filter(x => itemObj.has(x)); const gid = grpId && state.groups.find(g => g.id === grpId) ? grpId : null; selectMulti(k, gid); }
  else if (sel && !itemObj.has(sel)) select(0); else if (sel) select(sel); renderList();
 }
 function dropGroup(g){ if (tc.object === g) tc.detach(); scene.remove(g); g.traverse(m => { if (m.isMesh){ const i = meshes.indexOf(m); if (i >= 0) meshes.splice(i, 1); } }); }
 function cloneItem(src, key){
  const s = extract(src); if (!s) return null;
  const g = new THREE.Group(); g.userData.itemKey = key; g.userData.pivot = new THREE.Vector3();
  s.children.forEach(m => { const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = m.castShadow; c.receiveShadow = true; c.renderOrder = m.renderOrder; c.userData = {...m.userData, deleted: false}; g.add(c); meshes.push(c); });
  scene.add(g); itemObj.set(key, g); return g;
 }

 // ---------- kijelölés + mozgató
 const tc = new TransformControls(camera, renderer.domElement);
 tc.setSize(0.9); const helper = tc.getHelper ? tc.getHelper() : tc; scene.add(helper);
 tc.addEventListener('dragging-changed', e => { controls.enabled = !e.value && getMode() === 'orbit';
  if (!e.value && multi.length){ for (const k of multi) rec(k); commit(); showMulti(); }
  else if (!e.value && sel){ rec(sel); commit(); showSel(); } });
 tc.addEventListener('objectChange', () => { if (multi.length){ moveMulti(); showMulti(true); } else if (sel) showSel(true); });
 const _m = new THREE.Matrix4();
 function moveMulti(){ gp.updateMatrixWorld(true); for (const k of multi){ const g = itemObj.get(k); if (!g) continue; _m.multiplyMatrices(gp.matrixWorld, rel.get(k)); _m.decompose(g.position, g.quaternion, g.scale); g.scale.set(1, 1, 1); g.rotation.setFromQuaternion(g.quaternion, 'YXZ'); g.rotation.x = g.rotation.z = 0; } multiBox(); }
 let sel = 0, editOn = false;
 const bb = new THREE.Box3(), box = new THREE.Box3Helper(bb, 0xc99a62); box.visible = false; scene.add(box);
 box.setFromObject = o => { bb.setFromObject(o); return box; };
 let multi = [], grpId = null; const gp = new THREE.Object3D(); scene.add(gp); const rel = new Map();
 function multiBox(){ bb.makeEmpty(); for (const k of multi){ const g = itemObj.get(k); if (g) bb.expandByObject(g); } }
 function setTcMode(m){ tc.setMode(m); tc.showX = tc.showZ = true; tc.showY = m === 'rotate' || $('eY').checked; if (m === 'rotate'){ tc.showX = tc.showZ = false; tc.showY = true; }
  $('eMove').setAttribute('aria-pressed', m === 'translate'); $('eRot').setAttribute('aria-pressed', m === 'rotate'); }
 function snapCfg(){ const on_ = $('eSnap').checked; tc.setTranslationSnap(on_ ? 0.05 : null); tc.setRotationSnap(on_ ? THREE.MathUtils.degToRad(15) : null); }
 function select(key){
  if (key){ const grp = groupOf(key); if (grp) return selectMulti(grp.keys.slice(), grp.id); }
  multi = []; grpId = null; updGroupBtns();
  sel = key || 0;
  if (!sel){ tc.detach(); box.visible = false; $('eSel').hidden = true; return; }
  const g = typeof sel === 'number' ? extract(sel) : itemObj.get(sel); if (!g){ sel = 0; return select(0); }
  tc.attach(g); box.setFromObject(g); box.visible = true; $('eSel').hidden = false; showSel();
 }
 function groupOf(key){ return state.groups.find(g => g.keys.some(k => String(k) === String(key))); }
 function getG(k){ return typeof k === 'number' ? extract(k) : itemObj.get(k); }
 function selectMulti(keys, gid){
  keys = keys.filter(k => getG(k) && !(getG(k).children[0] || {userData: {}}).userData.deleted);
  if (keys.length < 2){ multi = []; grpId = null; sel = keys[0] || 0; if (!sel){ tc.detach(); box.visible = false; $('eSel').hidden = true; updGroupBtns(); return; } const g = getG(sel); tc.attach(g); box.setFromObject(g); box.visible = true; $('eSel').hidden = false; showSel(); updGroupBtns(); return; }
  multi = keys; grpId = gid || null; sel = 0; multiBox();
  const c = bb.getCenter(new THREE.Vector3()); gp.position.set(c.x, bb.min.y, c.z); gp.rotation.set(0, 0, 0); gp.updateMatrixWorld(true);
  const inv = gp.matrixWorld.clone().invert(); rel.clear();
  for (const k of multi){ const g = itemObj.get(k); g.updateMatrixWorld(true); rel.set(k, inv.clone().multiply(g.matrixWorld)); }
  tc.attach(gp); box.visible = true; $('eSel').hidden = false; showMulti(); updGroupBtns();
 }
 function showMulti(){
  multiBox(); const names = multi.map(k => info(k).label);
  $('eName').textContent = (grpId ? 'Csoport' : 'Több tárgy') + ` (${multi.length})`;
  $('eInfo').textContent = names.slice(0, 6).join(', ') + (names.length > 6 ? ` és még ${names.length - 6}` : '') + ' · közös forgáspont a közepén';
 }
 function updGroupBtns(){ $('eGroup').disabled = !(multi.length > 1 && !grpId); $('eExplode').disabled = !grpId; }
 function toggleMulti(key){
  const cur = multi.length ? multi.slice() : (sel ? [sel] : []);
  const i = cur.findIndex(k => String(k) === String(key)); if (i >= 0) cur.splice(i, 1); else cur.push(key);
  selectMulti(cur, null);
 }
 function showSel(live){
  const g = itemObj.get(sel); if (!g) return; box.setFromObject(g);
  if (live) rec(sel);
  const inf = info(sel); const isN = typeof sel === 'number'; const it = isN ? state.items[sel] : state.dups.find(d => d.key === sel);
  $('eName').textContent = inf.label;
  let d = '';
  if (isN){ const p = it ? it.p : [0, 0, 0]; d = `elmozdítás: kelet ${fmtCm(p[0])}, dél ${fmtCm(p[2])}${Math.abs(p[1]) > 0.004 ? ', magasság ' + fmtCm(p[1]) : ''} · forgatás ${it ? it.r || 0 : 0}°`; }
  else d = `másolat: x ${g.position.x.toFixed(2)} m, z ${g.position.z.toFixed(2)} m · forgatás ${Math.round(THREE.MathUtils.radToDeg(g.rotation.y))}°`;
  $('eInfo').textContent = d;
 }
 function setEdit(v){
  editOn = v; $('eToggle').setAttribute('aria-pressed', v); $('eTools').hidden = !v; document.body.classList.toggle('editing', v);
  if (!v) select(0);
  $('help').textContent = v ? 'Kattintás: tárgy kijelölése · húzás a nyilakon: mozgatás · R: forgatás · M: mozgatás · Del: törlés · Ctrl+D: duplikálás · Ctrl+Z: vissza' : (getMode() === 'walk' ? 'W A S D / nyilak: járás · egérhúzás: körülnézés' : 'Bal egérgomb: forgatás · jobb: eltolás · görgő: nagyítás');
 }
 const ray = new THREE.Raycaster(); ray.firstHitOnly = false;
 function pick(e, list){
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera); ray.far = 2500;
  return ray.intersectObjects(list || meshes.filter(m => m.visible && !m.userData.deleted && m.userData.mat !== 'glass' && m.userData.mat !== 'frosted'), false)[0];
 }
 let down = null;
 renderer.domElement.addEventListener('pointerdown', e => { down = {x: e.clientX, y: e.clientY, t: performance.now()}; }, true);
 renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || tc.dragging) { down = null; return; }
  down = null;
  if (pinMode){ placePin(e); return; }
  if (meas){ measClick(e); return; }
  if (!editOn) return;
  const h = pick(e); if (!h){ select(0); return; }
  const k = itemOfHit(h);
  if (k && (e.altKey || e.shiftKey)){ toggleMulti(k); return; }
  select(k || 0);
  if (!k) toast('Ez a rész rögzített (fal, burkolat, terep), nem mozgatható.');
 });
 function act(fn){ if (multi.length){ const keys = multi.slice(), gid = grpId; return fn(keys, gid); } if (!sel) return; fn(); }
 function delKey(k){ const g = itemObj.get(k); if (!g) return; g.traverse(m => m.isMesh && (m.userData.deleted = true));
  if (typeof k === 'number'){ const it = state.items[k] || (state.items[k] = {p: [0, 0, 0], r: 0}); it.del = true; } else { const d = state.dups.find(x => x.key === k); if (d) d.del = true; } }
 function del(){ if (multi.length){ for (const k of multi) delKey(k); if (grpId) state.groups = state.groups.filter(g => g.id !== grpId); applyLayers(); select(0); commit(); return; }
  act(() => { const g = itemObj.get(sel); g.traverse(m => m.isMesh && (m.userData.deleted = true));
  if (typeof sel === 'number'){ const it = state.items[sel] || (state.items[sel] = {p: [0, 0, 0], r: 0}); it.del = true; } else state.dups.find(d => d.key === sel).del = true;
  applyLayers(); select(0); commit(); }); }
 function dup(){ if (multi.length){ const keys = multi.slice(), wasGrp = !!grpId, nk = [], t = Date.now().toString(36);
   keys.forEach((k, i) => { const src = typeof k === 'number' ? k : state.dups.find(d => d.key === k).src, g0 = itemObj.get(k), key = 'd' + t + i;
    const g = cloneItem(src, key); g.position.copy(g0.position).add(new THREE.Vector3(0.6, 0, 0.6)); g.rotation.y = g0.rotation.y;
    state.dups.push({key, src, p: [g.position.x, g.position.y, g.position.z].map(x => +x.toFixed(3)), r: Math.round(THREE.MathUtils.radToDeg(g.rotation.y))}); nk.push(key); });
   let gid = null; if (wasGrp){ gid = 'g' + t; state.groups.push({id: gid, keys: nk}); }
   applyLayers(); commit(); selectMulti(nk, gid); return; }
  act(() => { const src = typeof sel === 'number' ? sel : state.dups.find(d => d.key === sel).src; const g0 = itemObj.get(sel);
  const key = 'd' + Date.now().toString(36); const g = cloneItem(src, key);
  const off = new THREE.Vector3(0.6, 0, 0.6); g.position.copy(g0.position).add(off); g.rotation.y = g0.rotation.y;
  state.dups.push({key, src, p: [g.position.x, g.position.y, g.position.z].map(x => +x.toFixed(3)), r: Math.round(THREE.MathUtils.radToDeg(g.rotation.y))});
  applyLayers(); commit(); select(key); }); }
 function resetSel(){ if (multi.length){ const keys = multi.slice(), gid = grpId; for (const k of keys){ if (typeof k === 'number') delete state.items[k]; } commit(); applyState(); selectMulti(keys, gid); return; }
  act(() => { if (typeof sel === 'number') delete state.items[sel]; else state.dups = state.dups.filter(d => d.key !== sel); commit(); applyState(); }); }
 function makeGroup(){ if (multi.length < 2 || grpId) return; for (const g of state.groups) g.keys = g.keys.filter(k => !multi.some(m => String(m) === String(k)));
  state.groups = state.groups.filter(g => g.keys.length > 1); const id = 'g' + Date.now().toString(36); state.groups.push({id, keys: multi.slice()}); grpId = id; commit(); showMulti(); updGroupBtns(); toast('Csoport létrehozva: egy kattintással együtt jelölhető ki. „Szétbontás” bontja fel.'); }
 function explode(){ if (!grpId) return; const keys = multi.slice(); state.groups = state.groups.filter(g => g.id !== grpId); grpId = null; commit(); selectMulti(keys, null); toast('Csoport szétbontva: a tárgyak ismét egyenként jelölhetők ki (Alt+kattintással többet is).'); }
 function undo(){ if (!hist.length) return; fut.push(snap()); state = JSON.parse(hist.pop()); if (!state.groups) state.groups = []; lastSaved = snap(); store.set(EK, state); applyState(); }
 function redo(){ if (!fut.length) return; hist.push(snap()); state = JSON.parse(fut.pop()); lastSaved = snap(); store.set(EK, state); applyState(); }
 addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName) || overlayOpen()) return;
  if (meas){ const k0 = e.key; if (k0 === 'Escape'){ measCancel(); return; } if (k0 === 'Enter' && meas === 'area'){ measCloseArea(); return; } if (k0 === 'Backspace' && cur3 && cur3.pts.length){ e.preventDefault(); cur3.pts.pop(); measDraw(cur3); return; } }
  if (!editOn) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z'){ e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y'){ e.preventDefault(); redo(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'd'){ e.preventDefault(); dup(); }
  else if (k === 'delete' || k === 'backspace'){ if (sel){ e.preventDefault(); del(); } }
  else if (k === 'escape'){ select(0); }
  else if (getMode() === 'orbit' && !e.ctrlKey && !e.metaKey){ if (k === 'r') setTcMode('rotate'); if (k === 'm' || k === 'g') setTcMode('translate'); }
 });

 // ---------- változáslista
 function changes(){
  const out = [];
  for (const [id, it] of Object.entries(state.items)){ const inf = info(+id); const b = inf.bbox;
   const c = b ? [((b[0] + b[1]) / 2).toFixed(2), ((b[2] + b[3]) / 2).toFixed(2)] : null;
   if (it.del) out.push({key: +id, label: inf.label, what: 'törölve', where: c, text: `${inf.label}${c ? ` (x ${c[0]}, z ${c[1]})` : ''}: törölve`});
   else if (it.p) out.push({key: +id, label: inf.label, what: 'mozgatva', d: it.p, r: it.r || 0, where: c,
    text: `${inf.label}${c ? ` (x ${c[0]}, z ${c[1]})` : ''}: kelet ${fmtCm(it.p[0])}, dél ${fmtCm(it.p[2])}${Math.abs(it.p[1]) > 0.004 ? ', magasság ' + fmtCm(it.p[1]) : ''}${it.r ? `, forgatás ${it.r}°` : ''}`}); }
  for (const d of state.dups){ if (d.del) continue; const inf = info(d.src);
   out.push({key: d.key, label: inf.label, what: 'új másolat', p: d.p, r: d.r, text: `Új ${inf.label.toLowerCase()} (másolat): x ${d.p[0].toFixed(2)}, z ${d.p[2].toFixed(2)}${d.r ? `, forgatás ${d.r}°` : ''}`}); }
  for (const g of state.groups){ const names = g.keys.map(k => info(k).label); out.push({key: g.keys[0], label: 'Csoport', what: 'csoport', members: g.keys, text: `Csoport (${g.keys.length}): ${names.slice(0, 5).join(', ')}${names.length > 5 ? '…' : ''}`}); }
  return out;
 }
 function renderList(){
  const ch = changes(); $('eCount').textContent = ch.length ? `${ch.length} változás` : 'nincs változás';
  $('eList').innerHTML = ch.map(c => `<li><button data-k="${esc(c.key)}">${esc(c.text)}</button></li>`).join('');
  $('eSend').disabled = !ch.length; $('eAll').disabled = !ch.length;
 }
 $('eList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = /^\d+$/.test(b.dataset.k) ? +b.dataset.k : b.dataset.k;
  const g = typeof k === 'number' ? extract(k) : itemObj.get(k); if (!g) return; if (!editOn) setEdit(true);
  if (g.children[0] && g.children[0].userData.deleted){ toast('Ez a tárgy törölve van: a „Visszaállítás” hozza vissza.'); }
  select(k); const c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()); if (getMode() === 'orbit') goCam(c.clone().add(new THREE.Vector3(4, 4, 6)), c); });

 // ---------- felület bekötése
 $('eToggle').onclick = () => setEdit(!editOn);
 $('eMove').onclick = () => setTcMode('translate'); $('eRot').onclick = () => setTcMode('rotate');
 $('eY').onchange = () => setTcMode(tc.mode); $('eSnap').onchange = snapCfg;
 $('eGroup').onclick = makeGroup; $('eExplode').onclick = explode; updGroupBtns();
 $('eDel').onclick = del; $('eDup').onclick = dup; $('eReset').onclick = resetSel; $('eUndo').onclick = undo; $('eRedo').onclick = redo;
 $('eAll').onclick = async () => { if (!(await ask('Minden tárgy visszaáll az eredeti helyére, a másolatok törlődnek. Folytatod?', {ok: 'Igen, visszaállít'}))) return; hist.push(snap()); state = {items: {}, dups: [], groups: []}; lastSaved = snap(); store.set(EK, state); applyState(); };
 $('eSend').onclick = async () => {
  const ch = changes(); if (!ch.length){ toast('Nincs elküldendő változás.'); return; }
  if (!db){ $('doneBtn').click(); return; }
  const note = await ask(`${ch.length} változás megy a MANAGER-nek elbírálásra.\nRövid megjegyzés (nem kötelező):`, {input: '', ok: 'Elküldés'}); if (note === null) return;
  const head = note ? 'Megjegyzés: ' + note + '\n' : '';
  const list = head + ch.map(c => '• ' + c.text).join('\n');
  const rec_ = {kind: 'targyvaltozasok', created: new Date().toISOString(), note: String(note).slice(0, 2000), changes: ch.map(({text, label, what, d, r, p, where, members}) => ({text, label, what, d: d || null, r: r || 0, p: p || null, where: where || null, members: members || null})), state, model: EK, status: 'új'};
  $('eSend').disabled = true; toast('Küldés…');
  let ok = false, err = '';
  try { ok = await dbAdd('valtozasok', rec_, true); } catch (e) { err = (e && e.message) || String(e); }
  $('eSend').disabled = !changes().length;
  if (ok){ store.set('sent.' + EK, {at: rec_.created, n: ch.length}); toast(`Elküldve (${ch.length} változás) a MANAGER-nek elbírálásra.`); return; }
  let copied = false; try { await navigator.clipboard.writeText(list); copied = true; } catch (e) {}
  await ask((db ? 'A küldés nem sikerült' + (err ? ' (' + err + ')' : '') + '.' : 'A közös tárhely itt nem érhető el.') + (copied ? ' A lista a vágólapra került.' : '') + '\nMásold ki az alábbi listát, és illeszd be a beszélgetésbe:', {area: list, ok: 'Bezár', cancel: null});
 };
 setTcMode('translate'); snapCfg();

 // ---------- közös tárhely (db) és képtár (assets)
 async function dbAdd(col, obj, rethrow){
  if (!db) return false;
  try { const id = obj.created.replace(/[^0-9]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6); await db.doc(col + '/' + id).set(JSON.parse(JSON.stringify(obj))); return id; }
  catch (e) { console.warn(e); if (rethrow) throw e; return false; }
 }
 (async () => {
  try { if (!window.claude || !window.claude.use) return;
   db = await window.claude.use('db'); assets = await window.claude.use('assets');
   if (db){ $('sharedNote').textContent = 'A pillanatképek, megjegyzések és változások a közös tárhelyre kerülnek, a MANAGER ott látja őket.';
    db.collection('pillanatkepek').orderBy('created', 'desc').limit(40).onSnapshot(s => { shots = s.docs.map(d => ({id: d.id, ...d.data()})); renderShots(); }, () => {});
    db.collection('megjegyzesek').orderBy('created', 'asc').limit(200).onSnapshot(s => { remotePins = s.docs.map(d => ({id: d.id, ...d.data()})); renderPins(); }, () => {}); }
  } catch (e) { console.warn(e); }
 })();

 // teljes méretű pillanatképek helyi tára (IndexedDB), a beküldésig itt maradnak
 const big = (() => { const open = () => new Promise((res, rej) => { const q = indexedDB.open('tlh3d', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const run = async (mode, f) => { const d = await open(); try { return await new Promise((res, rej) => { const q = f(d.transaction('img', mode).objectStore('img')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); } finally { d.close(); } };
  return {put: (k, v) => run('readwrite', o => o.put(v, k)), get: k => run('readonly', o => o.get(k))}; })();

 // ---------- pillanatkép + rajz
 let shots = [], localShots = [];
 const ov = $('snapOv'), cv = $('snapCv'), dc = $('drawCv');
 let tool = 'pen', color = '#e5484d', strokes = [], cur = null, camState = null, baseImg = null;
 const overlayOpen = () => !ov.hidden;
 function camNow(){ const f = new THREE.Vector3(); camera.getWorldDirection(f); return {pos: camera.position.toArray().map(v => +v.toFixed(2)), tgt: camera.position.clone().addScaledVector(f, 6).toArray().map(v => +v.toFixed(2)), mode: getMode(), layers: {...on}}; }
 $('snapBtn').onclick = () => {
  const hv = helper.visible, bv = box.visible; helper.visible = false; box.visible = false;
  renderer.render(scene, camera); helper.visible = hv; box.visible = bv;
  const src = renderer.domElement; const W = Math.min(1600, src.width), H = Math.round(W * src.height / src.width);
  cv.width = dc.width = W; cv.height = dc.height = H; $('snapWrap').style.setProperty('--ar', W / H); $('snapWrap').style.width = `min(1200px, 96vw, ${(62 * W / H).toFixed(1)}vh)`;
  const c = cv.getContext('2d'); c.drawImage(src, 0, 0, W, H); measForShot(c, W, H); baseImg = c.getImageData(0, 0, W, H);
  strokes = []; redraw(); camState = camNow(); $('snapTitle').value = ''; $('snapText').value = '';
  ov.hidden = false; $('snapTitle').focus();
 };
 function pt(e){ const r = dc.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * dc.width, (e.clientY - r.top) / r.height * dc.height]; }
 dc.addEventListener('pointerdown', e => { e.preventDefault(); dc.setPointerCapture(e.pointerId); const p = pt(e);
  if (tool === 'text'){ ask('Felirat:', {input: ''}).then(t => { if (t) { strokes.push({tool, color, pts: [p], text: t.slice(0, 200)}); redraw(); } }); return; }
  cur = {tool, color, pts: [p]}; strokes.push(cur); });
 dc.addEventListener('pointermove', e => { if (!cur) return; const p = pt(e); if (cur.tool === 'pen') cur.pts.push(p); else cur.pts[1] = p; redraw(); });
 dc.addEventListener('pointerup', () => { if (cur && cur.pts.length < 2) strokes.pop(); cur = null; redraw(); });
 function redraw(){
  const c = dc.getContext('2d'); c.clearRect(0, 0, dc.width, dc.height); const lw = Math.max(3, dc.width / 320);
  for (const s of strokes){ c.strokeStyle = c.fillStyle = s.color; c.lineWidth = lw; c.lineCap = c.lineJoin = 'round';
   const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]];
   if (s.tool === 'pen'){ c.beginPath(); s.pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); }
   else if (s.tool === 'rect' && b){ c.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
   else if (s.tool === 'ell' && b){ c.beginPath(); c.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, 7); c.stroke(); }
   else if (s.tool === 'arrow' && b){ const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = lw * 5; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
    c.beginPath(); c.moveTo(...b); c.lineTo(b[0] - hl * Math.cos(ang - 0.45), b[1] - hl * Math.sin(ang - 0.45)); c.lineTo(b[0] - hl * Math.cos(ang + 0.45), b[1] - hl * Math.sin(ang + 0.45)); c.closePath(); c.fill(); }
   else if (s.tool === 'text'){ const fs = Math.round(dc.width / 45); c.font = `700 ${fs}px Manrope, sans-serif`; const w = c.measureText(s.text).width;
    c.fillStyle = 'rgba(20,22,24,.72)'; c.fillRect(a[0] - 6, a[1] - fs, w + 12, fs * 1.35); c.fillStyle = s.color; c.fillText(s.text, a[0], a[1]); }
  }
 }
 document.querySelectorAll('#snapTools [data-t]').forEach(b => b.onclick = () => { tool = b.dataset.t; document.querySelectorAll('#snapTools [data-t]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
 document.querySelectorAll('#snapTools [data-c]').forEach(b => { b.style.background = b.dataset.c; b.onclick = () => { color = b.dataset.c; document.querySelectorAll('#snapTools [data-c]').forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
 $('snapUndo').onclick = () => { strokes.pop(); redraw(); };
 $('snapClear').onclick = () => { strokes = []; redraw(); };
 $('snapClose').onclick = () => { ov.hidden = true; };
 function composite(){ const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height; const c = out.getContext('2d'); c.drawImage(cv, 0, 0); c.drawImage(dc, 0, 0); return out; }
 $('snapDl').onclick = () => { const a = document.createElement('a'); a.href = composite().toDataURL('image/png'); a.download = `tunde-lakehouse-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`; a.click(); };
 $('snapSend').onclick = async () => {
  const title = $('snapTitle').value.trim() || 'Pillanatkép', text = $('snapText').value.trim();
  const out = composite(); const blob = await new Promise(r => out.toBlob(r, 'image/png'));
  const thumb = (() => { const t = document.createElement('canvas'); t.width = 320; t.height = Math.round(320 * out.height / out.width); t.getContext('2d').drawImage(out, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.7); })();
  const recd = {kind: 'pillanatkep', created: new Date().toISOString(), title: title.slice(0, 200), comment: text.slice(0, 4000), cam: camState, drawn: strokes.length > 0, status: 'új', thumb};
  $('snapSend').disabled = true;
  try {
   if (assets && db){ const up = await assets.upload(blob); recd.assetId = up.id; recd.url = up.url; const ok = await dbAdd('pillanatkepek', recd); toast(ok ? 'Elküldve a MANAGER-nek elbírálásra.' : 'A kép feltöltődött, de a bejegyzés nem mentődött el.'); }
   else { const id = 'l' + Date.now(); let full = true; try { await big.put(id, out.toDataURL('image/jpeg', 0.88)); } catch (e) { full = false; }
    localShots.unshift({...recd, id}); store.set('shots', localShots.slice(0, 120)); renderShots(); if (!full) $('snapDl').click();
    toast('Pillanatkép elmentve. Ha minden kéréseddel megvagy, nyomd meg a „Kész vagyok” gombot.'); }
   ov.hidden = true;
  } catch (e) { toast('Nem sikerült elküldeni: ' + (e && e.message || e)); }
  $('snapSend').disabled = false;
 };
 localShots = store.get('shots', []);
 let doneIds = new Set(); const sentIds = new Set(store.get('kuldve', []));
 const stat = s => doneIds.has(s.id) ? 'végrehajtva' : sentIds.has(s.id) ? 'átadva' : (s.status || '');
 fetch('./kesz.json?x=' + Date.now()).then(r => r.ok ? r.json() : []).then(a => { doneIds = new Set(a); renderShots(); renderPins(); }).catch(() => {});
 function renderShots(){
  const all = [...shots, ...localShots].slice(0, 120);
  $('shotList').innerHTML = all.length ? all.map((s, i) => `<li><button data-i="${i}" title="${esc(s.comment || '')}"><img alt="" src="${s.thumb && s.thumb.startsWith('data:image/jpeg') ? s.thumb : ''}"><span>${esc(s.title || 'Pillanatkép')}<small>${esc(new Date(s.created).toLocaleString('hu-HU', {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'}))} · ${esc(stat(s))}</small></span></button></li>`).join('') : '<li class="empty">Még nincs pillanatkép.</li>';
  $('shotList').onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = all[+b.dataset.i]; if (s && s.cam) goCam(new THREE.Vector3(...s.cam.pos), new THREE.Vector3(...s.cam.tgt), s.cam); };
 }
 renderShots();

 // ---------- megjegyzések a 3D térben
 let pinMode = false, remotePins = [], localPins = store.get('pins', []);
 const pinLayer = $('pins');
 $('pinBtn').onclick = () => { pinMode = !pinMode; $('pinBtn').setAttribute('aria-pressed', pinMode); document.body.classList.toggle('pinning', pinMode); if (pinMode){ select(0); toast('Kattints a modellre oda, ahová a megjegyzést tennéd.'); } };
 async function placePin(e){
  const h = pick(e, meshes.filter(m => m.visible && !m.userData.deleted)); if (!h){ toast('Itt nincs felület.'); return; }
  const text = await ask('Megjegyzés ehhez a ponthoz:', {area: '', ok: 'Mentés'}); pinMode = false; $('pinBtn').setAttribute('aria-pressed', false); document.body.classList.remove('pinning');
  if (!text || !text.trim()) return;
  const p = {kind: 'megjegyzes', created: new Date().toISOString(), text: text.trim().slice(0, 2000), p: h.point.toArray().map(v => +v.toFixed(3)), cam: camNow(), status: 'nyitott'};
  const ok = await dbAdd('megjegyzesek', p);
  if (!ok){ localPins.push({...p, id: 'l' + Date.now()}); store.set('pins', localPins); }
  renderPins(); toast(ok ? 'Megjegyzés elmentve, a MANAGER látja.' : 'Megjegyzés helyben elmentve.');
 }
 let pinEls = [];
 function renderPins(){
  const all = [...remotePins, ...localPins].filter(p => p.status !== 'törölve');
  pinLayer.innerHTML = ''; pinEls = all.map((p, i) => { const b = document.createElement('button'); b.className = 'pin' + (p.status === 'lezárva' ? ' done' : ''); b.textContent = String(i + 1);
   b.title = p.text; b.onclick = () => openPin(p, i); pinLayer.appendChild(b); return [b, p]; });
  $('pinList').innerHTML = all.length ? all.map((p, i) => `<li><button data-i="${i}"><b>${i + 1}</b> ${esc(p.text)}<small>${esc(stat(p))}</small></button></li>`).join('') : '<li class="empty">Még nincs megjegyzés.</li>';
  $('pinList').onclick = e => { const b = e.target.closest('button'); if (b) openPin(all[+b.dataset.i], +b.dataset.i); };
 }
 async function openPin(p, i){
  if (p.cam) goCam(new THREE.Vector3(...p.cam.pos), new THREE.Vector3(...p.p), p.cam);
  const local = String(p.id).startsWith('l');
  const st = await ask(`${i + 1}. megjegyzés (${p.status}):\n${p.text}`, {ok: null, cancel: "Bezár", extra: [["Lezár", "lezárva"], ["Töröl", "törölve"]]});
  if (!st) return;
  if (local){ const q = localPins.find(x => x.id === p.id); q.status = st; store.set('pins', localPins); renderPins(); }
  else if (db) db.doc('megjegyzesek/' + p.id).update({status: st}).catch(e => toast('Nem sikerült: ' + e.message));
 }
 // megjegyzések, tárgymozgatások és helyi pillanatképek szövege egy listában: a beszélgetésbe illeszthető
 $('pinCopy').onclick = async () => {
  const P = [...remotePins, ...localPins].filter(p => p.status === 'nyitott'), ch = changes();
  if (!P.length && !ch.length && !localShots.length){ toast('Nincs nyitott megjegyzés ebben a böngészőben.'); return; }
  const txt = [...P.map((p, i) => `${i + 1}. ${p.text}\n   [hely ${p.p.join(' ; ')} | nézet ${(p.cam && p.cam.pos || []).join(' ; ')} | ${p.created.slice(0, 16)}]`),
   ...ch.map(c => '• ' + c.text), ...localShots.map(s => `Kép: ${s.title} – ${s.comment || ''} [nézet ${(s.cam && s.cam.pos || []).join(' ; ')} → ${(s.cam && s.cam.tgt || []).join(' ; ')} | ${s.created.slice(0, 16)}]`)].join('\n');
  let ok = false; try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {}
  ask(ok ? 'A lista a vágólapon van, illeszd be a beszélgetésbe.' : 'Jelöld ki és másold ki a listát, majd illeszd be a beszélgetésbe:', {area: txt, ok: 'Bezár', cancel: null});
 };
 // „Kész vagyok”: minden nyitott kérés egy csomagban a beküldő oldalra; ott a beillesztés menti és indítja a végrehajtást
 const POSTA = 'https://claude.ai/artifact/BEnxeCXBJWWxaVDs22QwE5';
 async function packAll(note){
  const P = localPins.filter(p => p.status === 'nyitott' && !doneIds.has(p.id)), S = localShots.filter(s => !doneIds.has(s.id)), ch = changes(), items = [];
  for (const s of S){ let img = null; try { img = await big.get(s.id); } catch (e) {} items.push({id: s.id, kind: 'pillanatkep', title: s.title, text: s.comment || '', created: s.created, cam: s.cam || null, drawn: !!s.drawn, teljes: !!img, img: img || s.thumb}); }
  for (const p of P) items.push({id: 'p' + p.id, kind: 'megjegyzes', title: 'Megjegyzés a modellen', text: p.text, created: p.created, p: p.p, cam: p.cam || null});
  if (ch.length){ const t = ch.map(c => '• ' + c.text).join('\n'); let h = 5381; for (const c of JSON.stringify(state)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; if (!doneIds.has('e' + h)) items.push({id: 'e' + h, kind: 'targyvaltozasok', title: ch.length + ' tárgy módosítása', text: t, created: new Date().toISOString(), model: EK, state}); }
  if (note) items.push({id: 'n' + Date.now(), kind: 'szoveg', title: 'Megjegyzés a listához', text: note, created: new Date().toISOString()});
  return {items, local: [...S.map(s => s.id), ...P.map(p => p.id)]};
 }
 $('doneBtn').onclick = async () => {
  $('doneBtn').disabled = true;
  try {
   const {items, local} = await packAll(); if (!items.length){ toast('Nincs beküldendő kérés ebben a böngészőben.'); return; }
   const txt = JSON.stringify({tlh: 1, items}); let ok = false; const cp = async () => { try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { console.warn(e); } }; await cp();
   if (!ok){ const g = await ask(`${items.length} kérés összekészítve. A másoláshoz még egy kattintás kell:`, {ok: null, cancel: 'Mégse', extra: [['Másolás', 1]]}); if (!g) return; await cp(); }
   local.forEach(i => sentIds.add(i)); store.set('kuldve', [...sentIds].slice(-500)); renderShots(); renderPins();
   const w = ok ? window.open(POSTA, '_blank') : null;
   const r = ask(ok ? `${items.length} kérés a vágólapon van. A megnyíló beküldő oldalon kattints a mezőbe, és nyomj Ctrl+V-t. A végrehajtás onnan magától indul.` : 'A böngésző nem engedte a másolást. Jelöld ki az alábbi szöveget (Ctrl+A), másold ki, és illeszd be a beküldő oldalon:', {area: ok ? null : txt, ok: 'Bezár', cancel: null});
   if (!w){ const box = document.body.lastElementChild.firstElementChild, a = document.createElement('a'); a.href = POSTA; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Beküldő oldal megnyitása'; a.style.cssText = 'font-weight:700;color:inherit'; box.insertBefore(a, box.lastElementChild); }
   await r;
  } finally { $('doneBtn').disabled = false; }
 };
 renderPins();
 const v3 = new THREE.Vector3();
 ctx.onFrame(() => {
  for (const [b, p] of pinEls){ v3.set(...p.p).project(camera); const vis = v3.z < 1 && Math.abs(v3.x) < 1.02 && Math.abs(v3.y) < 1.02;
   b.style.display = vis ? 'grid' : 'none'; if (vis){ b.style.left = ((v3.x + 1) / 2 * innerWidth) + 'px'; b.style.top = ((1 - v3.y) / 2 * innerHeight) + 'px'; } }
  if (box.visible && sel && itemObj.get(sel)) box.setFromObject(itemObj.get(sel)); else if (box.visible && multi.length) multiBox();
  measLabels();
 });

 // ---------- mérés: mérőszalag, terület, szintkülönbség
 let meas = null, cur3 = null; const done3 = []; const mg = new THREE.Group(); mg.renderOrder = 999; scene.add(mg); const mLayer = $('meas');
 const MC = 0xffd27a, lineMat = new THREE.LineBasicMaterial({color: MC, depthTest: false, transparent: true}), dotMat = new THREE.MeshBasicMaterial({color: MC, depthTest: false, transparent: true});
 const dotGeo = new THREE.SphereGeometry(0.045, 12, 8);
 const nf = (v, d = 2) => v.toFixed(d).replace('.', ',');
 function measSet(m){ meas = meas === m ? null : m; measCancel(true);
  for (const [id, k] of [['mDist', 'dist'], ['mArea', 'area'], ['mLvl', 'lvl']]) $(id).setAttribute('aria-pressed', meas === k);
  document.body.classList.toggle('measuring', !!meas); if (meas){ if (editOn) setEdit(false); if (pinMode) $('pinBtn').click(); }
  $('mInfo').textContent = !meas ? 'Kattints a modell felületére. Esc: aktuális mérés elvetése.' : meas === 'dist' ? 'Mérőszalag: kattints két pontra.' : meas === 'lvl' ? 'Szintkülönbség: kattints két pontra (pl. két padlóra).' : 'Terület: kattints a sarokpontokra; az első pontra kattintva, dupla kattintással vagy Enterrel zárul. Backspace: utolsó pont vissza.'; }
 function measCancel(keepMode){ if (cur3){ disposeM(cur3); cur3 = null; } if (!keepMode && meas) measSet(meas); }
 function disposeM(m){ if (m.obj){ mg.remove(m.obj); m.obj.traverse(o => o.geometry && o.geometry !== dotGeo && o.geometry.dispose()); m.obj = null; } if (m.el){ m.el.remove(); m.el = null; } }
 function measClick(e){
  const h = pick(e, meshes.filter(m => m.visible && !m.userData.deleted)); if (!h){ toast('Itt nincs felület.'); return; }
  const p = h.point.clone();
  if (!cur3) cur3 = {kind: meas, pts: []};
  if (cur3.kind === 'area' && cur3.pts.length >= 3){
   const r = renderer.domElement.getBoundingClientRect(), a = cur3.pts[0].clone().project(camera);
   const sx = (a.x + 1) / 2 * r.width + r.left, sy = (1 - a.y) / 2 * r.height + r.top;
   if (Math.hypot(sx - e.clientX, sy - e.clientY) < 14 || p.distanceTo(cur3.pts[cur3.pts.length - 1]) < 0.02){ measCloseArea(); return; } }
  if (cur3.pts.length && p.distanceTo(cur3.pts[cur3.pts.length - 1]) < 0.005) return;
  cur3.pts.push(p);
  if ((cur3.kind === 'dist' || cur3.kind === 'lvl') && cur3.pts.length === 2){ cur3.closed = true; measDraw(cur3); done3.push(cur3); cur3 = null; return; }
  measDraw(cur3);
 }
 function measCloseArea(){ if (!cur3 || cur3.kind !== 'area') return; if (cur3.pts.length < 3){ toast('A területhez legalább 3 pont kell.'); return; } cur3.closed = true; measDraw(cur3); done3.push(cur3); cur3 = null; }
 function polyArea(P){ const n = new THREE.Vector3(); for (let i = 0; i < P.length; i++){ const a = P[i], b = P[(i + 1) % P.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); } return {area: n.length() / 2, n: n.normalize()}; }
 function measDraw(m){
  if (m.obj){ mg.remove(m.obj); m.obj.traverse(o => o.geometry && o.geometry !== dotGeo && o.geometry.dispose()); }
  const g = new THREE.Group(); m.obj = g; mg.add(g);
  for (const p of m.pts){ const d = new THREE.Mesh(dotGeo, dotMat); d.position.copy(p); d.renderOrder = 999; g.add(d); }
  let line = m.pts.slice(); if (m.kind === 'area' && m.closed) line.push(m.pts[0]);
  if (m.kind === 'lvl' && m.pts.length === 2){ const [a, b] = m.pts; const c = new THREE.Vector3(a.x, b.y, a.z); line = [a, c, b]; }
  if (line.length > 1){ const L = new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), lineMat); L.renderOrder = 999; g.add(L); }
  if (!m.el){ m.el = document.createElement('div'); m.el.className = 'mlab'; mLayer.appendChild(m.el); }
  const P = m.pts; let html = '', at = P[P.length - 1];
  if (m.kind === 'dist' && P.length === 2){ const d = P[0].distanceTo(P[1]), hz = Math.hypot(P[1].x - P[0].x, P[1].z - P[0].z), dv = P[1].y - P[0].y;
   html = `${nf(d)} m<small>vízszintes ${nf(hz)} m · függőleges ${nf(Math.abs(dv) * 100, 0)} cm</small>`; at = P[0].clone().lerp(P[1], 0.5); }
  else if (m.kind === 'lvl' && P.length === 2){ const dv = P[1].y - P[0].y; html = `Δ ${dv >= 0 ? '+' : '−'}${nf(Math.abs(dv) * 100, 0)} cm<small>${nf(P[0].y)} m → ${nf(P[1].y)} m (modellmagasság)</small>`; at = new THREE.Vector3(P[0].x, (P[0].y + P[1].y) / 2, P[0].z); }
  else if (m.kind === 'area' && P.length >= 3){ const {area, n} = polyArea(P); let per = 0; for (let i = 0; i < P.length - (m.closed ? 0 : 1); i++) per += P[i].distanceTo(P[(i + 1) % P.length]);
   const hz = Math.abs(n.y) > 0.9 ? 'vízszintes' : Math.abs(n.y) < 0.15 ? 'függőleges' : 'ferde';
   html = `${m.closed ? '' : '(nyitott) '}${nf(area)} m²<small>kerület ${nf(per)} m · ${P.length} pont · ${hz} felület</small>`; at = P.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / P.length); }
  else html = m.kind === 'area' ? `${P.length}. pont` : '1. pont';
  m.el.innerHTML = html; m.at = at;
 }
 function measLabels(){ for (const m of [...done3, ...(cur3 ? [cur3] : [])]){ if (!m.el || !m.at) continue; v3.copy(m.at).project(camera); const vis = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
  m.el.style.display = vis ? 'block' : 'none'; if (vis){ m.el.style.left = ((v3.x + 1) / 2 * innerWidth) + 'px'; m.el.style.top = ((1 - v3.y) / 2 * innerHeight) + 'px'; } } }
 $('mDist').onclick = () => measSet('dist'); $('mArea').onclick = () => measSet('area'); $('mLvl').onclick = () => measSet('lvl');
 $('mClear').onclick = () => { for (const m of done3) disposeM(m); done3.length = 0; if (cur3){ disposeM(cur3); cur3 = null; } };
 renderer.domElement.addEventListener('dblclick', () => { if (meas === 'area') measCloseArea(); });
 function measForShot(c, W, H){ c.font = `700 ${Math.round(W / 70)}px Manrope, sans-serif`; c.textBaseline = 'bottom';
  for (const m of done3){ if (!m.at || !m.el) continue; v3.copy(m.at).project(camera); if (v3.z >= 1) continue; const x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H;
   const t = m.el.innerText.replace(/\n/g, ' · '); const w = c.measureText(t).width; c.fillStyle = 'rgba(20,22,24,.85)'; c.fillRect(x - w / 2 - 6, y - W / 70 - 10, w + 12, W / 70 + 8); c.fillStyle = '#ffd27a'; c.fillText(t, x - w / 2, y - 4); } }

 function toast(t){ const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 4200); }
 applyState();
 if (migrated) setTimeout(() => toast(`A korábbi (v3.2) szerkesztéseidből ${migrated} tétel átkerült az új modellre. A „Tárgyak szerkesztése” listában látod őket; az „Elküldés elbírálásra” gomb küldi tovább.`), 1500);
 return {tc, select, selectMulti, changes, state: () => state, extract, setEdit, itemObj, multi: () => multi.slice(), measSet, measures: () => done3.map(m => ({kind: m.kind, html: m.el && m.el.innerText, pts: m.pts.map(p => p.toArray())})),
  busy: () => !!meas || pinMode, tcDragging: () => !!tc.dragging, gizmoHot: () => !!(tc.object && (tc.axis || tc.dragging))};
}
