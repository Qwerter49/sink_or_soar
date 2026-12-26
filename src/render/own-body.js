/* Your own body in the helmet cam: the shoulders and chest under your eyes, and arms that reach the bar however hard you push out.
   Prone, the helmet cam's eye is not where a real pilot's would be: it hangs well behind the bar, so that the bar and the hands are in view, slides
   back as you push out, and swings a little behind the wing when the nose goes up quickly. So the pilot of the chase cam, whose shoulders
   hang over the bar, can't be used as it is. Upright you look out of the drawn pilot's own head (glider-model.js ownEye), and the body under you is
   that pilot's, in the pose that the chase cam shows, legs and all. This file, for the prone view
     - holds the eye within reach of the bar (hold): with the arms out straight, the bar pulls the pilot along
     - puts the shoulders under and behind the eye (pose), a little farther forward when the bar is far away, and the game's figure on them,
       without its helmet, legs and strap: on Max the detailed pilot, on Ultra and below the simpler ones
   and for both
     - lets what is closer than the camera's near plane be drawn on phones (closeUp), so an arm beside the camera is not cut open.
   The arms themselves are drawn by glider-model.js (poseArm), ultra/craft.js and ultra/craft-pilot.js, from the shoulders found here.
   Drawing only: nothing in the flying reads it.

   To change: SHOULDER, SLIDE and REACH below (m). A smaller REACH.most holds the view closer to the bar in a hard push-out; much larger, and the
   arms on Max (0.57 m and the hand) have to be stretched more than they can be without showing (craft-pilot.js, `long`).
   Uses: app/shared.js, util/util.js, render/glider-model.js (glider, body, FIGURE, PILOT, shoulderJoint, pitchOf, handAt, handsProne), sim/flight-state.js (S), render/vario.js
     (leaned), THREE.
   Used by: render/camera.js (hold, neck), render/glider-model.js (on, set, pose, shoulders), render/ultra/craft.js (on, wear), craft-max.js and
     craft-pilot.js (on, mid, turn).
*/
'use strict';
SW.ownBody = (() => {
  const SHOULDER = { side: 0.185, down: 0.27, back: 0.1 }, // m from the eye to a shoulder joint, the head looking level ahead
    SLIDE = 0.15, // m: how far the shoulders come forward to reach a bar that is far away
    BENT = 0.6, // m from a shoulder to its hand: up to this the arm is easily bent and the shoulders stay back
    REACH = { easy: 0.74, most: 0.82 }, // m, the same: from easy on the bar begins to pull the eye along, and beyond most it never gets
    ARCH = 0.2, // rad: a prone pilot who looks ahead lifts the chest
    LEAN = 0.35, // how much of the head's way over to the instrument (render/vario.js) the shoulders go too
    // The game's figure is as round as a barrel: made flatter from chest to back here. Prone, the shoulders sit this high (m) over its middle line,
    // on the back; upright they sit in its middle, as in the chase cam.
    FIG = { flat: 0.85, prone: 0.06 };

  const NEAR = { computer: 0.05, phone: 0.3 }; // m: the near plane of the helmet cam

  const X = {
    NEAR,
    on: false, // you look out of the pilot's own eyes
    set, // (setPilotSelfVisible)
    neck: new V3(), // where the head is, in the world, before it turns aside or leans over to the instrument (camera.js, every frame)
    shoulders: { '-1': new V3(), 1: new V3() }, // the shoulder joints, in the glider's frame
    mid: new V3(), // the middle between them
    turn: new THREE.Quaternion(), // and how the chest is turned: -z to the head, +y the back
    hold,
    pose,
    wear
  };
  const level = new THREE.Quaternion(), // the head looking level ahead, in the glider's frame
    tip = new THREE.Quaternion(),
    unturn = new THREE.Quaternion(),
    eye = new V3(),
    hand = new V3(),
    way = new V3(),
    ahead = new V3();

  // (coming upright the pilot hangs plumb while the wing pitches: the head's frame turns back by as much)
  const findLevel = () => level.setFromAxisAngle(AX, -pitchOf(glider) * PILOT.up);
  // The place of the shoulder on side sd under an eye, moved forward by slide (m). All in the glider's frame.
  const shoulderOf = (sd, from, slide, out) =>
    out
      .set(sd * SHOULDER.side, -SHOULDER.down, SHOULDER.back - slide)
      .applyQuaternion(level)
      .add(from);
  const toGlider = p => p.sub(glider.position).applyQuaternion(unturn.copy(glider.quaternion).conjugate());

  /* The arms hold the head: moves an eye (in the world) toward the hands when it is farther from them than the arms reach, one hand after
     the other. It comes in softly: at REACH.easy nothing yet, and closer and closer to REACH.most the farther the eye wants to go. */
  function hold(at) {
    toGlider(eye.copy(at));
    findLevel();
    const { easy, most } = REACH;
    for (const sd of [-1, 1]) {
      way.subVectors(handAt(sd, handsProne(sd), hand), shoulderOf(sd, eye, SLIDE, way));
      const far = way.length();
      if (far <= easy) continue;
      const held = easy + (most - easy) * (1 - Math.exp(-(far - easy) / (most - easy)));
      eye.addScaledVector(way, (far - held) / far);
    }
    at.copy(eye).applyQuaternion(glider.quaternion).add(glider.position);
  }

  function set(on) {
    X.on = on;
    if (!on) joints.visible = false;
  }
  // The shoulders for this frame, and the game's figure on them. Call after the camera has moved and before the arms are drawn.
  function pose() {
    toGlider(eye.copy(X.neck).addScaledVector(SW.vario.leaned, LEAN));
    findLevel();
    ahead.set(0, 0, -1).applyQuaternion(level);
    // how far forward the shoulders have to come so that the arm that reaches farthest is still easily bent
    let slide = 0;
    for (const sd of [-1, 1]) {
      way.subVectors(handAt(sd, handsProne(sd), hand), shoulderOf(sd, eye, 0, way));
      const along = way.dot(ahead),
        aside2 = way.lengthSq() - along * along;
      slide = Math.max(slide, along - Math.sqrt(Math.max(0, BENT * BENT - aside2)));
    }
    slide = Math.min(slide, SLIDE);
    // prone: under the eye. Upright: the drawn pilot's own; in between it goes from one to the other
    for (const sd of [-1, 1]) shoulderOf(sd, eye, slide, X.shoulders[sd]).lerp(shoulderJoint(body, sd, way), PILOT.up);
    X.mid.addVectors(X.shoulders[-1], X.shoulders[1]).multiplyScalar(0.5);
    X.turn.copy(body.quaternion).multiply(tip.setFromAxisAngle(AX, ARCH * (1 - PILOT.up)));
    // the figure hangs from the body: its place there
    unturn.copy(body.quaternion).conjugate();
    FIGURE.scale.set(1, lerp(FIG.flat, 1, PILOT.up), 1);
    FIGURE.quaternion.copy(unturn).multiply(X.turn);
    way
      .set(0, lerp(FIG.prone, 0.012, PILOT.up), 0)
      .multiply(FIGURE.scale)
      .applyQuaternion(FIGURE.quaternion);
    FIGURE.position.copy(X.mid).sub(body.position).applyQuaternion(unturn).sub(way);
    showJoints();
  }

  /* ---------- Shoulders ----------
     Below Max an arm just ends at the shoulder: a round joint on each side to put its end in, and what joins the two. */
  const joints = new THREE.Group(),
    suit = arms[0].arm.material;
  // their places (m, from the middle between the shoulders), and half their width, height and depth
  for (const [at, half] of [
    [
      [-SHOULDER.side, 0, 0],
      [0.084, 0.084, 0.084]
    ],
    [
      [SHOULDER.side, 0, 0],
      [0.084, 0.084, 0.084]
    ],
    [
      [0, 0, 0.03],
      [0.2, 0.075, 0.085]
    ]
  ]) {
    const part = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), suit);
    part.position.set(...at);
    part.scale.set(...half);
    joints.add(part);
  }
  joints.userData.apart = true; // (not one of the parts that craft.js swaps for finer ones)
  joints.visible = false;
  glider.add(joints);
  // What they are made of: Ultra has a suit of its own (craft.js); null: the plain one.
  function wear(material) {
    for (const part of joints.children) {
      part.material = material || suit;
      part.receiveShadow = !!material;
    }
  }
  function showJoints() {
    joints.visible = !(SW.ultra && SW.ultra.max);
    joints.position.copy(X.mid);
    joints.quaternion.copy(X.turn);
  }

  /* ---------- Closer than the near plane ----------
     The camera draws nothing closer than its near plane, and cuts what crosses it open. With logarithmic depth (computers) that plane can lie a few
     centimetres in front of the eye. Without it (phones) it can't, or the far hills would flicker, so there the materials of
     the pilot and the control frame squeeze everything between the eye and the plane into a thin layer just behind it instead, nearest first.
     That is done corner by corner, so long shapes need rings along them (PIECE in glider-model.js). */
  const LAYER = 0.002; // how much of the depth range (-1..1) that layer takes up
  function closeUp(material) {
    material.onBeforeCompile = sh => {
      if (E.renderer.capabilities.logarithmicDepthBuffer) return; // (asked here: on phones there is no renderer yet when this file loads)
      sh.vertexShader = sh.vertexShader.replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>
  gl_Position.z = max(gl_Position.z, (${LAYER} * gl_Position.w / ${NEAR.phone.toFixed(2)} - 1.0) * gl_Position.w);`
      );
    };
  }
  // (FRAME.mat: standing, the uprights are beside your face)
  for (const m of [podMat, stripeMat, suit, FRAME.mat]) closeUp(m);
  return X;
})();
