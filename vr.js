// Tunde Lakehouse 3D – VR mód (WebXR, Meta Quest 3 beépített böngésző), ARCHITECT v4.4, 2026-12-17
// 1:1 lépték (a modell méterben van), padlószint a valódi padlóhoz igazítva ('local-floor').
// Kezelés: jobb kar – mutatás + ravasz: teleport a padlóra / nyílászáró nyitása-zárása;
//           jobb kar karja előre tolva, majd elengedve: teleport; jobb kar oldalra: 30°-os fordulás;
//           bal kar: folyamatos séta (fej iránya szerint), lépcsőn fel-le, falon nem megy át.
export function initVR(c){
 const {THREE, renderer, scene, camera, meshes, solids, player, OPS, opToggle, btn, toast, onEnter, onExit} = c;
 const V3 = THREE.Vector3;
 renderer.xr.enabled = true;
 renderer.xr.setReferenceSpaceType('local-floor');
 renderer.xr.setFramebufferScaleFactor(0.9);

 const rig = new THREE.Group(); rig.name = 'vrRig'; scene.add(rig);
 const ray = new THREE.Raycaster(); ray.firstHitOnly = true;
 const DOWN = new V3(0, -1, 0);
 const marker = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.25, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({color: 0x5fd28a, transparent: true, opacity: 0.9, depthTest: false}));
 marker.renderOrder = 999; marker.visible = false; scene.add(marker);
 const COL = {floor: 0x5fd28a, op: 0xffc94a, none: 0xb8c4cc};

 const ctrls = [0, 1].map(i => {
  const cc = renderer.xr.getController(i), gg = renderer.xr.getControllerGrip(i);
  rig.add(cc); rig.add(gg);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(0, 0, 0), new V3(0, 0, -1)]),
   new THREE.LineBasicMaterial({color: COL.none, transparent: true, opacity: 0.8}));
  line.scale.z = 4; cc.add(line);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.12, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({color: 0x2a3138, roughness: 0.6}));
  gg.add(body);
  const st = {cc, gg, line, src: null, hand: '', hit: null, aim: false, turnLatch: false};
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
 const o3 = new V3(), d3 = new V3(), n3 = new V3(), q = new THREE.Quaternion();
 function probe(st){
  st.cc.getWorldPosition(o3); st.cc.getWorldQuaternion(q); d3.set(0, 0, -1).applyQuaternion(q);
  ray.set(o3, d3); ray.far = 25; ray.firstHitOnly = false;
  const hits = ray.intersectObjects(meshes.filter(m => m.visible && !m.userData.deleted), false); ray.firstHitOnly = true;
  const h = hits[0]; if (!h){ st.hit = null; st.line.scale.z = 4; st.line.material.color.setHex(COL.none); return; }
  st.line.scale.z = h.distance;
  const id = itemId(h);
  if (OPS && OPS.has(id) && h.distance < 8){ st.hit = {kind: 'op', id}; st.line.material.color.setHex(COL.op); return; }
  n3.copy(h.face ? h.face.normal : DOWN).transformDirection(h.object.matrixWorld);
  if (n3.y > 0.65 && h.distance < 18){ st.hit = {kind: 'floor', p: h.point.clone()}; st.line.material.color.setHex(COL.floor); return; }
  st.hit = null; st.line.material.color.setHex(COL.none);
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
 function act(st){
  if (!st.hit) return;
  if (st.hit.kind === 'op') opToggle(st.hit.id);
  else if (st.hit.kind === 'floor') teleport(st.hit.p);
 }
 // folyamatos séta: ütközés derék- és fejmagasságban, lépcsőfok ≤ 0,40 m
 function walk(dx, dz, dist){
  const ss = solids(), hp = headPos(), base = rig.position.y, dir = new V3(dx, 0, dz).normalize();
  for (const hh of [0.5, 1.0, 1.5]){ ray.set(new V3(hp.x, base + hh, hp.z), dir); ray.far = dist + 0.25; if (ray.intersectObjects(ss, false)[0]) return; }
  const nx = hp.x + dir.x * dist, nz = hp.z + dir.z * dist;
  ray.set(new V3(nx, base + 0.45, nz), DOWN); ray.far = 40; const f = ray.intersectObjects(ss, false)[0];
  if (!f) return;
  rig.position.x += dir.x * dist; rig.position.z += dir.z * dist;
  rig.position.y = f.point.y > base ? f.point.y : Math.max(f.point.y, base - 0.12);
 }
 const fw = new V3(), rt = new V3();
 function tick(dt){
  marker.visible = false;
  for (const st of ctrls){
   if (!st.src){ st.line.visible = false; continue; }
   st.line.visible = !!st.src.targetRayMode && st.src.targetRayMode !== 'screen';
   const gp = st.src.gamepad, ax = gp && gp.axes ? gp.axes : [], x = ax[2] || 0, y = ax[3] || 0;
   if (st.hand === 'left'){
    if (Math.hypot(x, y) > 0.15){
     renderer.xr.getCamera().getWorldDirection(fw); fw.y = 0; fw.normalize(); rt.set(-fw.z, 0, fw.x);
     const vx = fw.x * -y + rt.x * x, vz = fw.z * -y + rt.z * x, sp = Math.min(1, Math.hypot(x, y)) * 1.5 * dt;
     if (Math.hypot(vx, vz) > 1e-4) walk(vx, vz, sp);
    }
    probe(st);
   } else {
    if (Math.abs(x) > 0.7 && Math.abs(y) < 0.5){ if (!st.turnLatch){ turn(x > 0 ? -30 : 30); st.turnLatch = true; } }
    else if (Math.abs(x) < 0.3) st.turnLatch = false;
    probe(st);
    if (y < -0.7) st.aim = true;
    else if (st.aim && Math.abs(y) < 0.3){ st.aim = false; if (st.hit && st.hit.kind === 'floor') teleport(st.hit.p); }
   }
   if (st.hit && st.hit.kind === 'floor'){ marker.position.copy(st.hit.p).y += 0.02; marker.visible = true; }
  }
 }

 let saved = null;
 async function enter(){
  try {
   const s = await navigator.xr.requestSession('immersive-vr', {optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']});
   saved = {parent: camera.parent, pos: camera.position.clone(), quat: camera.quaternion.clone(), shadow: renderer.shadowMap.autoUpdate};
   // kezdőhely: a séta mód helyzete, ennek híján a bejárati előtér
   const p = player.placed ? player.feet.clone() : new V3(6.2, 0.7, 1.95);
   const yaw = player.placed ? player.yaw : Math.atan2(-(3.4 - 6.2), -(6.9 - 1.95));
   ray.set(new V3(p.x, p.y + 1.0, p.z), DOWN); ray.far = 40; const f = ray.intersectObjects(solids(), false)[0]; if (f) p.y = f.point.y;
   rig.position.copy(p); rig.rotation.set(0, yaw, 0);
   rig.add(camera); camera.position.set(0, 0, 0); camera.quaternion.identity();
   renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
   await renderer.xr.setSession(s);
   try { renderer.xr.setFoveation(1); } catch (e) {}
   onEnter && onEnter();
   s.addEventListener('end', () => {
    if (saved){ rig.remove(camera); if (saved.parent) saved.parent.add(camera); camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat);
     renderer.shadowMap.autoUpdate = saved.shadow; saved = null; }
    marker.visible = false; onExit && onExit();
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
