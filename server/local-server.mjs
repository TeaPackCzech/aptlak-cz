import {createServer} from 'node:http';
import {readFile,stat,mkdir,writeFile,rename} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {resolve,extname,dirname} from 'node:path';
import {createFileStore} from './file-store.mjs';
import {handleCrm} from './crm.mjs';
import {createVisitStore,handleVisit} from './visits.mjs';
import {handleGallery,initialGallery,maxGalleryUpload} from './gallery.mjs';
const port=Number(process.env.CRM_PORT||4332),root=resolve('dist');
const dataPath=resolve(process.env.CRM_DATA_PATH||'.crm-local/state.json');
const store=createFileStore(dataPath),visitShards=new Map();
const gallery=createFileStore(resolve(dirname(dataPath),'realizace-v1.json'),initialGallery);
const galleryFiles={
 async put(path,bytes){
  const file=resolve(dirname(dataPath),path),temporary=file+'.'+randomUUID();
  await mkdir(dirname(file),{recursive:true});
  await writeFile(temporary,bytes);
  await rename(temporary,file);
 },
 async get(path,ifNoneMatch){
  const etag='"'+path.split('/').at(-1)+'"';
  const bytes=await readFile(resolve(dirname(dataPath),path)).catch(error=>{
   if(error.code==='ENOENT')return null;
   throw error;
  });
  if(!bytes)return null;
  if(ifNoneMatch===etag)return {etag,stream:null,status:304};
  return {etag,stream:bytes,status:200};
 },
};
const visits=createVisitStore((path,createState)=>{
 if(!visitShards.has(path))visitShards.set(path,createFileStore(resolve(dirname(dataPath),path),createState));
 return visitShards.get(path);
});
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4','.woff2':'font/woff2'};
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,`http://127.0.0.1:${port}`);
  if(['/api/vacancies','/api/visits','/api/realizace'].includes(url.pathname)){
   const isVisit=url.pathname==='/api/visits',isGallery=url.pathname==='/api/realizace';
   const limit=isVisit?512:isGallery&&url.searchParams.get('action')==='upload'?maxGalleryUpload:24000;
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>limit){res.writeHead(413,{'Cache-Control':'no-store'});res.end();return;}chunks.push(chunk);}
   const request=new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
   const response=isGallery?await handleGallery(request,gallery,galleryFiles,store):isVisit?await handleVisit(request,visits):await handleCrm(request,store,{username:process.env.CRM_USERNAME,passwordHash:process.env.CRM_PASSWORD_HASH},visits);
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
  let file=resolve(root,'.'+decodeURIComponent(url.pathname));
  if(file!==root&&!file.startsWith(root+'/')){res.writeHead(404);res.end();return;}
  if((await stat(file)).isDirectory())file=resolve(file,'index.html');
  const data=await readFile(file);
  const headers={'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'};
  if(file.includes('/sprava-mist/'))headers['X-Robots-Tag']='noindex, nofollow';
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if(range){const start=Number(range[1]),end=Math.min(Number(range[2]||data.length-1),data.length-1);res.writeHead(206,{...headers,'Content-Range':`bytes ${start}-${end}/${data.length}`,'Accept-Ranges':'bytes','Content-Length':end-start+1});res.end(data.subarray(start,end+1));return;}
  res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:data);
 }catch{res.writeHead(404);res.end('Nenalezeno');}
}).listen(port,'127.0.0.1',()=>console.log(`CRM preview http://127.0.0.1:${port}/sprava-mist/`));
