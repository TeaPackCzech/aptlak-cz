import './phone-layout.css';
import { phoneLayout, setMenu } from './header';

// Only phones share the film caption and partner controls in one compact row.
const caption = document.querySelector<HTMLElement>('.hero-object-label')!;
const home = document.createComment('Film caption position for tablet and desktop');
caption.before(home);
const partnerHeading = document.querySelector<HTMLElement>('.partners-heading')!;
function syncPhoneLayout() {
 setMenu(false);
 if (phoneLayout.matches) partnerHeading.insertBefore(caption, partnerHeading.querySelector('.partners-controls'));
 else home.after(caption);
}
phoneLayout.addEventListener('change', syncPhoneLayout);
syncPhoneLayout();
