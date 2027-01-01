// Tunde Lakehouse 3D – export Twinmotionhoz (GLB egy ZIP-ben), ARCHITECT v4.4, 2026-12-17
// A nézőben éppen látható állapotot menti: a bekapcsolt rétegeket, a szerkesztéseket (törlés, mozgatás,
// forgatás, másolat) és a nyílászárók nyitott/zárt állását. Lépték: 1 egység = 1 méter, Y felfelé (glTF szabvány),
// x = kelet, −z = észak (a tó felé). A tárgyak (bútorok, nyílászárók, lámpák…) külön objektumok, az origójuk
// az aljuk közepén van, így Twinmotionban egyenként mozgathatók és cserélhetők.
import {GLTFExporter} from './gltfexp.js';

const CAT = [
 ['01_Haz_szerkezet', t => (t.has('haz') || t.has('emelet')) && !t.has('butor') && !t.has('teto')],
 ['02_Teto', t => t.has('teto')],
 ['04_Butorok_beepitett', t => t.has('butor')],
 ['06_Fak_telken', t => t.has('fak') && t.has('kert')],
 ['07_Fak_kornyezet', t => t.has('fak')],
 ['08_Terep', t => t.has('terep')],
 ['10_Szomszedok_kornyezet', t => t.has('kornyezet')],
 ['05_Kert', t => true]];
const MATN = {alu: 'Aluminium', bark: 'Fakereg', birch: 'Nyirfa', blacksteel: 'Fekete_acel', boucle: 'Boucle_karpit', clad: 'Homlokzat_fuggoleges_szurke_fa', cladwood: 'Faburkolat_kerti_epulet',
 cognac: 'Konyakbarna_bor', concrete: 'Beton', corten: 'Corten_acel', cream: 'Krem_festes', dark: 'Antracit', darkm: 'Antracit_matt', deck: 'Teraszdeszka', deckz: 'Teraszdeszka_steg', deckj: 'Teraszdeszka_steg2', decks: 'Teraszdeszka_lepcso', deckp: 'Teraszdeszka_pad', cedar: 'Cedrus_1', cedarb: 'Cedrus_2', cedarc: 'Cedrus_3', greydoor: 'Szurke_lap', door: 'Ajtolap',
 fabric: 'Textil', fabric2: 'Textil_2', field: 'Mezo_gyep', fire: 'Tuzrako', fl_ach: 'Virag_cickafark', fl_as: 'Virag_oszirozsa', fl_gs: 'Virag_gyongyvirag', fl_ir: 'Virag_irisz', fl_la: 'Virag_levendula',
 fl_ly: 'Virag_fuzeny', fl_pa: 'Diszfu_tolla', fl_pt: 'Virag_petunia', fl_sa: 'Virag_zsalya', flame: 'Lang', frosted: 'Uveg_savmart', glass: 'Uveg', grass: 'Gyep', gravel: 'Kavics', gravel2: 'Kavics_parkolo',
 grout: 'Fuga', hedge: 'Sovenylomb', hpl_oak: 'HPL_tolgy', lampw: 'Lampa_feny', leaf: 'Lomb', leafd: 'Lomb_sotet', leafs: 'Lomb_nyar', leafw: 'Lomb_fuz', ledstrip: 'LED_szalag', linen: 'Vaszon',
 microcem: 'Mikrocement', ncs_green: 'Zold_festes_NCS', oak: 'Tolgy', oakfurn: 'Tolgy_butor', oat: 'Zab_szin', oattile: 'Csempe_zab', plant: 'Novenyzet', plinth: 'Labazat', poolwater: 'Viz_medence',
 pot: 'Viragcserep', pv: 'Napelem', redline: 'Telekhatar_jelolo', render: 'Vakolat', rug: 'Szonyeg', slab: 'Jarolap', soil: 'Fold_agyas', spawater: 'Viz_jakuzzi', steel: 'Acel', stone: 'Ko',
 stonest: 'Ko_lepcso', tile60: 'Burkolat_60x60', tiles: 'Csempe', tv: 'TV_kepernyo', wallin: 'Belso_fal', water: 'Viz_to', white: 'Feher', white_hull: 'Hajotest_feher', wool: 'Gyapju'};
const PLANT = /^(leaf|fl_|plant|hedge|shrub|grass|moss|reed|field)/;
const ascii = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^0-9A-Za-z]+/g, '_').replace(/^_|_$/g, '');

export function initTwin({THREE, scene, meshes, editor, items, btn, toast}){
 const tagSet = m => new Set(String(m.userData.tags || '').split('+').filter(Boolean));
 const matCache = new Map();
 function mat(m){
  const src = Array.isArray(m.material) ? m.material[0] : m.material, name = m.userData.mat || src.name || 'anyag';
  if (matCache.has(name)) return matCache.get(name);
  let out;
  if (src.isMeshStandardMaterial || src.isMeshPhysicalMaterial){ out = src.clone(); }
  else { out = new THREE.MeshStandardMaterial({color: src.color ? src.color.clone() : 0xcccccc, roughness: 0.6, transparent: !!src.transparent, opacity: src.opacity ?? 1}); }
  out.name = MATN[name] || name; out.envMap = null; out.lightMap = null; out.aoMap = null;
  matCache.set(name, out); return out;
 }
 function geomOf(m){
  // csak a ténylegesen rajzolt háromszögek (a kiemelt tárgyak háromszögei már nincsenek az indexben), saját attribútumok nélkül
  const g = new THREE.BufferGeometry(), s = m.geometry;
  g.setAttribute('position', s.attributes.position); if (s.attributes.normal) g.setAttribute('normal', s.attributes.normal);
  if (s.attributes.uv) g.setAttribute('uv', s.attributes.uv);
  if (s.index){ if (!s.index.count) return null; g.setIndex(s.index); return g.toNonIndexed(); }   // a fel nem használt csúcsok kimaradnak
  return g.clone();
 }
 async function run(){
  btn.disabled = true; toast('Twinmotion-export készül… (fél perc is lehet)');
  try {
   // minden tárgyat külön objektummá emelünk (ugyanazt teszi, mint a szerkesztő kijelöléskor), hogy egyenként mozgathatók legyenek
   for (const it of items) if (it && it.id) editor.extract(it.id);
   await new Promise(r => setTimeout(r, 30));
   const root = new THREE.Group(); root.name = 'TundeLakehouse';
   const cats = new Map(); const catG = n => { let g = cats.get(n); if (!g){ g = new THREE.Group(); g.name = n; cats.set(n, g); } return g; };
   let nm = 0, ni = 0;
   // 1) rögzített elemek: réteg + anyag szerint egy-egy objektum
   for (const m of meshes){
    if (!m.isMesh || m.userData.itemPart || !m.visible || m.userData.deleted) continue;
    let p = m, vis = true; while (p){ if (p.visible === false) vis = false; p = p.parent; } if (!vis) continue;
    const geo = geomOf(m); if (!geo || !geo.attributes.position.count) continue;
    const t = tagSet(m), mn = m.userData.mat || 'anyag';
    let cat = CAT.find(([, f]) => f(t))[0];
    if (cat === '05_Kert' && PLANT.test(mn)) cat = '05b_Kert_novenyek';
    if (/water/.test(mn)) cat = '09_Viz';
    if (cat === '01_Haz_szerkezet' && /glass|frost/.test(mn)) cat = '03_Nyilaszarok';
    m.updateMatrixWorld(true); geo.applyMatrix4(m.matrixWorld);
    const o = new THREE.Mesh(geo, mat(m)); o.name = cat.slice(3) + '__' + ascii(MATN[mn] || mn); catG(cat).add(o); nm++;
   }
   // 2) tárgyak (szerkesztett állapotban), másolatok is
   const lab = new Map(items.filter(Boolean).map(i => [i.id, i]));
   for (const [key, g] of editor.itemObj){
    let p = g, vis = true; while (p){ if (p.visible === false) vis = false; p = p.parent; } if (!vis) continue;
    const parts = []; g.traverse(o => { if (o.isMesh && o.visible && !o.userData.deleted && o.geometry.attributes.position.count) parts.push(o); });
    if (!parts.length) continue;
    const it = lab.get(typeof key === 'number' ? key : (editor.state().dups.find(d => d.key === key) || {}).src) || {label: 'Targy', fam: ''};
    const t = tagSet(parts[0]);
    const cat = it.fam === 'nyilo' ? '03_Nyilaszarok' : (t.has('butor') || t.has('emelet') || t.has('haz')) ? '04_Butorok' : t.has('fak') ? '06_Fak_telken' : '05c_Kert_targyak';
    g.updateMatrixWorld(true);
    const grp = new THREE.Group(); grp.name = (typeof key === 'number' ? 'T' + String(key).padStart(3, '0') : 'M_' + ascii(key)) + '_' + ascii(it.label);
    grp.position.setFromMatrixPosition(g.matrixWorld); grp.quaternion.setFromRotationMatrix(g.matrixWorld);
    for (const pm of parts){ const o = new THREE.Mesh(pm.geometry, mat(pm)); o.name = grp.name + '__' + ascii(MATN[pm.userData.mat] || pm.userData.mat || 'anyag');
     o.matrix.copy(g.matrixWorld).invert().multiply(pm.matrixWorld); o.matrix.decompose(o.position, o.quaternion, o.scale); grp.add(o); }
    catG(cat).add(grp); ni++;
   }
   for (const n of [...cats.keys()].sort()) root.add(cats.get(n));
   const glb = await new GLTFExporter().parseAsync(root, {binary: true, onlyVisible: true, includeCustomExtensions: false});
   const d = new Date(), stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
   const readme = `Tunde Lakehouse – 3D modell Twinmotionhoz (${stamp})\r\n\r\n` +
    `Fájl: TundeLakehouse.glb (glTF 2.0, bináris)\r\nLépték: 1 egység = 1 méter. Y felfelé. x = kelet, a -z irány észak (a tó felé).\r\n` +
    `Tartalom: a nézőben exportkor bekapcsolt rétegek (a Fák réteget kapcsold be, ha a fák is kellenek), a szerkesztésekkel és a nyílászárók aktuális állásával.\r\n` +
    `Rögzített elemek: ${nm} objektum (réteg + anyag szerint). Tárgyak: ${ni} külön objektum (origó az aljuk közepén).\r\n\r\n` +
    `Importálás Twinmotionban:\r\n1. Import (+) > Import file > TundeLakehouse.glb.\r\n2. Options: Collapse = Collapse by material KIKAPCSOLVA (Keep hierarchy), hogy a csoportok és a tárgyak külön maradjanak.\r\n` +
    `3. Up axis: Y up (a glTF-nél automatikus). Mértékegység: méter.\r\n4. Az anyagok neve beszédes (pl. Homlokzat_fuggoleges_szurke_fa, Teraszdeszka, Uveg, Jarolap):\r\n   a Twinmotion könyvtárából húzz rájuk valódi anyagot (Wood, Glass, Concrete, Vegetation…).\r\n` +
    `5. A fák és a gyep egyszerű, low-poly formák: Twinmotionban érdemes őket a saját növénykönyvtárral lecserélni\r\n   (06_Fak_telken, 05b_Kert_novenyek csoport), a terepet (08_Terep) pedig Twinmotion gyep anyagra állítani.\r\n`;
   const zip = makeZip([['TundeLakehouse.glb', new Uint8Array(glb)], ['OLVASS_EL.txt', new TextEncoder().encode(readme)]]);
   const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
   if (!dl){ toast('A mentés itt nem érhető el (letöltési engedély hiányzik).'); return; }
   try { await dl.save({filename: `TundeLakehouse_Twinmotion_${stamp}.zip`, data: new Blob([zip])}); toast(`Kész: ${nm + ni} objektum, ${(zip.length / 1048576).toFixed(1)} MB. A ZIP-ben a GLB és egy rövid importálási leírás van.`); }
   catch (e){ toast(e && e.code === 'declined' ? 'A mentést elutasítottad.' : 'A mentés nem sikerült: ' + (e && (e.code || e.message) || e)); }
  } catch (e){ console.error(e); toast('Az export nem sikerült: ' + (e && e.message || e)); }
  finally { btn.disabled = false; }
 }
 btn.onclick = run;
 btn.hidden = !(window.claude && window.claude.use);
 return run;
}

// ---- egyszerű ZIP (tárolt, tömörítés nélkül; a GLB úgyis bináris) ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b){ let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files){
 const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
 for (const [name, data] of files){
  const nb = enc.encode(name), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
  h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
  h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
  parts.push(new Uint8Array(h.buffer), nb, data);
  const c = new DataView(new ArrayBuffer(46));
  c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
  c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
  cen.push(new Uint8Array(c.buffer), nb);
  off += 30 + nb.length + data.length;
 }
 const csz = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
 e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
 const all = [...parts, ...cen, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0;
 for (const a of all){ out.set(a, p); p += a.length; }
 return out;
}
