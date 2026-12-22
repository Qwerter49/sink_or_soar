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
  let prox = 1e9,
    cause = '';
  const take = (d, c) => {
    if (d < prox) {
      prox = d;
      cause = c;
    }
  };
  probes.forEach((p, i) => {
    take(p.y - E.groundAt(p.x, p.z) - (i === 1 ? 0.4 : 0.1), 'ground');
    take(E.treeClear(p) - (i === 1 ? 0.35 : 0.1), 'tree');
    take(E.boxClear(p) - 0.2, E.lastKind);
    if (i <= 3) take(E.cableClear(p), 'cable');
  });
  S.agl = S.pos.y - 1.9 - E.groundAt(S.pos.x, S.pos.z);
  _rh.set(_r.x, 0, _r.z);
  if (_rh.lengthSq() > 1e-4) {
    _rh.normalize();
    for (const side of [-1, 1])
      for (const d of LAT) {
        if (d >= prox) break;
        if (E.groundAt(S.pos.x + _rh.x * d * side, S.pos.z + _rh.z * d * side) > S.pos.y - 1.5) {
          take(d - 2, 'ground');
          break;
        }
      }
  }
  S.prox = prox;
  if (prox < 0) {
    crashCause = cause;
    return -1;
  }
  return prox;
}
