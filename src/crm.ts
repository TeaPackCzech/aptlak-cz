import './style.css';
import './crm.css';
import {getVacancies,node} from './vacancies';
const $=<T extends HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
const status=$('#crm-status'),login=$('#crm-login'),dashboard=$('#crm-dashboard'),panel=$('#add-panel');
const loginForm=$<HTMLFormElement>('#login-form'),jobForm=$<HTMLFormElement>('#job-form');
const add=$<HTMLButtonElement>('#show-add');
async function request(action:string,method='GET',body?:unknown,id?:string) {
 const response=await fetch(`/api/vacancies?action=${action}${id?'&id='+encodeURIComponent(id):''}`,{method,credentials:'same-origin',cache:'no-store',...(method!=='GET'?{headers:{'Content-Type':'application/json','X-APT-CRM':'1'},body:JSON.stringify(body||{})}:{})});
 const data=await response.json();
 if(!response.ok){if(response.status===401&&action!=='login')showLogin();throw new Error(data.error||'Požadavek se nepodařil.');}
 return data;
}
function message(text:string,error=false){status.textContent=text;status.classList.toggle('is-error',error);}
function showLogin(){login.hidden=false;dashboard.hidden=true;panel.hidden=true;add.setAttribute('aria-expanded','false');}
function setAdding(open:boolean){panel.hidden=!open;add.setAttribute('aria-expanded',String(open));if(open)$<HTMLInputElement>('#job-form [name=title]').focus();else add.focus();}
function busy(form:HTMLElement,on:boolean){form.querySelectorAll<HTMLInputElement|HTMLButtonElement|HTMLTextAreaElement>('input,textarea,button').forEach(el=>el.disabled=on);}
async function renderJobs(){
 const jobs=await getVacancies();
 $('#crm-jobs').replaceChildren(...jobs.map(job=>{
  const article=node('article',undefined,'crm-job');article.dataset.id=job.id;
  const copy=node('div');copy.append(node('h3',job.title),node('p',job.detail));
  const remove=node('button','Smazat','crm-delete');remove.type='button';remove.setAttribute('aria-label',`Smazat pozici ${job.title}`);
  remove.addEventListener('click',async()=>{
   remove.disabled=true;message('Mažeme pozici…');
   try{await request('jobs','DELETE',{},job.id);await renderJobs();message('Pozice byla smazána.');}
   catch(error){message(error instanceof Error?error.message:'Smazání se nepodařilo.',true);remove.disabled=false;}
  });
  article.append(copy,remove);return article;
 }));
 if(!jobs.length)$('#crm-jobs').append(node('p','Zatím tu nejsou žádné pozice. Přidejte první.','crm-empty'));
}
async function showDashboard(){await renderJobs();login.hidden=true;dashboard.hidden=false;message('Změny pozic se zobrazují přímo na veřejné stránce Volná místa.');}
loginForm.addEventListener('submit',async event=>{
 event.preventDefault();const data=new FormData(loginForm);busy(loginForm,true);message('Přihlašujeme…');
 try{await request('login','POST',{username:data.get('username'),password:data.get('password')});loginForm.reset();await showDashboard();}
 catch(error){message(error instanceof Error?error.message:'Přihlášení se nepodařilo.',true);}
 finally{busy(loginForm,false);}
});
add.addEventListener('click',()=>setAdding(Boolean(panel.hidden)));
$('#cancel-add').addEventListener('click',()=>{setAdding(false);jobForm.reset();});
jobForm.addEventListener('submit',async event=>{
 event.preventDefault();const data=new FormData(jobForm);busy(jobForm,true);message('Ukládáme pozici…');
 try{await request('jobs','POST',{title:data.get('title'),detail:data.get('detail')});await renderJobs();jobForm.reset();setAdding(false);message('Pozice byla přidána a je vidět na webu.');}
 catch(error){message(error instanceof Error?error.message:'Uložení se nepodařilo.',true);}
 finally{busy(jobForm,false);}
});
$('#logout').addEventListener('click',async()=>{
 try{await request('logout','POST');showLogin();message('Jste odhlášeni.');}
 catch(error){message(error instanceof Error?error.message:'Odhlášení se nepodařilo.',true);}
});
void request('session').then(showDashboard).catch(error=>{showLogin();message(error.message==='Přihlaste se prosím.'?'Přihlaste se pro správu pracovních pozic.':error.message,error.message!=='Přihlaste se prosím.');});
