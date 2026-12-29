/* Everything the level editor uses from the game, in one list. The editor checks it when it opens: if a new build renamed or removed
   something, it stops with the names instead of half working. tests/editor.cjs checks the list too, and that nothing is missing from it.
   To change: when the editor or the edit layer starts using something new from the game, add it under its kind.
   Uses: the finished game page. Used by: editor/editor.js, tests/editor.cjs. */
'use strict';
SW.editorNeeds = {
  // The world engine: E.<name> (src/world/engine-world.js). The first two are made for the editor.
  engine: `siteParts setGates loadWorld setMode update gridH groundAt slopeAt world mode`,
  // Shared parts: SW.<name>
  shared: `engine util worlds worldHooks pieces siteEdits editorNeeds CLOUD PHONE SPORT xc ridgeLift canopy cloudShade wind gfx
    setSimSpeed STILL_MENU`,
  // The game's own names in the shared scope (src/app, sim, input, ui, render ...)
  globals: `$ V3 DEG clamp lerp scene camera glider S GL GLIDERS applyGlider wind WLEVELS store state mode worldKey WATCH devOpt last frame
    hud menu count result pauseMenu initAudio beginCountdown resetRun snapCamera hlStop updateSun updateLiftViewer`,
  // Parts of those, as they are used
  parts: [
    'E.siteParts().tiles.redo',
    'E.siteParts().shadeGround',
    'E.siteParts().addTree',
    'E.siteParts().cutTrees',
    'E.siteParts().hashBoxes',
    'E.siteParts().redress',
    'E.siteParts().ground.geometry',
    'E.siteParts().treeTiles[0].list',
    'SW.canopy.redo',
    'SW.canopy.mat',
    'SW.xc.addTask',
    'SW.xc.select',
    'SW.xc.START_T',
    'Object.values(SW.ridgeLift.inst)[0].reset',
    'SW.wind.mean',
    'SW.gfx.render',
    'SW.cloudShade.add',
    'SW.util.makePath',
    'SW.siteEdits.api.drawnH'
  ],

  // The names this build does not have (an empty list: all is well).
  missing() {
    const names = text => text.trim().split(/\s+/),
      has = code => {
        try {
          return new Function(`return typeof (${code}) !== 'undefined'`)();
        } catch (e) {
          return false;
        }
      };
    return [
      ...names(this.engine).map(n => 'SW.engine.' + n),
      ...names(this.shared).map(n => 'SW.' + n),
      ...names(this.globals),
      ...(SW.engine && SW.engine.world ? this.parts : []) // (these exist once a site is built)
    ].filter(n => !has(n.replace(/^E\./, 'SW.engine.')));
  },

  // Cover the page with a reason and end the script that asked.
  stop(text) {
    const cover = document.createElement('div');
    cover.id = 'edStop';
    cover.textContent = text;
    cover.style.cssText =
      'position:fixed;inset:0;z-index:99;background:#16211c;color:#eef4ee;display:grid;place-items:center;padding:24px;' +
      'font:20px sans-serif;text-align:center;white-space:pre-line';
    document.body.append(cover);
    throw new Error(text);
  },
  check() {
    if (SW.PHONE || SW.STILL_MENU) this.stop('The level editor needs a computer with a mouse. Open this page on your PC.');
    const gone = this.missing();
    if (gone.length)
      this.stop(
        `This build of the game changed something the level editor uses:\n\n${gone.join('\n')}\n\nSee "When a build breaks it" in level-editor/README.md.`
      );
  }
};
