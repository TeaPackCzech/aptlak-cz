const {chromium}=require('/Users/filipnekvinda/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const out='evidence/performance-20261013/round-one';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.addInitScript(()=>{
  window.perfCounts={galleryRectReads:0,galleryStyleWrites:0,stageQueries:0};
  const rect=Element.prototype.getBoundingClientRect;Element.prototype.getBoundingClientRect=function(...args){if(this.classList?.contains('gallery-card'))window.perfCounts.galleryRectReads++;return rect.apply(this,args)};
  const prop=CSSStyleDeclaration.prototype.setProperty;CSSStyleDeclaration.prototype.setProperty=function(name,...args){if(name==='--gallery-progress')window.perfCounts.galleryStyleWrites++;return prop.call(this,name,...args)};
  const query=Document.prototype.querySelector;Document.prototype.querySelector=function(selector){if(/^#(?:process-progress|stage-(?:number|title|description|tag))$/.test(selector)||selector==='.process-copy')window.perfCounts.stageQueries++;return query.call(this,selector)};
 });
 await page.goto('http://127.0.0.1:4287/');await page.waitForTimeout(800);await page.evaluate(()=>document.documentElement.style.scrollBehavior='auto');
 const reset=()=>page.evaluate(()=>window.perfCounts={galleryRectReads:0,galleryStyleWrites:0,stageQueries:0});
 await reset();for(let y=0;y<100;y+=5){await page.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);await page.waitForTimeout(20)};await page.waitForTimeout(200);
 const hero=await page.evaluate(()=>window.perfCounts);assert.equal(hero.galleryRectReads,0);assert.equal(hero.galleryStyleWrites,0);assert.equal(hero.stageQueries,0);
 await page.locator('#gallery').evaluate(el=>scrollTo({top:el.getBoundingClientRect().top+scrollY-innerHeight+100,behavior:'instant'}));await page.waitForTimeout(400);await reset();
 for(let i=0;i<16;i++){await page.evaluate(()=>scrollBy({top:8,behavior:'instant'}));await page.waitForTimeout(30)}await page.waitForTimeout(200);
 const gallery=await page.evaluate(()=>window.perfCounts);assert.equal(gallery.galleryRectReads,0);assert(gallery.galleryStyleWrites>0);assert.equal(gallery.stageQueries,0);
 fs.writeFileSync(out+'/scroll-work.json',JSON.stringify({conditions:'Headless Chrome; local HTTP; counts reset after stable layout',heroScroll:hero,activeGalleryScroll:gallery},null,2));
 await page.close();
 if(process.env.APT_SCROLL_ONLY==='1'){await browser.close();console.log('Scroll instrumentation PASS');return;}
 const retryPage=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await retryPage.route('**/video/aptweb3-scrub.mp4',async route=>{await new Promise(resolve=>setTimeout(resolve,6100));await route.continue()});
 await retryPage.goto('http://127.0.0.1:4287/');await retryPage.evaluate(()=>{const el=document.querySelector('#promena');scrollTo({top:el.offsetTop+100,behavior:'instant'})});
 await retryPage.locator('#retry').waitFor({state:'visible',timeout:10000});await retryPage.waitForFunction(()=>document.querySelector('#load-label').textContent.includes('Klepněte'),{},{timeout:8000});const retryLabel=await retryPage.locator('#load-label').innerText();assert(retryLabel.includes('Klepněte'));
 await retryPage.screenshot({path:out+'/watchdog-headless.png'});await retryPage.locator('#retry').click();
 await retryPage.waitForFunction(()=>document.querySelector('.scene-loading').classList.contains('done'),{},{timeout:15000});
 const recovered=await retryPage.locator('#process-video').evaluate(v=>({ready:v.readyState,muted:v.muted,playsInline:v.playsInline,paused:v.paused,duration:v.duration}));assert(recovered.ready>=2&&recovered.muted&&recovered.playsInline&&recovered.paused);await retryPage.close();await browser.close();
 fs.writeFileSync(out+'/scroll-work-watchdog.json',JSON.stringify({conditions:'Headless Chrome; local HTTP; instrumentation of gallery rect reads and progress writes plus cached stage selectors; artificial 6100ms process response delay',heroScroll:hero,activeGalleryScroll:gallery,watchdog:{label:retryLabel,retryClicked:true,recovered}},null,2));console.log('Scroll instrumentation and delayed-start watchdog/retry PASS');
})().catch(e=>{console.error(e);process.exit(1)});
