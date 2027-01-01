/* Your own body in the helmet cam. You look out of the drawn pilot's own eyes (render/glider-model.js ownEye), and what you see of yourself is that same pilot:
   the arms on the bar, and when you look back over a shoulder the harness and the strap. Nothing is posed for this view alone. This file only
     - says when you are inside that head, so that the head itself and what is right behind it are not drawn (on, set)
     - gives your plain pilot round shoulders for its arms to end in (pose), and hands with fingers (hands.js); Ultra and Max have better ones
     - lets what is closer than the camera's near plane be drawn on phones (closeUp), so that an arm beside the camera is not cut open.
   Drawing only: nothing in the flying reads it.
   To change: NEAR and JOINT.
   Uses: app/shared.js, render/glider-model.js (glider, arms, FRAME, the materials), hands.js, base-tube.js (FAR), THREE.
   Used by: render/glider-model.js (set, pose), render/camera.js (NEAR), sim/aerotow.js (closeUp: the tow line), render/ultra/craft-max.js and craft.js (on).
*/
'use strict';
SW.ownBody = (() => {
  const NEAR = { computer: 0.05, phone: 0.3 }, // m: the near plane of the helmet cam
    JOINT = 0.075; // m: how round a shoulder is

  const X = {
    NEAR,
    on: false, // you look out of the pilot's own eyes
    set: on => (X.on = on), // (setPilotSelfVisible)
    pose,
    closeUp // (a material drawn whole closer than the near plane)
  };

  // Below Ultra an arm just ends at the shoulder: a ball on each side to put its end in, wherever the shoulder joint has been pulled to.
  const suit = arms[0].arm.material,
    joints = arms.map(() => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(JOINT, 12, 8), suit);
      ball.userData.apart = true; // (not one of the parts that craft.js swaps for finer ones)
      glider.add(ball);
      return ball;
    });
  // Hands with fingers, closed round the thicker bar that these levels draw; glider-model.js poseArm shapes them. (The other pilots keep a fist: they are far off.)
  for (const a of arms) {
    a.glove = SW.hands.glove(6, 1, SW.baseTube.FAR);
    a.hand.geometry = a.glove.geometry;
  }
  // Each frame, after the arms.
  function pose() {
    arms.forEach((a, i) => {
      joints[i].visible = a.arm.visible && !(SW.ultra && SW.ultra.on);
      joints[i].position.copy(a.arm.userData.at.shoulder);
    });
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
  // (FRAME.mats: standing, the uprights are beside your face)
  for (const m of [podMat, stripeMat, suit, ...Object.values(FRAME.mats), LEGS.mat, LEGS.shoe, ...SW.apron.mats]) closeUp(m);
  return X;
})();
