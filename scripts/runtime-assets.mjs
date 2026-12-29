import registry from '../src/photo-registry.json' with {type: 'json'};
// Explicit delivery allowlist. Historical public files remain canonical source only.
export const runtimeAssets = [
  'brand/aptlak-528.png',
  'maps/aptlak-borova.svg', 'maps/aptlak-policka.svg',
  ...['borova','policka'].flatMap(place=>['zluta','zelena','cervena'].map(color=>`maps/aptlak-${place}-${color}.svg`)),
  'video/lakyrnik-silent.mp4', 'video/aptweb23-scrub.mp4', 'video/aptweb23-poster.jpg',
  'partners/tht.svg', 'partners/szdc.svg', 'partners/skoda.png', 'partners/cz-loko.png', 'partners/hzs.png',
  'partners/hobes.gif', 'partners/kobit.png', 'partners/ravensburger.jpeg', 'partners/gdk.png', 'partners/glocar.jpeg',
  'partners/dirigere.svg', 'partners/abner.svg', 'partners/msrobotics.png', 'partners/cargodesign.svg',
  'partners/zetor.png', 'partners/milacron.png', 'partners/eldis.png', 'partners/retia.svg',
  'partners/tatra.svg', 'partners/csg.svg', 'partners/karbox.png', 'partners/pars-nova.gif',
  ...registry.photos.flatMap(photo => photo.variants.map(variant => variant.path)),
];
