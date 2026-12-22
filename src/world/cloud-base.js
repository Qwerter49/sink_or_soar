/* Ground Horny: cloud base per world. (This file used to be the generic cumulus-and-birds thermals of the Arcade worlds
   Birg, Streif and Mystery Park; those belong to the Arcade now, arcade/, and Lookout and Henson's have their own lift.)
   SW.thermals stays an empty list because rivals.js falls back to it when a world has no rivalThermals.
   Uses: util/util.js.
   Used by: modes/xc.js, modes/rivals.js, dev/dev-tools.js.
*/
(function () {
  'use strict';
  SW.thermals = [];
  SW.cloudBase = key => (SW.worlds[key] && SW.worlds[key].cloudBase) || 3000; // (Lookout, Henson's: their cloudBase, 6,000 ft)
})();
