import './inquiry';
import './style.css';
import './video-modes.css';
import { clamp, processState, stages } from './process.mjs';
import { servicePhotos } from './photos.mjs';
import { escapeHtml, photoImage, renderGallery, requestGallery, setupPhotoLightbox } from './gallery-view';
import { setupGalleryMotion } from './gallery-motion';


const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
// The location link jumps directly past the long process section.
$('.location-nav').addEventListener('click', event => {
  if (event instanceof MouseEvent && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
  event.preventDefault();
  const locations = $('#kde-nas-najdete');
  locations.scrollIntoView({ behavior: 'instant', block: 'start' });
  locations.focus({ preventScroll: true });
  if (location.hash !== '#kde-nas-najdete') history.pushState(null, '', '#kde-nas-najdete');
});
const process = $('.process'), hero = $('.hero'), host = $('.scene-host');
let processMode: 'scroll' | 'loop' = 'scroll';
const heroVideo = $<HTMLVideoElement>('#hero-video');
// The system motion preference limits the 3D animation; the site motion toggle also pauses the intro film.
let videoPlayPending = false;
heroVideo.muted = true;
heroVideo.defaultMuted = true;
heroVideo.playsInline = true;
function syncHeroVideo(trustedGesture = false) {
  if (document.hidden || !inHero || manualReduced) { heroVideo.pause(); return; }
  if (!heroVideo.paused || (videoPlayPending && !trustedGesture)) return;
  heroVideo.muted = true;
  videoPlayPending = true;
  void heroVideo.play().then(() => {
    heroVideo.dataset.playback = 'playing';
    if (document.hidden || !inHero || manualReduced) heroVideo.pause();
  }).catch((error: unknown) => {
    heroVideo.dataset.playback = error instanceof DOMException ? error.name : 'blocked';
  }).finally(() => { videoPlayPending = false; });
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let manualReduced = new URLSearchParams(location.search).get('motion') === 'reduce';
// Mobile motion is enabled by default as requested; explicit controls still win.
const mobileMotion = matchMedia('(max-width: 900px), (orientation: portrait)');
let motionOverride: boolean | undefined = new URLSearchParams(location.search).has('motion') ? manualReduced : undefined;
const isReduced = () => motionOverride ?? (reduced.matches && !mobileMotion.matches);
function syncMotion() { document.documentElement.toggleAttribute('data-reduced-motion', isReduced()); $('#motion-toggle').setAttribute('aria-pressed', String(isReduced())); $('#motion-toggle').textContent = isReduced() ? 'Zapnout animace' : 'Omezit pohyb'; }
$('#motion-toggle').addEventListener('click', () => { motionOverride = !isReduced(); manualReduced = motionOverride; syncMotion(); syncHeroVideo(); dirty = true; schedule(); });
syncMotion();
const tabs = $$<HTMLButtonElement>('[data-stage]');
const progressBar = $('#process-progress'), stageNumber = $('#stage-number'), stageTitle = $('#stage-title');
const stageDescription = $('#stage-description'), stageTag = $('#stage-tag'), processCopy = $('.process-copy');
let previousProgress = -1, sceneHidden: boolean | undefined, processEntered: boolean | undefined, scrollFrame = 0;
let targetProgress = 0, currentProgress = 0, active = -1, inHero = true, onScreen = true;
let dirty = true, previousTime = 0, animationFrame = 0;
let regionStart = 0, regionLength = 1, regionEnd = 1;
function measure() { regionStart = process.offsetTop; regionLength = process.offsetHeight - innerHeight; regionEnd = regionStart + process.offsetHeight; updateScroll(); }
function updateScroll() {
  const y = scrollY;
  if (y > 0 && y + innerHeight >= regionStart - 160) attachProcessSource();
  inHero = y < regionStart - innerHeight * .2;
  const pastScene = y > regionEnd - innerHeight * .2;
  onScreen = !pastScene;
  const hidden = pastScene || inHero;
  if (sceneHidden !== hidden) {
    sceneHidden = hidden;
    host.classList.toggle('is-hidden', hidden);
    host.setAttribute('aria-hidden', String(hidden));
    dirty = true;
  }
  if (processEntered !== !inHero) {
    processEntered = !inHero;
    document.body.classList.toggle('in-process', processEntered);
    syncHeroVideo();
  }
  const nextProgress = clamp((y - regionStart) / Math.max(1, regionLength), 0, 1) * 4;
  if (targetProgress !== nextProgress) { targetProgress = nextProgress; dirty = true; }
  if (processMode === 'loop') syncLoopPlayback();
  if (dirty && onScreen) schedule();
}
function setCopy(progress: number) {
  const state = processState(progress), next = state.stage;
  if (previousProgress !== progress) {
    progressBar.style.transform = `scaleX(${progress / 4})`;
    previousProgress = progress;
  }
  if (active === next) return;
  active = next;
  const info = stages[next];
  stageNumber.textContent = `${String(next).padStart(2, '0')} / 04`;
  stageTitle.innerHTML = info.title;
  stageDescription.textContent = info.description;
  stageTag.textContent = info.tag;
  processCopy.classList.remove('change');
  requestAnimationFrame(() => processCopy.classList.add('change'));
  tabs.forEach((button, i) => button.setAttribute('aria-pressed', String(i === next)));
  host.setAttribute('aria-label', `Proměna povrchu — ${info.tag}`);
}
function schedule() { if (!animationFrame && !document.hidden) animationFrame = requestAnimationFrame(frame); }
function frame(time: number) {
  animationFrame = 0;
  if (processMode === 'loop') { syncLoopCopy(); dirty = false; return; }
  const dt = Math.min((time - previousTime) / 1000 || .016, .05); previousTime = time;
  const difference = targetProgress - currentProgress;
  currentProgress = isReduced() ? targetProgress : Math.abs(difference) < .0005 ? targetProgress : currentProgress + difference * (1 - Math.exp(-dt * 12));
  const moving = Math.abs(targetProgress - currentProgress) > .0005;
  const settling = !moving && difference !== 0;
  if (!moving) currentProgress = targetProgress;
  const animated = false;
  if (onScreen && (dirty || moving || animated || settling)) {
    setCopy(currentProgress); syncProcessVideo(currentProgress); dirty = false;
  }
  if (onScreen && (moving || animated)) schedule();
}
tabs.forEach((button, index) => button.addEventListener('click', () => {
  if (processMode === 'loop') { film.currentTime = index * 5; syncLoopCopy(); return; }
  const target = regionStart + regionLength * index / 5 + (index ? 1 : 0);
  window.scrollTo({ top: target, behavior: isReduced() ? 'instant' : 'smooth' });
}));
tabs.forEach((button, index) => button.addEventListener('keydown', event => {
  const next = event.key === 'ArrowRight' ? (index + 1) % 5 : event.key === 'ArrowLeft' ? (index + 4) % 5 : event.key === 'Home' ? 0 : event.key === 'End' ? 4 : -1;
  if (next >= 0) { event.preventDefault(); tabs[next].focus(); tabs[next].click(); }
}));
for (const event of ['loadeddata', 'canplay']) heroVideo.addEventListener(event, () => syncHeroVideo());
new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) syncHeroVideo(); }, { threshold: .1 }).observe(heroVideo);
for (const event of ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'keydown']) document.addEventListener(event, () => syncHeroVideo(true), { passive: true });
window.addEventListener('pageshow', () => syncHeroVideo());
window.addEventListener('scroll', () => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(() => { scrollFrame = 0; updateScroll(); });
}, { passive: true });
window.addEventListener('resize', measure, { passive: true });
document.addEventListener('visibilitychange', () => { syncHeroVideo(); if (document.hidden) { cancelAnimationFrame(animationFrame); animationFrame = 0; } else { previousTime = performance.now(); dirty = true; schedule(); } });
const refreshMotion = () => { syncMotion(); syncHeroVideo(); dirty = true; schedule(); };
reduced.addEventListener('change', refreshMotion);
mobileMotion.addEventListener('change', refreshMotion);
new ResizeObserver(measure).observe(hero);
new ResizeObserver(() => { dirty = true; schedule(); }).observe(host);
document.documentElement.classList.add('js-ready');
const observer = new IntersectionObserver(entries => entries.forEach(entry => { entry.target.classList.toggle('visible', entry.isIntersecting); }), { threshold: .08 });
$$('.reveal').forEach(element => observer.observe(element));

const openPhoto = setupPhotoLightbox($<HTMLDialogElement>('#lightbox'));
const work = $('#realizace');
const refreshGalleryMotion = setupGalleryMotion($('#gallery'));
const galleryButtons = $$<HTMLButtonElement>('[data-gallery]');
galleryButtons.forEach(button => { button.disabled = true; });
$('#gallery-status').textContent = 'Načítáme fotografie…';
void requestGallery().then(data => {
  function showGallery(category: string) {
    renderGallery(work, data, category, openPhoto);
    refreshGalleryMotion();
  }
  showGallery('all');
  galleryButtons.forEach(button => {
    button.disabled = false;
    button.addEventListener('click', () => showGallery(button.dataset.gallery!));
  });
}).catch(() => {
  $('#gallery-status').textContent = 'Fotografie se nepodařilo načíst. Zkuste obnovit stránku.';
});
$$<HTMLElement>('[data-service-gallery]').forEach(strip => {
  const photos = servicePhotos(strip.dataset.serviceGallery!);
  strip.innerHTML = photos.map((photo, i) => `<button class="service-photo" data-service-photo="${i}" data-photo-id="${photo.id}" aria-label="Zvětšit: ${escapeHtml(photo.alt)}">${photoImage(photo, '(max-width: 650px) 42vw, (max-width: 1200px) 18vw, 12vw')}</button>`).join('');
  strip.querySelectorAll<HTMLButtonElement>('[data-service-photo]').forEach(button => button.addEventListener('click', () => openPhoto(photos, Number(button.dataset.servicePhoto))));
});
// Separate entrance wrappers keep inquiry/photo hover transforms independent.
const serviceObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  entry.target.classList.toggle('service-visible', entry.isIntersecting);
}), { threshold: .22, rootMargin: '0px 0px -64px 0px' });
$$<HTMLElement>('.service-row').forEach(row => { row.classList.add('service-enter-ready'); serviceObserver.observe(row); });


$$<HTMLButtonElement>('[data-close]').forEach(button => button.addEventListener('click', () => $<HTMLDialogElement>(`#${button.dataset.close}`).close()));
$$<HTMLDialogElement>('dialog').forEach(dialog => dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } }));
const film = $<HTMLVideoElement>('#process-video');
let requestedTime = 0;
let sourceAttached = false;
function attachProcessSource() {
  if (sourceAttached) return;
  sourceAttached = true;
  film.preload = 'auto';
  film.src = film.dataset.src!;
  film.load();
}
// Start fetching as the section enters the lower viewport, without competing at page startup.
const processLoader = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting) && scrollY > 0) { attachProcessSource(); processLoader.disconnect(); }
}, { rootMargin: '0px 0px -10% 0px', threshold: 0 });
processLoader.observe(process);
let priming = false;
let decoded = false;
let startupTimer = 0;
let startupWatched = false;
const loading = $('.scene-loading');
const retry = $<HTMLButtonElement>('#retry');
film.muted = true;
film.defaultMuted = true;
film.playsInline = true;
function seekLatest() {
  if (processMode === 'loop') return;
  // Decode the first frame before scrubbing: early seeks can interrupt iOS startup.
  if (!decoded || priming || film.readyState < 2 || film.seeking || !Number.isFinite(film.duration)) return;
  const time = Math.min(requestedTime, Math.max(0, film.duration - 1 / 30));
  if (Math.abs(film.currentTime - time) > 1 / 120) film.currentTime = time;
}
function offerStart(message = 'Klepnutím načtěte video a pak pokračujte posouváním.') {
  if (decoded) return;
  loading.classList.add('failed');
  $('#load-label').textContent = message;
  retry.textContent = 'Načíst video';
  retry.hidden = false;
}
function markDecoded() {
  if (film.readyState < 2) return;
  decoded = true;
  clearTimeout(startupTimer);
  loading.classList.remove('failed');
  loading.classList.add('done');
  retry.hidden = true;
}
function finishPrime() {
  if (processMode === 'loop') { priming = false; markDecoded(); return; }
  film.pause();
  priming = false;
  markDecoded();
  seekLatest();
}
function watchStartup() {
  if (decoded || startupWatched) return;
  startupWatched = true;
  // Independent of play()/IntersectionObserver, including restricted iOS playback.
  startupTimer = window.setTimeout(() => {
    priming = false;
    film.pause();
    offerStart('Klepněte pro načtení videa. Pak ho ovládáte posouváním.');
  }, 5000);
}
function primeVideo() {
  if (processMode === 'loop') { syncLoopPlayback(); return; }
  if (decoded || priming || document.hidden || inHero || host.classList.contains('is-hidden')) return;
  attachProcessSource();
  watchStartup();
  priming = true;
  // Muted inline playback unlocks decoding on iOS; stop as soon as playback actually starts.
  // This is also called synchronously from a real touch gesture for restricted playback modes.
  const attempt = film.play();
  void attempt.then(finishPrime).catch(() => { priming = false; offerStart(); });

}
function syncProcessVideo(progress: number) {
  if (processMode === 'loop') return;
  const state = processState(progress);
  requestedTime = state.videoTime;
  const stage = String(state.stage), videoTime = requestedTime.toFixed(3);
  if (host.dataset.stage !== stage) host.dataset.stage = stage;
  if (host.dataset.videoTime !== videoTime) host.dataset.videoTime = videoTime;
  if (!inHero && !host.classList.contains('is-hidden')) { primeVideo(); }
  seekLatest();
}
film.addEventListener('playing', finishPrime);
film.addEventListener('seeked', () => { if (!priming) markDecoded(); seekLatest(); });
for (const event of ['loadedmetadata', 'durationchange']) film.addEventListener(event, seekLatest);
for (const event of ['loadeddata', 'canplay']) film.addEventListener(event, () => { if (!priming) markDecoded(); seekLatest(); });
film.addEventListener('error', () => {
  decoded = false; priming = false;
  clearTimeout(startupTimer);
  loading.classList.remove('done');
  offerStart('Video se nepodařilo načíst. Klepněte pro další pokus.');
});
retry.addEventListener('click', () => {
  if (film.error) film.load();
  loading.classList.remove('failed', 'done');
  retry.hidden = true;
  priming = false;
  clearTimeout(startupTimer);
  startupWatched = false;
  primeVideo();
});
for (const event of ['touchstart', 'touchend', 'pointerdown', 'keydown'])
  document.addEventListener(event, primeVideo, {passive: true});
new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting)) primeVideo();
}, {threshold: .1}).observe(film);
window.addEventListener('pageshow', () => { markDecoded(); primeVideo(); });
// Reuse the original 26-second film; scroll and playback never drive it together.
let loopPlayPending = false;
function progressFromTime(time: number) {
 return clamp((time < 20 ? time / 5 : 4 + (time - 20) / 6) / 1.25, 0, 4);
}
function syncLoopCopy() {
 if (processMode !== 'loop') return;
 const p = progressFromTime(film.currentTime);
 setCopy(p);
 host.dataset.stage = String(processState(p).stage);
 host.dataset.videoTime = film.currentTime.toFixed(3);
}
function syncLoopPlayback() {
 if (processMode !== 'loop') return;
 if (document.hidden || inHero || host.classList.contains('is-hidden')) { film.pause(); return; }
 attachProcessSource();
 if (!film.paused || loopPlayPending) return;
 loopPlayPending = true;
 void film.play().then(() => {
  if (processMode !== 'loop' || document.hidden || inHero || host.classList.contains('is-hidden')) film.pause();
 }).catch(() => {
  loading.classList.remove('done'); loading.classList.add('failed');
  $('#load-label').textContent = 'Klepnutím spusťte video.';
  retry.textContent = 'Přehrát video'; retry.hidden = false;
 }).finally(() => { loopPlayPending = false; });
}
film.addEventListener('timeupdate', syncLoopCopy);
film.addEventListener('seeking', syncLoopCopy);
document.addEventListener('visibilitychange', syncLoopPlayback);
const modeButtons = $$<HTMLButtonElement>('[data-video-mode]');
modeButtons.forEach(button => button.addEventListener('click', () => {
 const next = button.dataset.videoMode as 'scroll' | 'loop';
 if (next === processMode) return;
 const p = progressFromTime(film.currentTime);
 processMode = next;
 clearTimeout(startupTimer); priming = false;
 film.pause(); film.loop = next === 'loop';
 process.dataset.playbackMode = next;
 modeButtons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
 $('.process-caption').textContent = next === 'loop'
  ? 'Video se přehrává automaticky ve smyčce. Výběrem kroku přejdete na danou část.'
  : 'Posouváním stránky ovládáte video od přepravy až po hotový výsledek.';
 measure();
 const top = next === 'loop' ? regionStart : regionStart + Math.max(1,regionLength) * p / 4;
 window.scrollTo({top, behavior:'instant'});
 measure();
 if (next === 'loop') { syncLoopCopy(); syncLoopPlayback(); }
 else { currentProgress = targetProgress; dirty = true; schedule(); }
}));
measure(); setCopy(0); syncProcessVideo(0);
window.addEventListener('pagehide', () => { cancelAnimationFrame(animationFrame); animationFrame = 0; });
window.addEventListener('pageshow', () => { dirty = true; measure(); schedule(); });
