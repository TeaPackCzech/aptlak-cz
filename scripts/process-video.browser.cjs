const {chromium}=require('/Users/filipnekvinda/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),assert=require('assert/strict');
const out='/Volumes/Filip Audio/GPT Projekty /web APT/APTLAK-final-video-2026-09-23/evidence/process-video-20261012';
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'}),report=[];
 for(const mode of [{name:'desktop',viewport:{width:1440,height:900}},{name:'mobile',viewport:{width:390,height:844},isMobile:true,hasTouch:true},{name:'fallback',viewport:{width:1440,height:900},query:'?renderer=webgl'},{name:'reduced',viewport:{width:390,height:844},reducedMotion:'reduce'}]){
  const {name,query,...opts}=mode,page=await browser.newPage(opts),errors=[],bad=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url())});
  await page.goto((process.env.APT_VIDEO_URL||'http://127.0.0.1:4208/')+(query||''));
  await page.evaluate(()=>document.documentElement.style.scrollBehavior='auto');
  const sample=[];
  const scroll=async fraction=>{
   await page.evaluate(p=>{const section=document.querySelector('#promena');scrollTo({top:section.offsetTop+(section.offsetHeight-innerHeight)*p,behavior:'instant'})},fraction);
   await page.waitForTimeout(1000);
   await page.waitForFunction(()=>{const v=document.querySelector('#process-video');return v.readyState>=2&&!v.seeking&&v.paused});
   return page.evaluate(()=>{const v=document.querySelector('#process-video'),h=document.querySelector('.scene-host');return {stage:Number(h.dataset.stage),time:v.currentTime,requested:Number(h.dataset.videoTime),paused:v.paused,visibility:getComputedStyle(v).visibility,ready:v.readyState,title:document.querySelector('#stage-title').textContent,loadingVisible:document.querySelector('.scene-loading').getBoundingClientRect().height>0&&!document.querySelector('.scene-loading').classList.contains('done'),overflow:document.documentElement.scrollWidth>innerWidth}});
  };
  for(const i of [0,1,2,3,4,3,2,1,0]){
   const s=await scroll((i+.5)/5);assert.equal(s.stage,i);assert(Math.abs(s.time-[2.5,7.5,12.5,17.5,23][i])<.15,`${name} ${i} time ${s.time}`);assert(s.paused&&s.visibility==='visible'&&!s.loadingVisible&&!s.overflow);sample.push(s);
   if(i>=3&&sample.length<=5)await page.screenshot({path:out+'/'+name+'-stage-'+i+'.png'});
  }
  for(const fraction of [.99,.05,.95,.15,.85])await page.evaluate(p=>{const el=document.querySelector('#promena');scrollTo({top:el.offsetTop+(el.offsetHeight-innerHeight)*p,behavior:'instant'})},fraction);
  const rapid=await scroll(.85);assert.equal(rapid.stage,4);assert(Math.abs(rapid.time-21.5)<.15);
  const before=rapid.time;await page.waitForTimeout(1300);assert(Math.abs(await page.locator('#process-video').evaluate(v=>v.currentTime)-before)<.01,'No resting drift');
  for(let i=0;i<5;i++){await page.locator(`button[data-stage="${i}"]`).click();await page.waitForTimeout(1700);const s=await page.locator('.scene-host').getAttribute('data-stage');assert.equal(Number(s),i,'Stage button '+i)}
  await page.locator('button[data-stage="4"]').focus();await page.keyboard.press('ArrowLeft');await page.waitForTimeout(1700);assert.equal(Number(await page.locator('.scene-host').getAttribute('data-stage')),3);
  const end=await scroll(1);assert.equal(end.stage,4);assert(end.time>=25.8&&end.time<26);
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  report.push({name,viewport:opts.viewport,sample,rapid,end,buttons:true,arrowNavigation:true,noRestingDrift:true,errors,bad});await page.close();
 }
 await browser.close();fs.writeFileSync(out+'/supervisor-browser.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report.map(r=>({name:r.name,phases:r.sample.length,finalTime:r.end.time,errors:r.errors,bad:r.bad}))));
})().catch(e=>{console.error(e);process.exit(1)});
