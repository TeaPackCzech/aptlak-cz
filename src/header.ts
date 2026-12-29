import './contacts.css';
import './navigation.css';

const header = document.querySelector<HTMLElement>('.header')!;
const nav = header.querySelector<HTMLElement>('nav')!;
export const phoneLayout = matchMedia('(max-width:600px), (max-width:950px) and (max-height:500px) and (pointer:coarse)');
const toggle = document.createElement('button');
toggle.type = 'button';
toggle.className = 'phone-menu-toggle';
toggle.setAttribute('aria-label', 'Otevřít menu');
toggle.setAttribute('aria-expanded', 'false');
nav.id = 'main-navigation';
toggle.setAttribute('aria-controls', nav.id);
toggle.innerHTML = '<svg class="menu-open-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg><svg class="menu-close-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>';
header.insertBefore(toggle, nav);
export function setMenu(open: boolean, restoreFocus = false) {
 const expanded = open && phoneLayout.matches;
 toggle.setAttribute('aria-expanded', String(expanded));
 toggle.setAttribute('aria-label', expanded ? 'Zavřít menu' : 'Otevřít menu');
 nav.classList.toggle('is-phone-open', expanded);
 if (restoreFocus) toggle.focus();
}
toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
nav.addEventListener('click', event => { if ((event.target as Element).closest('a')) setMenu(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setMenu(false, true); });
document.addEventListener('click', event => { if (!header.contains(event.target as Node)) setMenu(false); });

phoneLayout.addEventListener('change', () => setMenu(false));
