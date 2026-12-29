import {createBlobStore} from '../server/blob-store.mjs';
import {handleCrm} from '../server/crm.mjs';
import {createVisitStore} from '../server/visits.mjs';
const visits=createVisitStore(createBlobStore);
export default async function handler(req,res) {
 const origin=`https://${req.headers.host}`;
 const headers=new Headers();
 for(const [key,value] of Object.entries(req.headers))if(value)headers.set(key,Array.isArray(value)?value.join(','):value);
 let body;
 if(!['GET','HEAD'].includes(req.method)) {
  if(req.body!==undefined)body=typeof req.body==='string'?req.body:JSON.stringify(req.body);
  else{const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>24000){res.statusCode=413;res.end();return;}chunks.push(chunk);}body=Buffer.concat(chunks).toString();}
 }
 const request=new Request(new URL(req.url,origin),{method:req.method,headers,...(body!==undefined?{body}:{})});
 const response=await handleCrm(request,createBlobStore(),{username:process.env.CRM_USERNAME,passwordHash:process.env.CRM_PASSWORD_HASH},visits);
 res.statusCode=response.status;
 for(const [key,value] of response.headers)res.setHeader(key,value);
 res.end(Buffer.from(await response.arrayBuffer()));
}
