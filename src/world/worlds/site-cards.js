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
  "src/world/worlds/open-data/lookout-detail.js": 480104,
  "src/world/worlds/open-data/cloudland-detail.js": 419262,
  "src/world/worlds/open-data/covenant-detail.js": 53228,
  "src/world/worlds/open-data/pointpark-detail.js": 95048,
  "src/world/worlds/open-data/backl-detail.js": 149821,
  "src/world/worlds/open-data/backs-detail.js": 44357,
  "src/world/worlds/open-data/backm-detail.js": 37105,
  "src/world/worlds/open-data/backn-detail.js": 68899,
  "src/world/worlds/lookout.js": 136640,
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
  "src/world/worlds/hensons-site.js": 16889,
  "src/world/worlds/hensons.js": 53141,
  "src/world/worlds/joined.js": 5693,
  "src/world/worlds/valley-thermals.js": 13655,
  "src/world/worlds/florida-data.js": 1480389,
  "src/world/worlds/florida-air.js": 12922,
  "src/world/worlds/florida.js": 21954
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
    "only": ["free","xc","xs2","xco","xcp","xcs"],
    "feature": "florida",
    "towOnly": true,
    "cloudBase": 2286,
    "start": {"x":-33,"z":-470},
    "xcTasks": {
      "xc": {"name":"Florida: Down 33 and back","short":"Down 33 and back","sub":"Seminole-Lake Gliderport, 29 km","solo":true,"ref":3000,"tps":[{"x":885,"z":14195,"r":1000,"name":"SEMINOLE-LAKE"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xs2": {"name":"Florida: Clermont and 474","short":"Clermont and 474","sub":"Clermont, Highways 33 and 474, 46 km","solo":true,"ref":4500,"tps":[{"x":7812,"z":-2326,"r":1000,"name":"CLERMONT"},{"x":2289,"z":17507,"r":1200,"name":"HWY 33 AND 474"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xco": {"name":"Florida: Round the Green Swamp","short":"Round the Green Swamp","sub":"Highways 33 and 474, Dean Still Road, Highways 98 and 471, Lacoochee, Tarrytown, 117 km","solo":true,"ref":9000,"tps":[{"x":2289,"z":17507,"r":1200,"name":"HWY 33 AND 474"},{"x":2404,"z":31431,"r":1500,"name":"DEAN STILL"},{"x":-20492,"z":31722,"r":1500,"name":"HWY 98 AND 471"},{"x":-31846,"z":7588,"r":1500,"name":"LACOOCHEE"},{"x":-20409,"z":-2326,"r":1500,"name":"TARRYTOWN"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xcp": {"name":"Florida: The east side","short":"The east side","sub":"Highway 27, Polk City, 94 km","solo":true,"ref":7500,"tps":[{"x":18429,"z":31050,"r":1500,"name":"HWY 27 AND DEAN STILL"},{"x":2220,"z":38976,"r":1500,"name":"POLK CITY"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}},
      "xcs": {"name":"Florida: Across the swamp","short":"Across the swamp","sub":"Tarrytown, Highways 98 and 471, 92 km","solo":true,"ref":7200,"tps":[{"x":-20409,"z":-2326,"r":1500,"name":"TARRYTOWN"},{"x":-20492,"z":31722,"r":1500,"name":"HWY 98 AND 471"}],"goal":{"x":0,"z":60,"r":400,"name":"LZ GOAL"}}
    }
  }
});
// A site behind a switch (its feature: SW.FEAT, src/util/util.js) is on the menu only where that switch is on.
for (const [key, site] of Object.entries(SW.worlds)) if (site.feature && !(SW.FEAT || {})[site.feature]) delete SW.worlds[key];
