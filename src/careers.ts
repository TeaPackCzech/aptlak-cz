import './style.css';
import './final-theme.css';
import './phone-layout.css';
import './header';
import './careers.css';

import {getVacancies,node} from './vacancies';
const list=document.querySelector<HTMLElement>('.careers-list')!;
async function loadJobs() {
 try {
  const jobs=await getVacancies();
  const items=jobs.map((job,index)=>{
   const article=node('article',undefined,'job');
   const titleId='job-'+job.id;
   article.setAttribute('aria-labelledby',titleId);
   const number=node('span',String(index+1).padStart(2,'0'),'job-index');number.setAttribute('aria-hidden','true');
   const copy=node('div',undefined,'job-copy');
   const title=node('h2',job.title);title.id=titleId;
   const description=node('p',job.detail);description.style.whiteSpace='pre-line';
   copy.append(title,description);
   const actions=node('div',undefined,'job-actions');
   const call=node('a','Zavolejte nám','button blue job-call');call.href='tel:+420777205171';call.setAttribute('aria-label',`Zavolejte nám — pozice ${job.title}`);
   const message=node('a','Nechte nám vzkaz','button blue job-message');message.href=`/?kontakt=volna-mista&pozice=${encodeURIComponent(job.id)}#kontakt`;message.setAttribute('aria-label',`Nechte nám vzkaz — pozice ${job.title}`);
   for(const link of [call,message]){const arrow=node('span','↗');arrow.setAttribute('aria-hidden','true');link.append(arrow);}
   actions.append(call,message);article.append(number,copy,actions);return article;
  });
  list.replaceChildren(...(items.length?items:[node('p','Aktuálně nemáme vypsané žádné volné pozice.','jobs-notice')]));
 }catch(error){
  const notice=node('p',error instanceof Error?error.message:'Nabídku se nepodařilo načíst.','jobs-notice');
  const retry=node('button','Zkusit znovu','button blue');retry.type='button';retry.addEventListener('click',()=>void loadJobs());list.replaceChildren(notice,retry);
 }
}
void loadJobs();
