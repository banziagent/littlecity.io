// The barracks' fixed things (K11; Empire only, pieces owner): the drill yard's earth, the straw target, the banner,
// the shields on the front wall, the spear rack and the back door, drawn by ./barracks.ts. Frames as K11 places them.

import { definePart } from '@/gen/api';
import { drawBarracksProp } from './barracks';

export default definePart({
  prop: 'barracks',
  build(item, ctx) {
    const b = ctx.mesh();
    const look = Math.abs(Math.round(Number(item.params?.look ?? Math.floor(ctx.rand('look') * 8))));
    drawBarracksProp(b, item.variant, Number(item.params?.color ?? 0), look, ctx.rand('seed') * 100);
    return { mesh: b.build() };
  },
});
