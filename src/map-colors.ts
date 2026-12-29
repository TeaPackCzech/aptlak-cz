import './map-colors.css';
const colors = ['modra', 'zluta', 'zelena', 'cervena', 'mapy'] as const;
type MapColor = typeof colors[number];
const section = document.querySelector<HTMLElement>('.locations')!;
const buttons = [...section.querySelectorAll<HTMLButtonElement>('[data-map-color]')];
const maps = [...section.querySelectorAll<HTMLImageElement>('.location-map img')];
const liveMaps = [...section.querySelectorAll<HTMLElement>('.location-live')];
const hints = [...section.querySelectorAll<HTMLElement>('.map-route-hint, .location-notes')];
const places = ['borova', 'policka'];
function selectColor(color: MapColor, updateUrl = false) {
 const real = color === 'mapy';
 section.dataset.mapColor = color;
 buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mapColor === color)));
 maps.forEach((map, index) => {
  map.closest<HTMLElement>('.location-map')!.hidden = real;
  if (!real) map.src = `/maps/aptlak-${places[index]}${color === 'modra' ? '' : '-' + color}.svg`;
 });
 liveMaps.forEach(container => {
  container.hidden = !real;
  const frame = container.querySelector<HTMLIFrameElement>('iframe')!;
  // No external map request until the visitor chooses Mapy.com.
  if (real && !frame.hasAttribute('src')) frame.src = frame.dataset.src!;
 });
 hints.forEach(hint => { hint.hidden = real; });
 if (updateUrl) {
  const url = new URL(location.href);
  if (color === 'modra') url.searchParams.delete('mapa'); else url.searchParams.set('mapa', color);
  history.replaceState(null, '', url);
 }
}
buttons.forEach(button => button.addEventListener('click', () => selectColor(button.dataset.mapColor as MapColor, true)));
selectColor('mapy');
