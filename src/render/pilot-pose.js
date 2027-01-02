/* How a pilot stands, runs, hangs and lands: the pose of every pilot you see, yours and the others', on every graphics level.
   This file only works out the pose, from the side, as numbers. render/glider-model.js moves the drawn body to it, ultra/craft-pilot.js the
   detailed one of Max, and render/camera.js takes the eye of the helmet cam from it. Drawing only: the flying never reads it.

   What happens, in order:
     waiting   straight legs, the uprights against the shoulders, the hang strap a little slack
     the run   the torso goes forward into the harness at once, long strides, the feet push far behind the hips
     push off  the wing lifts, the strap goes taut and pulls the pilot off the last stride: the legs trail and swing back under
     hanging   from the strap, lower in the control frame than standing, swinging a little until it dies down
     prone     the feet go into the harness first, the hands still on the uprights; then one hand after the other goes to the base tube
     upright   on final, a little slower: the legs kick out first, the hands still on the base tube; then one hand after the other goes up to the
               uprights, the torso comes up but stays leaning forward, the feet trail a little behind the hips
     crossed   upright for a while and well clear of the ground, the ankles cross; they come apart again 10 ft up
     low       still fast, with the ground close under the feet: the knees come up
     skimming  lower still, too fast to run: the knees bend and the feet trail just over the grass
     landing   the flare: the pilot stands up tall under the wing with the arms stretched up to it, one foot reaches ahead, and runs it out or stands
   Where these come from (how real pilots do it): docs/PILOT-POSE.md.

   The frame: seen from the side, f metres ahead of the glider's middle (S.pos) and y metres above it, level with the horizon however the
   glider points. Angles in rad. lean: the torso's angle forward from upright (0 bolt upright, PI / 2 lying prone). A leg: phi, the thigh's
   swing forward from straight down; kap, the knee's bend.

   To change: the tables below. They say what each number does.
   Uses: util/util.js.
   Used by: render/glider-model.js, render/ultra/craft-pilot.js, craft-max.js and craft.js, tests/pilot-pose.cjs.
*/
'use strict';
SW.pilotPose = (() => {
  const { lerp, smooth, clamp } = SW.util,
    DEG = Math.PI / 180,
    LYING = Math.PI / 2;

  /* A person of 1.80 m, in metres. The detailed pilot of Max has the same lengths (craft-pilot.js BODY). */
  const BODY = {
    torso: 0.5, // shoulders to hips
    thigh: 0.43,
    shin: 0.43,
    ankle: 0.085, // ankle to sole
    head: 0.27, // shoulders to the middle of the head
    shoulder: 0.185, // the middle of the body to a shoulder joint
    upper: 0.3, // shoulder to elbow
    fore: 0.27, // elbow to wrist
    palm: 0.08, // wrist to the middle of the closed hand
    boot: 1.0 // hips to the end of the harness
  };
  const LEG = BODY.thigh + BODY.shin; // m: hip to ankle, straight

  /* The hang strap: from the keel, just behind the top of the control frame, to the pilot's back. */
  const STRAP = {
    y: -0.05, // m: the hang point, under the keel...
    behind: 0.1, // ...and this far behind the top of the control frame
    long: 1.28, // m, upright, to the back of the harness. Longer: the pilot hangs lower in the control frame
    down: 0.33, // m: where it holds the harness, below the shoulders, just above the hips...
    back: 0.15, // ...and behind them
    prone: 1.465, // m: how long it is lying down, when the harness' own lines run on from it to the shoulders and the hips
    lifts: [5, 9.5] // m/s: with this much wind over it the wing begins to lift off the shoulders, and has pulled the strap taut
  };

  const STAND = {
    lean: 7 * DEG, // the torso while waiting
    /* m: the glider rests on the shoulders, the uprights against them, and is drawn this much lower than it is (the flying has the hang point 2.7 m over the
       ground, on the ramp and after a landing). More: the pilot stands higher in the control frame, and the bar comes nearer to the ground (0.9 m less this). */
    rest: 0.45,
    gap: 0.17, // m: the middle of the shoulders behind the uprights
    feet: -0.05 // m: the feet ahead of the hips
  };
  const RUN = {
    lean: 46 * DEG, // how far the torso leans into the run...
    first: 0.7, // ...and how much of that with the very first step
    from: 2.2, // m/s over the ground: slower than this is a walk...
    full: 6, // ...and from here on it is a full run
    hip: 0.86, // m: the hips over the ground on the run (standing: 0.945)
    bob: 0.025, // m: up and down in every stride
    gap: -0.02, // m: the shoulders behind the uprights (less than 0: ahead of them, the chest pushed through the control frame)
    hands: 0.24, // m: the hands under the shoulders, low on the uprights, so that the elbows go straight back
    ahead: 0.3, // m: where a foot comes down, ahead of the hips
    contact: 1.05, // m: how far the ground passes under a foot before it lifts
    lift: 0.33 // m: how high the foot comes up as it swings forward (much more, and it kicks through the harness that drags behind)
  };
  const HANG = {
    lean: 21 * DEG, // the torso, hanging after take-off
    arms: 0.18, // m: the arms on the uprights hold the body this far behind where it would hang on its own, also on final
    legs: [
      [8 * DEG, 16 * DEG], // [phi, kap] of one leg...
      [1 * DEG, 24 * DEG] // ...and of the other
    ],
    /* Just off the ramp: the wing has gone ahead, the strap pulls at a slant, and the body and the legs trail behind it. Then they swing down under it. */
    trail: {
      for: [0.4, 1.4], // s after the feet leave the ground: until the first all of it, after the second none
      lean: 45 * DEG,
      back: 0.5, // m: how far behind its place under the hang point the body swings; the arms reach ahead to the uprights
      legs: [
        [-43 * DEG, 22 * DEG], // the leg that pushed off last, stretched out behind...
        [2 * DEG, 95 * DEG] // ...and the other, its knee bent
      ]
    },
    drop: [-1.1, -0.7, -0.3], // the jerk as the strap goes taut: m/s back, m/s down, rad/s upright
    swing: { w: 5, z: 0.25 }, // how fast the pilot swings then (rad/s), and how soon it dies down (0 never .. 1 at once)
    turn: { w: 6, z: 0.42 } // the same for the torso coming up out of the lean
  };
  /* Upright in the air with nothing to do, a pilot crosses the ankles. */
  const CROSS = {
    after: 2, // s upright before they cross
    over: 3.05, // m (10 ft): the soles over the ground; below it they come apart
    takes: 0.6, // s, to cross or to come apart
    legs: [
      [6 * DEG, 20 * DEG], // the right leg, in front
      [-4 * DEG, 16 * DEG] // the left leg, behind it
    ],
    side: 0.055 // m: how far over the middle each ankle goes
  };
  /* Close over the ground and still too fast to run, the knees come up, so that the feet stay clear. */
  // Pushed flat by the ground: the torso's lean, how high the shoulders are over the ground and how far ahead of the glider's middle (m), and a leg that
  // trails on the grass (the thigh's swing, the knee's bend)
  const DRAG = { lean: 80 * DEG, high: 0.44, ahead: 0.72, legs: [-62 * DEG, 4 * DEG] };
  /* A launch that goes wrong (render/launch-fall.js). */
  const TROUBLE = {
    lean: 30 * DEG, // a stumble: how much farther the torso pitches forward...
    drop: 0.3, // ...and m that the shoulders come down, over a knee that nearly touches
    pedal: { hz: 2.4, thigh: [10 * DEG, 32 * DEG], knee: [50 * DEG, 30 * DEG] } // legs that run on in the air: strides a second, [middle, swing]
  };
  const CALM = { stumble: 0, pedal: 0, knees: 0, aside: 0, roll: 0 };
  const TUCK = {
    height: [1.6, 0.5], // m, the soles over the ground: from here on, and from here on all of it
    speed: [5, 7.5], // m/s over the ground: slower than the first the feet are left to run
    thigh: 20 * DEG, // how much farther the thighs come up...
    knee: 36 * DEG // ...and the knees bend
  };
  const FINAL = {
    lean: 27 * DEG, // the torso on final: upright, but the head and shoulders ahead of the hips
    legs: [
      [-4 * DEG, 14 * DEG], // the feet trail a little behind the hips
      [-10 * DEG, 20 * DEG]
    ],
    reach: [24 * DEG, 26 * DEG], // the leading leg as the ground comes up
    low: 0.9, // m: from this height of the feet on
    hip: 0.78, // m: the hips over the ground at touchdown, at least: the legs fold no deeper
    // The flare, with the nose high: the pilot stretches up to push, and the wing comes back over the head.
    flare: {
      hip: 0.9, // m: the hips over the ground, at least
      lean: 10 * DEG, // the torso
      push: 0.22, // m: the hands ahead of the shoulders, the arms nearly straight...
      straight: 0.96, // ...this much of their whole length
      lower: 0.35 // m: in the air the glider is drawn no more than this lower: the arms pull the pilot up instead
    },
    // Skimming, before the flare has slowed the glider:
    skim: {
      from: [6.2, 8], // m/s over the ground: slower than this a pilot runs, faster the feet stay up...
      flare: [15 * DEG, 42 * DEG], // ...until the flare has the nose this high: then they come down and ahead
      hip: 0.62, // m: the hips over the ground then, at least
      clear: 0.09, // m: the ankles that much higher than when standing, so that the toes brush the grass...
      back: 0.18, // m: ...and the feet that much further behind than when hanging free
      toe: 28 * DEG // the toes down
    }
  };
  /* After a landing: a foot stays where it came down until the body has gone on from it, then it steps ahead of the hips, one foot at a time. So the
     pilot runs out what speed is left and then stands. Each pair: standing still .. at a run (`run` m/s over the ground). */
  const STEPS = {
    run: 4.5,
    feet: [0.05, -0.07], // m: each foot's place when standing, ahead of the hips
    ahead: 0.1, // s: a foot comes down this much of the way ahead that the body covers per second
    far: [0.07, 0.4], // m: farther behind its place than this, it steps
    reach: 0.62, // m behind the hips: no leg is left there longer
    takes: [0.38, 0.22], // s
    lift: [0.09, 0.12], // m
    heel: [0.2, 0.7] // m behind the hips: the heel begins to come up .. is all the way up
  };
  /* Prone: the pilot hangs from the strap like a pendulum, and the hands on the bar say where. Pull the bar in and you swing forward, until it is under
     your chest; push it out and you swing back, until your arms are straight. Shift your weight and you swing sideways, the hips ahead of the shoulders.
     With these numbers the eyes are 0.18 m behind the bar at trim and 0.35 m past it pulled in, close to what the owner asked for (docs/DESIGN-NOTES.md),
     and pulled right in the chest just clears the bar (npm run own-body -- -v prints all of it). */
  const PRONE = {
    ahead: 0.48, // m: the hands ahead of the shoulders at trim, the arms a little bent...
    out: 0.12, // ...this much farther pushed right out, which comes to a soft stop...
    soft: 2.5, // (how soft: 1 not at all)
    in: 0.64, // ...and this much less pulled right in: past the bar
    turn: [7 * DEG, 7 * DEG], // the body's nose up from the line of the wing: at trim, and how much more pulled in (the wing dives, you stay more level)
    side: 0.2, // m: the shoulders to the side at a full weight shift...
    hips: 0.1, // ...and the hips farther still
    reach: [0.93, 0.985] // of the arms' whole length: from the first on the bar pulls the body along, and beyond the second they never go
  };
  /* The monkey bar (src/sim/monkey-bar.js): the hands on the uprights, the feet on the base tube where the hands were. The weight leads: the body goes where
     the bar and the turn want it, on soft springs, and the arms and legs, which hold on, bend and stretch to fit. Pull in and the chest goes ahead between
     the uprights, the elbows and knees folded; push out and the body hangs back on straight arms. In a turn the hips go out first, the knees over them: the
     arm and leg on that side fold, the others stretch. Hold a turn, and the foot that carries nothing comes off the bar and swings out against it.
     All of it is in the glider's own frame, against its middle: m ahead, up and to the right. */
  const MONKEY = {
    f: 0.32, // the shoulders at trim...
    y: -0.9,
    lean: -14 * DEG, // ...and the torso, leaning back
    pull: { f: 0.32, y: -0.04, lean: 26 * DEG }, // added to that, pulled right in...
    push: { f: -0.3, y: -0.12, lean: 6 * DEG }, // ...and pushed right out
    turn: { x: 0.14, y: -0.05, roll: 19 * DEG, yaw: -10 * DEG }, // a full weight shift to the right: the shoulders, the hips farther out, the chest turned into it
    lag: { f: 0.9, lean: 0.8, x: 1, roll: 1.6 }, // a wing that jumps leaves the body behind: m and rad for each rad of it
    load: 1.3, // m lower for each m that the g-force pulls a prone pilot down
    idle: { f: 0.012, x: 0.016, roll: 1.6 * DEG }, // never quite still
    move: { w: 7, z: 0.5 }, // how quickly the shoulders get there (rad/s), and how soon they are still...
    swing: { w: 9, z: 0.42 }, // ...and the hips, which lead
    climb: { f: -0.12, y: -0.14 }, // m: getting up on it, the body comes from here
    reach: 0.985, // of an arm's or a leg's length: no farther from what it holds
    neck: -0.35, // rad: the chin down at the most, to look ahead
    grip: 0.44, // where on the uprights the hands are: 0 the top .. 1 the bar
    foot: [-0.03, 0.1], // m: the ankle from the bar, ahead and up...
    toe: -18 * DEG, // ...and the toes up
    knee: 0.45, // how far out the knees point, for each m ahead
    free: { from: 0.7, after: 0.45, takes: 0.35, x: 0.55, y: -0.58, f: 0.05 } // the free foot: this much of a full shift, held for so long (s); s to swing out; from its hip, m
  };
  /* Coming upright and going prone, as key poses: [how far the change has got, 0 its start .. 1 done; the value there]. In between a line without a kink goes
     through them, so nothing stops at a key. Both ways the feet go first, and the hands follow one at a time, the second when the first has hold. The time
     all of it takes: render/glider-model.js UPRIGHT_S and PRONE_S.
       legs, torso, hands   how much of the way that part has done
       dip                  deg: the torso leans this much farther ahead than on the straight way
       rise                 m: the shoulders that much higher than on the straight way: the arms take the weight
       knees                0..1: how far the thighs are drawn up and the knees bent (KICK) */
  const PARTS = {
    upright: {
      legs: [
        // the first leg leaves the harness...
        [
          [0, 0],
          [0.1, 0.05],
          [0.24, 0.42],
          [0.4, 0.8],
          [0.54, 0.97],
          [0.64, 1]
        ],
        // ...the other a moment later
        [
          [0.03, 0],
          [0.15, 0.05],
          [0.3, 0.42],
          [0.47, 0.8],
          [0.61, 0.97],
          [0.72, 1]
        ]
      ],
      knees: [
        [0, 0],
        [0.12, 0.3],
        [0.26, 0.95],
        [0.38, 0.9],
        [0.55, 0.35],
        [0.7, 0.06],
        [0.8, 0]
      ],
      torso: [
        [0.08, 0],
        [0.24, 0.06],
        [0.42, 0.24],
        [0.6, 0.52],
        [0.78, 0.82],
        [0.9, 0.96],
        [1, 1]
      ],
      dip: [
        [0, 0],
        [0.14, 3],
        [0.36, -4],
        [0.56, 2],
        [0.86, -5],
        [1, 0]
      ],
      rise: [
        [0.1, 0],
        [0.34, 0.03],
        [0.58, 0.05],
        [0.8, 0.03],
        [1, 0]
      ],
      hands: [
        [
          [0.42, 0],
          [0.66, 1]
        ], // the first hand goes from the base tube to the upright...
        [
          [0.7, 0],
          [0.94, 1]
        ] // ...then the other
      ]
    },
    prone: {
      legs: [
        [
          [0, 0],
          [0.09, 0.06],
          [0.22, 0.42],
          [0.35, 0.86],
          [0.44, 1]
        ], // the feet go into the harness
        [
          [0.02, 0],
          [0.12, 0.06],
          [0.25, 0.42],
          [0.37, 0.86],
          [0.45, 1]
        ]
      ],
      knees: [
        [0, 0],
        [0.1, 0.45],
        [0.2, 1],
        [0.32, 0.55],
        [0.45, 0]
      ],
      torso: [
        [0.05, 0],
        [0.2, 0.06],
        [0.38, 0.24],
        [0.56, 0.52],
        [0.74, 0.8],
        [0.9, 0.97],
        [1, 1]
      ],
      dip: [
        [0, 0],
        [0.16, -5],
        [0.4, 3],
        [0.7, -2],
        [0.88, 2],
        [1, 0]
      ],
      rise: [
        [0.1, 0],
        [0.35, 0.03],
        [0.6, 0.05],
        [0.8, 0.03],
        [1, 0]
      ],
      hands: [
        [
          [0.73, 0],
          [0.97, 1]
        ], // (the hand that came up last goes down first)
        [
          [0.46, 0],
          [0.7, 1]
        ]
      ]
    },
    turn: 0.35 // s: changing your mind half way, how long the pilot takes to go over from the one to the other
  };
  /* The hands on the uprights: `below` m under the shoulders, at the chest (on the run lower, RUN.hands; just off the ramp level with the shoulders), so
     that the elbows have room to go down and back. As the shoulders go down
     into the run, or up again, the hands slide along the uprights with them, between `highest` and `lowest` of the way down (0 the top .. 1 the bar).
     In a flare they go up to `flare` of the way, a hand's breadth or so, and hold on there while the nose goes up and comes down again: the body comes along
     under them, and the glider is drawn as much lower as the arms are too short (`lower` m at most in the air, `down` m on the ground). Then they go to `rest`.
     The arms are as long as they are; the shoulder joints come along by `give` m. */
  const HANDS = { below: 0.08, lowest: 0.88, flare: 0.55, rest: 0.68, highest: 0.25, give: 0.05, lower: 0.85, down: 1.25 },
    ARM = BODY.upper + BODY.fore + BODY.palm; // m: shoulder to hand, straight
  const SAG = 24 * DEG; // how far the empty harness bends down from the line of the torso, at most, while the pilot still lies
  const KICK = [38 * DEG, 78 * DEG]; // how far the thighs swing ahead, and the knees bend, half way out of the harness

  /* The value at k of a row of keys: level before the first and after the last, and never past a key's own value. */
  const slope = (K, i) => (K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0]);
  function keyed(K, k) {
    const n = K.length - 1;
    if (k <= K[0][0]) return K[0][1];
    if (k >= K[n][0]) return K[n][1];
    let i = 0;
    while (k > K[i + 1][0]) i++;
    // how steep the line is at key j: between the slopes on its two sides (their harmonic mean), level at a turn and at both ends
    const steep = j => {
        if (j === 0 || j === n) return 0;
        const a = slope(K, j - 1),
          b = slope(K, j);
        return a * b > 0 ? (2 * a * b) / (a + b) : 0;
      },
      long = K[i + 1][0] - K[i][0],
      t = (k - K[i][0]) / long,
      e = t * t * (3 - 2 * t);
    return lerp(K[i][1], K[i + 1][1], e) + long * t * (1 - t) * ((1 - t) * steep(i) - t * steep(i + 1));
  }
  /* How far out (legs) or up (torso, a hand) one thing is, 0 prone .. 1 upright. of: picks it from PARTS.upright or PARTS.prone; up: how far coming
     upright has got; rising: 1 on the way up .. 0 on the way down. */
  const part = (of, up, rising) => lerp(1 - keyed(of(PARTS.prone), 1 - up), keyed(of(PARTS.upright), up), rising);
  // The same for what is 0 at both ends (dip, rise, knees).
  const onTheWay = (of, up, rising) => lerp(keyed(of(PARTS.prone), 1 - up), keyed(of(PARTS.upright), up), rising);

  /* How a prone pilot hangs, in the glider's own frame. I: {
       pull, shift   the bar: -1 pushed out .. 1 pulled in, and the weight: -1 left .. 1 right
       swing, sway   rad: how far the body lags behind the wing, nose up and to the right (a wing that turns quickly under a heavy pilot)
       bar           { f, y, x }: the right hand on the base tube, m ahead, up and to the side
       sz            how much the control frame is stretched front to back
       sink          m: how much lower the body hangs (g-force)
     } Returns { f, y, x: the middle of the shoulders; turn: the body's nose up from the line of the wing; roll, yaw: rad, to the right } */
  const hung = { f: 0, y: 0, x: 0, turn: 0, roll: 0, yaw: 0 };
  function hang({ pull, shift, swing = 0, sway = 0, bar, sz, sink = 0 }) {
    const T = PRONE,
      top = { f: 0.55 * sz - STRAP.behind, y: STRAP.y },
      { down, back, prone: strapLong } = STRAP,
      whole = ARM + HANDS.give,
      gentle = T.out * T.soft; // (how fast the pilot moves with the bar at trim, the same both ways)
    let ahead = T.ahead + (pull < 0 ? T.out * (1 - (1 + pull) ** T.soft) : -gentle * pull - (T.in - gentle) * pull * pull);
    ahead += strapLong * Math.sin(swing);
    let side = T.side * shift + strapLong * Math.sin(sway);
    const place = () => {
      const turn = T.turn[0] + (T.turn[1] * (T.ahead - ahead)) / T.in - 0.5 * swing,
        c = Math.cos(turn),
        s = Math.sin(turn),
        long = Math.sqrt(strapLong ** 2 - side * side) + sink;
      hung.turn = turn;
      hung.roll = Math.asin(clamp(side / strapLong, -0.6, 0.6));
      hung.x = side;
      hung.f = bar.f - ahead;
      // where the strap holds the harness, and from there back to the shoulders
      const hold = hung.f - down * c - back * s;
      hung.y = top.y - Math.sqrt(long ** 2 - (hold - top.f) ** 2) + down * s - back * c;
    };
    hung.yaw = Math.atan(T.hips / BODY.torso) * shift;
    /* The arms: the bar pulls the body along when a hand gets out of reach, more and more. (Twice: the other hand may be out of reach then.) */
    for (let i = 0; i < 3; i++) {
      place();
      for (const sd of [-1, 1]) {
        // from the shoulder to the hand (the body's roll and yaw carry the shoulder a little up or down, ahead or back)
        const dx = sd * (bar.x - BODY.shoulder) - side,
          dy = bar.y - hung.y - sd * BODY.shoulder * Math.sin(hung.roll),
          df = ahead - sd * BODY.shoulder * Math.sin(hung.yaw),
          far = Math.hypot(df, dx, dy),
          [easy, most] = T.reach.map(k => k * whole);
        if (far <= easy) continue;
        const held = i ? Math.min(far, most) : easy + (most - easy) * (1 - Math.exp(-(far - easy) / (most - easy))),
          k = 1 - held / far;
        ahead -= df * k;
        side += dx * k;
      }
    }
    place();
    return hung;
  }

  // A new pilot, prone. The first lines are the pose; the rest is how it moves.
  const fresh = () => ({
    up: 0, // 0 prone .. 1 upright, of the torso
    got: 0, // how far coming upright had got a step ago (I.up)...
    way: 1, // ...which way it goes: 1 upright, 0 prone...
    rising: 1, // ...and the same, going over softly when it turns round half way (PARTS.turn)
    lean: LYING,
    neck: LYING, // how far the neck is bent back to look ahead: 0 straight .. PI / 2 as far as lying flat takes
    f: 0.975, // the middle between the shoulders
    y: -1.505,
    legsOut: 0, // 0 in the harness .. 1 out
    // toe: the foot, toes down from level; at, from, t, up: where it stands on the ground, and its step (STEPS)
    legs: [0, 1].map(() => ({ phi: -LYING, kap: 0, toe: 0, vPhi: 0, vKap: 0, at: 0, from: 0, t: 1, up: 0, falls: false })),
    landed: false, // on the ground after a flight...
    under: 0, // ...and how high that was a step ago
    hands: [0, 0], // 0 on the base tube .. 1 on the upright
    grip: 0.8, // where on the upright: 0 its top .. 1 the bar
    lower: 0, // m: how much lower than it is the glider is to be drawn (render/glider-model.js): the most of...
    rest: 0, // ...how far it comes down onto the shoulders of a pilot on the ground (STAND.rest)...
    reach: 0, // ...and what the arms are too short by, with the nose high
    boot: 0, // how far the harness hangs back from the line of the torso
    slack: 0, // m: how much longer the strap is than it needs to be
    // upright: where the pilot is by the springs below (the pose above blends from prone to this), and how fast it moves
    at: { f: 0.6, y: -1.2, lean: STAND.lean, vf: 0, vy: 0, vLean: 0 },
    footing: 1, // 0 hanging .. 1 the feet carry
    off: 9, // s since the feet left the ramp (HANG.trail)
    last: 0, // the leg that pushed off
    skim: 0, // 0 .. 1: over the ground too fast to run (FINAL.skim)...
    trails: 0, // ...and how far the feet trail on the grass for it
    upFor: 0, // s: upright in the air so far
    cross: 0, // 0 .. 1: the ankles crossed (CROSS)
    tuck: 0, // 0 .. 1: the knees up over close ground (TUCK)
    gait: 0, // strides so far, both feet
    monkey: 0, // 0 .. 1: up on the bar (MONKEY)...
    aside: 0, // m: ...the body to the right...
    roll: 0, // rad: ...the hips swung out to the right, the chest turned to the left...
    yaw: 0,
    feet: [0, 1].map(() => ({ k: 0, f: 0, y: 0, x: 0 })), // ...and each foot, m in the glider's frame: k 0 not there .. 1 there (the right one first)
    // up there: where the body is by its springs, how long a turn has been held (s), and how far the left (-1) or the right (1) foot has swung free
    ride: { f: 0, y: 0, x: 0, lean: 0, roll: 0, yaw: 0, vf: 0, vy: 0, vx: 0, vLean: 0, vRoll: 0, vYaw: 0, t: 0, held: 0, free: 0 },
    set: false // (the first step puts everything where it belongs, with no swing)
  });

  /* ---------- The glider's parts, seen from the side ---------- */
  const spin = { f: 0, y: 0 };
  // A place on the glider (f ahead, y up, its own frame) with the nose up by pitch.
  function onGlider(f, y, pitch) {
    const c = Math.cos(pitch),
      s = Math.sin(pitch);
    spin.f = f * c - y * s;
    spin.y = y * c + f * s;
    return spin;
  }
  const hangPoint = (pitch, sz) => onGlider(0.55 * sz - STRAP.behind, STRAP.y, pitch);
  // The uprights run from (0.55 ahead, 0.02 down) to (1.05 ahead, 1.8 down), scaled front to back by sz. along: 0 their top .. 1 the bar.
  const onUpright = (along, pitch, sz) => onGlider((0.55 + 0.5 * along) * sz, -0.02 - 1.78 * along, pitch);
  // How far along them height y is, and how far ahead they are there.
  function alongUpright(y, pitch, sz) {
    const c = Math.cos(pitch),
      s = Math.sin(pitch);
    return clamp((y + 0.02 * c - 0.55 * sz * s) / (-1.78 * c + 0.5 * sz * s), 0.2, 1);
  }
  const uprightAt = (y, pitch, sz) => onUpright(alongUpright(y, pitch, sz), pitch, sz).f;

  // One step of a spring that pulls x toward to (its speed v): w its quickness (rad/s), z how much it is damped (1: no overshoot).
  function spring(o, x, v, to, w, z, dt) {
    o[v] += (w * w * (to - o[x]) - 2 * z * w * o[v]) * dt;
    o[x] += o[v] * dt;
  }

  /* ---------- Legs ---------- */
  const foot = { x: 0, y: 0, toe: 0 };
  /* Where the ankle is in a stride, from the hip (x ahead, y up), and the foot's angle. phase: 0..1, the foot is down for the first part of
     it and swings forward in the rest. r: 0 walking .. 1 running. hip: m over the ground under it; slopeAt(x): the ground's height at x ahead of
     the hips against that under them. */
  function stride(phase, r, step, moving, hip, slopeAt) {
    const contact = Math.min(RUN.contact, step * 1.15),
      down = contact / (2 * step), // the share of the stride the foot is on the ground
      front = lerp(contact / 2, RUN.ahead, r),
      back = front - contact;
    let x,
      up = 0,
      toe = 0;
    if (phase < down) {
      const k = phase / down;
      x = lerp(front, back, k);
      toe = smooth(0.55, 1, k) * lerp(25, 55, r) * DEG; // the heel comes up, the foot rolls onto the toes and pushes
      up = 0.13 * Math.sin(toe);
    } else {
      const k = (phase - down) / (1 - down),
        ease = k * k * (3 - 2 * k);
      x = lerp(back, front, ease) + r * 0.2 * Math.sin(Math.PI * k) * k; // (on the run the knee drives past where the foot will land)
      up = lerp(0.1, RUN.lift, r) * Math.sin(Math.PI * k) + 0.13 * Math.sin(lerp(25, 55, r) * DEG) * (1 - k) ** 3;
      toe = lerp(25, 55, r) * DEG * (1 - smooth(0.2, 0.85, k));
    }
    foot.x = lerp(STAND.feet, x, moving);
    foot.y = -hip + BODY.ankle + slopeAt(foot.x) + up * moving;
    foot.toe = toe * moving;
  }
  // A foot that stands behind the hips by x m: how far it has rolled onto its toes (rad), and how high (m) that lifts its ankle.
  const rolled = x => smooth(...STEPS.heel, x) * 50 * DEG,
    heelUp = x => 0.19 * Math.sin(rolled(x));
  /* Where the foot of leg i is after a landing (STEPS). hF, hY: the hips; moved: m that the glider went ahead since the last step. */
  function stepOn(P, i, hF, hY, { moved, ground, speed }, dt) {
    const l = P.legs[i],
      other = P.legs[1 - i],
      run = smooth(0.3, STEPS.run, speed),
      of = pair => lerp(pair[0], pair[1], run),
      goal = hF + STEPS.feet[i] * (1 - run) + STEPS.ahead * speed;
    const behind = rolled(hF - l.at);
    if (!P.landed) {
      // out of the air, or out of the run before it: from where the foot is just now
      l.at = l.from = hF + ankleX(l);
      l.up = Math.max(0, hY + ankleY(l) - BODY.ankle - ground(l.at));
      l.t = 0;
      l.falls = i === 1; // the one foot goes straight down, the other steps
    } else {
      l.at -= moved;
      l.from -= moved;
      const far = goal - l.at;
      if (
        l.t >= 1 &&
        (hF - l.at > STEPS.reach ||
          (other.t >= lerp(1, 0.9, run) && Math.abs(far) > of(STEPS.far) && (l.at <= other.at || far < 0 || other.t < 1)))
      )
        Object.assign(l, { from: l.at, t: 0, up: heelUp(hF - l.at), falls: false });
    }
    let up = heelUp(hF - l.at);
    foot.toe = behind;
    if (l.t < 1) {
      const hurry = 1 + 2 * smooth(0.3, STEPS.reach, hF - other.at); // (the other foot is about to have to leave the ground)
      l.t = Math.min(1, l.t + (dt * hurry) / (l.falls ? 0.12 : of(STEPS.takes)));
      const e = smooth(0, 1, l.t);
      l.at = l.falls ? l.from : lerp(l.from, goal, e);
      up = l.up * (1 - e) + (l.falls ? 0 : of(STEPS.lift) * Math.sin(Math.PI * l.t) * Math.min(1, Math.abs(goal - l.from) / 0.3));
      foot.toe = Math.max(Math.min(0.9, 2 * up) * (1 - e), l.falls ? behind : 0);
    }
    foot.x = l.at - hF;
    foot.y = ground(l.at) - hY + BODY.ankle + up;
  }
  const bend = { phi: 0, kap: 0 };
  // The thigh's swing and the knee's bend that put the ankle at (x, y) from the hip. Out of reach: a straight leg toward it.
  function reachFor(x, y) {
    const d = clamp(Math.hypot(x, y), 0.25, LEG * 0.9995),
      { thigh: a, shin: b } = BODY;
    bend.kap = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    bend.phi = Math.atan2(x, -y) + Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    return bend;
  }
  const ankleX = l => BODY.thigh * Math.sin(l.phi) + BODY.shin * Math.sin(l.phi - l.kap),
    ankleY = l => -BODY.thigh * Math.cos(l.phi) - BODY.shin * Math.cos(l.phi - l.kap);

  /* ---------- Up on the monkey bar ---------- */
  const joint = { f: 0, y: 0, x: 0 };
  // A place on the body (z m down from the shoulders toward the hips, x to the right), in the glider's frame. M: the shoulders and how the torso lies
  function onRider(M, x, z) {
    const back = z * Math.sin(M.lean),
      down = z * Math.cos(M.lean),
      side = x * Math.cos(M.yaw) + back * Math.sin(M.yaw),
      c = Math.cos(M.roll),
      s = Math.sin(M.roll);
    joint.f = M.f + x * Math.sin(M.yaw) - back * Math.cos(M.yaw);
    joint.x = M.x + side * c + down * s;
    joint.y = M.y + side * s - down * c;
    return joint;
  }
  const HOLDS = [-1, 1].flatMap(sd => [
    { sd, arm: true, x: sd * BODY.shoulder, z: 0, long: (ARM + HANDS.give) * MONKEY.reach },
    { sd, arm: false, x: sd * 0.085, z: BODY.torso, long: LEG * MONKEY.reach }
  ]);
  /* Moves the body by dt s to where the weight goes (MONKEY), and puts the feet. I: as in step(). */
  function rideBar(P, I, dt) {
    const T = MONKEY,
      M = P.ride,
      { pull, shift, swing, sway, sink, bar, k } = I.monkey,
      into = Math.max(pull, 0),
      out = Math.max(-pull, 0),
      hard = Math.abs(shift);
    M.t += dt;
    const idle = Math.sin(M.t * 1.1),
      to = {
        f: T.f + T.pull.f * into + T.push.f * out - T.lag.f * swing + T.idle.f * Math.sin(M.t * 1.7),
        y: T.y + T.pull.y * into + T.push.y * out + T.turn.y * hard - T.load * sink,
        x: T.turn.x * shift + T.lag.x * sway + T.idle.x * idle,
        lean: T.lean + T.pull.lean * into + T.push.lean * out + T.lag.lean * swing,
        roll: T.turn.roll * shift + T.lag.roll * sway + T.idle.roll * Math.sin(M.t * 1.1 + 0.8),
        yaw: T.turn.yaw * shift
      };
    if (!P.monkey || !dt)
      Object.assign(M, to, {
        f: to.f + T.climb.f,
        y: to.y + T.climb.y,
        vf: 0,
        vy: 0,
        vx: 0,
        vLean: 0,
        vRoll: 0,
        vYaw: 0,
        held: 0,
        free: 0
      });
    // the free foot, on the side away from the weight
    M.held = hard > T.free.from && k === 1 ? M.held + dt : 0;
    const free = M.held > T.free.after ? -Math.sign(shift) : 0;
    M.free += clamp(free - M.free, -dt / T.free.takes, dt / T.free.takes);
    for (let left = dt; left > 1e-6;) {
      const h = Math.min(1 / 120, left),
        was = [M.f, M.y, M.x];
      left -= h;
      spring(M, 'f', 'vf', to.f, T.move.w, T.move.z, h);
      spring(M, 'y', 'vy', to.y, T.move.w, T.move.z, h);
      spring(M, 'x', 'vx', to.x, T.move.w, T.move.z, h);
      spring(M, 'lean', 'vLean', to.lean, T.swing.w, T.swing.z, h);
      spring(M, 'roll', 'vRoll', to.roll, T.swing.w, T.swing.z, h);
      spring(M, 'yaw', 'vYaw', to.yaw, T.swing.w, T.swing.z, h);
      // The hands and the feet hold on: the body goes no farther than the arms and legs reach.
      let held = false;
      for (let i = 0; i < 4; i++)
        for (const { sd, arm, x, z, long } of HOLDS) {
          const holds = arm ? 1 : 1 - clamp(M.free * sd, 0, 1);
          if (!holds) continue;
          onRider(M, x, z);
          const df = (arm ? (0.55 + 0.5 * T.grip) * I.sz : bar.f + T.foot[0]) - joint.f,
            dy = (arm ? -0.02 - 1.78 * T.grip : bar.y + T.foot[1]) - joint.y,
            dx = sd * (arm ? 0.75 * T.grip * I.sx : bar.x) - joint.x,
            far = Math.hypot(df, dy, dx),
            by = far > long ? (1 - long / far) * holds : 0;
          if (!by) continue;
          M.f += df * by;
          M.y += dy * by;
          M.x += dx * by;
          held = true;
        }
      if (held) [M.vf, M.vy, M.vx] = [M.f, M.y, M.x].map((v, i) => (v - was[i]) / h);
    }
    P.feet.forEach((foot, i) => {
      const sd = i ? -1 : 1,
        off = smooth(0, 1, M.free * sd);
      onRider(M, sd * 0.085, BODY.torso);
      foot.f = lerp(bar.f + T.foot[0], joint.f + T.free.f, off);
      foot.y = lerp(bar.y + T.foot[1], joint.y + T.free.y, off);
      foot.x = lerp(sd * bar.x, joint.x + sd * T.free.x, off);
    });
    return M;
  }

  /* ---------- One step ----------
     P: the pilot (fresh). dt: s. I: {
       up       0 prone .. 1 upright: how far coming upright (or going prone) has got
       pitch    the drawn glider's, rad, nose up > 0
       sx, sz   how much its control frame is stretched sideways and front to back (rig.scale)
       ground   f => the drawn ground's height f metres ahead (m, against the glider's middle)
       speed    m/s over the ground
       moved    m: how far ahead the glider has gone since the last step, if that is not speed * dt
       air      m/s: the wind over the wing, the pilot's own speed and the headwind
       push     0..1: the pilot has started the launch run (leans in before there is any speed)
       final    0 just launched .. 1 on final: which way the pilot hangs
       rests    true on the ramp, just after it and after a landing: while the feet carry, the glider rests on the shoulders
       flying   false: the glider is down
       down     true: it has landed, and the pilot stands or runs it out
       runLean  rad: the lean of a run at this moment (RUN.lean on launch, less when running out a landing)
       thrown   0..1: the nose has hit the ground and the pilot is thrown forward
       dragged  0..1: the glider is on its wheels, or nearly, and the ground pushes the pilot flat behind the bar, the legs trailing (sim/hill-flight.js)
       prone    { f, y, turn }: where the shoulders are when prone, in the glider's own frame, and the body's nose up from its line (hang)
       monkey   { k: 0 .. 1 how far up on the bar, pull, shift, swing, sway, sink, bar: as in hang, shift 1 at the most bank it gives } (yours only)
       at       { f, y, lean } (replays only): where the shoulders are and how the torso leans, instead of working it out
       trouble  a launch that goes wrong (render/launch-fall.js pose), yours only: { stumble 0..1: pitched forward over a knee; pedal 0..1: the legs
                run on in the air; knees 0..1: down behind the bar, as dragged; aside m, roll rad: swung out to one side of the control frame }
     } */
  const G_ = { f: 0, y: 0, lean: 0 };
  function step(P, I, dt) {
    const first = !P.set;
    P.set = true;
    if (first) dt = 0;
    const A = P.at,
      H = hangPoint(I.pitch, I.sz),
      Hf = H.f,
      top = H.y;
    const down = !!I.down,
      steep = smooth(25 * DEG, 50 * DEG, Math.abs(I.pitch)); // (the nose high in a flare: the uprights are no guide then)

    /* The glider on the shoulders. As the wind over the wing builds up on the run it lifts off them, until the strap is taut. */
    const holdF = () => A.f - STRAP.down * Math.sin(A.lean) - STRAP.back * Math.cos(A.lean), // where the strap holds the harness
      holdY = () => A.y - STRAP.down * Math.cos(A.lean) + STRAP.back * Math.sin(A.lean),
      taut = clamp(top - holdY() - Math.sqrt(Math.max(0, STRAP.long ** 2 - (holdF() - Hf) ** 2)), 0, STAND.rest),
      lifted = first ? 0 : smooth(...STRAP.lifts, I.air || 0) * (1 - I.final),
      rest = I.rests ? lerp(STAND.rest, taut, lifted) * (I.flying ? P.footing * (1 - steep) : 1) * (1 - I.thrown) : 0;
    P.rest = first ? rest : lerp(P.rest, rest, Math.min(1, dt * (rest < P.rest ? 4 : 6)));
    if (I.at) P.rest = 0; // (in the highlight reel the glider is where it was drawn)
    const Hy = top - P.rest,
      Sy = top - Math.max(P.rest, down ? P.reach : 0); // where the strap is drawn from: on the ground the glider comes down to the hands

    /* Hanging from the strap: plumb under the hang point, the shoulders a little ahead of where it holds the back. */
    P.off = P.footing > 0.5 && !first ? 0 : P.off + dt;
    const trail = (1 - smooth(...HANG.trail.for, P.off)) * (1 - I.final) * (1 - P.footing);
    const airLean = lerp(lerp(HANG.lean, HANG.trail.lean, trail), FINAL.lean, I.final),
      strapF = STRAP.down * Math.sin(airLean) + STRAP.back * Math.cos(airLean),
      strapY = STRAP.down * Math.cos(airLean) - STRAP.back * Math.sin(airLean),
      hangF = Hf + strapF - lerp(HANG.arms, HANG.trail.back, trail),
      hangY = Hy - STRAP.long + strapY;

    /* Do the feet carry? As soon as a pilot who hangs in the strap would touch the ground. */
    const hipF = () => A.f - BODY.torso * Math.sin(A.lean),
      under = I.ground(first ? hangF : hipF()),
      soles = hangY - BODY.torso * Math.cos(airLean) - LEG - BODY.ankle, // of straight legs, hanging
      footing = down ? 1 : smooth(-0.1, 0.02, under - soles) * smooth(0.6, 1, I.up),
      skim = I.flying ? I.final * smooth(...FINAL.skim.from, I.speed) * (1 - smooth(...FINAL.skim.flare, I.pitch)) : 0;
    P.skim = first ? skim : lerp(P.skim, skim, Math.min(1, dt * 10));

    /* How high the soles are says what the legs do in the air: crossed, or the knees up. (Not in a flare: then the feet reach for the ground.) */
    const clear = soles - under,
      level = 1 - smooth(...FINAL.skim.flare, I.pitch),
      tuck = I.flying
        ? smooth(...TUCK.height, clear) * smooth(...TUCK.speed, I.speed) * level * lerp(smooth(0.8, 1.2, P.off), 1, I.final)
        : 0; // (not while the legs still trail off the ramp)
    P.tuck = first ? tuck : lerp(P.tuck, tuck, Math.min(1, dt * 6));
    P.upFor = !first && I.flying && I.up === 1 && footing < 0.05 ? P.upFor + dt : 0;
    const crossing = P.upFor > CROSS.after && clear > CROSS.over + (P.cross > 0 ? 0 : 0.6); // (a little higher to cross again, so that they don't fidget)
    P.cross = first ? 0 : clamp(P.cross + (crossing ? dt : -dt) / CROSS.takes, 0, 1);

    /* Standing and running: the hips over the ground, the shoulders against the uprights. */
    const running = Math.max(smooth(RUN.from, RUN.full, I.speed), 0.75 * I.push),
      leaning = Math.max(smooth(RUN.from, RUN.full, I.speed), RUN.first * I.push),
      stepLong = clamp(0.5 + 0.17 * I.speed, 0.5, 2.1);
    G_.lean = lerp(STAND.lean, I.runLean, leaning);
    // the hips over the ground on a straight leg whose foot is x ahead of them
    const onLeg = x => I.ground(hipF() + x) - under + Math.sqrt(LEG * LEG - x * x) + BODY.ankle,
      upright = P.landed ? Math.min(...P.legs.map(l => onLeg(clamp(l.at - hipF(), -0.3, 0.3)))) : onLeg(STAND.feet),
      hip = lerp(upright, RUN.hip + (down ? 0 : RUN.bob * Math.cos(P.gait * 4 * Math.PI)), running);
    G_.y = under + hip + BODY.torso * Math.cos(G_.lean);
    G_.f = uprightAt(G_.y + P.rest, I.pitch, I.sz) - lerp(STAND.gap, RUN.gap, running);

    /* From the shoulders (f, y) to the hands on the uprights, `along` of the way down them. */
    const arm = ARM + HANDS.give,
      aside = along => 0.75 * along * I.sx - BODY.shoulder, // m: a hand on the upright, farther out than its shoulder
      away = (along, { f, y }) => {
        const at = onUpright(along, I.pitch, I.sz);
        return Math.hypot(at.f - f, at.y - P.rest - y, aside(along));
      },
      // m: how much lower the glider has to be for the arms to reach that place
      howLow = (along, { f, y }) => {
        const at = onUpright(along, I.pitch, I.sz);
        return at.y - y - Math.sqrt(Math.max(0, arm ** 2 - (at.f - f) ** 2 - aside(along) ** 2));
      };

    /* Where the pilot is drawn to, and how: stiffly on the feet, swinging on the strap. */
    const carried = footing * (1 - steep),
      flaring = I.final * smooth(6 * DEG, 40 * DEG, I.pitch),
      hips = down ? lerp(upright, RUN.hip, running) : lerp(lerp(FINAL.hip, FINAL.skim.hip, P.skim), FINAL.flare.hip, flaring), // over the ground, at least
      ownLean = lerp(lerp(airLean, G_.lean, footing), FINAL.flare.lean, flaring),
      X = I.trouble || CALM,
      drag = Math.max(I.dragged || 0, X.knees),
      toLean = lerp(lerp(ownLean, 62 * DEG, I.thrown), DRAG.lean, drag) + TROUBLE.lean * X.stumble,
      lowest = under + hips + BODY.torso * Math.cos(ownLean),
      standsAt = lerp(Math.max(lerp(hangY, G_.y, carried), footing * lowest + (1 - footing) * -99), under + DRAG.high, drag);
    let toY = standsAt - TROUBLE.drop * X.stumble * footing,
      toF = lerp(lerp(hangF, G_.f, carried), DRAG.ahead, drag);
    if (flaring > 0) {
      // under the hands, which hold on where they are: as low as the arms reach in the air, on straight legs on the ground
      const { push, straight, lower } = FINAL.flare,
        at = onUpright(P.grip, I.pitch, I.sz),
        reach = Math.sqrt(Math.max(0, (straight * arm) ** 2 - push ** 2 - aside(P.grip) ** 2));
      toF = lerp(toF, at.f - push, flaring);
      toY = lerp(toY, down ? lowest : Math.max(toY, at.y - lower - reach), flaring);
    }
    if (P.footing > 0.5 && footing <= 0.5 && I.push + I.speed > 1.5 && I.final < 0.5) {
      P.last = P.legs[0].phi < P.legs[1].phi ? 0 : 1;
      A.vf += HANG.drop[0];
      A.vy += HANG.drop[1];
      A.vLean += HANG.drop[2];
    }
    P.footing = footing;
    // Down, the glider is still drawn rising or turning over the pilot (glider-model.js touchdownEase): the ground, and who stands on it, goes with it
    const stepping = down && I.final > 0.5;
    if (stepping && P.landed) A.y += under - P.under;
    P.under = under;
    if (first) Object.assign(A, { f: toF, y: toY, lean: toLean, vf: 0, vy: 0, vLean: 0 });
    for (let left = dt; left > 1e-6;) {
      const h = Math.min(1 / 120, left);
      left -= h;
      const on = Math.max(footing, flaring, 1 - smooth(0.8, 1, I.up)),
        w = lerp(HANG.swing.w, 17, on),
        z = lerp(HANG.swing.z, 1, on);
      spring(A, 'f', 'vf', toF, w, z, h);
      spring(A, 'lean', 'vLean', toLean, lerp(HANG.turn.w, 18, on), lerp(HANG.turn.z, 1, on), h);
      spring(A, 'y', 'vy', toY, lerp(16, 20, on), lerp(0.45, 1, on), h);
    }
    // The strap is no longer than it is: it holds the pilot up.
    function strapHolds() {
      const tight = Math.hypot(holdF() - Hf, holdY() - Sy),
        most = STRAP.long + 0.05; // (webbing gives a little)
      if (tight <= most) return;
      const k = (tight - most) / tight;
      A.f += (Hf - holdF()) * k;
      A.y += (Sy - holdY()) * k;
      if (A.vy < 0) A.vy *= 0.5;
    }
    strapHolds();
    // Nor are the arms. When the glider can't be drawn low enough for the hands to stay on it (P.lower), they pull the pilot along in the air.
    for (let i = 0; i < 3 && I.up === 1 && footing < 1; i++) {
      const missing = howLow(P.grip, A) - HANDS.lower;
      if (missing <= 0) break;
      A.f += clamp(onUpright(P.grip, I.pitch, I.sz).f - A.f, -missing, missing) * (1 - footing);
      A.y += missing * (1 - footing);
      strapHolds();
    }

    /* From prone to upright, or back. */
    if (!first && I.up !== P.got) {
      P.way = I.up > P.got ? 1 : 0;
      if (P.got === 0 || P.got === 1) P.rising = P.way; // (from the start: both ways are the same there)
    }
    P.got = I.up;
    P.rising += clamp(P.way - P.rising, -dt / PARTS.turn, dt / PARTS.turn);
    const rising = smooth(0, 1, P.rising),
      up = (P.up = part(w => w.torso, I.up, rising)),
      lying = onGlider(I.prone.f, I.prone.y, I.pitch);
    P.f = lerp(lying.f, A.f, up);
    P.y = lerp(lying.y, A.y, up) + onTheWay(w => w.rise, I.up, rising);
    P.lean = lerp(LYING - I.pitch - I.prone.turn, A.lean, up) + onTheWay(w => w.dip, I.up, rising) * DEG;
    const onBar = I.monkey,
      mk = onBar ? smooth(0, 1, onBar.k) : 0,
      M = mk ? rideBar(P, I, dt) : null;
    P.monkey = mk;
    P.aside = P.roll = P.yaw = 0;
    if (M) {
      const sat = onGlider(M.f, M.y, I.pitch);
      P.f = lerp(P.f, sat.f, mk);
      P.y = lerp(P.y, sat.y, mk);
      P.lean = lerp(P.lean, M.lean - I.pitch, mk);
      P.aside = mk * M.x;
      P.roll = mk * M.roll;
      P.yaw = mk * M.yaw;
    }
    P.aside += X.aside * up;
    P.roll += X.roll * up;
    if (I.at) Object.assign(P, I.at);
    else if (stepping && P.landed) {
      // no higher over a foot that stands behind than its leg is long
      const hF = P.f - BODY.torso * Math.sin(P.lean),
        most = P.legs.reduce((high, l) => {
          if (l.t < 1 && !l.falls) return high;
          const at = l.at - (I.moved ?? I.speed * dt),
            x = Math.min(0.5, hF - at); // (farther back than this the foot is about to leave the ground)
          return Math.max(high, I.ground(at) + BODY.ankle + heelUp(hF - at) + Math.sqrt(0.99 * LEG * LEG - x * x));
        }, -99),
        over = P.y - BODY.torso * Math.cos(P.lean) - most;
      if (most > -99 && over > 0) {
        P.y -= over;
        A.y -= over;
        A.vy = Math.min(A.vy, 0);
      }
    }
    P.neck = clamp(P.lean + I.pitch * (1 - up), MONKEY.neck * mk, 1.75); // (upright they look at the horizon, prone along the wing)
    for (const k of [0, 1]) P.hands[k] = part(w => w.hands[k], I.up, rising);
    const outs = [0, 1].map(i => part(w => w.legs[i], I.up, rising)),
      out = Math.max(...outs),
      knees = onTheWay(w => w.knees, I.up, rising);
    P.legsOut = smooth(0, 0.35, out);
    P.slack = Math.max(0, STRAP.long - Math.hypot(holdF() - Hf, holdY() - Sy)) * up;

    /* The legs. */
    P.trails = first ? 0 : lerp(P.trails, P.skim * footing, Math.min(1, dt * 9));
    P.gait += (I.speed * dt) / (2 * stepLong);
    P.pedal = X.pedal ? (P.pedal || 0) + dt * TROUBLE.pedal.hz : 0;
    const hF = P.f - BODY.torso * Math.sin(P.lean),
      hY = P.y - BODY.torso * Math.cos(P.lean),
      gHip = I.ground(hF),
      slopeAt = x => I.ground(hF + x) - gHip,
      moving = Math.max(smooth(0.15, 1.2, I.speed), 0),
      low = I.final * (1 - smooth(FINAL.low * 0.4, FINAL.low, soles - under)); // the ground is coming up
    P.legs.forEach((l, i) => {
      const hang = HANG.legs[i],
        behind = HANG.trail.legs[i === P.last ? 0 : 1],
        final = FINAL.legs[i],
        out = outs[i],
        lead = i === 0 ? low * (1 - P.skim) * (1 - P.tuck) : 0,
        over = smooth(0, 0.6, P.cross); // (one foot goes ahead of the other first, then they pass: legJoints in glider-model.js)
      let phi = lerp(lerp(lerp(hang[0], behind[0], trail), final[0], I.final), FINAL.reach[0], lead),
        kap = lerp(lerp(lerp(hang[1], behind[1], trail), final[1], I.final), FINAL.reach[1], lead);
      phi = lerp(phi, CROSS.legs[i][0], over) + TUCK.thigh * P.tuck;
      kap = lerp(kap, CROSS.legs[i][1], over) + TUCK.knee * P.tuck;
      phi = lerp(-P.lean, phi, out) + KICK[0] * knees * (i ? 0.8 : 1);
      kap = kap * out + KICK[1] * knees * (i ? 0.85 : 1);
      const before = [l.phi, l.kap];
      phi = lerp(phi, DRAG.legs[0] - (i ? 0.06 : 0), drag);
      kap = lerp(kap, DRAG.legs[1] + (i ? 0.12 : 0), drag);
      if (X.pedal) {
        // still running, with nothing under the feet
        const at = (P.pedal + i / 2) * 2 * Math.PI;
        phi = lerp(phi, TROUBLE.pedal.thigh[0] + TROUBLE.pedal.thigh[1] * Math.sin(at), X.pedal);
        kap = lerp(kap, TROUBLE.pedal.knee[0] + TROUBLE.pedal.knee[1] * Math.cos(at), X.pedal);
      }
      if (first) Object.assign(l, { phi, kap });
      for (let left = dt; left > 1e-6;) {
        const h = Math.min(1 / 120, left),
          loose = smooth(0.98, 1, out) * (1 - low) * (1 - trail) * (1 - over);
        left -= h;
        spring(l, 'phi', 'vPhi', phi, lerp(16, 6, loose), lerp(1, 0.32, loose), h);
        spring(l, 'kap', 'vKap', kap, lerp(16, 7, loose), lerp(1, 0.4, loose), h);
      }
      l.kap = clamp(l.kap, 0, 2.4);
      let toe = 20 * DEG + l.kap - l.phi; // (a hanging foot: toes a little down from square to the shin)
      const steps = footing * (1 - P.skim) * (1 - drag); // how far the feet run on the ground
      if (steps > 0.01) {
        if (stepping) stepOn(P, i, hF, hY, { moved: I.moved ?? I.speed * dt, ground: I.ground, speed: I.speed }, dt);
        else stride((P.gait + i / 2) % 1, running, stepLong, moving, hY - gHip, slopeAt);
        reachFor(foot.x, foot.y);
        const k = first ? 1 : steps;
        l.phi = lerp(l.phi, bend.phi, k);
        l.kap = lerp(l.kap, bend.kap, k);
        toe = lerp(toe, foot.toe, k);
        if (dt > 0 && k > 0.5) {
          // what the leg takes along when it leaves the ground
          l.vPhi = clamp((l.phi - before[0]) / dt, -7, 7);
          l.vKap = clamp((l.kap - before[1]) / dt, -7, 7);
        }
      }
      // Never through the ground: the foot stays where it is, seen from above, and the knee bends. Skimming, it trails, clear of the grass.
      if (P.legsOut > 0) {
        const trails = P.trails,
          x = lerp(ankleX(l), ankleX({ phi, kap }) - FINAL.skim.back * (i ? 1 : 0.7), trails),
          floor = I.ground(hF + x) - hY + BODY.ankle + FINAL.skim.clear * trails;
        if (ankleY(l) < floor) {
          reachFor(x, floor);
          l.phi = bend.phi;
          l.kap = bend.kap;
          toe = lerp(Math.min(toe, 0.1), FINAL.skim.toe, trails);
        }
      }
      const { feet } = P;
      feet[i].k = smooth(i * 0.3, 0.7 + i * 0.3, mk); // the feet on the base tube, one after the other
      if (mk) {
        // (from the side; render/glider-model.js legsOnBar puts them there exactly)
        const { k, f, y } = feet[i],
          foot = onGlider(f, y, I.pitch);
        reachFor(foot.f - hF, foot.y - hY);
        l.phi = lerp(l.phi, bend.phi, k);
        l.kap = lerp(l.kap, bend.kap, k);
        toe = lerp(toe, MONKEY.toe - I.pitch + 50 * DEG * Math.max(0, i ? -M.free : M.free), k); // (a free foot points its toes)
      }
      l.toe = dt > 0 ? lerp(l.toe, toe, Math.min(1, dt * 25)) : toe;
    });
    P.landed = stepping;

    /* The hands: on the uprights at the chest, or as near to that as the arms reach. */
    const flare = Math.max(steep, (I.flying ? I.final : 0) * smooth(2 * DEG, 14 * DEG, I.pitch)),
      below = lerp(HANDS.below, RUN.hands, leaning * footing) * (1 - trail);
    const chest = clamp(alongUpright(P.y + P.lower - below, I.pitch, I.sz), HANDS.highest, HANDS.lowest),
      holds = I.final > 0.5 && I.pitch > 0 && I.up === 1; // (the hands stay, and the body goes where the arms reach)
    const own = I.final > 0.5 && I.up === 1 ? Math.max(chest, HANDS.flare - 0.03) : chest;
    let grip = lerp(down && I.final > 0.5 ? Math.min(own, HANDS.rest) : own, HANDS.flare, flare);
    grip = lerp(grip, MONKEY.grip, mk);
    while (mk < 1 && !holds && grip > HANDS.highest && away(grip, P) > arm && away(grip - 0.02, P) < away(grip, P)) grip -= 0.02;
    P.grip = dt > 0 ? lerp(P.grip, grip, Math.min(1, dt * (holds ? 4 : away(P.grip, P) > arm ? 30 : 12))) : grip; // (at once where the arms don't reach)
    const reach = up * (1 - mk) * clamp(howLow(P.grip, P), 0, down ? HANDS.down : HANDS.lower);
    P.reach = dt > 0 ? lerp(P.reach, reach, Math.min(1, dt * (reach > P.reach ? 30 : 8))) : reach; // (down at once, back slowly)
    P.lower = Math.max(P.rest * up, P.reach);

    /* The empty harness hangs back from the hips and drags behind; prone it is in line with the torso. */
    const height = clamp((hY - I.ground(hF - 0.75 * BODY.boot) - 0.14) / BODY.boot, 0, 0.87), // (over the ground: it does not hang into it)
      droop = Math.min(Math.asin(height), lerp(60, 56, I.final) * DEG),
      boot = Math.max(-SAG, LYING - P.lean - droop) * out;
    P.boot = dt > 0 ? lerp(P.boot, boot, Math.min(1, dt * 9)) : boot;
    return P;
  }

  // How far to its own side of the middle an ankle is: `apart` m, or over to the other side when they are crossed.
  const ankleSide = (P, apart) => lerp(apart, -CROSS.side, smooth(0.35, 1, P.cross));

  return {
    BODY,
    STRAP,
    HANDS,
    STAND,
    RUN,
    HANG,
    FINAL,
    CROSS,
    TUCK,
    PRONE,
    MONKEY,
    PARTS,
    ankleSide,
    fresh,
    step,
    hang,
    hangPoint,
    onGlider
  };
})();
