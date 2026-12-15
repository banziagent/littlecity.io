// Vocabulary of Empire's working yards (Stage 4, chapter 5 "The town works"; pieces owner). Little City 1.1
// brings only the Monument's role to Free build; the sawpit and the quarry (lights/main) stay Empire's.
// Types only: see src/core/vocab.ts, "HOW TO EXTEND IT".

import '@/core/vocab';

declare module '@/core/vocab' {
  interface RoleVocab {
    // R-K03: every Monument (the Empire's special piece) is a monument.
    'monument': 'monument';
  }
}
