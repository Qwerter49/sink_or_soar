/* Point of the Mountain, Utah: the recipe of a map made by the map maker (docs/MAP-MAKER.md, which explains every entry). One hill between Draper and Lehi with a
   launch on each side: the South Side for the morning's south wind, the North Side for the evening's north wind. The map shows July 2024.
   Real: where the launches are and which wind they need (uhgpga.org), the ground, houses and roads. Our choice, because no source gives it: the exact spots hang
   gliders run from, the south field's middle (read from the air photo), the lower north field, and how strong wind and thermals are.
   Research: https://claude.ai/artifact/HmFo1UdkheuXbXsyHJu2TS. After a change of places or dates run tools/mapmaker/make.py; after a change of words npm run site-cards.
   Uses: world/worlds/made-site.js, made/pointmtn-data.js. Used by: world/world-files.js (MADE), tools/mapmaker/make.py. */
(() => {
  // USGS laser surveys, 1 m. The one of 2023 ends at the county line, just north of the South launch; south of it lies the one of 2013
  const usgs = (project, name, tiles) =>
    tiles.map(
      t => `https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/${project}/TIFF/USGS_${name}_${t}_${project}.tif`
    );
  SW.madeSites.make({
    key: 'pointmtn',
    title: 'Point of the Mountain, Utah',
    tag: 'POINT OF THE MOUNTAIN · UTAH',
    region: 'Salt Lake City, Utah',
    home: [40.4567, -111.9027], // latitude, longitude: 0,0 of the map, the South launch
    half: 20000, // m: as far as Lone Peak and Utah Lake
    hill: [-2500, -4500, 3500, 2500], // x0, z0, x1, z1: both launches and Steep Mountain
    fine: [-6000, -14000, 18000, 6000], // ...and on to the Wasatch
    when: '2024-06-25/2024-07-20',
    surveys: [
      usgs('UT_2023SaltLakeCo_C24', '1M_12', ['x41y448', 'x42y448', 'x43y448', 'x41y449', 'x42y449', 'x43y449']),
      [
        ...usgs('UT_Wasatch_L4_2013', 'one_meter', ['x41y448', 'x42y448', 'x42y449', 'x41y449']),
        ...usgs('UT_Wasatch_L3_2013', 'one_meter', ['x42y448', 'x41y448', 'x42y447', 'x41y447'])
      ]
    ],
    fields: [
      { x: 150, z: 300, r: 60, name: 'SOUTH FIELD' },
      { x: 885, z: -1898, r: 30, name: 'NORTH LAWN' }, // on top, behind the launch
      { x: 420, z: -2290, r: 50, name: 'LOWER NORTH FIELD' } // ours: the nearest level, open ground below
    ],
    sites: {
      pomsouth: {
        name: 'Point of the Mountain South',
        start: [0, 0],
        face: 150, // degrees: the way the slope faces
        launch: { kind: 'slope', steadies: 1.6, floats: 0.5 }, // a grass slope in smooth air: a few steps, no launch dive (src/sim/launch-trouble.js, launch-stance.js)
        field: 0, // of `fields`: where a flight goes
        sun: [80, 24], // 8:15 on a July morning: direction and height, degrees
        wind: { from: 160, low: 7, high: 8, steady: { mph: 14, gusts: 0.12 } }, // degrees; mph at the field and the launch: how they compare; the one wind it has (docs/MAP-MAKER.md, "The wind at the Point")
        ridge: 1.3, // a good 200 ft over the launch in front of the edge, and out of it over the field
        cloudBase: 3600, // m
        thermals: { count: 110, strong: 0.6, reach: 900 }, // (they only begin after about 10)
        blurb:
          'The morning side of Utah’s famous soaring hill. The south wind comes up the grass slope soon after sunrise, smooth enough for a first ridge flight. Fly back and forth along the edge, keep out in front of it, and stay clear of the gravel pits behind. The field lies right below the launch, 320 ft down, with the freeway beyond it.'
      },
      pomnorth: {
        name: 'Point of the Mountain North',
        start: [835, -1964],
        face: 322,
        launch: { kind: 'slope', steadies: 1.6, floats: 0.5 }, // a grass slope in smooth air: a few steps, no launch dive (src/sim/launch-trouble.js, launch-stance.js)
        field: 2,
        fields: [1, 2], // (only for the tool's report)
        sun: [285, 17], // 7:15 in the evening
        wind: { from: 328, low: 7, high: 8, steady: { mph: 14, gusts: 0.2 } },
        ridge: 1.6, // some 300 ft over the bench: enough to move back to Steep Mountain
        cloudBase: 3900,
        thermals: { count: 150, strong: 0.85, reach: 1500 },
        blurb:
          'The evening side. Climb in front of the low bench over the houses of Draper, and when you are 300 ft above it move back to Steep Mountain: its crest, 1,000 ft over the launch and two miles long, carries you far higher. Land on the lawn on top, right behind the launch, or on the open ground below. On a good evening the big Wasatch peaks are within reach.'
      }
    }
  });
})();
