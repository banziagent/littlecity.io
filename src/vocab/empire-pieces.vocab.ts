// Vocabulary of Empire's two pieces, Cannon and Flag (design 7; pieces owner). Types only: see
// src/core/vocab.ts, "HOW TO EXTEND IT".

import '@/core/vocab';

declare module '@/core/vocab' {
  interface RoleVocab {
    // R-C01: every cannon is a cannon; the role is what the almanac proves.
    'cannon': 'cannon';
    // R-C02: every Flag is the empire's flagstaff.
    'flagstaff': 'flag';
  }
  interface TagVocab {
    // R-C01: where a cannon's muzzle points at rest, in sixteenths of a turn clockwise from north
    // (aim:0 north, −z; aim:4 east; aim:8 south; aim:12 west): toward the nearest open sea.
    'aim:0': true;
    'aim:1': true;
    'aim:2': true;
    'aim:3': true;
    'aim:4': true;
    'aim:5': true;
    'aim:6': true;
    'aim:7': true;
    'aim:8': true;
    'aim:9': true;
    'aim:10': true;
    'aim:11': true;
    'aim:12': true;
    'aim:13': true;
    'aim:14': true;
    'aim:15': true;
  }
  interface SocketVocab {
    // R-C01: the cannon's muzzle at rest; +Z out of the bore. The cannon generator supplies the frame.
    // Smoke and the ball leave from here (src/life/cannon/guns.ts).
    'cannon-muzzle': true;
    // R-C02: the top of the Flag's pole; +Y up.
    'flag-top': true;
  }
}
