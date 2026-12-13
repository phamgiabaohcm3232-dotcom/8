/* VÔ HẠN VỖ TAY - BẢN HOÀN CHỈNH (Fix 100% lỗi màn hình đen, không cắt code) */
'use strict';
const CHARACTERS = {
  lvl:  { name: 'Thầy Hiệu Trưởng LVL', img: 'lvl.png.jpg', fb: ['lvl.jpg', 'lvl.png'] },
  ddq:  { name: 'Thầy Phó Hiệu Trưởng ĐĐQ', img: 'quang.png', fb: ['quang.png.jpg', 'quang.jpg', 'ddq.png'] },
  VoThiThuHa: { name: 'Cô Võ Thị Thu Hà', img: '', fb: [] },
  quy:   { name: 'Quý',   img: 'quy.png.png',   fb: ['quy.png', 'quy.jpg'] },
  tinh:  { name: 'Tình',  img: 'tinh.png.png',  fb: ['tinh.png', 'tinh.jpg'] },
  nhien: { name: 'Nhiên', img: 'nhien.png.png', fb: ['nhien.png', 'nhien.jpg'] },
  thach: { name: 'Thạch', img: 'thach.png.png', fb: ['thach.png', 'thach.jpg'] },
  huan:  { name: 'Huấn',  img: 'huan.png.png',  fb: ['huan.png', 'huan.jpg'] },
  vu:    { name: 'Vũ',    img: 'vu.png.png',    fb: ['vu.png', 'vu.jpg'] }
};
const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const snd = (n, v) => { if (typeof soundEngine !== 'undefined' && soundEngine[n]) soundEngine[n](v); };

let renderer, scene, camera, ambient, clk, started = false, over = false, T = 0;
let difficulty = 1, solids = [], interacts = [], bosses = [], ghosts = [], bots = [], traps = [], hides = [];
let solidGrid = {};
const GRID_SIZE = 10;
const keys = {};
// Vị trí nhân vật: Giữa sân trường (0, 70)
const P = { pos: new THREE.Vector3(0, 1.7, 70), yaw: 0, pitch: 0, crouch: false, hidden: null, noise: 0, bob: 0, baton: 0, buff: 0, frozen: 0, exposed: 0, st: 100, tired: false };
const S = { code: false, breakers: [], lab: false, key: false, power: false, hold: 0, gateOpen: false };
const inv = { acid: false, key: false, fuse: false, med: false };
const ORDER = [0, 2, 3, 1], BRN = ['Đỏ', 'Lam', 'Vàng', 'Lục'], BRC = [0xff2222, 0x2266ff, 0xffd22a, 0x22cc55];
let dlgQ = [], dlgDone = null, modalOpen = false, msgT = 0;
let CAUGHT_CUT = null, END = null;
let CUTSCENE_CAM = null, CUT_ANIM = null;
const notes = [];

function addToGrid(s) {
  const minX = Math.floor(s.minX / GRID_SIZE), maxX = Math.floor(s.maxX / GRID_SIZE);
  const minZ = Math.floor(s.minZ / GRID_SIZE), maxZ = Math.floor(s.maxZ / GRID_SIZE);
  for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
    const k = x + ',' + z; if (!solidGrid[k]) solidGrid[k] = []; solidGrid[k].push(s);
  }
}
function getSolidsNear(x, z, r) {
  const minX = Math.floor((x - r) / GRID_SIZE), maxX = Math.floor((x + r) / GRID_SIZE);
  const minZ = Math.floor((z - r) / GRID_SIZE), maxZ = Math.floor((z + r) / GRID_SIZE);
  const res = new Set();
  for (let cx = minX; cx <= maxX; cx++) for (let cz = minZ; cz <= maxZ; cz++) {
    const k = cx + ',' + cz; if (solidGrid[k]) for (let i = 0; i < solidGrid[k].length; i++) res.add(solidGrid[k][i]);
  }
  return res;
}

const MT = {};
function noiseTex(hex, varAlpha) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = hex; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 800; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * varAlpha})`; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function mat(k) {
  if (MT[k]) return MT[k];
  const colors = { brick: '#3b2a26', wall: '#8a8672', wood: '#4a2f1b', concrete: '#5c5e5c', metal: '#3d444b', tile: '#6e746c', grass: '#1f2f1a', bark: '#2b2018', leaf: '#17301a' };
  if (k === 'lamp' || k === 'lampF') return MT[k] = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });
  if (k === 'glassLit') return MT[k] = new THREE.MeshLambertMaterial({ color: 0x221100, emissive: 0x4a3a14 });
  if (k === 'glass') return MT[k] = new THREE.MeshLambertMaterial({ color: 0x10161f });
  if (k === 'spike') return MT[k] = new THREE.MeshLambertMaterial({ color: 0x9aa0a8 });
  return MT[k] = new THREE.MeshLambertMaterial({ map: noiseTex(colors[k] || '#444', 0.4) });
}

function box(x, y, z, w, h, d, m, o) {
  o = o || {}; const g = new THREE.BoxGeometry(w, h, d);
  const me = new THREE.Mesh(g, typeof m === 'string' ? mat(m) : m);
  me.position.set(x, y + h / 2, z); me.matrixAutoUpdate = false; me.updateMatrix(); scene.add(me);
  const a = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, minY: y, maxY: y + h, mesh: me };
  if (!o.ns) { solids.push(a); addToGrid(a); }
  return a;
}
function kill(s) { s.dead = true; s.mesh.visible = false; }
function wall(ax, f, a, b, gaps, m, h) {
  m = m || 'wall'; h = h || 4; const T2 = .4; gaps = (gaps || []).sort((p, q) => p.c - q.c); let cur = a;
  const put = (s, e, y, hh) => { if (e - s < .05 || hh <= 0) return; const c = (s + e) / 2, l = e - s; ax === 'x' ? box(c, y, f, l, hh, T2, m) : box(f, y, c, T2, hh, l, m); };
  gaps.forEach(g => { put(cur, g.c - g.w / 2, 0, h); put(g.c - g.w / 2, g.c + g.w / 2, g.t, h - g.t); cur = g.c + g.w / 2; }); put(cur, b, 0, h);
}
const D = c => ({ c, w: 2.4, t: 2.6 }), V = c => ({ c, w: 1.4, t: 1.3 });

function wing(cx, cz, len, extN) {
  const n = len / 10, x0 = cx - len / 2, x1 = cx + len / 2, zN = cz - 9, zS = cz + 9, R = [], dC = [];
  for (let k = 0; k < n; k++) dC.push(D(x0 + 10 * k + 5));
  wall('x', zN, x0, x1, (extN != null ? [D(extN)] : []), 'brick'); wall('x', zS, x0, x1, [], 'brick');
  wall('x', cz - 3, x0, x1, dC); wall('x', cz + 3, x0, x1, dC);
  wall('z', x0, zN, zS, [D(cz)], 'brick'); wall('z', x1, zN, zS, [D(cz)], 'brick');
  box(cx, -.1, cz, len, .1, 18, 'tile', { ns: 1 }); box(cx, 4, cz, len + 1, .4, 19, 'concrete', { ns: 1 });
  for (let k = 0; k < n; k++) {
    const rx = x0 + 10 * k + 5;
    [-1, 1].forEach(s => {
      const rz = cz + s * 6; R.push({ x: rx, z: rz, s, dz: cz + s * 3 });
      box(rx - 3.2, 0, rz + s * 1.6, 1.8, .9, .8, 'wood'); box(rx + 3.2, 0, rz + s * 1.6, 1.8, .9, .8, 'wood');
      hides.push({ pos: new THREE.Vector3(rx + 3.2, .9, rz + s * 1.6) });
    });
    box(rx, 3.6, cz, .9, .1, .4, k % 2 ? 'lampF' : 'lamp', { ns: 1 });
  }
  return { R, cz };
}
function lockDoor(room) { return box(room.x, 0, room.dz, 2.4, 2.6, .3, 'wood'); }
function hut(x, z, w, d, h) { const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  wall('x', z0, x0, x1, [], 'brick', h); wall('z', x0, z0, z1, [], 'brick', h); wall('z', x1, z0, z1, [], 'brick', h); wall('x', z1, x0, x1, [D(x)], 'brick', h);
  box(x, -.1, z, w, .1, d, 'concrete', { ns: 1 }); box(x, h, z, w + 1, .5, d + 1, 'concrete', { ns: 1 }); }
function tunnel(ax, f, a, b) {
  const c = (a + b) / 2, l = Math.abs(b - a);
  box(c, 0, f - .9, l, 1.3, .2, 'concrete'); box(c, 0, f + .9, l, 1.3, .2, 'concrete'); box(c, 1.3, f, l, .3, 2, 'concrete');
}

function item(x, z, label, act, y) {
  const it = { pos: new THREE.Vector3(x, y || 1.5, z), label, act };
  interacts.push(it);
  const g = new THREE.Group();
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0x22ff88, transparent: true, opacity: 0.9 }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.45, 12), new THREE.MeshBasicMaterial({ color: 0x22ff88, side: THREE.DoubleSide, transparent: true, opacity: 0.6 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -(y || 1.5) + 0.05;
  g.add(orb, ring); g.position.set(x, y || 1.5, z); scene.add(g);
  it.mesh = g;
  return it;
}
function say(t, s) { $('message').textContent = t; $('message').classList.add('show'); msgT = s || 4; }
function note(t) { if (notes.includes(t)) return; notes.push(t); const d = document.createElement('div'); d.textContent = '• ' + t; $('notesList').appendChild(d); say('Đã ghi vào sổ tay.'); snd('playPickup'); }

let WA, WB, WC, lockLab, lockElec, lockWare, gate;
function buildWorld() {
  const gm = mat('grass'); gm.map.repeat.set(50, 50);
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(270, 270).rotateX(-Math.PI / 2), gm));
  WA = wing(-55, 70, 50, -55); WB = wing(55, 70, 50, 55); WC = wing(0, 20, 80, null);
  hut(95, -20, 10, 10, 22);
  gate = box(0, 0, -128, 12, 5, .6, 'metal');
  wall('x', -128, -130, -6, [], 'metal', 3); wall('x', -128, 6, 130, [], 'metal', 3);
  wall('x', 128, -130, 130, [], 'metal', 3); wall('z', -128, -130, 130, [], 'metal', 3); wall('z', 128, -130, 130, [], 'metal', 3);
  
  const lib = WC.R[0], elec = WC.R[13], lab = WA.R[6], med = WB.R[0], cls = WA.R[0], tea = WC.R[2];
  lockElec = lockDoor(elec); lockLab = lockDoor(lab); lockWare = box(0, 0, -87, 6, 4.5, .4, 'metal');

  item(lib.x, lib.z + lib.s * 2.6, 'Dùng máy tính thư viện', () => { if (S.code) say('Phòng cầu dao đã mở.'); else openComputer(); });
  item(lib.x + 3, lib.z + lib.s * 2.6, 'Tra sổ mượn sách', () => note('Sổ mượn sách: cầu chì cất trong HẦM TRÚ ẨN giữa sân Tây. Bò vào bằng C.'));
  item(med.x + 3, med.z + med.s * 2.6, 'Lấy hộp sơ cứu', () => { if (inv.med) return; inv.med = true; note('[Hộp sơ cứu] Nhấn Q để hồi máu.'); });
  item(cls.x, cls.z + cls.s * 2.6, 'Đọc sổ trực ban', () => note('Sổ trực ban: Bật cầu dao thứ tự ĐỎ → VÀNG → LỤC → LAM.'));
  item(95, -23, 'Đọc tờ lịch tháp đồng hồ', () => note('Chuông reo lúc 7h40 → mật mã máy tính: 3740.'), 1.2);
  item(lab.x, lab.z + lab.s * 2.4, 'Lấy lọ axit', () => { if (inv.acid || S.key) return; inv.acid = true; note('[Đã lấy lọ axit]'); });
  item(0, -85, 'Rót axit vào khóa thép', () => { if (!inv.acid) return say('Bạn chưa có hóa chất phù hợp.'); inv.acid = false; kill(lockWare); snd('playBlackout'); say('Khóa tan chảy!'); });
  item(0, -99, 'Lấy chìa cổng', () => { if (!S.keyAvail || inv.key) return; inv.key = true; S.key = true; note('[Đã lấy chìa cổng]'); }, 1);
  S.keyAvail = true;
  for (let i = 0; i < 4; i++) {
    const bx = elec.x - 3 + i * 2;
    box(bx, 1, elec.z + elec.s * 2.7, 1.2, 1.4, .3, new THREE.MeshLambertMaterial({ color: BRC[i] }), { ns: 1 });
    item(bx, elec.z + elec.s * 2.2, 'Gạt cầu dao ' + BRN[i], () => pull(i, elec), 1.5);
  }
  item(95, -22, 'Giữ E: khởi động máy phát tháp', null, 1.3).hold = true;
  tunnel('z', -65, 44.2, 60.8);
  item(-65, 38.4, 'Lấy cầu chì trên giá hầm', () => { if (inv.fuse) return; inv.fuse = true; note('[Đã lấy cầu chì]'); }, 1.2);
  
  [[-25, 20], [18, 20], [-55, 71], [62, 69], [0, -60]].forEach(p => {
    const g = new THREE.Group(); for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.07, .5, 5), mat('spike')); c.position.set(rnd(-.5, .5), .25, rnd(-.5, .5)); g.add(c); }
    g.position.set(p[0], 0, p[1]); scene.add(g); traps.push({ x: p[0], z: p[1], g, on: true });
  });
}

function pull(i, room) {
  S.breakers.push(i); snd('playPickup'); const n = S.breakers.length - 1;
  if (S.breakers[n] !== ORDER[n]) { S.breakers = []; say('SAI THỨ TỰ! Còi báo động vang lên!'); P.exposed = 6; }
  else if (S.breakers.length === 4) { S.lab = true; kill(lockLab); say('Điện chạy! Cửa phòng thí nghiệm đã mở.'); } else say('Đúng... ' + S.breakers.length + '/4');
}
function openComputer() { modalOpen = true; $('computerModal').classList.remove('hidden'); $('computerHint').textContent = 'Nhập mật mã 4 số.'; $('computerInput').value = ''; $('computerError').textContent = ''; document.exitPointerLock && document.exitPointerLock(); setTimeout(() => $('computerInput').focus(), 50); }
function submitComputerPassword() {
  if ($('computerInput').value.trim() === '3740') { S.code = true; kill(lockElec); say('Phòng cầu dao đã mở khóa.'); closeComputerModal(); }
  else { $('computerError').textContent = 'SAI MẬT MÃ!'; }
}
function closeComputerModal() { modalOpen = false; $('computerModal').classList.add('hidden'); renderer && renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock(); }

function human(col, skin) {
  const g = new THREE.Group(), M = c => new THREE.MeshLambertMaterial({ color: c }), add = (geo, c, x, y, z) => { const m = new THREE.Mesh(geo, M(c)); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.BoxGeometry(.6, .8, .32), col, 0, 1.3, 0); add(new THREE.CylinderGeometry(.08, .09, .12, 6), skin, 0, 1.75, 0);
  g.head = add(new THREE.SphereGeometry(.22, 10, 8), skin, 0, 1.92, 0);
  g.armL = add(new THREE.BoxGeometry(.16, .75, .16), col, -.4, 1.3, 0); g.armR = add(new THREE.BoxGeometry(.16, .75, .16), col, .4, 1.3, 0);
  g.legL = add(new THREE.BoxGeometry(.22, .9, .22), 0x1a1a24, -.16, .45, 0); g.legR = add(new THREE.BoxGeometry(.22, .9, .22), 0x1a1a24, .16, .45, 0);
  return g;
}
function loadFace(key, cb) { const c = CHARACTERS[key]; const list = [c.img].concat(c.fb).filter(Boolean); (function go(i) { if (i >= list.length) return; new THREE.TextureLoader().load(list[i], cb, undefined, () => go(i + 1)); })(0); }
function makeChar(key, col, x, z, isBoss) {
  const g = human(col, 0xe0c090); g.scale.setScalar(isBoss ? 1.12 : 0.95); g.position.set(x, 0, z);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(.44, .44), new THREE.MeshBasicMaterial({ color: 0x999999 })); face.position.set(0, 1.92, .23); g.add(face);
  loadFace(key, t => { face.material.map = t; face.material.color.set(0xffffff); face.material.needsUpdate = true; });
  scene.add(g); return { key, g };
}

const V3 = (x, z) => new THREE.Vector3(x, 0, z);
function los(a, b) {
  const d = a.distanceTo(b), n = Math.ceil(d / 2);
  for (let i = 1; i < n; i++) {
    const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
    const near = getSolidsNear(x, z, 0.5);
    for (const s of near) if (!s.dead && x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ && s.minY < 1.5 && s.maxY > 1.5) return false;
  }
  return true;
}
function collide(p, r, top) {
  const near = getSolidsNear(p.x, p.z, r + 1);
  for (const s of near) {
    if (s.dead || s.minY >= top || s.maxY <= .2) continue;
    if (p.x > s.minX - r && p.x < s.maxX + r && p.z > s.minZ - r && p.z < s.maxZ + r) {
      const l = p.x - (s.minX - r), rr = s.maxX + r - p.x, t = p.z - (s.minZ - r), b = s.maxZ + r - p.z, m = Math.min(l, rr, t, b);
      if (m === l) p.x = s.minX - r; else if (m === rr) p.x = s.maxX + r; else if (m === t) p.z = s.minZ - r; else p.z = s.maxZ + r;
    }
  }
}

function makeBoss(key, col, x, z, cfg, route) {
  const b = makeChar(key, col, x, z, true);
  bosses.push({ key, g: b.g, cfg, route, ri: 0, state: 'patrol', target: V3(x, z), wait: 0, stun: 0, lose: 0, stuck: 0 });
}
function updBoss(b, dt) {
  const g = b.g, pp = V3(P.pos.x, P.pos.z);
  if (b.stun > 0) { b.stun -= dt; g.rotation.z = Math.sin(T * 40) * .12; return; } g.rotation.z = 0;
  const dist = g.position.distanceTo(pp);
  if (dist < 28 && !P.hidden && los(g.position, P.pos)) { b.state = 'chase'; b.lose = 5; }
  else if (b.state === 'chase') { b.lose -= dt; b.target.copy(pp); if (b.lose <= 0) b.state = 'patrol'; }
  if (b.state === 'chase' && dist < 1.5 && !P.hidden) caught(b);
  else {
    if (b.wait > 0) { b.wait -= dt; g.rotation.y += dt * .8; }
    else {
      const tg = b.state === 'chase' ? pp : b.route[b.ri];
      const dx = tg.x - g.position.x, dz = tg.z - g.position.z, d = Math.hypot(dx, dz);
      if (d < .5) { if (b.state !== 'chase') b.ri = (b.ri + 1) % b.route.length; b.wait = b.state === 'chase' ? 0 : 1.5; }
      else { g.position.x += dx / d * 4 * dt; collide(g.position, .6, 2.3); g.position.z += dz / d * 4 * dt; collide(g.position, .6, 2.3); g.rotation.y = Math.atan2(dx, dz); }
    }
  }
  const sw = Math.sin(T * 10) * .6; g.legL.rotation.x = sw; g.legR.rotation.x = -sw;
}

function makeBot(route) {
  const b = makeChar('guard', 0x3a4048, route[0].x, route[0].z, false);
  bots.push({ g: b.g, route, ri: 0 });
}
function updBot(b, dt) {
  const tg = b.route[b.ri], dx = tg.x - b.g.position.x, dz = tg.z - b.g.position.z, d = Math.hypot(dx, dz);
  if (d < .5) b.ri = (b.ri + 1) % b.route.length;
  else { b.g.position.x += dx / d * 2.5 * dt; collide(b.g.position, .4, 2); b.g.position.z += dz / d * 2.5 * dt; collide(b.g.position, .4, 2); b.g.rotation.y = Math.atan2(dx, dz); }
  const sw = Math.sin(T * 7) * .5; b.g.legL.rotation.x = sw; b.g.legR.rotation.x = -sw;
  if (b.g.position.distanceTo(P.pos) < 12 && !P.hidden && los(b.g.position, P.pos)) P.exposed = 5;
}

function makeGhost() { const m = new THREE.Mesh(new THREE.SphereGeometry(.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0x99ffee, transparent: true, opacity: .4 })); m.position.set(rnd(-115, 115), 2.5, rnd(-115, 115)); scene.add(m); ghosts.push({ m, t: m.position.clone(), att: 0, off: 0 }); }
function updGhost(gh, dt) {
  const m = gh.m; if (gh.off > 0) { gh.off -= dt; m.material.opacity = .08; return; } m.material.opacity = .4;
  if (gh.att > 0) { gh.att -= dt; m.position.set(P.pos.x, P.pos.y + .5, P.pos.z); P.buff = 8; P.exposed = 2; if (gh.att <= 0) gh.off = 8; return; }
  if (m.position.distanceTo(P.pos) < 15 && !P.hidden) { m.position.lerp(P.pos, 2 * dt); if (m.position.distanceTo(P.pos) < 1.5) { gh.att = 2; snd('playGhost'); } }
  else { if (m.position.distanceTo(gh.t) < 1) gh.t.set(rnd(-115, 115), 2.5, rnd(-115, 115)); m.position.lerp(gh.t, 1 * dt); }
}

function nearest() { let best = null, bd = 3; for (const i of interacts) { if (i.dead) continue; const d = i.pos.distanceTo(P.pos); if (d < bd) { bd = d; best = i; } } return best; }
function interact() {
  if (dlgQ.length || P.frozen > 0 || modalOpen) return;
  const it = nearest(); if (it) { if (!it.hold) { it.act(); if(it.label.includes('Lấy')||it.label.includes('Rót')) { it.dead=true; it.mesh.visible=false; } } }
}

function updPlayer(dt) {
  if (P.hidden) { P.noise = 0; return; }
  const frozen = P.frozen > 0; if (frozen) P.frozen -= dt;
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), moving = !frozen && (f || s);
  if (P.st < 5) P.tired = true; if (P.st > 30) P.tired = false;
  const run = keys.ShiftLeft && !P.crouch && !P.tired && moving, sp = P.crouch ? 2 : run ? 7.5 : 4, top = P.crouch ? 1.15 : 1.85;
  if (moving) { const mx = -Math.sin(P.yaw) * f + Math.cos(P.yaw) * s, mz = -Math.cos(P.yaw) * f - Math.sin(P.yaw) * s, l = Math.hypot(mx, mz);
    P.pos.x += mx / l * sp * dt; collide(P.pos, .35, top); P.pos.z += mz / l * sp * dt; collide(P.pos, .35, top); }
  P.st = Math.max(0, Math.min(100, P.st + (run ? -8 : 20) * dt)); 
  P.pos.y += ((P.crouch ? 1 : 1.7) - P.pos.y) * .2;
  if (!frozen) for (const t of traps) if (t.on && Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < .8) { t.on = false; P.frozen = 5; P.exposed = 6; say('DẪM BẪY GAI!'); }
  const it = nearest();
  if (it && it.hold && keys.KeyE && !frozen && inv.fuse) { S.hold += dt; if (S.hold >= 8) { S.power = true; it.dead=true; it.mesh.visible=false; say('Máy phát chạy! Cổng sắp mở.'); } } 
  else if (!keys.KeyE) S.hold = Math.max(0, S.hold - dt);
  if (S.power && S.key && !S.gateOpen) { S.gateOpen = true; kill(gate); say('CỔNG ĐÃ MỞ! CHẠY!'); }
  if (P.pos.z < -124 && S.gateOpen && !over) { over = true; startEnding(); }
}
function objective() {
  return !S.code ? 'Mở máy tính ở Thư Viện (mã 3740)' : !S.lab ? 'Bật cầu dao phòng điện' : !inv.acid && !S.key ? 'Lấy axit trong PTN Hóa Học' :
    !S.key ? 'Rót axit phá khóa Nhà Kho (sau trường), lấy chìa' : !inv.fuse ? 'Tìm cầu chì (Hầm trú ẩn, bò bằng C)' : !S.power ? 'Khởi động máy phát ở Tháp Đồng Hồ' : 'Chạy ra Cổng Bắc!';
}

function hud(dt) {
  if (msgT > 0 && (msgT -= dt) <= 0) $('message').classList.remove('show');
  $('staminaBar').style.width = P.st + '%'; $('objective').textContent = objective();
  const it = nearest(); $('prompt').textContent = (P.hidden||P.frozen>0||modalOpen||!it) ? '' : '[E] ' + it.label;
  $('batonBar').style.width = (100 - P.baton / 30 * 100) + '%'; $('batonText').textContent = P.baton > 0 ? Math.ceil(P.baton) + 's' : 'SẴN SÀNG';
  [['acid', '🧪'], ['key', '🗝️'], ['fuse', '🔌'], ['med', '🩹']].forEach((a, i) => { $('slot' + i).textContent = inv[a[0]] ? a[1] : ''; $('slot' + i).classList.toggle('filled', inv[a[0]]); });
}

function setCutCam(x, y, z, lx, ly, lz) {
  CUTSCENE_CAM = { p: new THREE.Vector3(x, y, z), l: new THREE.Vector3(lx, ly, lz) };
}

function startGame(skip) {
  if (started) return; started = true; $('mainMenu').classList.add('hidden'); $('hud').classList.remove('hidden');
  init(); try { soundEngine.init(); } catch (e) {} renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock();
  if (skip !== true) runCutscene();
}

function runCutscene() {
  window.STU = {};
  ['quy','tinh','nhien','thach','huan','vu'].forEach((k, i) => {
    window.STU[k] = makeChar(k, 0xdedede, -15 + i * 6, 108, false);
    window.STU[k].g.rotation.y = Math.PI;
  });
  const b1 = bosses[0], b2 = bosses[1];
  
  setCutCam(0, 5, 30, 0, 1.5, 108);

  dialog([
    ['CẢNH 1 — 11:00 ĐÊM', 'Cô Võ Thị Thu Hà lên Lầu 3 dọn phòng Tin học. Bất chợt nhìn ra cửa sổ, cô thấy 6 học sinh lẻn vào cổng trường...', () => {
      setCutCam(0, 3, 130, 0, 1.5, 108);
    }],
    ['CẢNH 2 — SÂN TRƯỜNG', 'Cả nhóm tiến về phía Phòng Hội Đồng...', () => {
      CUT_ANIM = { walk: true, t: 0 };
    }],
    ['CẢNH 3 — BIẾN CỐ', 'Bỗng... *TÁCH!* — LVL và ĐĐQ xuất hiện ngay giữa sân!', () => {
      CUT_ANIM = null;
      b1.g.position.set(-8, 0, 40); b1.g.rotation.y = Math.PI;
      b2.g.position.set(8, 0, 40); b2.g.rotation.y = Math.PI;
      setCutCam(0, 4, 55, 0, 2, 40);
      snd('playHakiBurst');
    }],
    ['Cổng sắt', 'Cánh cổng tự động sập khóa! Haki Bá Vương cuộn trào!', () => {
      gate.position.y = 0.5;
    }],
    ['Thầy LVL & ĐĐQ', '"BÀNH TRƯỚNG LÃNH ĐỊA: VÔ HẠN VỖ TAY!!!"', () => {
      snd('playDomainExpansion');
      if (window.STU) Object.values(window.STU).forEach(st => { st.g.armL.rotation.x = -2.5; st.g.armR.rotation.x = -2.5; });
      setCutCam(-5, 3, 45, 0, 2, 30);
      scene.fog.color.setHex(0x330000);
    }],
    ['QUAY LẠI SÂN TRƯỜNG', 'Cô Hà kinh hoàng chứng kiến. Cô quyết định tìm đường thoát...', () => {
      CUTSCENE_CAM = null; 
      scene.fog.color.setHex(0x05070b);
      P.pos.set(0, 1.7, 70); P.yaw = 0; // Spawn an toàn
      say('WASD di chuyển · Shift chạy · C cúi · E nhặt đồ · Chuột phải Dùi Cui');
    }]
  ], () => { CUTSCENE_CAM = null; });
}

function dialog(lines, done) { dlgQ = lines.slice(); dlgDone = done; $('cutscene').classList.remove('hidden'); nextLine(); }
function nextLine() {
  if (!dlgQ.length) { $('cutscene').classList.add('hidden'); const d = dlgDone; dlgDone = null; d && d(); return; }
  const l = dlgQ.shift(); $('dialogName').textContent = l[0]; $('dialogText').textContent = l[1];
  if (typeof l[2] === 'function') l[2]();
}

function loop() {
  requestAnimationFrame(loop); 
  try {
    const dt = Math.min(clk.getDelta(), .05); T += dt;
    const paused = over || modalOpen || !$('cutscene').classList.contains('hidden');
    
    if (!paused) {
      updPlayer(dt); bosses.forEach(b => updBoss(b, dt)); bots.forEach(b => updBot(b, dt)); ghosts.forEach(g => updGhost(g, dt));
      P.baton = Math.max(0, P.baton - dt); P.exposed = Math.max(0, P.exposed - dt); hud(dt);
    }
    
    if (CUT_ANIM && CUT_ANIM.walk) {
      CUT_ANIM.t += dt;
      Object.values(window.STU || {}).forEach(st => { st.g.position.z -= 3 * dt; });
    }
    
    if (END) updEnding(dt);
    else if (CAUGHT_CUT) updCaughtCutscene(dt);
    else if (CUTSCENE_CAM) { 
      camera.position.lerp(CUTSCENE_CAM.p, 0.05);
      camera.lookAt(CUTSCENE_CAM.l);
    } else {
      camera.position.set(P.pos.x, P.pos.y, P.pos.z); 
      camera.rotation.order = 'YXZ';
      camera.rotation.set(P.pitch, P.yaw, 0); 
    }
    renderer.render(scene, camera);
  } catch (e) { console.error("Game Loop Error:", e); }
}

function init() {
  renderer = new THREE.WebGLRenderer({ antialias: false }); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(1); document.body.appendChild(renderer.domElement);
  renderer.domElement.style.position = 'fixed'; renderer.domElement.style.top = '0'; renderer.domElement.style.left = '0'; renderer.domElement.style.zIndex = '-1';
  
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070b); scene.fog = new THREE.FogExp2(0x05070b, .008); 
  camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .1, 200); camera.rotation.order = 'YXZ'; scene.add(camera);
  
  ambient = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2); scene.add(ambient);
  const moon = new THREE.DirectionalLight(0xffffff, 0.8); moon.position.set(40, 100, 30); scene.add(moon); 
  
  const flashLight = new THREE.SpotLight(0xfff0c8, 2.5, 50, Math.PI / 4, 0.5, 1);
  flashLight.position.set(0.2, -0.1, 0);
  flashLight.target.position.set(0, 0, -1);
  camera.add(flashLight);
  camera.add(flashLight.target);
  
  buildWorld();
  makeBoss('lvl', 0x20233a, -45, 20, {}, [V3(-45, 20), V3(0, 20), V3(45, 20), V3(45, 45)]);
  makeBoss('ddq', 0x3a1f1f, 60, 100, {}, [V3(60, 100), V3(115, 100), V3(115, -50)]);
  makeBot([V3(-35, 20), V3(35, 20)]); makeBot([V3(-77, 70), V3(-33, 70)]);
  for (let i = 0; i < 7; i++) makeGhost();
  
  addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyC' && !e.repeat) P.crouch = !P.crouch;
    if (e.code === 'Space' && !$('cutscene').classList.contains('hidden')) nextLine();
    if (e.code === 'KeyE') interact();
    if (e.code === 'KeyQ' && inv.med) { inv.med = false; P.frozen = 0; P.st = 100; }
  });
  addEventListener('keyup', e => keys[e.code] = false);
  addEventListener('mousemove', e => { if (document.pointerLockElement && !CUTSCENE_CAM) { P.yaw -= e.movementX * .0022; P.pitch = Math.max(-1.4, Math.min(1.4, P.pitch - e.movementY * .0022)); } });
  renderer.domElement.addEventListener('click', () => { if (!over && !modalOpen && !CUTSCENE_CAM) renderer.domElement.requestPointerLock(); });
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
  renderer.domElement.addEventListener('mousedown', e => { if (e.button === 2 && !over && !modalOpen && !dlgQ.length) useBaton(); });
  
  clk = new THREE.Clock(); loop();
}
function caught(b) { if (over) return; startCaughtCutscene(b); }
function startCaughtCutscene(boss) {
  over = true; snd('playCaught'); document.exitPointerLock && document.exitPointerLock();
  $('hud').classList.add('hidden'); $('cutscene').classList.remove('hidden');
  const far = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2a1616 }));
  scene.add(far); CAUGHT_CUT = { t: 0, done: false, endShown: false, cap: '' };
}
function updCaughtCutscene(dt) {
  const E = CAUGHT_CUT; E.t += dt;
  const cap = (n, s) => { if (E.cap !== s) { E.cap = s; $('dialogName').textContent = n; $('dialogText').textContent = s; } };
  if (E.t < 4) cap('Thầy Hiệu Trưởng', 'Đã tới giờ hiến tế!');
  else if (E.t < 7) cap('Cô Võ Thị Thu Hà', 'BẤM NÚT ĐỎ!!!');
  else if (E.t < 10 && !E.done) { E.done = true; snd('playBoom'); }
  else if (E.t > 12 && !E.endShown) { E.endShown = true; endScreen(false, 'BỊ BẮT!', 'Bom nguyên tử đã xóa sổ ngôi trường...'); }
  camera.position.set(0, 10, 40); camera.lookAt(0, 2, 0);
}
function startEnding() {
  $('hud').classList.add('hidden'); $('cutscene').classList.remove('hidden');
  END = { t: 0, done: false, cap: '' };
}
function updEnding(dt) {
  const E = END; E.t += dt;
  const cap = (n, s) => { if (E.cap !== s) { E.cap = s; $('dialogName').textContent = n; $('dialogText').textContent = s; } };
  if (E.t < 4) cap('Cô Hà', 'Lái xe tăng thoát ra ngoài!');
  else if (E.t < 8) cap('Hệ thống', 'CẢNH BÁO: TÊN LỬA HẠT NHÂN ĐANG RƠI XUỐNG!');
  else if (E.t > 15 && !E.done) { E.done = true; endScreen(true, 'THOÁT THÀNH CÔNG', 'Ngôi trường biến mất trong cây nấm khổng lồ.'); }
  camera.position.set(0, 20, -100); camera.lookAt(0, 50, -200);
}
function endScreen(ok, t, s) { $('endTitle').textContent = t; $('endText').textContent = s; $('endScreen').classList.remove('hidden'); $('cutscene').classList.add('hidden'); }
function useBaton() { P.baton = 30; snd('playBaton'); bosses.forEach(b => { if (b.g.position.distanceTo(P.pos) < 5) b.stun = 10; }); }
function selectDifficulty(d) { difficulty = d === 'hard' ? 1.25 : d === 'easy' ? .85 : 1; document.querySelectorAll('.diff-btn').forEach(b => b.classList.toggle('active', b.dataset.d === d)); }
function startDirectlyAtScene5() { startGame(true); }
function retryGame() { location.reload(); }