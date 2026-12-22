/* Proximity probes and crash detection measureProx().
   Classic script: all game files share ONE global scope and must load in the order listed in index.html.
   Uses: app/shared.js, sim/flight-state.js, render/glider-model.js, app/run-state.js.
   Used by: app/main-loop.js.
*/
'use strict';
/* ---------- Proximity & collision ---------- */
const _rh = new V3(),
  LAT = [3, 6, 10, 15, 22, 30];
const probes = Array.from({ length: 7 }, () => new V3());
function measureProx() {
  axes();
  probes[0].copy(S.pos);
  probes[1].copy(S.pos).addScaledVector(_u, -1.55);
  probes[2].copy(S.pos).addScaledVector(_r, SPAN);
  probes[3].copy(S.pos).addScaledVector(_r, -SPAN);
  probes[4].copy(S.pos).addScaledVector(_r, SPAN * 0.5);
  probes[5].copy(S.pos).addScaledVector(_r, -SPAN * 0.5);
  probes[6].copy(S.pos).addScaledVector(_f, 2.3);
  // Just off the ramp  the nose is well down and the wing skims the lip: for the first ~2 s the collision probes sit up to
  // 0.8 m higher than the drawn glider (which still touches the ramp on the run), so the dive can't clip the lip, apron or rock face.
  const lc = state === 'flying' && S.ldT0 ? 0.8 * (1 - U.smooth(1.2, 2.4, S.airT)) : 0;
  if (lc > 0)
    probes.forEach(p => {
      p.y += lc;
    });
  let prox = 1e9,
    cause = '',
    hit = 0;
  const take = (d, c, h) => {
    if (d < prox) {
      prox = d;
      cause = c;
      hit = h;
    }
  }; // hit: which probe (7/8 = the left/right side checks), for the crash breakage
  probes.forEach((p, i) => {
    take(p.y - E.groundAt(p.x, p.z) - (i === 1 ? 0.4 : 0.1), 'ground', i);
    take(E.treeClear(p) - (i === 1 ? 0.35 : 0.1), 'tree', i);
    take(E.boxClear(p) - 0.2, E.lastKind, i);
    if (i <= 3) take(E.cableClear(p), 'cable', i);
  });
  S.agl = S.pos.y - 1.9 - E.groundAt(S.pos.x, S.pos.z);
  _rh.set(_r.x, 0, _r.z);
  if (_rh.lengthSq() > 1e-4) {
    _rh.normalize();
    for (const side of [-1, 1])
      for (const d of LAT) {
        if (d >= prox) break;
        if (E.groundAt(S.pos.x + _rh.x * d * side, S.pos.z + _rh.z * d * side) > S.pos.y + lc - 1.5) {
          take(d - 2, 'ground', side < 0 ? 7 : 8);
          break;
        }
      }
  }
  S.prox = prox;
  S.proxKind = cause; // (what is closest: freestyle swoops score by it, src/modes/freestyle.js)
  if (prox < 0) {
    crashCause = cause;
    S.hitProbe = hit;
    return -1;
  }
  return prox;
}
