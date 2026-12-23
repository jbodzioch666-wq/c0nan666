/* Depthcrawl AFK - where the armour is cut out of each body for its pictures (page.js; heights are shares of the body's height, arms 0 shoulder, 1 elbow, 2 wrist).
 *   chest [lower end (0: the whole hanging garment), nothing over, sleeves up to, no legs under this (0.46)]; legs [lower end, top]; feet: up to; hands [from, to];
 *   vee, wide: skin (and a beard) is looked for at the neck from there up, so far to each side; sleeves: no bare arm; wrist: bare hand from there on (1.75), cuff: bare arm up to there; coat: an open coat, what its finish does not know goes below there; back [half width, from, to, z]: a dark sheet behind it; thigh [from, to]: bare skin on the legs; view_<slot>: its own way to lie before the camera
 *   skirt: the legs' picture is the skirt alone, no boots under it
 *   STAND { 'body:slot': body }: a look with nothing worn there: the class's next body's piece in this look's finish */
window.AFK_ICON_PARTS = {
  STAND: { 'purse1:hands': 'purse' },
  warden1: { wrist: 1.9, chest: [0.33, 0.86, 1.35], legs: [0.2, 0.56], feet: 0.225, hands: [1.25, 2.03] },
  warden: { chest: [0.55, 0.89, 1.25], legs: [0.06, 0.59], feet: 0.2, hands: [1.05, 2.1] },
  warden3: { chest: [0.55, 0.89, 1.2], legs: [0.06, 0.58], feet: 0.2, hands: [1.13, 2.05] },
  warden4: { chest: [0.55, 0.89, 1.2], legs: [0.06, 0.58], feet: 0.2, hands: [1.1, 2.05] },
  vow1: { cuff: 1.5, vee: 0.62, wide: 0.1, chest: [0.29, 0.86, 0.6], legs: [0.2, 0.55], feet: 0.225, hands: [1.32, 2.02] },
  vow: { vee: 0.62, wide: 0.13, chest: [0.5, 0.88, 0.9], legs: [0.06, 0.56], feet: 0.2, hands: [1.05, 2.0], thigh: [0.2, 0.32] },
  vow3: { cuff: 1.5, vee: 0.62, wide: 0.13, chest: [0.49, 0.88, 0.9], legs: [0.06, 0.55], feet: 0.2, hands: [1.12, 2.03], thigh: [0.2, 0.32] },
  vow4: { cuff: 1.5, vee: 0.62, wide: 0.13, chest: [0.49, 0.9, 0.9], legs: [0.06, 0.55], feet: 0.2, hands: [1.12, 2.03], thigh: [0.2, 0.32] },
  lantern1: { vee: 0.79, chest: [0.27, 0.86, 1.9], legs: [0.12, 0.57], feet: 0.13, hands: [1.1, 2.0] },
  lantern: { chest: [0.55, 0.86, 1.2], legs: [0.06, 0.59], feet: 0.2, hands: [1.1, 2.05] },
  lantern3: { vee: 0.79, chest: [0.55, 0.86, 1.2], legs: [0.06, 0.58], feet: 0.15, hands: [1.2, 2.05] },
  lantern4: { vee: 0.79, chest: [0.55, 0.89, 1.2], legs: [0.06, 0.59], feet: 0.15, hands: [1.17, 2.05] },
  stalker1: { cuff: 1.9, sleeves: 1, chest: [0.37, 0.88, 1.5], legs: [0.22, 0.62], feet: 0.24, hands: [1.72, 2.06] },
  stalker: { chest: [0.31, 0.88, 1.3], legs: [0.22, 0.6], feet: 0.24, hands: [1.12, 1.95] },
  stalker3: { chest: [0.31, 0.88, 1.3], legs: [0.22, 0.6], feet: 0.24, hands: [1.2, 2.05] },
  stalker4: { chest: [0.5, 0.88, 1.3], legs: [0.24, 0.6], feet: 0.24, hands: [1.25, 2.05] },
  purse1: { chest: [0.39, 0.88, 1.5], legs: [0.2, 0.56], feet: 0.22, hands: [1, 2] },
  purse: { chest: [0.39, 0.88, 1.6], legs: [0.13, 0.56], feet: 0.14, hands: [1.35, 2.75] },
  purse3: { chest: [0.25, 0.88, 1.3], legs: [0.2, 0.56], feet: 0.225, hands: [1.22, 2.07] },
  purse4: { coat: 0.5, chest: [0, 0.88, 1.2], legs: [0.18, 0.56], feet: 0.165, hands: [1.17, 2.07] },
  reaver1: { cuff: 1.5, chest: [0.35, 0.86, 0.35], legs: [0.17, 0.55], feet: 0.18, hands: [1.18, 2.0] },
  reaver: { cuff: 1.5, chest: [0.5, 0.9, 0.35], legs: [0.2, 0.56], feet: 0.22, hands: [1.2, 2.03] },
  reaver3: { cuff: 1.5, chest: [0.5, 0.88, 0.35], legs: [0.2, 0.56], feet: 0.22, hands: [1.2, 2.05] },
  reaver4: { cuff: 1.5, chest: [0.5, 0.88, 0.35], legs: [0.2, 0.56], feet: 0.22, hands: [1.2, 2.05] },
  pyro1: { wrist: 2, chest: [0, 0.86, 1.85], legs: [0.1, 0.56], feet: 0.11, hands: [1.4, 2.15] },
  pyro: { skirt: 1, chest: [0, 0.86, 1.3], legs: [0.1, 0.56], feet: 0.13, hands: [1.32, 2.0] },
  pyro3: { skirt: 1, chest: [0, 0.86, 1.3], legs: [0.1, 0.56], feet: 0.13, hands: [1.4, 2.03] },
  pyro4: { wrist: 9, chest: [0, 0.9, 1.85], legs: [0.1, 0.56], feet: 0.095, hands: [1.4, 2.12] },
  hex1: { chest: [0, 0.86, 1.6], legs: [0.1, 0.56], feet: 0.13, hands: [1.4, 1.98] },
  hex: { chest: [0, 0.89, 1.9], legs: [0.12, 0.56], feet: 0.14, hands: [1.3, 1.93] },
  hex3: { skirt: 1, chest: [0, 0.86, 1.9], legs: [0.1, 0.56], feet: 0.13, hands: [1.4, 1.98] },
  hex4: { coat: 0.47, back: [0.105, 0.17, 0.5, -0.045], chest: [0, 0.9, 1.2], legs: [0.1, 0.56], feet: 0.17, hands: [1.2, 2.03] }
};
