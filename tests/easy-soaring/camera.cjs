// The calm camera (src/render/calm-cam.js)
'use strict';
module.exports = (H, check) => {
  /* Circles by hand in still air at speed for secs, with every 9th picture late, then levels the wings for 10 s. Once the camera is out: turn, the most
     that the view turned in one second (deg); jerk, the most it moved against the glider's circle in one picture (m); off, how far the glider gets from
     the middle of the picture (1: the edge); far, m. */
  H.run(`stillMenu.rest = () => false; camMode = 'chase';
  const film = (speed, secs, calm) => {
    SW.tryouts.set('calmCam', calm); SW.calmCam.reset();
    E.liftAt = () => 0; inAir(0, 1700, -900); chaseSnap = true; SW.setSimSpeed(speed);
    const o = { turn: 0, jerk: 0, off: 0, far: 1e9, k: 0, began: -1, stepMost: 0 }, dirs = [], dir = new V3(), p = new V3(), was = new V3(), wasMove = new V3(), move = new V3();
    let t = 1000, had = 0;
    const roll = b => { input.roll = clamp(((b - bankNow()) * 2.5 + b) * DEG / GL.bankMax, -1, 1); input.pitch = -0.05; };
    const real = readInput;
    let want = 33;
    readInput = () => roll(want);
    const N = Math.round(secs * 60);
    for (let i = 0; i < N + 600 && state === 'flying'; i++) {
      if (i === N) want = 0;
      const dt = i % 9 ? DT : 2 * DT;
      t += dt * 1000;
      if (S.pos.y < 1200) S.pos.y = 1200; // (still air: 20x runs out of height)
      flyStep(dt, dt); drawPicture(t, dt);
      camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      camera.getWorldDirection(dir);
      const k = SW.calmCam.k();
      if (k > 0 && o.began < 0) o.began = i / 60;
      if (o.began >= 0 && k > 0 && i / 60 > o.began + 0.02) o.stepMost = Math.max(o.stepMost, dir.angleTo(dirs[dirs.length - 1]) / DEG);
      dirs.push(dir.clone());
      if (i < N && i > N - 180) {
        o.turn = Math.max(o.turn, dirs[dirs.length - 60].angleTo(dir) / DEG);
        p.copy(S.pos).project(camera);
        o.off = Math.max(o.off, Math.abs(p.x), Math.abs(p.y));
        o.far = Math.min(o.far, camera.position.distanceTo(S.pos));
        o.k = k;
      }
    }
    readInput = real;
    o.after = SW.calmCam.k();
    o.behind = camera.getWorldDirection(dir).setY(0).normalize().dot(p.copy(S.vdir).setY(0).normalize());
    E.liftAt = liftAt;
    return o;
  };`);
  for (const speed of [1, 5, 20]) {
    const c = H.run(`film(${speed}, ${speed === 1 ? 22 : 10}, true)`),
      old = H.run(`film(${speed}, ${speed === 1 ? 22 : 10}, false)`);
    check(
      c.k === 1 && c.turn < 6 && c.turn < old.turn / 4,
      `${speed}x: on after ${c.began.toFixed(1)} s; the view turns ${c.turn.toFixed(1)} deg in a second (${old.turn.toFixed(0)} without)`
    );
    check(
      c.off < 0.45 && c.far > 30,
      `${speed}x: the glider stays near the middle (${c.off.toFixed(2)}), at least ${c.far.toFixed(0)} m away`
    );
    check(c.stepMost < 8.5, `${speed}x: at most ${c.stepMost.toFixed(1)} deg from one picture to the next, all the way in and out`);
    check(c.after === 0 && c.behind > 0.95, `${speed}x: wings level, it is behind the glider again (${c.behind.toFixed(2)})`);
  }
  // With the thermal ride: the camera goes out as it starts, and is behind the glider soon after the player has steered out of it
  const r = H.run(`(() => {
    SW.tryouts.set('calmCam', true); SW.tryouts.set('ride', true); SW.calmCam.reset();
    E.liftAt = liftAt; inAir(0, 1500, -900);
    const f = thermal(1, 1100), [x, z] = CORE(f, 1100);
    placeFlying(new V3(0, 0, -1), x - 12, 1100, z); state = 'flying'; S.airT = 30; chaseSnap = true;
    const o = { rode: -1, out: -1, over: -1, back: -1 };
    let t = 1000;
    for (let i = 0; i < 60 * 30 && o.back < 0; i++) {
      const s = i / 60, on = SW.ride.on();
      if (on && o.rode < 0) o.rode = s;
      if (o.out < 0 && SW.calmCam.k() === 1) o.out = s;
      if (o.rode >= 0 && !on && o.over < 0) o.over = s;
      if (o.over >= 0 && SW.calmCam.k() === 0) o.back = s;
      // round and round after it as well, as somebody who looks for the thermal
      press(...(o.over >= 0 ? ['ArrowLeft'] : o.rode >= 0 && s > o.rode + 6 ? ['ArrowLeft'] : bankNow() < 30 ? ['ArrowRight'] : []));
      t += 1000 / 60;
      flyStep(DT, DT); drawPicture(t, DT);
    }
    press(); SW.tryouts.set('ride', false);
    return o;
  })()`);
  check(
    r.rode > 0 && r.rode < 5 && r.out - r.rode < 1.3,
    `the ride starts after ${r.rode.toFixed(1)} s, the camera is out ${(r.out - r.rode).toFixed(1)} s later`
  );
  check(
    r.over > 0 && r.back > 0 && r.back - r.over < 1.6,
    `steered out, turning on: behind the glider ${(r.back - r.over).toFixed(1)} s later`
  );
};
