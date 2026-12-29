import {get,put,BlobPreconditionFailedError} from '@vercel/blob';
import {initialState} from './seed.mjs';
export function createBlobStore(pathname='crm/vacancies-v1.json',createState=initialState) {
 async function read() {
  const response=await get(pathname,{access:'private',useCache:false});
  if(!response) return {state:createState(),etag:null};
  if(response.statusCode!==200) throw new Error('Unexpected storage response');
  return {state:await new Response(response.stream).json(),etag:response.blob.etag};
 }
 return {
  async read(){return (await read()).state;},
  async mutate(fn) {
   for(let retry=0;retry<6;retry++) {
    const {state,etag}=await read();
    const result=fn(state);
    if(result===false)return;
    try {
     await put(pathname,JSON.stringify(state),{access:'private',addRandomSuffix:false,allowOverwrite:!!etag,...(etag?{ifMatch:etag}:{}),contentType:'application/json',cacheControlMaxAge:60});
     return result;
    } catch(error) {
     if(!(error instanceof BlobPreconditionFailedError)) {
      if(!etag && (await read()).etag)continue;
      throw error;
     }
    }
   }
   throw new Error('Storage busy');
  }
 };
}
