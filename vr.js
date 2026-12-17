// Tunde Lakehouse 3D – VR mód (WebXR, Meta Quest 3 beépített böngésző), ARCHITECT v4.5, 2026-12-17
// 1:1 lépték (a modell méterben van), padlószint a valódi padlóhoz igazítva ('local-floor').
// Kezelés:
//  • Teleport: bármelyik kar karját előre tolod → íves célzó vonal, zöld gyűrű a célponton; elengeded → odaugrasz.
//    Ravasszal is teleportálhatsz oda, ahová az ív mutat (jobb kéz).
//  • Nyílászáró: ráfogod a sugarat (sárga) és meghúzod a ravaszt → nyit/zár.
//  • Fordulás: jobb kar oldalra billentve 30°. Séta: bal kar (fej iránya szerint), lépcsőn fel-le.
//  • Menü: bal kar X vagy Y gombja (vagy a jobb B gomb). Benne: kezdőpont, nézőpontok, megfordulás, magasság, kilépés.
export function initVR(c){
 const {THREE, renderer, scene, camera, meshes, solids, player, OPS, opToggle, btn, toast, onEnter, onExit, views, setLayer, applyLayers, on} = c;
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
 const ARC_N = 72, arcPos = new Float32Array(ARC_N * 3);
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
   prev.copy(p); const dt = 0.035; v.y -= 9.8 * dt; p.addScaledVector(v, dt);
   const seg = p.clone().sub(prev), len = seg.length(); seg.normalize();
   ray.set(prev, seg); ray.far = len; const h = ray.intersectObjects(list, false)[0];
   if (h){
    arcPos[3 * n] = h.point.x; arcPos[3 * n + 1] = h.point.y; arcPos[3 * n + 2] = h.point.z; n++;
    n3.copy(h.face ? h.face.normal : DOWN).transformDirection(h.object.matrixWorld);
    res = n3.y > 0.6 ? {kind: 'floor', p: h.point.clone()} : {kind: 'bad', p: h.point.clone()};
    break;
   }
   arcPos[3 * n] = p.x; arcPos[3 * n + 1] = p.y; arcPos[3 * n + 2] = p.z; n++;
   if (p.y < rig.position.y - 30) break;
  }
  arcGeo.setDrawRange(0, n); arcGeo.attributes.position.needsUpdate = true;
  arc.material.color.setHex(res && res.kind === 'floor' ? COL.floor : COL.bad); arc.visible = true;
  return res;
 }
 // egyenes sugár: menü, nyílászáró
 function rayProbe(st, list){
  ctrlRay(st);
  if (menu.visible){
   ray.set(o3, d3); ray.far = 6; const hm = ray.intersectObject(menu, false)[0];
   if (hm && hm.uv){ const row = Math.floor((1 - hm.uv.y) * MENU.rows) - 1; st.line.visible = true; st.line.scale.z = hm.distance; st.line.material.color.setHex(COL.menu);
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
 function headPos(){ renderer.xr.getCamera().getWorldPosition(head); return head; }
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
  const cam = renderer.xr.getCamera(), f = new V3(); cam.getWorldDirection(f);
  const curYaw = Math.atan2(-f.x, -f.z), want = Math.atan2(-(look[0] - pos[0]), -(look[2] - pos[2]));
  turn(THREE.MathUtils.radToDeg(want - curYaw));
  let y = pos[1] - EYE;
  if (floorSnap){ ray.set(new V3(pos[0], pos[1] - EYE + 0.6, pos[2]), DOWN); ray.far = 40; const h = ray.intersectObjects(solids(), false)[0]; if (h) y = h.point.y; }
  const hp2 = headPos(); rig.position.x += pos[0] - hp2.x; rig.position.z += pos[2] - hp2.z; rig.position.y = y;
 }
 function act(st){
  const h = st.hit; if (!h) return;
  if (h.kind === 'menu') menuPick(h.row);
  else if (h.kind === 'op') opToggle(h.id);
  else if (h.kind === 'floor') teleport(h.p);
 }
 // folyamatos séta: ütközés derék- és fejmagasságban, lépcsőfok ≤ 0,40 m
 function walk(dx, dz, dist){
  const ss = solids(), hp = headPos(), base = rig.position.y, dir = new V3(dx, 0, dz).normalize();
  for (const hh of [0.5, 1.0, 1.5]){ ray.set(new V3(hp.x, base + hh, hp.z), dir); ray.far = dist + 0.25; if (ray.intersectObjects(ss, false)[0]) return; }
  const nx = hp.x + dir.x * dist, nz = hp.z + dir.z * dist;
  ray.set(new V3(nx, base + 0.45, nz), DOWN); ray.far = 40; const f = ray.intersectObjects(ss, false)[0];
  rig.position.x += dir.x * dist; rig.position.z += dir.z * dist;
  if (!f) return;   // levegőben (pl. madártávlat): szabadon
  rig.position.y = f.point.y > base ? f.point.y : Math.max(f.point.y, base - 0.12);
 }

 // ---- menü (vászon textúrás panel a nézés irányában)
 let startPose = null, session = null;
 const ITEMS = () => [
  ['start', 'Vissza a kezdőpontra'],
  ...views.map(v => ['view:' + v[0], (v[2] === 'w' ? 'Belül · ' : 'Kívül · ') + v[1]]),
  ['turn', 'Fordulj meg (180°)'], ['up', 'Magasabbra (+1 m)'], ['down', 'Alacsonyabbra (−1 m)'],
  ['roof', 'Tető és emelet: ki / be'], ['exit', 'Kilépés a VR-ből']];
 const MENU = {w: 720, rowH: 60, rows: 0, hover: -1, items: []};
 const mcv = document.createElement('canvas'); const mtx = new THREE.CanvasTexture(mcv); mtx.colorSpace = THREE.SRGBColorSpace;
 const menu = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: mtx, transparent: true, depthTest: false}));
 menu.renderOrder = 1000; menu.visible = false; scene.add(menu);
 function drawMenu(){
  const it = MENU.items, H = (it.length + 1) * MENU.rowH; mcv.width = MENU.w; mcv.height = H; MENU.rows = it.length + 1;
  const x = mcv.getContext('2d');
  x.fillStyle = 'rgba(20,26,30,0.93)'; x.fillRect(0, 0, MENU.w, H);
  x.fillStyle = '#c9a26a'; x.font = '700 30px sans-serif'; x.textBaseline = 'middle';
  x.fillText('Tunde Lakehouse · VR menü', 24, MENU.rowH / 2);
  x.font = '600 27px sans-serif';
  it.forEach(([k, t], i) => { const y = (i + 1) * MENU.rowH;
   if (i === MENU.hover){ x.fillStyle = '#2f6f5a'; x.fillRect(8, y + 4, MENU.w - 16, MENU.rowH - 8); }
   x.fillStyle = k === 'exit' ? '#ff9a8a' : '#eef2f4'; x.fillText(t, 28, y + MENU.rowH / 2); });
  mtx.needsUpdate = true;
  menu.scale.set(0.9, 0.9 * H / MENU.w, 1);
 }
 function menuHover(row){ if (row !== MENU.hover){ MENU.hover = row; drawMenu(); } }
 function showMenu(v){
  if (v === undefined) v = !menu.visible;
  if (!v){ menu.visible = false; return; }
  MENU.items = ITEMS(); MENU.hover = -1; drawMenu();
  const cam = renderer.xr.getCamera(), hp = headPos().clone(), f = new V3(); cam.getWorldDirection(f); f.y = 0; f.normalize();
  menu.position.copy(hp).addScaledVector(f, 1.1); menu.position.y = hp.y - 0.2; menu.lookAt(hp.x, menu.position.y, hp.z);
  menu.visible = true;
 }
 function menuPick(row){
  const it = MENU.items[row]; if (!it) return; const k = it[0];
  showMenu(false);
  if (k === 'start' && startPose){ setLayer('teto', true); setLayer('emelet', true); applyLayers(); placeHead(startPose.pos, startPose.look, true); }
  else if (k.startsWith('view:')){
   const v = views.find(x => x[0] === k.slice(5)); if (!v) return;
   if (v[5]) for (const [kk, val] of Object.entries(v[5])) setLayer(kk, val); else { setLayer('teto', true); setLayer('emelet', true); }
   applyLayers();
   const inside = v[2] === 'w', low = v[3][1] < 3;
   placeHead(inside ? [v[3][0], v[3][1] + 0.4 + EYE, v[3][2]] : v[3], v[4], inside || low);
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
 (() => { const x = hcv.getContext('2d'); x.fillStyle = 'rgba(20,26,30,0.88)'; x.fillRect(0, 0, 720, 250); x.fillStyle = '#eef2f4'; x.font = '600 27px sans-serif'; x.textBaseline = 'middle';
  ['Teleport: kar előre → ív → elengeded', 'Séta: bal kar · Fordulás: jobb kar oldalra', 'Ajtó, ablak: rámutatsz + ravasz', 'Menü (nézőpontok, kilépés): X / Y gomb']
   .forEach((t, i) => x.fillText(t, 26, 40 + i * 56)); htx.needsUpdate = true; })();

 const fw = new V3(), rt = new V3();
 const pressed = (st, i) => { const b = st.src && st.src.gamepad && st.src.gamepad.buttons[i]; return !!(b && b.pressed); };
 function tick(dt){
  marker.visible = false; arc.visible = false;
  if (help.visible && (helpT -= dt) <= 0) help.visible = false;
  const list = vis();
  for (const st of ctrls){
   if (!st.src){ st.line.visible = false; continue; }
   const gp = st.src.gamepad, ax = gp && gp.axes ? gp.axes : [], x = ax[2] || 0, y = ax[3] || 0;
   // menü gomb: bal X/Y (4, 5), jobb B (5) – élre
   const mb = st.hand === 'left' ? (pressed(st, 4) || pressed(st, 5)) : pressed(st, 5);
   if (mb && !st.btn[0]) showMenu(); st.btn[0] = mb;
   const fwdPush = y < -0.75 && Math.abs(x) < 0.35;
   if (fwdPush) st.aim = true;
   if (st.hand === 'left' && !st.aim && Math.hypot(x, y) > 0.15){
    renderer.xr.getCamera().getWorldDirection(fw); fw.y = 0; fw.normalize(); rt.set(-fw.z, 0, fw.x);
    const vx = fw.x * -y + rt.x * x, vz = fw.z * -y + rt.z * x, sp = Math.min(1, Math.hypot(x, y)) * 1.5 * dt;
    if (Math.hypot(vx, vz) > 1e-4) walk(vx, vz, sp);
   }
   if (st.hand !== 'left'){
    if (Math.abs(x) > 0.7 && Math.abs(y) < 0.5){ if (!st.turnLatch){ turn(x > 0 ? -30 : 30); st.turnLatch = true; } }
    else if (Math.abs(x) < 0.3) st.turnLatch = false;
   }
   st.line.visible = st.src.targetRayMode !== 'screen';
   const rh = st.aim ? null : rayProbe(st, list);
   if (rh){ st.hit = rh; }
   else if (st.aim || st.hand !== 'left'){
    const ah = arcProbe(st, list);
    st.hit = ah && ah.kind === 'floor' ? ah : null;
    st.line.visible = false;
    if (st.hit){ marker.position.copy(st.hit.p).y += 0.02; marker.visible = true; }
   } else st.hit = null;
   if (st.aim && Math.hypot(x, y) < 0.3){ st.aim = false; if (st.hit && st.hit.kind === 'floor') teleport(st.hit.p); }
  }
 }

 let saved = null;
 async function enter(){
  try {
   const s = await navigator.xr.requestSession('immersive-vr', {optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']});
   saved = {parent: camera.parent, pos: camera.position.clone(), quat: camera.quaternion.clone(), shadow: renderer.shadowMap.autoUpdate};
   // kezdőhely: a séta mód helyzete, ennek híján a bejárati előtér
   const p = player.placed ? player.feet.clone() : new V3(6.2, 1.1, 1.95);
   const yaw = player.placed ? player.yaw : Math.atan2(-(3.4 - 6.2), -(6.9 - 1.95));
   ray.set(new V3(p.x, p.y + 1.0, p.z), DOWN); ray.far = 40; const f = ray.intersectObjects(solids(), false)[0]; if (f) p.y = f.point.y;
   startPose = {pos: [p.x, p.y + EYE, p.z], look: [p.x - Math.sin(yaw), p.y + EYE, p.z - Math.cos(yaw)]};
   rig.position.copy(p); rig.rotation.set(0, yaw, 0);
   rig.add(camera); camera.position.set(0, 0, 0); camera.quaternion.identity();
   renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
   await renderer.xr.setSession(s); session = s;
   try { renderer.xr.setFoveation(1); } catch (e) {}
   onEnter && onEnter();
   setTimeout(() => { const cam = renderer.xr.getCamera(), hp = headPos().clone(), fd = new V3(); cam.getWorldDirection(fd); fd.y = 0; fd.normalize();
    help.position.copy(hp).addScaledVector(fd, 1.2); help.position.y = hp.y - 0.25; help.lookAt(hp.x, help.position.y, hp.z); help.visible = true; helpT = 8; }, 400);
   s.addEventListener('end', () => {
    if (saved){ rig.remove(camera); if (saved.parent) saved.parent.add(camera); camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat);
     renderer.shadowMap.autoUpdate = saved.shadow; saved = null; }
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
 return tick;
}
