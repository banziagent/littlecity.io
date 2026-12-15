// Vocabulary of Empire's barracks (Stage 5a, chapter 6 "Across the water, and the Red Sails"; pieces owner),
// (src/rules/roles/R-K04.barracks.rule.ts), in Free build too since 1.1, its soldiers drilling there
// (src/life/lights/pieces/drill.system.ts). Types only: see src/core/vocab.ts,
// "HOW TO EXTEND IT".

import '@/core/vocab';

declare module '@/core/vocab' {
  interface RoleVocab {
    // R-K04: a long house, one square wide and three or more long, with a fenced yard of bare ground along its
    // whole length. In Empire scenery since Slice 03 cut the squads it trained.
    'barracks': 'house';
  }
  interface PropVocab {
    // K11: the barracks' fixed things. Frames: a floor slot; things against a wall stand at the slot by it, +Z
    // away from the wall (out of the house); the ground and the target on the yard's squares, +Z as `face`.
    'barracks': true;
    'barracks/ground': true; //     packed earth over one square of the drill yard, a chalked line of the ranks
    'barracks/target': true; //     a straw man on a post, arms out, a red ring on his chest
    'barracks/banner': true; //     a tall pole in a corner of the yard by the house, the empire's banner on it
    'barracks/shields': true; //    round shields hung on the front wall, two to a square, the empire's colour and white
    'barracks/spear-rack': true; // a rack of spears standing against the wall beside the main door
    'barracks/back-door': true; //  a plank door in the yard's wall of the house, a step before it
    'barracks.color': number; //    the empire's colour (the Flag's palette index)
    'barracks.look': number; //     shields: which of the pair is in the empire's colour
  }
}
