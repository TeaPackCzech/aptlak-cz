export interface Vacancy {id:string;title:string;detail:string}
export async function getVacancies():Promise<Vacancy[]> {
 const response=await fetch('/api/vacancies',{cache:'no-store'});
 if(!response.ok)throw new Error('Nabídku se nepodařilo načíst. Zkuste to prosím znovu.');
 return (await response.json()).jobs;
}
export function node<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,className?:string) {
 const element=document.createElement(tag);
 if(text!==undefined)element.textContent=text;
 if(className)element.className=className;
 return element;
}
