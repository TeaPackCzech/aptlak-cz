import './partners.css';
import './mobile-compact.css';
import { partnerWindow } from './partner-sequence.mjs';
import { partnerTrack } from './partner-track.mjs';

const section = document.querySelector<HTMLElement>('.partners')!;
const originals = [...section.querySelectorAll<HTMLElement>('.partner-slide')];
const brands = originals.map(slide => slide.dataset.brand!);
const list = section.querySelector<HTMLElement>('.partners-list')!;
const pauseButton = section.querySelector<HTMLButtonElement>('.partners-pause')!;
const previousButton = section.querySelector<HTMLButtonElement>('.partners-previous')!;
const nextButton = section.querySelector<HTMLButtonElement>('.partners-next')!;
const portrait = matchMedia('(orientation: portrait)');
const phone = matchMedia('(max-width:600px), (max-width:950px) and (max-height:500px) and (pointer:coarse)');
const completeLogos = () => portrait.matches || phone.matches;
const slotCount = () => phone.matches ? 3 : 5;
const msPerLogo = 3500;
const durationMs = originals.length * msPerLogo;
let current = 0;
let announced = -1;
let frame = 0;
let visible = false;
let paused = false;
let loop: Animation | undefined;

// Repeated head logos meet the first frame at the exact loop boundary.
// These visual copies stay unnamed and inert for assistive technology.
partnerTrack(brands, 5).slice(originals.length).forEach(brand => {
  const clone = originals.find(slide => slide.dataset.brand === brand)!.cloneNode(true) as HTMLElement;
  clone.dataset.clone = 'true';
  clone.setAttribute('aria-hidden', 'true');
  clone.setAttribute('inert', '');
  clone.querySelector('img')!.alt = '';
  list.append(clone);
});
const slides = [...list.querySelectorAll<HTMLElement>('.partner-slide')];
const offset = (index: number) => `translateX(-${index * 100 / slides.length}%)`;
const manualMotion = () => document.documentElement.hasAttribute('data-reduced-motion');
const canRun = () => !manualMotion() && visible && !document.hidden && !paused;

function loopIndex() {
  const time = typeof loop?.currentTime === 'number' ? loop.currentTime : current * msPerLogo;
  return Math.floor((time % durationMs) / msPerLogo);
}

function announceWindow(index: number) {
  current = index;
  if (announced === current) return;
  announced = current;
  const active = partnerWindow(brands, current, slotCount());
  originals.forEach(slide => slide.setAttribute('aria-hidden', String(!active.includes(slide.dataset.brand!))));
  section.dataset.activeLogos = active.join('|');
}

function followLoop() {
  announceWindow(loopIndex());
  frame = requestAnimationFrame(followLoop);
}

function sync() {
  cancelAnimationFrame(frame);
  const manual = manualMotion();
  if (manual) {
    if (loop) {
      announceWindow(loopIndex());
      loop.cancel();
      loop = undefined;
    }
    list.style.transform = offset(current);
  } else {
    if (!loop) {
      // On portrait screens, fade between whole-logo windows. Movement happens
      // only while transparent, so no readable logo is cut by the viewport edge.
      const keyframes: Keyframe[] = completeLogos() ? originals.flatMap((_, index) => [
        { offset: index / originals.length, transform: offset(index), opacity: 0 },
        { offset: (index + .06) / originals.length, transform: offset(index), opacity: 1 },
        { offset: (index + .9) / originals.length, transform: offset(index), opacity: 1 },
        { offset: (index + .96) / originals.length, transform: offset(index), opacity: 0 },
        { offset: (index + 1) / originals.length, transform: offset(index + 1), opacity: 0 },
      ]) : [
        { transform: offset(0) },
        { transform: offset(originals.length) },
      ];
      loop = list.animate(keyframes, { duration: durationMs, iterations: Infinity, easing: 'linear' });
      loop.pause();
      loop.currentTime = (current + (completeLogos() ? .3 : 0)) * msPerLogo;
    }
    announceWindow(loopIndex());
    if (canRun()) {
      loop.play();
      frame = requestAnimationFrame(followLoop);
    } else {
      loop.pause();
    }
  }
  section.classList.toggle('is-manual', manual);
  section.classList.toggle('is-paused', !canRun());
  pauseButton.hidden = manual;
  previousButton.hidden = !manual;
  nextButton.hidden = !manual;
}

function move(direction: number) {
  announceWindow((current + direction + originals.length) % originals.length);
  list.style.transform = offset(current);
}

slides.forEach(slide => { slide.style.flex = `0 0 ${100 / slides.length}%`; });
function resizeTrack() {
  if (loop) { current = loopIndex(); loop.cancel(); loop = undefined; }
  announced = -1;
  list.style.width = `${slides.length * 100 / slotCount()}%`;
  section.dataset.slots = String(slotCount());
  sync();
}
section.classList.add('js-ready');
resizeTrack();
pauseButton.addEventListener('click', () => {
  paused = !paused;
  if (paused && loop && completeLogos()) loop.currentTime = (loopIndex() + .3) * msPerLogo;
  pauseButton.setAttribute('aria-pressed', String(paused));
  pauseButton.setAttribute('aria-label', paused ? 'Spustit střídání log' : 'Pozastavit střídání log');
  pauseButton.textContent = paused ? 'Spustit' : 'Pozastavit';
  sync();
});
previousButton.addEventListener('click', () => move(-1));
nextButton.addEventListener('click', () => move(1));
document.addEventListener('visibilitychange', sync);
portrait.addEventListener('change', resizeTrack);
phone.addEventListener('change', resizeTrack);
new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-reduced-motion'] });
new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); }, { threshold: .15 }).observe(section);
sync();
