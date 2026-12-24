/* Cloud base per world. (Lookout's and Henson's lift is in their own files.)
   SW.thermals stays an empty list because rivals.js falls back to it when a world has no rivalThermals.
   Uses: util/util.js.
   Used by: modes/xc.js, modes/rivals.js, dev/dev-tools.js.
*/
(function () {
  'use strict';
  SW.thermals = [];
  SW.cloudBase = key => (SW.worlds[key] && SW.worlds[key].cloudBase) || 3000; // (Lookout, Henson's: their cloudBase, 6,000 ft)
})();
