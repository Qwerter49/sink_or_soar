/* Speed streak line effect geometry.
   Game script part 3/20: all game parts share ONE global scope and must load in the order listed in index.html. */
'use strict';
  /* ---------- Speed streaks ---------- */
  const STREAKS = 70, streakPos = new Float32Array(STREAKS * 6), streakP = [];
  const streakGeo = new THREE.BufferGeometry(); streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const streakMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  const streaks = new THREE.LineSegments(streakGeo, streakMat); streaks.frustumCulled = false; scene.add(streaks);
  for (let i = 0; i < STREAKS; i++) streakP.push(new V3(1e6, 1e6, 1e6));

