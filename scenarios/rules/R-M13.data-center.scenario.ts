import { scenario } from '@/scenario';

export default scenario({
  name: 'data-center',
  seed: 7313,
  about: 'A data center of three tiles by three, six storeys of marble, among houses, with a temple and a keep to stand beside; an L-shaped one behind.',
  build(b) {
    b.fill('marble', 19, 18, 21, 20, { floors: 6 });
    b.plaza(17, 21, 23, 23);
    b.house(16, 22, { color: 3 });
    b.house(24, 21, { color: 2, floors: 2 });
    b.house(24, 23, { color: 5 });
    b.stack('tree', 17, 19).stack('tree', 23, 18);
    // Not a square: an L of ten tiles.
    b.fill('marble', 27, 16, 30, 17, { floors: 6, color: 3 }).fill('marble', 27, 18, 27, 19, { floors: 6, color: 3 });
  },
  cameras: [
    // The preview opens here: close enough for faces and placards.
    { name: 'protest', yaw: 25, pitch: 24, zoom: 10, target: [20.5, 0.9, 21.7] },
    { name: 'front', yaw: 28, pitch: 26, zoom: 4.2, target: [20.5, 2.4, 20.5] },
    { name: 'roof', yaw: 205, pitch: 52, zoom: 6, target: [20.5, 4.6, 19.5] },
    { name: 'street', yaw: 12, pitch: 14, zoom: 9, target: [20.5, 0.9, 21.6] },
    { name: 'both', yaw: 40, pitch: 30, zoom: 2.4, target: [24, 2, 19.5] },
  ],
  expect(_shape, _dressing, check) {
    check.role(19, 1, 18, 'data-center');
    check.role(27, 1, 16, 'data-center');
    check.hasActor({ type: 'data-center' });
  },
});
