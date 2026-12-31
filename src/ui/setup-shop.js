/* Career mode's sales at the set-up area (src/ui/setup-area.js).
   Used gliders are on posters on the office wall, over the bench: each shows the glider set up, seen from the front, and its price. A press takes the
   poster off the wall and shows both its sides: the front, and on the back a picture from behind, the condition and what is on it, with BUY.
   Gear, parts and spares lie under the office porch. A press lights the piece up and says what it is, what it does and what it costs; a second press
   on it, or BUY, buys it.
   What is for sale, its price and why you can't buy it come from modes/career.js (ads, goods, buyAd, buy). Presses and the button at the bottom of
   the screen are those of the storage boxes (ui/glider-boxes.js), which asks pointed() and offer() here.

     frame()          once a picture: shows or hides it all, puts up what has changed, takes the next photo
     pointed(ray, reach)   what the ray hits within reach m: { what: 'ad' | 'good', i: its id, far } or null
     offer(what, id)  what a press on it does: { words, name, go }
     pinBack()        closes an open poster; true if there was one
     close()          closes a poster or a piece of gear; true if something was open
   To change: WALL is where the posters hang, SHAPES what each piece of gear looks like and where it lies (x along the brow, h over the floor under the
   porch, d back from the brow, all m), PHOTO where the gliders are photographed. The looks of the card: "Career mode's sales" in styles.css. The wall
   and the floor are setup.sales in world/worlds/lookout-launch.js.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: modes/career.js, ui/career-ui.js, ui/setup-walk.js, ui/setup-area.js, ui/glider-boxes.js, render/parked-gliders.js, render/glider-model.js,
     config/gliders.js, world/engine-world.js, app/run-state.js, app/shared.js, THREE (three.js r128, loaded from index.html).
   Used by: ui/setup-area.js, ui/glider-boxes.js. */
'use strict';
SW.setupShop = (() => {
  const card = $('saleCard');
  const SHADE = 0x161616; // the gear's own glow, to be made out in the porch's shade
  const WALL = { x: [-49.25, -47.93, -46.61, -45.29], h: [2.78, 1.45], size: [1.05, 1.28], tilt: [0.03, -0.025, 0.02, -0.035] },
    // Where a glider for sale stands for its photo (on the grass by the porch: how it rests there is how it rests in the picture), and the two views of it:
    // [m ahead of its nose, m over its hang point, m over it that the picture looks at]
    PHOTO = { x: -18, d: 13, yaw: Math.PI, fov: 37, size: [1024, 576], front: [10.5, 0.2, -0.35], back: [-10, 3.6, -0.2] },
    COPY = 0, // which box glider of render/parked-gliders.js is borrowed to pose
    AWAY = 1.5; // m: walk this far and what is open closes

  let group = null, // everything, in the scene
    posters = [], // { ad, mesh, stamp, photos: { front, back } }
    pieces = [], // { id, mesh, centre, radius }
    seen = null, // the save that the posters and the signs were last read from
    open = null, // { what: 'ad' | 'good', id, at: where you stood }
    stock = { ads: [], goods: [] };

  const shown = () => SW.career.on() && SW.day.on && atSetup && E.world && E.world.setup && !!E.world.setup.sales;
  const money = n => `$${fmtN(n)}`;

  /* ---------- What the gear looks like ----------
     Each piece is one mesh of boxes, balls and rods with their colors on the corners: [shape, sizes, color, x, h, d, turns]. */
  const box = (w, h, d, c, x, y, z, r) => [new THREE.BoxGeometry(w, h, d), c, x, y, z, r],
    ball = (rad, c, x, y, z, s) => [new THREE.SphereGeometry(rad, 16, 12).scale(...(s || [1, 1, 1])), c, x, y, z],
    rod = (rad, len, c, x, y, z, r, top = rad) => [new THREE.CylinderGeometry(top, rad, len, 10), c, x, y, z, r];
  const ALONG = [Math.PI / 2, 0, 0]; // a rod that runs back from the road
  const pod = (x, body, stripe, top) => () => [
    ...[-0.18, 0.18].map(s => rod(0.012, 0.55, 0x222222, x + s, 2.28, 8.2, [0, 0, s > 0 ? -0.3 : 0.3])),
    ball(0.33, body, x, 1.6, 8.2, [0.78, 1.8, 0.62]),
    rod(0.05, 0.55, body, x, 0.9, 8.2, null, 0.18),
    box(0.07, 0.85, 0.02, stripe, x, 1.55, 8.41),
    ...(top ? [ball(0.19, top, x, 2.02, 8.22, [1.1, 0.7, 1])] : [])
  ];
  const tube = (d, x = -42.4) => rod(0.028, 1.9, 0xb8bcc0, x, 0.96, d, [0, 0, 0.08]);
  const barFrame = d => [
    rod(0.022, 1.6, 0xb8bcc0, -42.45, 0.8, d - 0.3, [0.36, 0, 0]),
    rod(0.022, 1.6, 0xb8bcc0, -42.45, 0.8, d + 0.3, [-0.36, 0, 0]),
    rod(0.022, 1.2, 0x2a2d31, -42.45, 0.08, d, ALONG)
  ];
  const SHAPES = {
    pod: pod(-41.6, 0x202226, 0x3aa0c8),
    libero: pod(-40.85, 0x141517, 0xd9581c),
    tenax: pod(-40.05, 0x17181b, 0xd33a2c, 0xb22c22),
    jacket: () => [
      box(0.56, 0.72, 0.2, 0x2f6b4f, -38.95, 1.95, 8.2),
      ...[-1, 1].map(s => box(0.16, 0.66, 0.17, 0x2f6b4f, -38.95 + s * 0.37, 1.93, 8.2, [0, 0, s * 0.16])),
      box(0.04, 0.7, 0.02, 0x17181b, -38.95, 1.95, 8.31)
    ],
    pants: () => [
      box(0.46, 0.2, 0.16, 0x454a55, -38, 2.2, 8.2),
      ...[-1, 1].map(s => box(0.2, 0.95, 0.15, 0x4a505c, -38 + s * 0.13, 1.63, 8.2, [0, 0, s * 0.04]))
    ],
    helmet: () => [
      ball(0.19, 0xd8d8d4, -40.65, 1.05, 10.2, [1, 1, 1.12]),
      box(0.24, 0.08, 0.02, 0x20262e, -40.65, 1.08, 10.41),
      box(0.2, 0.09, 0.06, 0xc8c8c4, -40.65, 0.94, 10.37)
    ],
    gloves: () => [
      box(0.14, 0.07, 0.24, 0x2a2a2e, -40.1, 0.9, 10.28, [0, 0.25, 0]),
      box(0.14, 0.07, 0.24, 0x2a2a2e, -39.88, 0.9, 10.28, [0, -0.2, 0])
    ],
    vario: () => [box(0.22, 0.3, 0.09, 0xf0c030, -39.42, 1.02, 10.15), box(0.16, 0.12, 0.01, 0x9bb894, -39.42, 1.07, 10.2)],
    nav: () => [box(0.24, 0.32, 0.09, 0x2a2e36, -39, 1.02, 10.15), box(0.18, 0.16, 0.01, 0x9bb894, -39, 1.06, 10.2)],
    chute: () => [
      box(0.5, 0.22, 0.42, 0xc9402f, -38.35, 0.98, 10.2),
      box(0.1, 0.23, 0.43, 0x222222, -38.35, 0.985, 10.2),
      box(0.16, 0.05, 0.04, 0xf0c030, -38.35, 1, 10.43)
    ],
    speed: () => [
      rod(0.04, 0.6, 0x3a3f46, -42.42, 1.95, 6.7, ALONG),
      rod(0.04, 0.45, 0x3a3f46, -42.3, 1.95, 7.2, ALONG),
      rod(0.04, 0.6, 0x3a3f46, -42.42, 1.95, 7.7, ALONG)
    ],
    down: () => [tube(8.75), tube(9.05)],
    king: () => [rod(0.04, 1.1, 0x2a2d31, -42.4, 0.56, 9.55, [0, 0, 0.1])],
    'spare-tube': () => [tube(5.1), tube(5.3)],
    'spare-frame': () => barFrame(6.2)
  };
  const TABLE = () => [
    box(3.4, 0.08, 0.85, 0x9c7a55, -39.35, 0.82, 10.2),
    ...[-1.6, 1.6].flatMap(x => [-0.33, 0.33].map(d => box(0.08, 0.8, 0.08, 0x6e5236, -39.35 + x, 0.4, 10.2 + d))),
    rod(0.035, 4.6, 0x8d949a, -39.9, 2.55, 8.2, [0, 0, Math.PI / 2])
  ];
  // One mesh of the parts of a piece, on the floor under the porch
  function meshOf(parts) {
    const { rim, y } = E.world.setup.sales.porch,
      all = { position: [], normal: [], color: [] },
      m = new THREE.Matrix4(),
      turn = new THREE.Euler();
    for (const [geo, hex, x, h, d, r] of parts) {
      const g = geo.toNonIndexed(),
        col = SW.util.lin(hex);
      g.applyMatrix4(m.makeRotationFromEuler(turn.set(...(r || [0, 0, 0]))).setPosition(x, y + h, rim + d));
      all.position.push(...g.attributes.position.array);
      all.normal.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) all.color.push(col.r, col.g, col.b);
    }
    const g = new THREE.BufferGeometry();
    for (const [name, list] of Object.entries(all)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    g.computeBoundingSphere();
    return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: SHADE }));
  }

  /* ---------- Building it (once, when you first stand there) ---------- */
  function build() {
    group = new THREE.Group();
    group.add(meshOf(TABLE()));
    pieces = Object.entries(SHAPES).map(([id, parts]) => {
      const mesh = meshOf(parts()),
        { center, radius } = mesh.geometry.boundingSphere;
      group.add(mesh);
      return { id, mesh, centre: center.clone(), radius: Math.min(radius, 0.55) };
    });
    const { wall } = E.world.setup.sales;
    for (let n = 0; n < WALL.x.length * WALL.h.length; n++) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 512;
      const map = new THREE.CanvasTexture(cv);
      map.encoding = THREE.sRGBEncoding;
      map.anisotropy = 8;
      const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(...WALL.size),
          new THREE.MeshLambertMaterial({ map, color: 0xcccccc, emissiveMap: map, emissive: 0x333333 })
        ), // (read at dawn too)
        col = n % WALL.x.length;
      mesh.position.set(WALL.x[col], wall.y + WALL.h[Math.floor(n / WALL.x.length)], wall.z + 0.03);
      mesh.rotation.z = WALL.tilt[(n + Math.floor(n / WALL.x.length)) % WALL.tilt.length];
      group.add(mesh);
      posters.push({ ad: null, cv, mesh });
    }
    E.scene.add(group);
  }

  /* ---------- The photos ----------
     Each glider stands on grass under a noon sky in a little scene of its own, with its sail, so the pictures are the same at any hour. One a frame,
     so arriving doesn't stall. */
  const taken = {}; // advert id -> { front, back }: canvases
  let studio = null; // { scene, eye, target }
  function makeStudio() {
    const [w, h] = PHOTO.size,
      scene = new THREE.Scene(),
      sun = new THREE.DirectionalLight(0xffffff, 0.75),
      grass = new THREE.Mesh(new THREE.CircleGeometry(60, 40), new THREE.MeshLambertMaterial({ color: SW.util.lin(0x6f9440) }));
    scene.background = SW.util.lin(0x9cc4ec);
    const lamp = new THREE.DirectionalLight(0xffffff, 0.45), // (on the side that the sun leaves dark)
      set = new THREE.Group(), // the grass and the pines round it
      needles = new THREE.MeshLambertMaterial({ color: SW.util.lin(0x2f5a2c) }),
      tree = new THREE.ConeGeometry(1.6, 6, 9);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9a70, 0.85), sun, lamp, set);
    sun.position.set(4, 10, 6);
    lamp.position.set(-3, 7, -8);
    grass.rotation.x = -Math.PI / 2;
    set.add(grass);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2,
        far = 24 + ((i * 7) % 11),
        pine = new THREE.Mesh(tree, needles),
        k = 0.6 + ((i * 5) % 7) / 10;
      pine.scale.setScalar(k);
      pine.position.set(far * Math.sin(a), 2.6 * k, far * Math.cos(a));
      set.add(pine);
    }
    return { scene, set, eye: new THREE.PerspectiveCamera(PHOTO.fov, w / h, 0.3, 200), target: new THREE.WebGLRenderTarget(w, h) };
  }
  function photograph(ad) {
    const [w, h] = PHOTO.size,
      at = { x: PHOTO.x, z: E.world.setup.sales.porch.rim + PHOTO.d, yaw: PHOTO.yaw },
      pos = new V3(),
      q = new THREE.Quaternion(),
      shots = {};
    studio = studio || makeStudio();
    const { scene, eye, target } = studio;
    const sale = { paint: ad.paint, speed: ad.speed, down: ad.down, king: ad.king };
    SW.parked.lend(COPY, { key: ad.key, sale }, mesh => {
      const home = mesh.parent;
      SW.parked.rest(at, sizeRig(GLIDERS[ad.key], new V3()), pos, q, ad.key); // (as it stands on the grass by the porch)
      SW.parked.place(COPY, pos, q, { across: 1, tall: 1 });
      mesh.position.y -= E.gridH(at.x, at.z);
      pos.copy(mesh.position);
      scene.add(mesh);
      studio.set.position.set(at.x, 0, at.z);
      const ahead = new V3(0, 0, -1).applyQuaternion(q).setY(0).normalize(),
        renderer = E.renderer;
      target.texture.encoding = renderer.outputEncoding;
      for (const side of ['front', 'back']) {
        const [far, up, look] = PHOTO[side];
        eye.position.copy(pos).addScaledVector(ahead, far).y += up;
        eye.lookAt(pos.x, pos.y + look, pos.z);
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(scene, eye);
        shots[side] = toCanvas(renderer, target, w, h);
      }
      renderer.setRenderTarget(null);
      home.add(mesh);
    });
    return shots;
  }
  // The picture just drawn, the right way up
  function toCanvas(renderer, target, w, h) {
    const px = new Uint8Array(w * h * 4),
      cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    renderer.readRenderTargetPixels(target, 0, 0, w, h, px);
    const c = cv.getContext('2d'),
      im = c.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
    c.putImageData(im, 0, 0);
    return cv;
  }
  function nextPhoto() {
    const p = posters.find(p => p.ad && !taken[p.ad.id]);
    if (!p) return;
    try {
      taken[p.ad.id] = photograph(p.ad);
    } catch (e) {
      console.warn('No photo of the glider for sale:', e); // (the poster stays without one)
      taken[p.ad.id] = {};
      E.renderer.setRenderTarget(null);
    }
    paint(p);
  }

  /* ---------- The posters ---------- */
  // The middle of the photo, where the glider is: [x, y, w, h] as parts of it
  const CROP = [0.13, 0.17, 0.74, 0.48];
  const cropped = img => [img, CROP[0] * img.width, CROP[1] * img.height, CROP[2] * img.width, CROP[3] * img.height];
  // Why it is not for you, stamped over the photo: short
  function stamp(ad) {
    if (ad.sold) return 'BOUGHT';
    const gate = /(\d+) flights/.exec(ad.why);
    if (gate) return `AT ${gate[1]} FLIGHTS`;
    if (/Sell it first/.test(ad.why)) return 'YOU HAVE ONE';
    return '';
  }
  function paint({ ad, cv, mesh }) {
    const c = cv.getContext('2d'),
      W = 420,
      H = 512; // drawn at the poster's own shape, and squeezed into the square canvas
    c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    c.fillStyle = '#efe6cf';
    c.fillRect(0, 0, W, H);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#2b2620';
    c.font = '900 58px Impact, "Arial Black", sans-serif';
    c.fillText('FOR SALE', W / 2, 70);
    c.fillStyle = '#fff';
    c.fillRect(16, 92, W - 32, 190);
    const shot = taken[ad.id];
    if (shot && shot.front) c.drawImage(...cropped(shot.front), 24, 100, W - 48, 174);
    c.fillStyle = '#2b2620';
    c.font = '700 38px Arial, sans-serif';
    c.fillText(ad.name.toUpperCase(), W / 2, 345, W - 30);
    c.fillStyle = '#a63d2a';
    c.font = '900 108px Impact, "Arial Black", sans-serif';
    c.fillText(money(ad.price), W / 2, 465, W - 30);
    const words = stamp(ad);
    if (words) {
      c.save();
      c.translate(W / 2 + 40, 268); // (across the foot of the photo: the glider stays in sight)
      c.rotate(-0.12);
      c.scale(0.8, 0.8);
      c.fillStyle = 'rgba(255,245,230,.88)';
      c.strokeStyle = c.fillStyle;
      c.fillRect(-185, -40, 370, 78);
      c.strokeStyle = c.fillStyle = '#b0231a';
      c.lineWidth = 7;
      c.strokeRect(-185, -40, 370, 78);
      c.font = '900 44px Impact, "Arial Black", sans-serif';
      c.fillText(words, 0, 16, 340);
      c.restore();
    }
    c.fillStyle = '#b9342a';
    for (const x of [24, W - 24]) {
      c.beginPath();
      c.arc(x, 24, 11, 0, 7);
      c.fill();
    }
    mesh.material.map.needsUpdate = true;
  }
  // The save changed (or the photos are new): read what is for sale, and put it up
  function read() {
    const now = SW.career.look();
    if (now === seen) return;
    seen = now;
    stock = { ads: SW.career.ads(), goods: SW.career.goods() };
    seen = SW.career.look(); // (ads() puts up new posters, which changes the save)
    posters.forEach((p, i) => {
      p.ad = stock.ads[i] || null;
      p.mesh.visible = !!p.ad && !(open && open.what === 'ad' && open.id === p.ad.id);
      if (p.ad) paint(p);
    });
    for (const id of Object.keys(taken)) if (!stock.ads.some(a => a.id === id)) delete taken[id];
  }

  /* ---------- The card ---------- */
  const adOf = id => stock.ads.find(a => a.id === id),
    goodOf = id => stock.goods.find(g => g.id === id);
  const row = (what, value, cls = '') => `<div class="saleRow ${cls}"><span>${what}</span><b>${value}</b></div>`;
  const buyButton = (can, price, why) =>
    `<button class="saleBuy" data-sale="buy" ${can ? '' : 'disabled'}>BUY \u00b7 ${money(price)}</button>${why ? `<p class="saleWhy">${escHtml(why)}</p>` : ''}`;
  // Beside BUY: half now and the rest by the day, with what that comes to; or what you still owe, which is why it isn't offered
  function planButton(item) {
    const owed = SW.career.plan();
    if (owed) return `<p class="saleWhy">One payment plan at a time: ${money(owed.left)} still to pay on your ${escHtml(owed.name)}.</p>`;
    const p = item.plan;
    return p
      ? `<button class="salePlan" data-sale="plan">PAY ${money(p.now)} NOW</button><p class="saleWhy">Or ${SW.careerUi.planWords(p)}.</p>`
      : '';
  }
  const picture = img => (img ? `<img alt="" src="${cropped(img)[0].toDataURL('image/jpeg', 0.85)}">` : '<i></i>');
  function posterHtml(ad) {
    const shot = taken[ad.id] || {},
      pts = SW.career.sailLeftOf(ad.h),
      has = id => (ad[id] ? row(`${SW.career.PART_NAME[id]} (+1)`, 'Yes', 'yes') : row(`${SW.career.PART_NAME[id]} (+1)`, 'No', 'no'));
    return (
      `<div class="salePaper saleFront"><h2>FOR SALE</h2>${picture(shot.front)}<h3>${escHtml(ad.name)}</h3><p class="salePrice">${money(ad.price)}</p>` +
      `${ad.about ? `<p>${escHtml(ad.about)}</p>` : ''}</div>` +
      `<div class="salePaper saleBack">${picture(shot.back)}<h4>CONDITION</h4>` +
      row('Hours on the sail', ad.h) +
      row('Sail (loses 1 point every 10 hours)', `${pts} of ${SW.career.SAIL_PTS}`) +
      row('Tears', ad.patched ? 'Patched once' : 'None') +
      row('Frame', 'Straight') +
      '<h4>UPGRADES ON IT</h4>' +
      SW.career.PARTS.map(has).join('') +
      `<p class="saleWhy">You have ${money(SW.career.look().money)}. Its sail stays as it is until you buy it a new one.</p>` +
      `<div class="saleBtns">${buyButton(ad.can, ad.price, ad.why || (ad.can ? '' : `${money(ad.price - SW.career.look().money)} short`))}${planButton(ad)}` +
      '<button data-sale="close">PIN IT BACK</button></div></div>'
    );
  }
  function goodHtml(g) {
    const eff = SW.career.efficiency(),
      tenax = g.id === 'tenax' && SW.career.look().kit.pod ? 1 : g.gain; // (it takes the pod's place)
    return (
      `<div class="salePaper"><h3>${escHtml(g.name)}</h3><p class="salePrice">${g.price ? money(g.price) : 'FREE'}</p><p>${escHtml(g.sub)}</p>` +
      (g.gain ? row('Efficiency', `${eff} \u2192 ${eff + tenax} of ${SW.career.EFF_MOST}`, 'yes') : '') +
      row('You have', money(SW.career.look().money)) +
      `<div class="saleBtns">${g.own ? '<p class="saleOwn">YOURS</p>' : buyButton(g.can, g.price, g.why) + planButton(g)}<button data-sale="close">CLOSE</button></div></div>`
    );
  }
  // Fills the card with what is open, and fits it to the screen (nothing scrolls)
  function draw() {
    const item = open && (open.what === 'ad' ? adOf(open.id) : goodOf(open.id));
    if (!item) return void shut();
    card.className = open.what === 'ad' ? 'poster' : 'gear';
    card.innerHTML = open.what === 'ad' ? posterHtml(item) : goodHtml(item);
    card.hidden = false;
    fit();
  }
  function fit() {
    card.style.setProperty('--fit', 1);
    const k = Math.min(1, (window.innerWidth - 16) / (card.offsetWidth || 1), (window.innerHeight - 76) / (card.offsetHeight || 1));
    card.style.setProperty('--fit', k);
  }
  function light(piece, on) {
    piece.mesh.material.emissive.setHex(on ? 0x5a4600 : SHADE);
  }
  function shut() {
    if (!open) return false;
    for (const p of pieces) light(p, false);
    for (const p of posters) p.mesh.visible = !!p.ad;
    open = null;
    card.hidden = true;
    return true;
  }
  function show(what, id) {
    shut();
    open = { what, id, at: { x: setupWalk.at.x, z: setupWalk.at.z } };
    if (what === 'good')
      light(
        pieces.find(p => p.id === id),
        true
      );
    else {
      const p = posters.find(p => p.ad && p.ad.id === id);
      if (p && !taken[id]) nextPhoto();
      if (p) p.mesh.visible = false; // (it is off the wall, in your hands)
    }
    draw();
    beep(520, 0.06, 0.08);
  }
  function buy(onPlan) {
    if (!open) return;
    const { what, id } = open;
    if (!(what === 'ad' ? SW.career.buyAd(id, onPlan) : id === 'libero' ? false : SW.career.buy(id, onPlan))) return;
    beep(880, 0.12, 0.12);
    SW.careerUi.refit();
    setupArea.refit();
    seen = null;
    read();
    if (what === 'ad') shut();
    else draw();
  }
  card.addEventListener('click', e => {
    const b = e.target.closest('[data-sale]');
    if (!b) return;
    if (b.dataset.sale === 'close') shut();
    else buy(b.dataset.sale === 'plan');
  });

  /* ---------- Presses ---------- */
  const _p = new V3(),
    _hit = new V3();
  function pointed(ray, reach) {
    if (!group || !group.visible) return null;
    let best = null,
      near = reach,
      off = Infinity;
    for (const { ad, mesh } of posters) {
      if (!ad) continue;
      const t = (mesh.position.z - ray.origin.z) / ray.direction.z;
      if (!(t > 0 && t < near) || ray.direction.z > 0) continue;
      ray.at(t, _hit).sub(mesh.position);
      if (Math.abs(_hit.x) < WALL.size[0] / 2 && Math.abs(_hit.y) < WALL.size[1] / 2) [best, near] = [{ what: 'ad', i: ad.id }, t];
    }
    for (const p of pieces) {
      const miss = ray.distanceToPoint(p.centre),
        t = _p.subVectors(p.centre, ray.origin).dot(ray.direction);
      // (the pieces lie close together: the one that the ray passes nearest to, for its size)
      if (t > 0 && t < reach && miss < p.radius && miss / p.radius < off) {
        off = miss / p.radius;
        [best, near] = [{ what: 'good', i: p.id }, t];
      }
    }
    return best && { ...best, far: near };
  }
  function offer(what, id) {
    const item = what === 'ad' ? adOf(id) : goodOf(id);
    if (!item) return { words: 'SOLD', name: '' };
    const { name, price, can } = item;
    if (item.sold) return { words: 'BOUGHT', name };
    if (!open || open.id !== id) return { words: 'LOOK', name: `${name}, ${price ? money(price) : 'free'}`, go: () => show(what, id) };
    if (item.own) return { words: 'YOURS', name };
    return can ? { words: `BUY \u00b7 ${money(price)}`, name, go: () => buy() } : { words: 'CLOSE', name, go: shut };
  }

  function frame() {
    const on = !!shown() && state !== 'paused';
    if (!on || SW.careerUi.open()) shut();
    if (!shown()) {
      if (group) group.visible = false;
      seen = null;
      return;
    }
    if (!group) build();
    group.visible = true;
    read();
    if (state !== 'setup') return void shut();
    if (open && Math.hypot(setupWalk.at.x - open.at.x, setupWalk.at.z - open.at.z) > AWAY) shut();
    nextPhoto();
  }
  addEventListener('resize', () => open && fit());
  return { frame, pointed, offer, pinBack: () => !!open && open.what === 'ad' && shut(), close: shut };
})();
