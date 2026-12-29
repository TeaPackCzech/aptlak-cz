const {chromium}=require('/Users/filipnekvinda/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const out='evidence/performance-20261013/round-one';
const url=process.env.APT_PERF_URL||'http://127.0.0.1:4287/';
const report={conditions:{engine:'Chrome via Playwright, headless automated diagnostics',origin:url,network:'local HTTP, no throttling, fresh context per case',screenshots:'Browser-rendered headless diagnostics; not real-screen GUI evidence'},cases:[]};
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 const modes=[{name:'desktop',viewport:{width:1440,height:900}},{name:'mobile',viewport:{width:390,height:844},isMobile:true,hasTouch:true},{name:'webgl-query',viewport:{width:1440,height:900},query:'?renderer=webgl'},{name:'reduced',viewport:{width:390,height:844},reducedMotion:'reduce'},{name:'deep-link',viewport:{width:390,height:844},query:'#promena'}];
 for(const mode of modes){
  const {name,query,...options}=mode; const page=await browser.newPage(options), errors=[],bad=[],requests=[];
  const row={name,options,errors,bad,requests};report.cases.push(row);
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push({status:r.status(),url:r.url()})});
  page.on('request',r=>requests.push({url:r.url(),type:r.resourceType(),atMs:Date.now()-began}));
  const session=await page.context().newCDPSession(page);await session.send('Network.enable');let transfer=0;
  session.on('Network.loadingFinished',e=>transfer+=e.encodedDataLength);
  const began=Date.now();await page.goto(url+(query||''));await page.waitForTimeout(2200);
  row.initial=await page.evaluate(()=>({scrollY,src:document.querySelector('#process-video').getAttribute('src'),currentSrc:document.querySelector('#process-video').currentSrc,resourceTimings:performance.getEntriesByType('resource').map(e=>({name:e.name,transferSize:e.transferSize,duration:e.duration})),navigation:performance.getEntriesByType('navigation').map(e=>({domContentLoaded:e.domContentLoadedEventEnd,load:e.loadEventEnd})),paint:performance.getEntriesByType('paint').map(e=>({name:e.name,time:e.startTime})),canvasCount:document.querySelectorAll('canvas').length}));
  row.initial.encodedTransferredBytes=transfer;row.initial.sampleAtMs=Date.now()-began;
  if(name!=='deep-link'){assert.equal(row.initial.src,null,'No initial process src');assert(!requests.some(r=>r.url.includes('aptweb3-scrub.mp4')),'No initial process media request');}
  assert.equal(row.initial.canvasCount,0,'Current page uses video without a 3D backend');
  await page.screenshot({path:`${out}/${name}-initial-headless.png`});
  await page.evaluate(()=>document.documentElement.style.scrollBehavior='auto');
  row.stages=[];
  const scroll=async p=>{
   await page.evaluate(p=>{const el=document.querySelector('#promena');scrollTo({top:el.offsetTop+(el.offsetHeight-innerHeight)*p,behavior:'instant'})},p);
   await page.waitForTimeout(850);await page.waitForFunction(()=>{const v=document.querySelector('#process-video'),h=document.querySelector('.scene-host');return v.readyState>=2&&!v.seeking&&v.paused&&Math.abs(v.currentTime-Number(h.dataset.videoTime))<.15},{},{timeout:12000});
   return page.evaluate(()=>{const v=document.querySelector('#process-video'),h=document.querySelector('.scene-host');return {stage:Number(h.dataset.stage),requested:Number(h.dataset.videoTime),time:v.currentTime,duration:v.duration,paused:v.paused,muted:v.muted,playsInline:v.playsInline,ready:v.readyState,overflow:document.documentElement.scrollWidth>innerWidth,loadingDone:document.querySelector('.scene-loading').classList.contains('done')}});
  };
  for(const i of [0,1,2,3,4,3,2,1,0]){const sample=await scroll((i+.5)/5);assert.equal(sample.stage,i);assert(Math.abs(sample.time-[2.5,7.5,12.5,17.5,23][i])<.15);assert(sample.paused&&sample.muted&&sample.playsInline&&sample.loadingDone&&!sample.overflow);assert(Math.abs(sample.duration-26)<.01);row.stages.push(sample);if(row.stages.length===5)await page.screenshot({path:`${out}/${name}-stage4-headless.png`});}
  row.end=await scroll(1);assert(row.end.time>25.8&&row.end.time<26);assert(requests.some(r=>r.url.includes('aptweb3-scrub.mp4')),'Process fetched when approached');
  for(let i=0;i<5;i++){await page.locator(`[data-stage="${i}"]`).click();await page.waitForTimeout(1300);assert.equal(Number(await page.locator('.scene-host').getAttribute('data-stage')),i);}
  row.stageButtons=true;
  row.serviceRows=[];
  for(const service of await page.locator('.service-row').all()){
   await service.evaluate(el=>scrollTo({top:scrollY+el.getBoundingClientRect().top-160,behavior:'instant'}));await page.waitForFunction(el=>[...el.children].every(p=>getComputedStyle(p).opacity==='1'&&getComputedStyle(p).transform==='none'),await service.elementHandle(),{timeout:4000});
   const sample=await service.evaluate(el=>({visible:el.classList.contains('service-visible'),photos:[...el.querySelectorAll('.service-photo')].map(p=>({id:p.dataset.photoId,x:p.getBoundingClientRect().x,y:p.getBoundingClientRect().y})),styles:[...el.children].map(p=>({opacity:getComputedStyle(p).opacity,transform:getComputedStyle(p).transform}))}));
   assert.equal(sample.photos.length,4);assert(sample.photos.every(p=>Math.abs(p.y-sample.photos[0].y)<1),'Four photographs in one row');assert(sample.styles.every(p=>p.opacity==='1'&&p.transform==='none'));
   const inquiry=service.locator('[data-inquiry]'),expected=await inquiry.getAttribute('data-inquiry');await inquiry.click();assert.equal(await page.locator('[name="service"]').inputValue(),expected);await page.keyboard.press('Escape');row.serviceRows.push(sample);
  }
  await page.locator('.service-photo').first().click();await page.locator('#lightbox-image').evaluate(el=>el.decode());assert((await page.locator('#lightbox-caption').innerText()).includes('1 / 4'));await page.locator('.lightbox-prev').click();assert((await page.locator('#lightbox-caption').innerText()).includes('4 / 4'));await page.keyboard.press('Escape');row.serviceLightbox=true;
  row.filters={};
  for(const [category,count] of Object.entries({military:6,blasting:4,rail:4,fire:4,bodies:6,painting:9})){
   await page.locator(`[data-gallery="${category}"]`).click();assert.equal(await page.locator('.gallery-card').count(),count);await page.locator('.gallery-card').first().click();await page.locator('#lightbox-image').evaluate(el=>el.decode());await page.locator('.lightbox-prev').click();assert((await page.locator('#lightbox-caption').innerText()).includes(`${count} / ${count}`));await page.keyboard.press('ArrowRight');assert((await page.locator('#lightbox-caption').innerText()).includes(`1 / ${count}`));await page.keyboard.press('Escape');row.filters[category]=count;
  }
  await page.locator('[data-gallery="all"]').click();assert.equal(await page.locator('.gallery-card').count(),18);
  const top=await page.locator('#gallery').evaluate(el=>el.getBoundingClientRect().top+scrollY);
  const card=page.locator('.gallery-card').first();
  await page.evaluate(y=>scrollTo({top:y-innerHeight+20,behavior:'instant'}),top);await page.waitForTimeout(150);const entering=Number(await card.evaluate(el=>el.style.getPropertyValue('--gallery-progress')));
  await page.evaluate(y=>scrollTo({top:y-150,behavior:'instant'}),top);await page.waitForTimeout(150);const visible=Number(await card.evaluate(el=>el.style.getPropertyValue('--gallery-progress')));
  await page.screenshot({path:`${out}/${name}-gallery-headless.png`});
  await page.evaluate(y=>scrollTo({top:y-innerHeight+20,behavior:'instant'}),top);await page.waitForTimeout(150);const reverse=Number(await card.evaluate(el=>el.style.getPropertyValue('--gallery-progress')));
  assert(visible>entering&&Math.abs(reverse-entering)<.02,'Gallery reverses entrance');row.galleryReversal={entering,visible,reverse};
  row.noOverflow=await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);assert(row.noOverflow);assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  fs.writeFileSync(out+'/browser-smoke.json',JSON.stringify(report,null,2));console.log(`${name}: delayed media, nine stage samples, buttons, services, inquiry, filters, lightboxes, reversible gallery PASS`);await page.close();
 }
 await browser.close();report.status='passed';fs.writeFileSync(out+'/browser-smoke.json',JSON.stringify(report,null,2));
})().catch(e=>{report.status='failed';report.failure=String(e.stack||e);fs.writeFileSync(out+'/browser-smoke.json',JSON.stringify(report,null,2));console.error(e);process.exit(1)});
