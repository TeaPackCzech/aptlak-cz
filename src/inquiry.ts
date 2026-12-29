import {getVacancies} from './vacancies';
// Reuse the existing contact dialog and e-mail handoff for job applications.
const inquiry = document.querySelector<HTMLDialogElement>('#inquiry-dialog')!;
const form = document.querySelector<HTMLFormElement>('#inquiry-form')!;
const service = form.querySelector<HTMLSelectElement>('[name="service"]')!;
const message = form.querySelector<HTMLTextAreaElement>('[name="message"]')!;
const title = inquiry.querySelector<HTMLElement>('#inquiry-title')!;
const eyebrow = inquiry.querySelector<HTMLElement>('.eyebrow')!;
const messageLabel = document.querySelector<HTMLElement>('#inquiry-message-label')!;
const serviceLabel = document.querySelector<HTMLElement>('#inquiry-service-label')!;
const note = document.querySelector<HTMLElement>('#form-note')!;
const original = {title:title.textContent, eyebrow:eyebrow.textContent, label:messageLabel.textContent, placeholder:message.placeholder};
let selectedPosition = '';
function syncCategory() {
 const jobs = service.value === 'Volná místa';
 title.textContent = jobs ? 'Pojďme se domluvit.' : original.title;
 eyebrow.textContent = jobs ? 'Práce v APTLAK' : original.eyebrow;
 serviceLabel.textContent = jobs ? 'Oblast zájmu' : 'Služba';
 messageLabel.textContent = jobs ? 'Vaše zpráva' : original.label;
 message.placeholder = jobs ? 'Krátce se představte a napište nám, o jakou pozici máte zájem.' : original.placeholder;
 if (!jobs) selectedPosition = '';
}
service.addEventListener('change', syncCategory);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-inquiry]')) {
 button.addEventListener('click', () => {
  service.value = button.dataset.inquiry || 'Potřebuji poradit';
  syncCategory();
  inquiry.showModal();
 });
}
form.addEventListener('submit', event => {
 event.preventDefault();
 const data = new FormData(form);
 const jobs = data.get('service') === 'Volná místa';
 const body = `Dobrý den,\n\n${jobs ? 'mám zájem o práci v APTLAK' : 'mám zájem o službu: ' + data.get('service')}.\n\n${data.get('message')}\n\nJméno / firma: ${data.get('name')}\nE-mail: ${data.get('email')}`;
 const subject = jobs ? `Volná místa APTLAK${selectedPosition ? ' — ' + selectedPosition : ''}` : `Poptávka APTLAK — ${data.get('service')}`;
 const link = document.createElement('a');
 link.href = `mailto:karelskorpik60@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
 link.click();
 note.textContent = 'Zpráva je připravená pro vaši e-mailovou aplikaci. Pokud se neotevřela, napište přímo na karelskorpik60@gmail.com.';
});
const query = new URLSearchParams(location.search);
if (query.get('kontakt') === 'volna-mista') {
 service.value = 'Volná místa';
 syncCategory();
 inquiry.showModal();
 const positionId=query.get('pozice');
 if(positionId) void getVacancies().then(jobs=>{
  const job=jobs.find(item=>item.id===positionId);
  if(job && !message.value && service.value==='Volná místa') {
   selectedPosition=job.title;
   message.value=`Mám zájem o pozici ${selectedPosition}.\n\n`;
  }
 }).catch(()=>{note.textContent='Nabídku se nepodařilo načíst. Napište prosím název pozice do zprávy.';});
}
