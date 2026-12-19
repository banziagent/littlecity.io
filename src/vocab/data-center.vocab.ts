// The data center (R-M13, L76): a marble hall of six storeys that hums, and the town's opinion of it.

import '@/core/vocab';

declare module '@/core/vocab' {
  interface RoleVocab {
    'data-center': 'marble';
  }
  interface FeatureVocab {
    // The service door, on the ground storey: a roll-up shutter on a loading step. `left` and `right`
    // are the cells of clear ground along the wall either side of it; `deep` is 1 where that ground is two cells deep.
    'server-bay': true;
    'server-bay.left': number;
    'server-bay.right': number;
    'server-bay.deep': number;
    // One storey of a tall slot in the wall that shows the racks (storeys three to five of its column).
    'rack-slot': true;
    // The exhaust stack on the roof. Owns socket 'chimney-top' (it steams as a chimney smokes, L02).
    'exhaust-stack': true;
  }
  interface ActorVocab {
    // The service door's shutter, which life rolls up; and the address of the protest in front of it
    // (src/life/datacenter). `left`, `right`, `deep` as the bay's.
    'data-center': true;
    'data-center.left': number;
    'data-center.right': number;
    'data-center.deep': number;
  }
}
