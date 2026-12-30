/* Under the parachute of a glider that broke (sim/breakup.js) time speeds up by itself, once the canopy is full, up to RIDE.speed, and is back to normal
   RIDE.end over the ground, for the landing. A mode of sim/autopilot.js, which makes the speed go up and down softly. The sim speed buttons pick another
   speed down to there: the lit one or 1x goes back to normal, and it then stays there until a speed is picked. A tap on the screen only looks around.

     room()   m left before the speed has to be back at 1x, by the ground below and on the way that the wind takes you
   To tune it: RIDE. Uses: sim/autopilot.js, sim/breakup.js, util/util.js; in flight sim/flight-state.js, world/engine-world.js (E), app/main-loop.js.
   Used by: app/main-loop.js. Test: tests/breakup.cjs. */
SW.chuteRide = (() => {
  'use strict';
  const RIDE = {
    speed: 10, // the sim speed it goes up to
    end: 200 * 0.3048, // m over the ground (200 ft): the normal speed from here down
    spare: 4, // m over that at which it is there
    slope: 16, // m of height for each 1x more
    least: 40, // m of room: with less it does not start
    soft: [1.6, 5], // 1/s: up in about 2 s, and close behind `slope` on the way down
    ahead: [0, 4, 8] // s of the game: where the wind will have you
  };
  let normal = false; // the player went back to 1x
  const room = () => {
    const ground = Math.max(...RIDE.ahead.map(t => E.groundAt(S.pos.x + S.vel.x * t, S.pos.z + S.vel.z * t))),
      below = E.groundAt(S.pos.x, S.pos.z);
    return S.agl - Math.max(0, ground - below) - RIDE.end - RIDE.spare;
  };
  const ride = {
    falling: true,
    exact: true,
    holdsBar: true, // (there is none: and it looks out for the ground itself)
    soft: RIDE.soft,
    start() {
      if (SW.breakup.open() < 1) {
        normal = false;
        return 0;
      }
      if (room() < RIDE.least || (normal && simSpeed === 1)) return 0;
      normal = false;
      return Math.max(RIDE.speed, simSpeed);
    },
    frame(dt, now, cap) {
      const left = room();
      return left > 0 ? clamp(1 + left / RIDE.slope, 1, cap) : 0;
    },
    over(byPlayer) {
      normal = byPlayer;
    },
    text: () => 'UNDER THE PARACHUTE · TAP FOR 1×'
  };
  SW.autopilot.modes.push(ride);
  return { RIDE, room, on: () => SW.autopilot.is(ride) };
})();
