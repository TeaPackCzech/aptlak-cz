import './final-theme.css';
// Each section clips its own still Studio background.
for (const section of document.querySelectorAll<HTMLElement>('.hero, .process, .content-section')) {
 const backdrop = document.createElement('div');
 backdrop.className = 'design-backdrop'; backdrop.setAttribute('aria-hidden', 'true');
 const art = document.createElement('div'); art.className = 'design-backdrop-art';
 backdrop.append(art); section.prepend(backdrop);
}
// A short viewport can scroll through the complete process panel before its
// lower edge pins, so the controls never become unreachable below the screen.
const processPanel = document.querySelector<HTMLElement>('.process-sticky');
if (processPanel) {
 const fitPanel = () => processPanel.style.setProperty('--process-sticky-top', `${Math.min(0, innerHeight - processPanel.offsetHeight)}px`);
 new ResizeObserver(fitPanel).observe(processPanel);
 window.addEventListener('resize', fitPanel, {passive:true});
 fitPanel();
}
import './phone-layout';

import './map-colors';
