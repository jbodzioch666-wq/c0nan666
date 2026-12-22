/* DEPTHCRAWL AFK - house3d.js: the hero's house as a 3D place (places3d.js). A plain room for now: the framework's test place. */
(function () {
  'use strict';
  if (!window.AFKPlaces) return;
  var D = window.AFK_DATA, IDS = D.ROOM_IDS, W = 2.1, spots = {};
  IDS.forEach(function (id, i) { spots[id] = { cam: { x: i * W, y: 1.0, z: 3, tx: i * W, ty: 0.55, tz: -0.6 }, fit: [2.1, 1.3], stand: { x: i * W, z: 0, yaw: 0.2 } }; });
  window.AFKPlaces.add('house', {
    name: 'your house', first: 'hearth', order: IDS, spots: spots, home: true, stand: { x: 0, z: 0, yaw: 0.2 }, aisle: 0.3,
    look: { fog: 0x14100c, near: 4, far: 16 },
    light: { hemi: [0xdcd4c8, 0x2a2018, 0.5], key: [0xffe0b8, 0.7], rim: [0xa8b8e0, 0.5], torch: 0.3, sun: 0.4 },
    label: function (id, d) { return D.ROOMS[id].name + ' ' + (d ? d.rooms[id] || 0 : 0) + ' / ' + D.ROOMS[id].max; },
    build: function* (K, P) {
      var fl = K.mat('dungeon', 'floor', { vc: true }); yield; var wl = K.mat('castle', 'wall', { vc: true }); yield;
      K.ground({ mat: fl, x0: -3, x1: 13 * W, z0: -2, z1: 3 }); K.wall({ mat: wl, x0: -3, x1: 13 * W, z: -2, h: 1.5 }); yield;
      IDS.forEach(function (id, i) { P.lamp(i * W, 0.9, -1.2, 0xffa050, 1.6, 3, 0.2); }); 
    },
    sync: function (P, d) { IDS.forEach(function (id, i) { P.once(id, function () { P.furn('ltable', { x: i * W + 0.5, z: -1.2, contact: true }); }); }); }
  });
})();
