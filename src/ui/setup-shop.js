/* Career mode's sales at the set-up area (src/ui/setup-area.js).
   Used gliders are on posters on the office wall, over the bench: each shows the glider set up, seen from the front, and its price. A press takes the
   poster off the wall and shows both its sides: the front, and on the back a picture from behind, the condition and what is on it, with BUY.
   Gear, parts and spares lie under the office porch, each with its price tag: yellow when you can buy it, green when it is yours. What you aim at
   lights up. A press lights the piece up and says what it is, what it does and what it costs; a second press
   on it, or BUY, buys it.
   What is for sale, its price and why you can't buy it come from modes/career.js (ads, goods, buyAd, buy). Presses and the button at the bottom of
   the screen are those of the storage boxes (ui/glider-boxes.js), which asks pointed() and offer() here.

     frame()          once a picture: shows or hides it all, puts up what has changed, takes the next photo
     pointed(ray, reach)   what the ray hits within reach m: { what: 'ad' | 'good', i: its id, far } or null
     offer(what, id)  what a press on it does: { words, name, go }
     pinBack()        closes an open poster; true if there was one
     close()          closes a poster or a piece of gear; true if something was open
     count()          for the tags that lead here (ui/setup-tags.js): { ads, goods, can: [how many of each you could buy now] }
   To change: WALL is where the posters hang, PHOTO where the gliders are photographed. What the gear looks like and where it
   lies is in render/shop-gear.js. The looks of the card: "Career mode's sales" in styles.css. The wall
   and the floor are setup.sales in world/worlds/lookout-launch.js.
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: modes/career.js, ui/career-ui.js, ui/setup-walk.js, ui/setup-area.js, ui/glider-boxes.js, render/parked-gliders.js, render/shop-gear.js, render/glider-model.js,
     config/gliders.js, world/engine-world.js, app/run-state.js, app/shared.js, THREE (three.js r128, loaded from index.html).
   Used by: ui/setup-area.js, ui/glider-boxes.js. */
'use strict';
SW.setupShop = (() => {
  const card = $('saleCard');
  const WALL = { x: [-49.25, -47.93, -46.61, -45.29], h: [2.78, 1.45], size: [1.05, 1.28], tilt: [0.03, -0.025, 0.02, -0.035] },
    // Where a glider for sale stands for its photo (on the grass by the porch: how it rests there is how it rests in the picture), and the two views of it:
    // [m ahead of its nose, m over its hang point, m over it that the picture looks at]
    PHOTO = { x: -18, d: 13, yaw: Math.PI, fov: 37, size: [1024, 576], front: [10.5, 0.2, -0.35], back: [-10, 3.6, -0.2] },
    COPY = 0, // which box glider of render/parked-gliders.js is borrowed to pose
    AWAY = 1.5; // m: walk this far and what is open closes

  let group = null, // everything, in the scene
    posters = [], // { ad, mesh, stamp, photos: { front, back } }
    pieces = [], // { id, mesh, picks: [{ centre, radius }] }: picks: the balls along it that a press hits
    shelf = null, // the gear's own group: the floor under the porch at the brow is its 0, 0, 0
    tags = null, // the price tags: render/shop-gear.js
    aim = { what: '', id: '', at: -1 }, // what the button at the bottom is about, and in which picture (count) it was
    count = 0,
    seen = null, // the save that the posters and the signs were last read from
    open = null, // { what: 'ad' | 'good', id, at: where you stood }
    stock = { ads: [], goods: [] };

  const shown = () => SW.career.on() && SW.day.on && atSetup && E.world && E.world.setup && !!E.world.setup.sales;
  const money = n => `$${fmtN(n)}`;

  /* ---------- Building it (once, when you first stand there) ---------- */
  function build() {
    group = new THREE.Group();
    const { rim, y } = E.world.setup.sales.porch,
      gear = SW.shopGear;
    shelf = new THREE.Group();
    shelf.position.set(0, y, rim);
    tags = gear.tags();
    shelf.add(gear.table(), tags.mesh, gear.sign());
    pieces = Object.entries(gear.pieces()).map(([id, mesh]) => {
      shelf.add(mesh);
      return { id, mesh };
    });
    group.add(shelf);
    group.updateMatrixWorld(true);
    for (const p of pieces) p.picks = picksOf(p.mesh);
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

  // Balls along the longest side of a piece, to press on
  function picksOf(mesh) {
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox,
      size = max.clone().sub(min),
      [long, mid] = ['x', 'y', 'z'].sort((a, b) => size[b] - size[a]),
      n = Math.ceil(size[long] / Math.max(size[mid], 0.25));
    return [...Array(n)].map((_, i) => {
      const centre = min.clone().lerp(max, 0.5);
      centre[long] = min[long] + ((i + 0.5) / n) * size[long];
      return { centre: mesh.localToWorld(centre), radius: Math.max(0.13, 0.6 * size[mid]) };
    });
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
      if (SW.ultra && SW.ultra.on) SW.ultra.poseParked(mesh); // (its sail has the colors of this one)
      scene.add(mesh);
      scene.fog = E.scene.fog; // (Ultra's sail and frame need the haze's numbers in their shaders: without them they were not drawn at all)
      studio.set.position.set(at.x, 0, at.z);
      const ahead = new V3(0, 0, -1).applyQuaternion(q).setY(0).normalize(),
        renderer = E.renderer,
        bright = renderer.toneMappingExposure;
      renderer.toneMappingExposure = E.world.exposure || 1; // (as by day: it goes by the hour)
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
      renderer.toneMappingExposure = bright;
      home.add(mesh);
    });
    return shots;
  }
  // The card's picture of a piece of gear: before plain paper, large and in good light. Taken the first time you look at it
  const shots = {}; // id -> its picture's address
  let booth = null;
  function gearPhoto(piece) {
    if (shots[piece.id] !== undefined) return shots[piece.id];
    shots[piece.id] = '';
    const renderer = E.renderer,
      size = 1024, // (drawn large, and smoothed when it is made small)
      small = 560;
    if (!booth) {
      const scene = new THREE.Scene(),
        lamp = (x, y, z, k) => {
          const l = new THREE.DirectionalLight(0xffffff, k);
          l.position.set(x, y, z);
          scene.add(l, l.target);
          return l;
        };
      scene.background = new THREE.Color(0xe9e0c8); // (a plain background is drawn as it is, unlike what stands before it)
      scene.add(new THREE.HemisphereLight(0xffffff, 0xb8ad94, 0.6));
      booth = { scene, lamps: [lamp(-3, 4, 4, 0.75), lamp(5, 1.5, 1.5, 0.3)], eye: new THREE.PerspectiveCamera(24, 1, 0.1, 50), target: new THREE.WebGLRenderTarget(size, size) }; // prettier-ignore
    }
    const { scene, eye, target } = booth,
      { mesh } = piece,
      p = mesh.position,
      worn = mesh.material,
      home = p.clone();
    try {
      const min = mesh.geometry.boundingBox.min.clone(),
        max = mesh.geometry.boundingBox.max.clone();
      if (max.y > 2.3) max.y = 2.24; // (what hangs: without the hook and the straps over it)
      const mid = min.clone().lerp(max, 0.5),
        wide = max.clone().sub(min),
        rod = wide.y < 0.3 * wide.x, // (a tube lies across the corners)
        far = ((rod ? 0.42 : 0.53) * Math.max(wide.y, Math.hypot(wide.x, wide.z * 0.5))) / Math.tan(12 * DEG) + wide.z / 2;
      p.set(0, 0, 0);
      scene.add(mesh);
      // (a material of its own for the picture: three.js would light the one in use as it is lit outside)
      mesh.material = worn.clone();
      mesh.material.emissive.setScalar(0);
      mesh.material.toneMapped = false; // (that goes by the hour of the day)
      eye.position.set(mid.x - far * 0.12, mid.y + far * 0.2, mid.z + far * 0.97);
      eye.lookAt(mid);
      if (rod) eye.rotateZ(-0.7);
      target.texture.encoding = THREE.sRGBEncoding;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, eye);
      const cv = document.createElement('canvas');
      cv.width = cv.height = small;
      const c = cv.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(toCanvas(renderer, target, size, size), 0, 0, small, small);
      shots[piece.id] = cv.toDataURL('image/jpeg', 0.88);
    } catch (e) {
      console.warn('No photo of the gear:', e); // (the card stays without one)
    }
    renderer.setRenderTarget(null);
    shelf.add(mesh);
    p.copy(home);
    if (mesh.material !== worn) mesh.material.dispose();
    mesh.material = worn;
    return shots[piece.id];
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
    tags.write(stock.goods);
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
    const shot = gearPhoto(pieces.find(p => p.id === g.id)),
      eff = SW.career.efficiency(),
      tenax = g.id === 'tenax' && SW.career.look().kit.pod ? 1 : g.gain; // (it takes the pod's place)
    return (
      `<div class="salePaper">${shot ? `<img alt="" src="${shot}">` : ''}<h3>${escHtml(g.name)}</h3><p class="salePrice">${g.price ? money(g.price) : 'FREE'}</p><p>${escHtml(g.sub)}</p>` +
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
  // What you aim at lights up, and more so what is open. (offer() is asked every picture what a press would do: that is what you aim at)
  function lights() {
    const at = (what, id) => aim.what === what && aim.id === id && count - aim.at < 3;
    for (const { id, mesh } of pieces) SW.shopGear.light(mesh, open && open.id === id ? 1 : at('good', id) ? 0.55 : 0);
    for (const { ad, mesh } of posters) {
      const on = !!ad && at('ad', ad.id);
      mesh.material.emissive.setHex(on ? 0x8a8468 : 0x333333);
      mesh.scale.setScalar(on ? 1.05 : 1);
      mesh.position.z = E.world.setup.sales.wall.z + (on ? 0.06 : 0.03); // (over the ones beside it)
    }
  }
  function shut() {
    if (!open) return false;
    for (const p of posters) p.mesh.visible = !!p.ad;
    open = null;
    card.hidden = true;
    return true;
  }
  function show(what, id) {
    shut();
    open = { what, id, at: { x: setupWalk.at.x, z: setupWalk.at.z } };
    if (what === 'ad') {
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
    for (const p of pieces)
      for (const { centre, radius } of p.picks) {
        const miss = ray.distanceToPoint(centre),
          t = _p.subVectors(centre, ray.origin).dot(ray.direction);
        // (the pieces lie close together: the one that the ray passes nearest to, for its size)
        if (t > 0 && t < reach && miss < radius && miss / radius < off) {
          off = miss / radius;
          [best, near] = [{ what: 'good', i: p.id }, t];
        }
      }
    return best && { ...best, far: near };
  }
  function offer(what, id) {
    const item = what === 'ad' ? adOf(id) : goodOf(id);
    aim = { what, id, at: count };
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
    count++;
    lights();
  }
  addEventListener('resize', () => open && fit());
  // What is there, for the tags that lead here. Read while you are at the set-up area
  const tally = () => {
    const many = list => list.filter(i => i.can && !i.own && !i.sold).length;
    return {
      ads: stock.ads.filter(a => !a.sold).length,
      goods: stock.goods.filter(g => !g.own).length,
      can: [many(stock.ads), many(stock.goods)]
    };
  };
  return { frame, pointed, offer, count: tally, pinBack: () => !!open && open.what === 'ad' && shut(), close: shut };
})();
