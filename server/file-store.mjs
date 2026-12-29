import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {dirname} from 'node:path';
import {initialState} from './seed.mjs';
// Explicit local adapter. Production always uses Blob, never a local fallback.
export function createFileStore(path,createState=initialState) {
 let queue=Promise.resolve();
 async function read() {
  try{return JSON.parse(await readFile(path,'utf8'));}
  catch(error){if(error.code==='ENOENT')return createState();throw error;}
 }
 return {read,mutate(fn){
  const operation=queue.then(async()=>{
   const state=await read();const result=fn(state);
   if(result===false)return;
   await mkdir(dirname(path),{recursive:true});
   await writeFile(path+'.tmp',JSON.stringify(state),{mode:0o600});
   await rename(path+'.tmp',path);
   return result;
  });
  queue=operation.catch(()=>{});return operation;
 }};
}
