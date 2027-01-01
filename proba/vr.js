// Tunde Lakehouse 3D – VR mód (WebXR, Meta Quest 3 beépített böngésző), ARCHITECT v4.5, 2026-12-17
// 1:1 lépték (a modell méterben van), padlószint a valódi padlóhoz igazítva ('local-floor').
// Kezelés:
//  • Teleport: bármelyik kar karját előre tolod → íves célzó vonal, zöld gyűrű a célponton; elengeded → odaugrasz.
//    Ravasszal is teleportálhatsz oda, ahová az ív mutat (jobb kéz).
//  • Nyílászáró: ráfogod a sugarat (sárga) és meghúzod a ravaszt → nyit/zár.
//  • Fordulás: jobb kar oldalra billentve 30°. Séta: bal kar (fej iránya szerint), lépcsőn fel-le.
//  • Menü: bal kar X vagy Y gombja (vagy a jobb B gomb). Benne: kezdőpont, nézőpontok, megfordulás, magasság, kilépés.
export function initVR(c){
 const {THREE, renderer, scene, camera, meshes, solids, floors, sunStep, monStep, player, OPS, opToggle, btn, toast, onEnter, onExit, views, setLayer, applyLayers, on} = c;
 const V3 = THREE.Vector3;
 renderer.xr.enabled = true;
 renderer.xr.setReferenceSpaceType('local-floor');
 renderer.xr.setFramebufferScaleFactor(c.scale || 1.0);

 const rig = new THREE.Group(); rig.name = 'vrRig'; scene.add(rig);
 const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
 const DOWN = new V3(0, -1, 0), EYE = 1.6;
 const marker = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({color: 0x5fd28a, transparent: true, opacity: 0.95, depthTest: false}));
 marker.renderOrder = 999; marker.visible = false; scene.add(marker);
 const COL = {floor: 0x5fd28a, op: 0xffc94a, menu: 0x7fc4ff, none: 0xb8c4cc, bad: 0xe5484d};

 // ---- íves célzó vonal (világkoordinátában)
 const ARC_N = 40, arcPos = new Float32Array(ARC_N * 3);
 const arcGeo = new THREE.BufferGeometry(); arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
 const arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({color: COL.floor, transparent: true, opacity: 0.95, depthTest: false}));
 arc.renderOrder = 998; arc.frustumCulled = false; arc.visible = false; scene.add(arc);

 const ctrls = [0, 1].map(i => {
  const cc = renderer.xr.getController(i), gg = renderer.xr.getControllerGrip(i);
  rig.add(cc); rig.add(gg);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(0, 0, 0), new V3(0, 0, -1)]),
   new THREE.LineBasicMaterial({color: COL.none, transparent: true, opacity: 0.8}));
  line.scale.z = 4; cc.add(line);
  gg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.12, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({color: 0x2a3138, roughness: 0.6})));
  const st = {cc, gg, line, src: null, hand: '', hit: null, aim: false, turnLatch: false, btn: []};
  cc.addEventListener('connected', e => { st.src = e.data; st.hand = e.data.handedness; });
  cc.addEventListener('disconnected', () => { st.src = null; st.hit = null; });
  cc.addEventListener('select', () => act(st));
  return st;
 });

 function itemId(h){
  let o = h.object, id = 0; while (o && !o.userData.itemKey && o.parent) o = o.parent;
  if (o && o.userData.itemKey) id = o.userData.itemKey;
  else { const a = h.object.geometry && h.object.geometry.getAttribute('_obj'); if (a && h.face) id = Math.round(a.getX(h.face.a)); }
  return id;
 }
 const vis = () => meshes.filter(m => m.visible && !m.userData.deleted);
 const o3 = new V3(), d3 = new V3(), n3 = new V3(), q = new THREE.Quaternion();
 function ctrlRay(st){ st.cc.getWorldPosition(o3); st.cc.getWorldQuaternion(q); d3.set(0, 0, -1).applyQuaternion(q); }
 // íves célzás: 8 m/s kezdősebesség, gravitáció 9,8; az első találat, ha vízszintes-közeli felület → érvényes
 function arcProbe(st, list){
  ctrlRay(st);
  const v = d3.clone().multiplyScalar(8), p = o3.clone(), prev = new V3(); let n = 0, res = null;
  arcPos[0] = p.x; arcPos[1] = p.y; arcPos[2] = p.z; n = 1;
  for (let k = 1; k < ARC_N; k++){
   prev.copy(p); const dt = 0.06; v.y -= 9.8 * dt; p.addScaledVector(v, dt);
   const seg = p.clone().sub(prev), len = seg.length(); seg.normalize();
   ray.set(prev, seg); ray.far = len; const h = ray.intersectObjects(list, false)[0];
   if (h){
    arcPos[3 * n] = h.point.x; arcPos[3 * n + 1] = h.point.y; arcPos[3 * n + 2] = h.point.z; n++;
    n3.copy(h.face ? h.face.normal : DOWN).transformDirection(h.object.matrixWorld);
    // v4.9: a felület iránya a találat oldaláról (a modell egyes lapjai fordított körüljárásúak)
    if (n3.dot(seg) > 0) n3.negate();
    res = floorAt(h.point, n3.y > 0.6 ? 0.05 : 0.3);   // plafon vagy fal → függőlegesen lefelé keresünk padlót
    break;
   }
   arcPos[3 * n] = p.x; arcPos[3 * n + 1] = p.y; arcPos[3 * n + 2] = p.z; n++;
   if (p.y < rig.position.y - 30) break;
  }
  arcGeo.setDrawRange(0, n); arcGeo.attributes.position.needsUpdate = true;
  arc.material.color.setHex(res && res.kind === 'floor' ? COL.floor : COL.bad); arc.visible = true;
  return res;
 }
 // v4.9: padló keresése egy pont alatt (csak padló, terep, lépcső, stég – bútor nem)
 function floorAt(pt, back){
  const fl = floors(); ray.set(new V3(pt.x, pt.y + 0.02, pt.z).addScaledVector(d3, -back), DOWN); ray.far = 6;
  const g = ray.intersectObjects(fl, false)[0]; if (!g) return {kind: 'bad', p: pt.clone()};
  // fej fölött legyen 1,9 m szabad hely
  ray.set(new V3(g.point.x, g.point.y + 0.3, g.point.z), new V3(0, 1, 0)); ray.far = 1.6; const up = ray.intersectObjects(solids(), false)[0];
  return up ? {kind: 'bad', p: g.point.clone()} : {kind: 'floor', p: g.point.clone()};
 }
 // egyenes sugár: menü, nyílászáró
 function rayProbe(st, list){
  ctrlRay(st);
  if (menu.visible){
   ray.set(o3, d3); ray.far = 6; const hm = ray.intersectObject(menu, false)[0];
   if (hm && hm.uv){ const row = menuIndex(hm.uv); st.line.visible = true; st.line.scale.z = hm.distance; st.line.material.color.setHex(COL.menu);
    menuHover(row); return {kind: 'menu', row}; }
  }
  ray.set(o3, d3); ray.far = 25; ray.firstHitOnly = false;
  const h = ray.intersectObjects(list, false)[0]; ray.firstHitOnly = true;
  if (!h){ st.line.scale.z = 4; st.line.material.color.setHex(COL.none); return null; }
  st.line.scale.z = h.distance;
  const id = itemId(h);
  if (OPS && OPS.has(id) && h.distance < 8){ st.line.material.color.setHex(COL.op); return {kind: 'op', id}; }
  st.line.material.color.setHex(COL.none); return null;
 }
 const head = new V3();
 // v4.10: a fej helyzete a rig gyermek-kamerájából (a renderer.xr.getCamera() világmátrixa a rig eltolását/forgatását nem tartalmazza –
 // ettől ugrott máshová a teleport, és fordulás után ettől ment rossz irányba a séta)
 function headPos(){ camera.updateWorldMatrix(true, false); camera.getWorldPosition(head); return head; }
 function teleport(p){
  const hp = headPos();
  rig.position.x += p.x - hp.x; rig.position.z += p.z - hp.z; rig.position.y = p.y;
 }
 function turn(deg){
  const hp = headPos().clone(), a = THREE.MathUtils.degToRad(deg);
  rig.position.sub(hp).applyAxisAngle(new V3(0, 1, 0), a).add(hp); rig.rotation.y += a;
 }
 // a rig úgy, hogy a fej a megadott pontban legyen és a megadott irányba nézzen
 function placeHead(pos, look, floorSnap){
  const cam = camera, f = new V3(); cam.getWorldDirection(f);
  const curYaw = Math.atan2(-f.x, -f.z), want = Math.atan2(-(look[0] - pos[0]), -(look[2] - pos[2]));
  turn(THREE.MathUtils.radToDeg(want - curYaw));
  let y = pos[1] - EYE;
  if (floorSnap){ ray.set(new V3(pos[0], pos[1] - EYE + 0.6, pos[2]), DOWN); ray.far = 40; const h = ray.intersectObjects(floors(), false)[0]; if (h) y = h.point.y; }
  const hp2 = headPos(); rig.position.x += pos[0] - hp2.x; rig.position.z += pos[2] - hp2.z; rig.position.y = y;
 }
 function act(st){
  if (!menu.visible && !st.aim && st.src){ const r = rayProbe(st, vis()); if (r) st.hit = r; else if (st.hit && st.hit.kind === 'op') st.hit = null; }
  const h = st.hit; if (!h) return;
  if (h.kind === 'menu'){ if (h.row >= 0) menuPick(h.row); }
  else if (h.kind === 'op') opToggle(h.id);
  else if (h.kind === 'floor') teleport(h.p);
 }
 // folyamatos séta: ütközés derék- és fejmagasságban, lépcsőfok ≤ 0,40 m
 function walk(dx, dz, dist){
  const ss = solids(), hp = headPos(), base = rig.position.y, dir = new V3(dx, 0, dz).normalize();
  for (const hh of [0.55, 1.0, 1.5]){ ray.set(new V3(hp.x, base + hh, hp.z), dir); ray.far = dist + 0.25; const b = ray.intersectObjects(ss, false)[0];
   if (b && !(b.face && n3.copy(b.face.normal).transformDirection(b.object.matrixWorld).dot(dir) > 0)) return; }   // belülről (beragadva) nem akad
  const nx = hp.x + dir.x * dist, nz = hp.z + dir.z * dist;
  ray.set(new V3(nx, base + 0.45, nz), DOWN); ray.far = 40; const f = ray.intersectObjects(floors(), false)[0];
  rig.position.x += dir.x * dist; rig.position.z += dir.z * dist;
  if (!f) return;   // levegőben (pl. madártávlat): szabadon
  rig.position.y = f.point.y > base ? f.point.y : Math.max(f.point.y, base - 0.12);
 }

 // ---- menü (vászon textúrás panel a nézés irányában)
 let startPose = null, session = null;
 // v4.9: két oszlop – balra a nézőpontok, jobbra a műveletek
 const onoff = k => on[k] === false ? 'ki' : 'be';
 const sunTxt = () => { const e = document.getElementById('sunv'), m = document.getElementById('monv'); return (m ? m.textContent + ' ' : '') + (e ? e.textContent : ''); };
 let ACTIONS = [];
 const mkActions = () => (ACTIONS = [['start', 'Kezdőpont (előtér)'], ['turn', 'Fordulj meg (180°)'],
  ['bake', 'Fény: ' + ({day: 'valósághű nappal', night: 'valósághű este (lámpák)'}[c.bakeOn && c.bakeOn()] || 'mozgatható nap')],
  ['sun+', 'Napszak +1 óra  (' + sunTxt() + ')'], ['sun-', 'Napszak −1 óra'], ['mon+', 'Hónap +1'],
  ['L:teto', 'Tető és emelet: ' + onoff('teto')], ['L:butor', 'Bútorok: ' + onoff('butor')], ['L:kert', 'Kert: ' + onoff('kert')],
  ['L:fak', 'Fák: ' + onoff('fak')], ...(window.__el ? [['E:villany', 'Kapcsolók, aljzatok: ' + (window.__el.state.villany ? 'be' : 'ki')], ['E:villanyjel', 'Villany kiemelése: ' + (window.__el.state.villanyjel ? 'be' : 'ki')]] : []), ['L:kornyezet', 'Környezet: ' + onoff('kornyezet')],
  ['tmode', 'Fordulás: ' + (smoothTurn ? 'folyamatos' : 'ugró 30°')], ['up', 'Magasabbra (+1 m)'], ['down', 'Alacsonyabbra (−1 m)'],
  ['close', 'Menü bezárása'], ['exit', 'Kilépés a VR-ből']]);
 let smoothTurn = true;
 const ITEMS = () => { mkActions(); return [...views.map(v => ['view:' + v[0], (v[2] === 'w' ? '' : '◦ ') + v[1]]), ...ACTIONS]; };
 const MENU = {w: 1240, colW: 620, rowH: 54, rows: 0, hover: -1, items: [], nv: 0};
 function menuIndex(uv){ const col = uv.x < 0.5 ? 0 : 1, row = Math.floor((1 - uv.y) * MENU.rows) - 1; if (row < 0) return -1;
  const i = col === 0 ? row : MENU.nv + row; return (col === 0 ? row < MENU.nv : row < ACTIONS.length) ? i : -1; }
 const mcv = document.createElement('canvas'); const mtx = new THREE.CanvasTexture(mcv); mtx.colorSpace = THREE.SRGBColorSpace;
 const menu = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: mtx, transparent: true, depthTest: false}));
 menu.renderOrder = 1000; menu.visible = false; scene.add(menu);
 function drawMenu(){
  const it = MENU.items; MENU.nv = it.length - ACTIONS.length; MENU.rows = Math.max(MENU.nv, ACTIONS.length) + 1;
  const H = MENU.rows * MENU.rowH; mcv.width = MENU.w; mcv.height = H;
  const x = mcv.getContext('2d');
  x.fillStyle = 'rgba(20,26,30,0.93)'; x.fillRect(0, 0, MENU.w, H);
  x.fillStyle = '#c9a26a'; x.font = '700 28px sans-serif'; x.textBaseline = 'middle';
  x.fillText('Nézőpontok', 24, MENU.rowH / 2); x.fillText('Beállítások · kar: lép, A: választ, B: bezár', MENU.colW + 24, MENU.rowH / 2);
  x.font = '600 26px sans-serif';
  it.forEach(([k, t], i) => { const c = i < MENU.nv ? 0 : 1, r = c ? i - MENU.nv : i, y = (r + 1) * MENU.rowH, x0 = c * MENU.colW;
   if (i === MENU.hover){ x.fillStyle = '#2f6f5a'; x.fillRect(x0 + 8, y + 3, MENU.colW - 16, MENU.rowH - 6); }
   x.fillStyle = k === 'exit' ? '#ff9a8a' : '#eef2f4'; x.fillText(t, x0 + 26, y + MENU.rowH / 2); });
  mtx.needsUpdate = true;
  menu.scale.set(1.5, 1.5 * H / MENU.w, 1);
 }
 function menuHover(row){ if (row >= 0 && row !== MENU.hover){ MENU.hover = row; drawMenu(); } }
 function menuStep(dy, dx){
  const nv = MENU.nv, na = ACTIONS.length; let i = MENU.hover < 0 ? 0 : MENU.hover, c = i < nv ? 0 : 1, r = c ? i - nv : i;
  if (dx){ c = dx > 0 ? 1 : 0; r = Math.min(r, (c ? na : nv) - 1); }
  if (dy){ const n = c ? na : nv; r = (r + dy + n) % n; }
  menuHover(c ? nv + r : r);
 }
 function showMenu(v){
  if (v === undefined) v = !menu.visible;
  if (!v){ menu.visible = false; return; }
  MENU.items = ITEMS(); MENU.hover = 0; drawMenu();
  const cam = camera, hp = headPos().clone(), f = new V3(); cam.getWorldDirection(f); f.y = 0; f.normalize();
  menu.position.copy(hp).addScaledVector(f, 1.4); menu.position.y = hp.y - 0.15; menu.lookAt(hp.x, menu.position.y, hp.z);
  menu.visible = true;
 }
 function menuPick(row){
  const it = MENU.items[row]; if (!it) return; const k = it[0];
  showMenu(false);
  if (k === 'close') return;
  // beállítások: a menü nyitva marad, a felirat frissül
  const keep = () => { MENU.items = ITEMS(); drawMenu(); menu.visible = true; };
  if (k === 'sun+' || k === 'sun-'){ sunStep && sunStep(k === 'sun+' ? 1 : -1); return keep(); }
  if (k === 'bake'){ const b = c.bakeOn(); const q = c.bakeSet && c.bakeSet(b === 'day' ? 'night' : b === 'night' ? false : 'day'); if (q && q.then) q.then(() => menu.visible && keep()); return keep(); }
  if (k === 'mon+'){ monStep && monStep(1); return keep(); }
  if (k.startsWith('L:')){ const id = k.slice(2), v = on[id] === false;
   if (id === 'teto'){ setLayer('teto', v); setLayer('emelet', v); } else setLayer(id, v); applyLayers(); return keep(); }
  if (k.startsWith('E:')){ const id = k.slice(2), e = window.__el, v = !e.state[id]; e.setLayer(id, v); if (id === 'villanyjel' && v) e.setLayer('villany', true); return keep(); }
  if (k === 'tmode'){ smoothTurn = !smoothTurn; return keep(); }
  if (k === 'start' && startPose){ setLayer('teto', true); setLayer('emelet', true); applyLayers(); placeHead(startPose.pos, startPose.look, true); }
  else if (k.startsWith('view:')){
   const v = views.find(x => x[0] === k.slice(5)); if (!v) return;
   if (v[5]) for (const [kk, val] of Object.entries(v[5])) setLayer(kk, val); else { setLayer('teto', true); setLayer('emelet', true); }
   applyLayers();
   const inside = v[2] === 'w', low = v[3][1] < 3;
   placeHead(inside ? [v[3][0], v[3][1] + EYE, v[3][2]] : v[3], v[4], inside || low);
  }
  else if (k === 'turn') turn(180);
  else if (k === 'up') rig.position.y += 1;
  else if (k === 'down') rig.position.y -= 1;
  else if (k === 'roof'){ const s = !(on.teto && on.emelet); setLayer('teto', s); setLayer('emelet', s); applyLayers(); }
  else if (k === 'exit' && session) session.end();
 }
 // rövid súgó a belépéskor
 const hcv = document.createElement('canvas'); hcv.width = 720; hcv.height = 250; const htx = new THREE.CanvasTexture(hcv); htx.colorSpace = THREE.SRGBColorSpace;
 const help = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9 * 250 / 720), new THREE.MeshBasicMaterial({map: htx, transparent: true, depthTest: false}));
 help.renderOrder = 1000; help.visible = false; scene.add(help); let helpT = 0;
 (() => { const x = hcv.getContext('2d'); x.fillStyle = 'rgba(20,26,30,0.88)'; x.fillRect(0, 0, 720, 250); x.fillStyle = '#eef2f4'; x.font = '600 25px sans-serif'; x.textBaseline = 'middle';
  ['Séta: bal kar (amerre nézel) · Fordulás: jobb kar oldalra', 'Teleport: jobb kar előre, elengeded · vagy jobb ravasz', 'Ajtó, ablak: rámutatsz + ravasz', 'Menü: A vagy X · kilépés: B vagy Y hosszan']
   .forEach((t, i) => x.fillText(t, 26, 40 + i * 56)); htx.needsUpdate = true; })();

 const fw = new V3(), rt = new V3();
 const pressed = (st, i) => { const b = st.src && st.src.gamepad && st.src.gamepad.buttons[i]; return !!(b && b.pressed); };
 // v4.21: ha a képkockaidő tartósan hosszú, a felbontás lépcsőnként csökken (1,0 → 0,7), nyugalomban visszanő
 const QL = [[1, 0.35], [1, 1], [0.9, 1], [0.8, 1], [0.7, 1]]; let qi = 1, fov = -1;   // v4.22: [felbontás, peremritkítás] – ha bírja a szemüveg, a kép széle is éles
 let vpS = 1, vpT = 0, vpA = 1 / 72, vpHold = 0, vpLast = 0, fc = 0;
 function adapt(){
  const now = performance.now(), d = Math.min(0.1, (now - vpLast) / 1000); vpLast = now; vpA += (d - vpA) * 0.04; vpT += d; vpHold -= d;
  if (vpT > 0.7){ if (vpA > 1 / 62 && qi < 4){ qi++; vpT = 0; vpHold = qi === 1 ? 40 : 12; } else if (vpA < 1 / 68 && qi > 0 && vpHold <= 0){ qi--; vpT = 0; vpHold = 6; } }
  vpS = QL[qi][0]; if (fov !== QL[qi][1]){ fov = QL[qi][1]; try { renderer.xr.setFoveation(fov); } catch (e) {} }
  try { const f = renderer.xr.getFrame(), ps = f && f.getViewerPose(renderer.xr.getReferenceSpace()); if (ps) for (const v of ps.views) if (v.requestViewportScale) v.requestViewportScale(vpS); } catch (e) {}
 }
 function aimEnd(st, x, y){ if (st.aim && Math.hypot(x, y) < 0.3){ st.aim = false; if (st.hit && st.hit.kind === 'floor') teleport(st.hit.p); } }
 function tick(dt){
  marker.visible = false; arc.visible = false; syncChunks(); fc++; adapt();
  if (help.visible && (helpT -= dt) <= 0) help.visible = false;
  const list = vis();
  for (const st of ctrls){
   if (!st.src){ st.line.visible = false; continue; }
   const gp = st.src.gamepad, ax = gp && gp.axes ? gp.axes : [], x = ax[2] || 0, y = ax[3] || 0;
   // v4.9: A/X (4) és B/Y (5) – menü; B/Y hosszan (1 mp) = kilépés; menüben a kar lépteti, A/X választ, B/Y bezár
   const bA = pressed(st, 4), bB = pressed(st, 5); let bRel = false;
   if (bB){ st.holdB = (st.holdB || 0) + dt; if (st.holdB > 1.0 && !st.exitDone){ st.exitDone = true; if (session) session.end(); } }
   else { if (st.btn[1] && st.holdB < 0.6) bRel = true; st.holdB = 0; st.exitDone = false; }
   if (menu.visible){
    if (bA && !st.btn[0]){ if (MENU.hover >= 0) menuPick(MENU.hover); }
    else if (bRel) showMenu(false);
    if (Math.abs(y) > 0.6 && !st.navLatch){ st.navLatch = true; menuStep(y > 0 ? 1 : -1, 0); }
    else if (Math.abs(x) > 0.6 && !st.navLatch){ st.navLatch = true; menuStep(0, x > 0 ? 1 : -1); }
    else if (Math.hypot(x, y) < 0.3) st.navLatch = false;
   } else if (bA && !st.btn[0]) showMenu(true);
   st.btn[0] = bA; st.btn[1] = bB;
   if (menu.visible){ const rh = rayProbe(st, list); st.hit = rh && rh.kind === 'menu' ? rh : null; continue; }
   const fwdPush = st.hand !== 'left' && y < -0.75 && Math.abs(x) < 0.35;   // teleport célzás csak a jobb karral (a bal kar sétál)
   if (fwdPush) st.aim = true;
   if (st.hand === 'left' && !st.aim && Math.hypot(x, y) > 0.15){
    camera.getWorldDirection(fw); fw.y = 0; fw.normalize(); rt.set(-fw.z, 0, fw.x);
    const vx = fw.x * -y + rt.x * x, vz = fw.z * -y + rt.z * x, sp = Math.min(1, Math.hypot(x, y)) * 1.5 * dt;
    if (Math.hypot(vx, vz) > 1e-4) walk(vx, vz, sp);
   }
   if (st.hand !== 'left' && !st.aim){
    if (smoothTurn){ if (Math.abs(x) > 0.25 && Math.abs(y) < 0.6) turn(-Math.sign(x) * (Math.abs(x) - 0.25) / 0.75 * 100 * dt); }
    else if (Math.abs(x) > 0.7 && Math.abs(y) < 0.5){ if (!st.turnLatch){ turn(x > 0 ? -30 : 30); st.turnLatch = true; } }
    else if (Math.abs(x) < 0.3) st.turnLatch = false;
   }
   st.line.visible = st.src.targetRayMode !== 'screen';
   if (st.seen && (fc + (st.hand === 'left' ? 2 : 0)) % (st.aim ? 2 : 4)){ marker.visible = marker.visible || !!st.mv; arc.visible = arc.visible || !!st.av; if (st.av) st.line.visible = false; aimEnd(st, x, y); continue; }   // v4.21: a célzás nem minden képkockán számol
   st.seen = true; st.mv = st.av = false;
   const rh = st.aim ? null : rayProbe(st, list);
   if (rh){ st.hit = rh; }
   else if (st.aim || st.hand !== 'left'){
    const ah = arcProbe(st, solids());
    st.hit = ah && ah.kind === 'floor' ? ah : null;
    st.line.visible = false;
    if (st.hit){ marker.position.copy(st.hit.p).y += 0.02; marker.visible = true; }
   } else st.hit = null;
   if (st.hand !== 'left' || st.aim){ st.mv = marker.visible; st.av = arc.visible; }
   aimEnd(st, x, y);
  }
 }

 // v4.10: VR-ben a nagy, egész telket átfogó összevont mesh-ek 6 m-es cellákra bontva (közös csúcspufferrel), így a látómezőn
 // kívüli részeket a GPU meg sem kapja; az eredeti mesh láthatatlan gömböt kap (rajzolásból kiesik, sugárkövetésben marad)
 const CELL = 6, chunks = []; let chunked = false;  /* CELL: ennél kisebb kiterjedésű mesh nem bomlik */ const FAR = new THREE.Sphere(new V3(0, -1e7, 0), 0);
 // v4.19: egy ajtó, ablak nyitásakor vagy tárgy mozgatásakor a szárny háromszögei kikerülnek az összevont mesh indexéből; ilyenkor a cellák
 // indexét is frissíteni kell, különben a kilincs, fogantyú a zárt helyén is látszik
 function cellsOf(m){
  const g = m.geometry, P = g.attributes.position, ix = g.index.array, cells = new Map(), w = new V3();
  for (let t = 0; t < ix.length; t += 3){
   w.set(0, 0, 0); for (let k = 0; k < 3; k++){ w.x += P.getX(ix[t + k]); w.y += P.getY(ix[t + k]); w.z += P.getZ(ix[t + k]); }
   w.multiplyScalar(1 / 3).applyMatrix4(m.matrixWorld);
   // a ház körül (x −3…10, z −3…16) egy cella; kívül 8 körcikk × 2 gyűrű (40 m-ig és azon túl) – mesh-enként legfeljebb 17 rajzolás
   const dx = w.x - 3.5, dz = w.z - 6.2, inH = w.x > -3 && w.x < 10 && w.z > -3 && w.z < 16;
   const key = inH ? 'h' : (Math.floor((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI) * 8) % 8) + (Math.hypot(dx, dz) < 40 ? 'n' : 'f'); let a = cells.get(key); if (!a) cells.set(key, a = []); a.push(ix[t], ix[t + 1], ix[t + 2]);
  }
  return cells;
 }
 function buildChunks(){
  const bb = new THREE.Box3();
  for (const m of meshes.slice()){
   if (m.userData.itemPart || !m.geometry.index || m.isInstancedMesh || Array.isArray(m.material)) continue;
   const g = m.geometry, P = g.attributes.position; g.computeBoundingBox(); bb.copy(g.boundingBox).applyMatrix4(m.matrixWorld);
   if (Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) < 2 * CELL) continue;
   m.updateWorldMatrix(true, false);
   const cells = cellsOf(m); if (cells.size < 2) continue;
   for (const [key, a] of cells){
    const cg = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) cg.setAttribute(n, at);
    cg.setIndex(new THREE.BufferAttribute(new Uint32Array(a), 1));
    // a befoglaló gömb csak a cella csúcsaiból (a computeBoundingSphere a teljes közös csúcspuffert nézné)
    const cb = new THREE.Box3(), cv = new V3(); for (const i of a) cb.expandByPoint(cv.fromBufferAttribute(P, i));
    cg.boundingBox = cb; cg.boundingSphere = cb.getBoundingSphere(new THREE.Sphere());
    const cm = new THREE.Mesh(cg, m.material); cm.castShadow = m.castShadow; cm.receiveShadow = m.receiveShadow; cm.renderOrder = m.renderOrder;
    cm.matrixAutoUpdate = false; cm.matrix.copy(m.matrixWorld); cm.matrixWorld.copy(m.matrixWorld); cm.matrixWorldAutoUpdate = false;
    cm.visible = false; cm.userData.vrChunk = true; cm.userData.key = key; scene.add(cm); chunks.push([cm, m]);
   }
   m.userData.vrChunked = true; m.userData.vrIx = g.index;
  }
 }
 function refreshChunks(){
  for (const m of meshes){ if (!m.userData.vrChunked || m.geometry.index === m.userData.vrIx) continue;
   m.userData.vrIx = m.geometry.index; const cells = cellsOf(m);
   for (const [cm, s] of chunks) if (s === m) cm.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(cells.get(cm.userData.key) || []), 1)); }
 }
 // v4.21: gyors rajzolás (fastvr.js); ha nem készült el, marad a régi, cellákra bontott út
 let fast = null, fastP = null;
 const prepFast = () => fastP || (fastP = (c.bakeReady || Promise.resolve()).then(() => import('./fastvr.js')).then(m => m.buildFast({THREE, scene, meshes, bake: c.bake(), camera, renderer, isBaked: c.bakeOn})).then(f => { fast = f; if (live && !chunked) fast.setOn(true, on); return f; }).catch(e => { console.warn('fastvr', e); return null; }));
 function setChunks(v){
  if (fast){ live = v; fast.setOn(v, on); return; }
  if (v && !chunked){ buildChunks(); chunked = true; } else if (v) refreshChunks();
  for (const m of meshes) if (m.userData.vrChunked){ if (v) m.boundingSphere = FAR; else delete m.boundingSphere; }
  for (const [cm, m] of chunks) cm.visible = v && m.visible;
  live = v;
 }
 let live = false;
 function syncChunks(){ if (!live) return; if (fast && fast.live()){ fast.update(on, c.shadowPending()); return; } refreshChunks(); for (const [cm, m] of chunks) cm.visible = m.visible; }

 let saved = null;
 async function enter(){
  try {
   const s = await navigator.xr.requestSession('immersive-vr', {optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']});
   saved = {parent: camera.parent, pos: camera.position.clone(), quat: camera.quaternion.clone(), shadow: renderer.shadowMap.autoUpdate, near: camera.near, far: camera.far};
   camera.near = 0.1; camera.far = 700; camera.updateProjectionMatrix();   // VR: szokásos mélységpuffer, szűkebb tartomány
   await Promise.race([prepFast(), new Promise(r => setTimeout(r, 6000))]);
   try { setChunks(true); } catch (e) { console.warn('chunks', e); }
   // kezdőhely: a séta mód helyzete, ennek híján a bejárati előtér
   const p = player.placed ? player.feet.clone() : new V3(0.75, 1.1, 7.7);   // v4.9: előtér
   const yaw = player.placed ? player.yaw : Math.atan2(-(3.6 - 0.75), -(3.4 - 7.7));
   ray.set(new V3(p.x, p.y + 1.0, p.z), DOWN); ray.far = 40; const f = ray.intersectObjects(floors(), false)[0]; if (f) p.y = f.point.y;
   startPose = {pos: [p.x, p.y + EYE, p.z], look: [p.x - Math.sin(yaw), p.y + EYE, p.z - Math.cos(yaw)]};
   rig.position.copy(p); rig.rotation.set(0, yaw, 0);
   rig.add(camera); camera.position.set(0, 0, 0); camera.quaternion.identity();
   renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
   await renderer.xr.setSession(s); session = s;
   try { renderer.xr.setFoveation(0.35); } catch (e) {} qi = 0; fov = -1;
   try { if (s.supportedFrameRates && [...s.supportedFrameRates].includes(72)) s.updateTargetFrameRate(72).catch(() => {}); } catch (e) {}
   vpS = 1; vpT = 0; vpA = 1 / 72; vpHold = 0;
   onEnter && onEnter();
   setTimeout(() => { const cam = camera, hp = headPos().clone(), fd = new V3(); cam.getWorldDirection(fd); fd.y = 0; fd.normalize();
    help.position.copy(hp).addScaledVector(fd, 1.2); help.position.y = hp.y - 0.25; help.lookAt(hp.x, help.position.y, hp.z); help.visible = true; helpT = 8; }, 400);
   s.addEventListener('end', () => {
    if (saved){ rig.remove(camera); if (saved.parent) saved.parent.add(camera); camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat);
     renderer.shadowMap.autoUpdate = saved.shadow; camera.near = saved.near; camera.far = saved.far; camera.updateProjectionMatrix(); saved = null; }
    setChunks(false);
    marker.visible = false; arc.visible = false; menu.visible = false; help.visible = false; session = null; onExit && onExit();
   });
  } catch (e){
   toast('A VR nem indult el: ' + (e && e.message ? e.message : e) + (e && e.name === 'SecurityError' ? ' – a beágyazott nézőben a böngésző tiltja a VR-t.' : ''));
  }
 }
 btn.onclick = () => { if (!navigator.xr){ toast('Ebben a böngészőben nincs VR (WebXR). Nyisd meg az oldalt a Quest 3 beépített böngészőjében.'); return; } enter(); };
 if (navigator.xr && navigator.xr.isSessionSupported){
  navigator.xr.isSessionSupported('immersive-vr').then(ok => { btn.hidden = false; btn.dataset.state = ok ? 'ok' : 'no'; if (!ok) btn.onclick = () => toast('Nem találok VR-headsetet. A Meta Quest 3 beépített böngészőjében nyisd meg ezt az oldalt, és ott nyomd meg a VR gombot.'); })
   .catch(e => { btn.hidden = false; btn.dataset.state = 'blocked'; btn.onclick = () => toast('A VR itt le van tiltva (' + (e.name || 'hiba') + '): a beágyazott nézőben a böngésző nem engedi a VR-t.'); });
 }
 tick.dbg = {prepFast, fast: () => fast, setChunks, syncChunks, chunks, headPos, turn, teleport, rig};
 return tick;
}
