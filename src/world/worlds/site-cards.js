/* Made by tools/make-site-cards.cjs: do not edit by hand, run it again instead.
   On phones the menu works before any map is loaded (src/world/world-files.js). Until then these cards stand in for the sites: what the
   menu shows (names, texts, courses with their turnpoints in metres), nothing that can be flown. The real sites (lookout.js, hensons.js, hills.js)
   take their place in SW.worlds when they load. SW.worldFileSizes: bytes of each world file, for the loading screen's progress.
   Uses: util/util.js. Used by: world/world-files.js, ui/menus.js, modes/comp.js, modes/xc.js, ui/scoreboard-ui.js, app/run-state.js. */
'use strict';
SW.worldFileSizes = {
  "src/world/worlds/site-air.js": 45128,
  "src/world/worlds/site-parts.js": 27078,
  "src/world/worlds/lookout-data.js": 75725,
  "src/world/worlds/region-data.js": 130407,
  "src/world/worlds/lookout-hidem.js": 44634,
  "src/world/worlds/lookout-hidem2.js": 48923,
  "src/world/worlds/lookout-lz.js": 30927,
  "src/world/worlds/lookout-launch.js": 44477,
  "src/world/worlds/lookout-course.js": 16879,
  "src/world/worlds/open-data/lookout-cliff-data.js": 124774,
  "src/world/worlds/rock-face.js": 6477,
  "src/world/worlds/lookout-cliff.js": 24672,
  "src/world/worlds/open-data/lookout-detail.js": 480104,
  "src/world/worlds/open-data/cloudland-detail.js": 419262,
  "src/world/worlds/open-data/covenant-detail.js": 53228,
  "src/world/worlds/open-data/pointpark-detail.js": 95048,
  "src/world/worlds/open-data/backl-detail.js": 149821,
  "src/world/worlds/open-data/backs-detail.js": 44357,
  "src/world/worlds/open-data/backm-detail.js": 37105,
  "src/world/worlds/open-data/backn-detail.js": 68899,
  "src/world/worlds/lookout.js": 134508,
  "src/world/worlds/open-data/hills-detail.js": 85272,
  "src/world/worlds/hills-ground.js": 11382,
  "src/world/worlds/hills.js": 14492,
  "src/world/worlds/lookout-hills.js": 4985,
  "src/world/worlds/open-data/hvalley-detail.js": 138537,
  "src/world/worlds/open-data/hridge-detail.js": 121216,
  "src/world/worlds/open-data/hlaunch-detail.js": 85848,
  "src/world/worlds/hensons-data.js": 141713,
  "src/world/worlds/hensons-lz-data.js": 53090,
  "src/world/worlds/hensons-launch.js": 22179,
  "src/world/worlds/hensons-site.js": 17132,
  "src/world/worlds/hensons.js": 53347,
  "src/world/worlds/joined.js": 5771,
  "src/world/worlds/valley-thermals.js": 13655,
  "src/world/worlds/jungfrau-data.js": 671380,
  "src/world/worlds/jungfrau-cover-data.js": 289330,
  "src/world/worlds/jungfrau-fine-data.js": 2856360,
  "src/world/worlds/jungfrau-air.js": 9080,
  "src/world/worlds/jungfrau-thermals.js": 13865,
  "src/world/worlds/jungfrau-rock.js": 20158,
  "src/world/worlds/jungfrau-villages.js": 4322,
  "src/world/worlds/jungfrau-labels.js": 10243,
  "src/world/worlds/jungfrau-rivers-data.js": 23523,
  "src/world/worlds/jungfrau.js": 49389,
  "src/world/worlds/jungfrau-career.js": 4022,
  "src/world/worlds/florida-data.js": 1480389,
  "src/world/worlds/florida-air.js": 12922,
  "src/world/worlds/florida.js": 22677
};
Object.assign(SW.worlds, {
  lookout: {
    "key": "lookout",
    "name": "Lookout",
    "sub": "2,020 ft · 1,340 ft AGL",
    "tag": "LOOKOUT MTN · GA",
    "blurb": "Run down the concrete radial ramp at McCarty’s Bluff, work the lift along the sandstone brow, then glide the forested ridge past Burkhalter Gap to the flight park LZ.",
    "cloudBase": 1829,
    "start": {"x":0,"z":-84.9},
    "xcTasks": {
      "xc": {"name":"Lookout valley loop","sub":"valley loop, 10 km","ref":900,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":-1609,"z":-198.9,"r":200,"name":"SOUTH RIDGE"},{"x":-1400,"z":-1650,"r":250,"name":"SOUTH FIELD"},{"x":1722.5,"z":-2969,"r":250,"name":"NORTH OF FOOTHILLS"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xco": {"name":"Lookout open class","sub":"Cloudland, Sand Mtn, launch, 18 km","ref":1500,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":-5609.3,"z":-150,"r":300,"name":"CLOUDLAND CANYON N"},{"x":-296.8,"z":-5636.1,"r":300,"name":"SAND MOUNTAIN"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xcp": {"name":"Lookout open class: Point Park","sub":"Covenant, Point Park, valley, launch, 31 km","ref":2600,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":6543,"z":1065.4,"r":300,"name":"COVENANT COLLEGE"},{"x":15613,"z":1699.8,"r":400,"name":"POINT PARK"},{"x":4964,"z":-1610.2,"r":300,"name":"LOOKOUT VALLEY"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xcs": {"name":"Lookout open class: Sand Mountain","sub":"Sand Mtn north, centre, south, launch, 18 km","ref":1600,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":2154,"z":-8851.8,"r":300,"name":"SAND MTN NORTH"},{"x":-800,"z":-5898,"r":300,"name":"SAND MTN CENTRE"},{"x":-4092,"z":-6230.8,"r":300,"name":"SAND MTN SOUTH"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xcr": {"name":"Lookout open class: ridge north and south","sub":"north brow 3 mi, south brow 2.5 mi, launch, 18 km","ref":1500,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":3483,"z":528.1,"r":300,"name":"NORTH BROW"},{"x":-4331,"z":15.2,"r":300,"name":"SOUTH BROW"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xct": {"name":"Lookout open class: big triangle","sub":"north brow, Sand Mtn, south brow, launch, 22 km","ref":1900,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":3361,"z":457.5,"r":300,"name":"TRIANGLE NORTH"},{"x":800,"z":-8569.8,"r":300,"name":"TRIANGLE WEST · SAND MTN"},{"x":-4092,"z":-11.9,"r":300,"name":"TRIANGLE SOUTH"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xs2": {"name":"Lookout sport class: north ridge","sub":"north brow, valley north, launch, 10 km","ref":900,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":2886,"z":324.7,"r":250,"name":"NORTH BROW"},{"x":2000,"z":-1552,"r":250,"name":"VALLEY NORTH"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xs3": {"name":"Lookout sport class: south ridge","sub":"south brow, valley south, launch, 10 km","ref":900,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":-2904,"z":-252.6,"r":250,"name":"SOUTH BROW"},{"x":-2000,"z":-1854.9,"r":250,"name":"VALLEY SOUTH"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xs4": {"name":"Lookout sport class: valley triangle","sub":"valley north, valley south, launch, 10 km","ref":900,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":1700,"z":-2197.4,"r":250,"name":"TRIANGLE NORTH"},{"x":-1700,"z":-2457.9,"r":250,"name":"TRIANGLE SOUTH"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xs5": {"name":"Lookout sport class: Sand Mountain hop","sub":"Sand Mtn brow, launch, 10 km","ref":900,"base":1830,"tps":[{"x":805,"z":-72.7,"r":200,"name":"NORTH RIDGE"},{"x":-500,"z":-5596.6,"r":300,"name":"SAND MTN BROW"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xs7": {"name":"Lookout sport class: Cloudland Canyon","sub":"south brow, Cloudland Canyon, Trenton, 15 km","ref":960,"base":1830,"tps":[{"x":-3000,"z":-247.4,"r":250,"name":"SOUTH BROW"},{"x":-5609.3,"z":-150,"r":300,"name":"CLOUDLAND CANYON"},{"x":-4000,"z":-4218.5,"r":300,"name":"TRENTON"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xs8": {"name":"Lookout sport class: south valley","sub":"south brow, Cloudland brow, I-59, Trenton, 18 km","ref":1380,"base":1830,"tps":[{"x":-3000,"z":-247.4,"r":250,"name":"SOUTH BROW"},{"x":-6800,"z":-807.2,"r":300,"name":"CLOUDLAND BROW"},{"x":-7500,"z":-4070.9,"r":300,"name":"I-59 SOUTH"},{"x":-4000,"z":-4218.5,"r":300,"name":"TRENTON"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xs9": {"name":"Lookout sport class: Cloudland and Sand Mountain","sub":"Cloudland Canyon, Sand Mtn south, 18 km","ref":1320,"base":1830,"tps":[{"x":-5609.3,"z":-150,"r":300,"name":"CLOUDLAND CANYON"},{"x":-5000,"z":-5923.2,"r":300,"name":"SAND MTN SOUTH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xc7": {"name":"Lookout open class: far south brow","sub":"Cloudland, far south brow, I-59, Trenton, 27 km","ref":2040,"base":1830,"tps":[{"x":-3000,"z":-247.4,"r":250,"name":"SOUTH BROW"},{"x":-5609.3,"z":-150,"r":300,"name":"CLOUDLAND CANYON"},{"x":-12000,"z":-417.8,"r":400,"name":"FAR SOUTH BROW"},{"x":-11000,"z":-3506.8,"r":400,"name":"I-59 FAR SOUTH"},{"x":-4000,"z":-4218.5,"r":300,"name":"TRENTON"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xc8": {"name":"Lookout open class: south valley and Sand Mountain","sub":"Cloudland, I-59, Sand Mtn far south, Trenton, 27 km","ref":2160,"base":1830,"tps":[{"x":-5609.3,"z":-150,"r":300,"name":"CLOUDLAND CANYON"},{"x":-9500,"z":-3871.8,"r":400,"name":"I-59 SOUTH"},{"x":-11500,"z":-6476.7,"r":400,"name":"SAND MTN FAR SOUTH"},{"x":-6500,"z":-6426.2,"r":400,"name":"SAND MTN SOUTH"},{"x":-4000,"z":-4218.5,"r":300,"name":"TRENTON"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}},
      "xc9": {"name":"Lookout open class: south triangle","sub":"Cloudland, far south brow, Sand Mtn, launch, 32 km","ref":2700,"base":1830,"tps":[{"x":-5609.3,"z":-150,"r":300,"name":"CLOUDLAND CANYON"},{"x":-12500,"z":-314.8,"r":400,"name":"FAR SOUTH BROW"},{"x":-8000,"z":-6575.3,"r":400,"name":"SAND MTN SOUTH"},{"x":0,"z":-129.9,"r":250,"name":"LAUNCH"}],"goal":{"x":8.4,"z":-1545.4,"r":150,"name":"LZ GOAL"}}
    }
  },
  hensons: {
    "key": "hensons",
    "name": "Henson’s Gap",
    "sub": "2,380 ft · 1,420 ft AGL",
    "tag": "HENSON GAP · TN",
    "blurb": "Run off the Tree Toppers’ radial ramp on Walden Ridge, work the short ridge and the house thermals over the foothills, and glide out over the Sequatchie Valley to the big field below.",
    "cloudBase": 1829,
    "start": {"x":0,"z":17},
    "xcTasks": {
      "xc": {"short":"Valley loop","name":"Henson’s sport class: valley loop","sub":"valley south, LZ fields east, launch, 11 km","ref":900,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":-1200,"z":-3000,"r":250,"name":"VALLEY SOUTH"},{"x":1200,"z":-2800,"r":250,"name":"LZ FIELDS EAST"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xs2": {"short":"Across the gap","name":"Henson’s sport class: across the gap","sub":"north spur, valley north, launch, 12 km","ref":950,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":3000,"z":-1660,"r":250,"name":"NORTH SPUR"},{"x":1800,"z":-3000,"r":250,"name":"VALLEY NORTH"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xs3": {"short":"South brow","name":"Henson’s sport class: south brow","sub":"south brow, valley south-west, launch, 11 km","ref":900,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":-2400,"z":450,"r":250,"name":"SOUTH BROW"},{"x":-2600,"z":-2400,"r":250,"name":"VALLEY SW"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xs4": {"short":"Valley triangle","name":"Henson’s sport class: valley triangle","sub":"triangle north, triangle south, launch, 12 km","ref":950,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":1600,"z":-2900,"r":250,"name":"TRIANGLE NORTH"},{"x":-1500,"z":-2900,"r":250,"name":"TRIANGLE SOUTH"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xs5": {"short":"Over the back","name":"Henson’s sport class: over the back","sub":"plateau, plateau east, launch, 11 km","ref":900,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":800,"z":2600,"r":300,"name":"PLATEAU"},{"x":2600,"z":1800,"r":300,"name":"PLATEAU EAST"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xco": {"short":"Dunlap","name":"Henson’s open class: Dunlap and the far side","sub":"Dunlap, west ridge, launch, 19 km","ref":1550,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":-2520,"z":-5307,"r":300,"name":"DUNLAP"},{"x":-1000,"z":-7700,"r":300,"name":"WEST RIDGE"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xcp": {"short":"Up the Sequatchie","name":"Henson’s open class: up the Sequatchie","sub":"north spur, valley north-east, launch, 24 km","ref":1900,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":4500,"z":-1900,"r":300,"name":"NORTH SPUR"},{"x":8000,"z":-6500,"r":300,"name":"VALLEY NE"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xcs": {"short":"Plateau tour","name":"Henson’s open class: plateau tour","sub":"plateau north-east, plateau south-west, launch, 21 km","ref":1700,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":4000,"z":2000,"r":300,"name":"PLATEAU NE"},{"x":-4000,"z":2600,"r":300,"name":"PLATEAU SW"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xcr": {"short":"Escarpment","name":"Henson’s open class: escarpment north and south","sub":"north brow, south brow, launch, 26 km","ref":2100,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":6000,"z":-1720,"r":300,"name":"NORTH BROW"},{"x":-5000,"z":1410,"r":300,"name":"SOUTH BROW"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xct": {"short":"Big triangle","name":"Henson’s open class: big triangle","sub":"valley north-east, west ridge, south brow, launch, 31 km","ref":2500,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":5000,"z":-4500,"r":300,"name":"TRIANGLE NE"},{"x":-2500,"z":-7500,"r":300,"name":"TRIANGLE WEST"},{"x":-4000,"z":1070,"r":300,"name":"TRIANGLE SOUTH"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xs6": {"short":"Across the valley","name":"Henson’s sport class: across the valley","sub":"far rim south, launch, 18 km","ref":1500,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":-4000,"z":-7100,"r":400,"name":"FAR RIM SOUTH"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xcn": {"short":"North ranges","name":"Henson’s open class: north ranges","sub":"far rim, north range, north brow, launch, 37 km","ref":3000,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":2000,"z":-9850,"r":400,"name":"FAR RIM"},{"x":9000,"z":-11850,"r":400,"name":"NORTH RANGE"},{"x":6000,"z":-1720,"r":300,"name":"NORTH BROW"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xs7": {"short":"Dunlap and back","name":"Henson’s sport class: Dunlap and back","sub":"Dunlap, launch, 14 km","ref":1100,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":-2520,"z":-5307,"r":300,"name":"DUNLAP"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}},
      "xc7": {"short":"South brow and far rim","name":"Henson’s open class: south brow and far rim","sub":"south brow, far rim south, launch, 24 km","ref":1900,"base":1830,"tps":[{"x":-700,"z":52.8,"r":200,"name":"SOUTH RIDGE"},{"x":-5000,"z":1410,"r":300,"name":"SOUTH BROW"},{"x":-4000,"z":-7100,"r":400,"name":"FAR RIM SOUTH"},{"x":0,"z":-28,"r":250,"name":"LAUNCH"}],"goal":{"x":463.4,"z":-2096.7,"r":150,"name":"LZ GOAL"}}
    }
  },
  hills: {
    "key": "hills",
    "name": "Training Hills",
    "sub": "two grass hills, 48 and 76 ft",
    "tag": "LOOKOUT VALLEY · GA",
    "blurb": "The training hills of Lookout Mountain Flight Park, down in the valley by the creek: a small round hill and a bigger one that face each other across a wide field.",
    "only": ["free"],
    "gliders": ["alpha","falcon"],
    "start": {"x":-150.3,"z":-117},
    "xcTasks": {

    }
  },
  paradise: {
    "key": "paradise",
    "name": "Paradise Airsports",
    "sub": "Florida · aerotow · 7,500 ft cloudbase",
    "tag": "WILOTREE PARK · GROVELAND, FLORIDA",
    "blurb": "Flat land and big air. The Dragonfly tows you off the grass at Wilotree Park near Clermont, and from there it is all thermals: strong ones, many of them, under cumulus at 7,500 ft that line up in streets with the wind. South of the field lies the Green Swamp, 50 km of cypress where the lift is weak and there is nowhere to land. Stay high, run under the clouds, and fly around it.",
    "only": ["free","xc","xs2","xs3","xs4","xs5","xco","xcp","xcs","xcr","xct"],
    "feature": "florida",
    "towOnly": true,
    "cloudBase": 2286,
    "start": {"x":-33,"z":-470},
    "xcTasks": {
      "xc": {"name":"Florida: Down 33 and back","short":"Down 33 and back","sub":"Seminole-Lake Gliderport, 29 km","solo":true,"ref":3000,"tps":[{"x":885,"z":14195,"r":1000,"name":"SEMINOLE-LAKE"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xs2": {"name":"Florida: Clermont and 474","short":"Clermont and 474","sub":"Clermont, Highways 33 and 474, 46 km","solo":true,"ref":4500,"tps":[{"x":7812,"z":-2326,"r":1000,"name":"CLERMONT"},{"x":2289,"z":17507,"r":1200,"name":"HWY 33 AND 474"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xs3": {"name":"Florida: Clermont and Seminole","short":"Clermont and Seminole","sub":"Clermont, Seminole-Lake Gliderport, 40 km","solo":true,"ref":4200,"tps":[{"x":7812,"z":-2326,"r":1000,"name":"CLERMONT"},{"x":885,"z":14195,"r":1000,"name":"SEMINOLE-LAKE"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xs4": {"name":"Florida: Tarrytown and back","short":"Tarrytown and back","sub":"Tarrytown, 41 km","solo":true,"ref":4300,"tps":[{"x":-20409,"z":-2326,"r":1500,"name":"TARRYTOWN"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xs5": {"name":"Florida: Eva and back","short":"Eva and back","sub":"Eva, 47 km","solo":true,"ref":4800,"tps":[{"x":1293,"z":23030,"r":1200,"name":"EVA"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xco": {"name":"Florida: Round the Green Swamp","short":"Round the Green Swamp","sub":"Highways 33 and 474, Dean Still Road, Highways 98 and 471, Lacoochee, Tarrytown, 117 km","solo":true,"ref":9000,"tps":[{"x":2289,"z":17507,"r":1200,"name":"HWY 33 AND 474"},{"x":2404,"z":31431,"r":1500,"name":"DEAN STILL"},{"x":-20492,"z":31722,"r":1500,"name":"HWY 98 AND 471"},{"x":-31846,"z":7588,"r":1500,"name":"LACOOCHEE"},{"x":-20409,"z":-2326,"r":1500,"name":"TARRYTOWN"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xcp": {"name":"Florida: The east side","short":"The east side","sub":"Highway 27, Polk City, 94 km","solo":true,"ref":7500,"tps":[{"x":18429,"z":31050,"r":1500,"name":"HWY 27 AND DEAN STILL"},{"x":2220,"z":38976,"r":1500,"name":"POLK CITY"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xcs": {"name":"Florida: Across the swamp","short":"Across the swamp","sub":"Tarrytown, Highways 98 and 471, 92 km","solo":true,"ref":7200,"tps":[{"x":-20409,"z":-2326,"r":1500,"name":"TARRYTOWN"},{"x":-20492,"z":31722,"r":1500,"name":"HWY 98 AND 471"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xcr": {"name":"Florida: Polk City and back","short":"Polk City and back","sub":"Polk City, 78 km","solo":true,"ref":6300,"tps":[{"x":2220,"z":38976,"r":1500,"name":"POLK CITY"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xct": {"name":"Florida: Lakes and swamp","short":"Lakes and swamp","sub":"Clermont, Dean Still Road, Tarrytown, 104 km","solo":true,"ref":8200,"tps":[{"x":7812,"z":-2326,"r":1000,"name":"CLERMONT"},{"x":2404,"z":31431,"r":1500,"name":"DEAN STILL"},{"x":-20409,"z":-2326,"r":1500,"name":"TARRYTOWN"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}}
    }
  },
  niederhorn: {
    "key": "niederhorn",
    "name": "Niederhorn",
    "sub": "Swiss Alps · 6,340 ft · 4,490 ft AGL",
    "tag": "JUNGFRAU REGION · SWITZERLAND",
    "blurb": "The Niederhorn, the last ridge of the Alps above Lake Thun, and the hang gliders’ launch there: a wooden ramp on the lip of a cliff that falls 800 m into the Justistal. You run off it toward the west with the lake at your feet. Turn left along the rim and round the corner: across Interlaken stand the Eiger, Mönch and Jungfrau. The landing field is Lehn, by the lake, 1,370 m down. The long tasks cross Interlaken to the Lauterbrunnen valley and the big walls.",
    "credit": "Mountains, air photos, buildings: © swisstopo · Land cover: ESA WorldCover 2021",
    "only": ["free","xc","xs2","xco","xcp"],
    "feature": "jungfrau",
    "cloudBase": 4600,
    "start": {"x":-14404.4,"z":-13262.9},
    "xcTasks": {
      "xc": {"name":"Niederhorn: Down to Interlaken","short":"Down to Interlaken","cls":"sport","sub":"Amisbühl, Interlaken, 10 km","solo":true,"ref":900,"tps":[{"x":-10659,"z":-12428,"r":400,"name":"AMISBÜHL"},{"x":-7898,"z":-10643,"r":400,"name":"INTERLAKEN"}],"goal":{"x":-10546,"z":-10010,"r":200,"name":"LZ GOAL"}},
      "xs2": {"name":"Niederhorn: Along the ridge","short":"Along the ridge","cls":"sport","sub":"The Burgfeldstand, Harder Kulm, 10 km","solo":true,"ref":1200,"tps":[{"x":-12735,"z":-14646,"r":400,"name":"BURGFELDSTAND"},{"x":-8430,"z":-11895,"r":400,"name":"HARDER KULM"}],"goal":{"x":-10546,"z":-10010,"r":200,"name":"LZ GOAL"}},
      "xco": {"name":"Niederhorn: Waterfalls and back","short":"Waterfalls and back","cls":"open","sub":"The Schynige Platte, the Staubbach falls, 31 km","solo":true,"ref":4800,"tps":[{"x":-4066,"z":-7202,"r":500,"name":"SCHYNIGE PLATTE"},{"x":-4106,"z":1,"r":400,"name":"STAUBBACH FALLS"}],"goal":{"x":-10546,"z":-10010,"r":200,"name":"LZ GOAL"}},
      "xcp": {"name":"Niederhorn: Three giants","short":"Three giants","cls":"open","sub":"Eiger, Mönch, Jungfrau, 48 km","solo":true,"ref":7800,"tps":[{"x":3427,"z":1373,"r":250,"name":"EIGER SUMMIT"},{"x":2829,"z":3490,"r":250,"name":"MÖNCH SUMMIT"},{"x":194,"z":5931,"r":250,"name":"JUNGFRAU SUMMIT"}],"goal":{"x":-10546,"z":-10010,"r":200,"name":"LZ GOAL"}}
    }
  },
  murren: {
    "key": "murren",
    "name": "Mürren",
    "sub": "Swiss Alps · 5,590 ft · 2,780 ft AGL",
    "tag": "JUNGFRAU REGION · SWITZERLAND",
    "blurb": "The Lauterbrunnen valley in the Bernese Oberland: a trench a kilometre wide between walls up to 800 m high, with waterfalls down both. You run down the meadow of Wurmegg above Mürren, as the pilots there do, and 600 m out the ground is gone: the wall, with the Eiger, Mönch and Jungfrau across the valley. The air that climbs the sunlit wall carries you up. The landing field lies at its foot, beside the cable car station.",
    "credit": "Mountains, air photos, buildings: © swisstopo · Land cover: ESA WorldCover 2021",
    "only": ["free","xc","xs2","xco","xcp"],
    "feature": "jungfrau",
    "cloudBase": 4600,
    "start": {"x":-5567,"z":3798},
    "xcTasks": {
      "xc": {"name":"Mürren: Waterfall wall","short":"Waterfall wall","cls":"sport","sub":"The Staubbach falls, Stechelberg, 11 km","solo":true,"ref":1500,"tps":[{"x":-4106,"z":1,"r":400,"name":"STAUBBACH FALLS"},{"x":-4528,"z":5228,"r":400,"name":"STECHELBERG"}],"goal":{"x":-4442,"z":3802,"r":200,"name":"LZ GOAL"}},
      "xs2": {"name":"Mürren: Up the Schilthorn","short":"Up the Schilthorn","cls":"sport","sub":"Birg, the Schilthorn, 9 km","solo":true,"ref":2400,"tps":[{"x":-7860,"z":3180,"r":400,"name":"BIRG"},{"x":-9608,"z":3699,"r":400,"name":"SCHILTHORN"}],"goal":{"x":-4442,"z":3802,"r":200,"name":"LZ GOAL"}},
      "xco": {"name":"Mürren: Round the Eiger","short":"Round the Eiger","cls":"open","sub":"Kleine Scheidegg, round the Eiger, 18 km","solo":true,"ref":2700,"tps":[{"x":36,"z":564,"r":500,"name":"KLEINE SCHEIDEGG"},{"x":3427,"z":1373,"r":1500,"name":"EIGER"}],"goal":{"x":-4442,"z":3802,"r":200,"name":"LZ GOAL"}},
      "xcp": {"name":"Mürren: Three giants","short":"Three giants","cls":"open","sub":"Eiger, Mönch, Jungfrau, 20 km","solo":true,"ref":4800,"tps":[{"x":3427,"z":1373,"r":250,"name":"EIGER SUMMIT"},{"x":2829,"z":3490,"r":250,"name":"MÖNCH SUMMIT"},{"x":194,"z":5931,"r":250,"name":"JUNGFRAU SUMMIT"}],"goal":{"x":-4442,"z":3802,"r":200,"name":"LZ GOAL"}}
    }
  },
  schilthorn: {
    "key": "schilthorn",
    "name": "Schilthorn",
    "sub": "Swiss Alps · 9,720 ft · 6,900 ft AGL",
    "tag": "JUNGFRAU REGION · SWITZERLAND",
    "blurb": "The Schilthorn, 2,970 m, above Mürren. The launch is short and stony: a few steps off the summit and the scree falls away under you, with the Eiger, Mönch and Jungfrau in a row across the valley. You glide down past the Birg and over the terrace of Mürren, and then the ground drops away again: the Lauterbrunnen wall, with the landing field at its foot, 2,100 m under the launch.",
    "credit": "Mountains, air photos, buildings: © swisstopo · Land cover: ESA WorldCover 2021",
    "only": ["free","xc","xs2","xco","xcp"],
    "feature": "jungfrau",
    "cloudBase": 4600,
    "start": {"x":-9588,"z":3714.5},
    "xcTasks": {
      "xc": {"name":"Schilthorn: Down to the valley","short":"Down to the valley","cls":"sport","sub":"Birg, Mürren, Gimmelwald, 7 km","solo":true,"ref":900,"tps":[{"x":-7860,"z":3180,"r":400,"name":"BIRG"},{"x":-5197,"z":3487,"r":400,"name":"MÜRREN"},{"x":-5296,"z":4921,"r":400,"name":"GIMMELWALD"}],"goal":{"x":-4442,"z":3802,"r":200,"name":"LZ GOAL"}},
      "xs2": {"name":"Schilthorn: Waterfall wall","short":"Waterfall wall","cls":"sport","sub":"Mürren, the Staubbach falls, 12 km","solo":true,"ref":1200,"tps":[{"x":-5197,"z":3487,"r":400,"name":"MÜRREN"},{"x":-4106,"z":1,"r":400,"name":"STAUBBACH FALLS"}],"goal":{"x":-4442,"z":3802,"r":200,"name":"LZ GOAL"}},
      "xco": {"name":"Schilthorn: Across to Männlichen","short":"Across to Männlichen","cls":"open","sub":"Männlichen, Kleine Scheidegg, 20 km","solo":true,"ref":2400,"tps":[{"x":-1740,"z":-3120,"r":500,"name":"MÄNNLICHEN"},{"x":36,"z":564,"r":500,"name":"KLEINE SCHEIDEGG"}],"goal":{"x":-4442,"z":3802,"r":200,"name":"LZ GOAL"}},
      "xcp": {"name":"Schilthorn: Three giants","short":"Three giants","cls":"open","sub":"Jungfrau, Mönch, Eiger, 24 km","solo":true,"ref":5700,"tps":[{"x":194,"z":5931,"r":250,"name":"JUNGFRAU SUMMIT"},{"x":2829,"z":3490,"r":250,"name":"MÖNCH SUMMIT"},{"x":3427,"z":1373,"r":250,"name":"EIGER SUMMIT"}],"goal":{"x":-4442,"z":3802,"r":200,"name":"LZ GOAL"}}
    }
  },
  mannlichen: {
    "key": "mannlichen",
    "name": "Männlichen",
    "sub": "Swiss Alps · 7,270 ft · 4,140 ft AGL",
    "tag": "JUNGFRAU REGION · SWITZERLAND",
    "blurb": "Männlichen, the grass ridge between Lauterbrunnen and Grindelwald. You run down the meadow by the lift station, 2,215 m, toward Grindelwald, with the Wetterhorn ahead and the north face of the Eiger, 1,800 m of dark rock, to your right. The landing field is at Grund on the floor of the Grindelwald valley, 7 km out and 1,260 m down: into the wind that is a long glide, so use the lift of the slope and the thermals on the way.",
    "credit": "Mountains, air photos, buildings: © swisstopo · Land cover: ESA WorldCover 2021",
    "only": ["free","xc","xs2","xco","xcp"],
    "feature": "jungfrau",
    "cloudBase": 4600,
    "start": {"x":-1386,"z":-2560},
    "xcTasks": {
      "xc": {"name":"Männlichen: Eiger north wall","short":"Eiger north wall","cls":"sport","sub":"Kleine Scheidegg, the Eiger north wall, 11 km","solo":true,"ref":1800,"tps":[{"x":36,"z":564,"r":500,"name":"KLEINE SCHEIDEGG"},{"x":3200,"z":300,"r":400,"name":"EIGER NORTH WALL"}],"goal":{"x":5310,"z":-3290,"r":200,"name":"LZ GOAL"}},
      "xs2": {"name":"Männlichen: Grindelwald valley","short":"Grindelwald valley","cls":"sport","sub":"Grindelwald, Pfingstegg, 11 km","solo":true,"ref":1500,"tps":[{"x":6165,"z":-3838,"r":400,"name":"GRINDELWALD"},{"x":7276,"z":-2735,"r":400,"name":"PFINGSTEGG"}],"goal":{"x":5310,"z":-3290,"r":200,"name":"LZ GOAL"}},
      "xco": {"name":"Männlichen: Schilthorn and back","short":"Schilthorn and back","cls":"open","sub":"The Schilthorn, Kleine Scheidegg, 27 km","solo":true,"ref":3300,"tps":[{"x":-9608,"z":3699,"r":400,"name":"SCHILTHORN"},{"x":36,"z":564,"r":500,"name":"KLEINE SCHEIDEGG"}],"goal":{"x":5310,"z":-3290,"r":200,"name":"LZ GOAL"}},
      "xcp": {"name":"Männlichen: Three giants","short":"Three giants","cls":"open","sub":"Eiger, Mönch, Jungfrau, 23 km","solo":true,"ref":4800,"tps":[{"x":3427,"z":1373,"r":250,"name":"EIGER SUMMIT"},{"x":2829,"z":3490,"r":250,"name":"MÖNCH SUMMIT"},{"x":194,"z":5931,"r":250,"name":"JUNGFRAU SUMMIT"}],"goal":{"x":5310,"z":-3290,"r":200,"name":"LZ GOAL"}}
    }
  }
});
// A site behind a switch (its feature: SW.FEAT, src/util/util.js) is on the menu only where that switch is on.
for (const [key, site] of Object.entries(SW.worlds)) if (site.feature && !(SW.FEAT || {})[site.feature]) delete SW.worlds[key];
