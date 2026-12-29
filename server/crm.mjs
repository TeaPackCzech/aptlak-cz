import {randomBytes,randomUUID,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {getVisitQuery} from './visits.mjs';
const derive=promisify(scrypt),hours=8*60*60*1000;
const hash=value=>createHash('sha256').update(value).digest('hex');
const cookieName='apt_crm_session';
function json(data,status=200,extra={}) {return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});}
function tokenFor(req) {const value=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);return value&&/^[a-f0-9]{64}$/.test(value)?value:null;}
function session(req,state) {const token=tokenFor(req);return token&&state.sessions[hash(token)]?.expires>Date.now();}
export async function hasCrmSession(req,store) {return Boolean(tokenFor(req)&&session(req,await store.read()));}
function cookie(req,value,age) {return `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(req.url).protocol==='https:'?'; Secure':''}`;}
async function passwordMatches(value,encoded) {
 const [salt,expected]=encoded.split(':');
 if(!salt||!expected||expected.length!==128)throw new Error('Invalid password configuration');
 const actual=await derive(value,salt,64);
 return timingSafeEqual(actual,Buffer.from(expected,'hex'));
}
function clean(state) {
 const now=Date.now();
 state.attempts=state.attempts.filter(t=>t>now-15*60*1000);
 for(const [key,value] of Object.entries(state.sessions))if(value.expires<=now)delete state.sessions[key];
}
export async function handleCrm(req,store,config,visits) {
 try {
  const url=new URL(req.url),action=url.searchParams.get('action')||'jobs';
  if(req.method==='GET'&&action==='jobs') return json({jobs:(await store.read()).jobs});
  if(req.method==='GET'&&action==='session')return await hasCrmSession(req,store)?json({username:config.username}):json({error:'Přihlaste se prosím.'},401);
  if(req.method==='GET'&&action==='visits') {
   if(!session(req,await store.read()))return json({error:'Přihlaste se prosím.'},401);
   const query=getVisitQuery(url.searchParams);
   if(!query)return json({error:'Vyberte platné datum.'},400);
   return json(await visits.report(query.date,query.page));
  }
  if(!['POST','DELETE'].includes(req.method))return json({error:'Nepovolený požadavek.'},405,{'Allow':'GET, POST, DELETE'});
  if(req.headers.get('origin')!==url.origin||req.headers.get('x-apt-crm')!=='1'||!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'Nepovolený původ požadavku.'},403);
  const text=await req.text();
  if(Buffer.byteLength(text)>24000)return json({error:'Zpráva je příliš dlouhá.'},413);
  let body;
  try{body=JSON.parse(text);}catch{return json({error:'Neplatná data.'},400);}
  if(!body||typeof body!=='object')return json({error:'Neplatná data.'},400);
  if(req.method==='POST'&&action==='login') {
   if(typeof body.username!=='string'||typeof body.password!=='string'||body.username.length>100||body.password.length>256)return json({error:'Neplatné přihlašovací údaje.'},400);
   if(!config.username||!config.passwordHash)throw new Error('Missing server credentials');
   const state=await store.read();clean(state);
   if(state.attempts.length>=8)return json({error:'Příliš mnoho pokusů. Zkuste to za 15 minut.'},429,{'Retry-After':'900'});
   const valid=await passwordMatches(body.password,config.passwordHash)&&body.username===config.username;
   const token=randomBytes(32).toString('hex');
   const result=await store.mutate(s=>{
    clean(s);
    if(s.attempts.length>=8)return 429;
    if(!valid){s.attempts.push(Date.now());return 401;}
    s.attempts=[];
    s.sessions[hash(token)]={expires:Date.now()+hours};return 200;
   });
   if(result!==200)return json({error:result===429?'Příliš mnoho pokusů. Zkuste to za 15 minut.':'Nesprávné uživatelské jméno nebo heslo.'},result);
   return json({username:config.username},200,{'Set-Cookie':cookie(req,token,hours/1000)});
  }
  // Recheck session inside each atomic mutation to cover a concurrent logout.
  const authorized=await store.read();
  if(!session(req,authorized))return json({error:'Přihlášení vypršelo. Přihlaste se znovu.'},401);
  if(req.method==='POST'&&action==='logout') {
   await store.mutate(s=>{const token=tokenFor(req);if(token)delete s.sessions[hash(token)];});
   return json({ok:true},200,{'Set-Cookie':cookie(req,'',0)});
  }
  if(req.method==='POST'&&action==='jobs') {
   if(typeof body.title!=='string'||typeof body.detail!=='string')return json({error:'Vyplňte nadpis i detail pozice.'},400);
   const title=body.title.trim(),detail=body.detail.trim();
   if(!title||title.length>120||!detail||detail.length>8000)return json({error:'Nadpis musí mít 1–120 znaků a detail 1–8000 znaků.'},400);
   const job={id:randomUUID(),title,detail};
   const result=await store.mutate(s=>{
    if(!session(req,s))return 401;
    if(s.jobs.length>=100)return 409;
    s.jobs.push(job);return 201;
   });
   return result===201?json({job},201):json({error:result===401?'Přihlaste se znovu.':'Nejprve odeberte některou z pozic.'},result);
  }
  if(req.method==='DELETE'&&action==='jobs') {
   const id=url.searchParams.get('id');
   const status=await store.mutate(s=>{
    if(!session(req,s))return 401;
    const index=s.jobs.findIndex(job=>job.id===id);
    if(index<0)return 404;
    s.jobs.splice(index,1);return 200;
   });
   return status===200?json({ok:true}):json({error:status===401?'Přihlaste se znovu.':'Pozice už neexistuje.'},status);
  }
  return json({error:'Požadavek nebyl nalezen.'},404);
 } catch(error) {
  console.error('CRM request failed:',error.name,error.message);
  return json({error:'Uložení se nepodařilo. Zkuste to prosím znovu.'},503);
 }
}
