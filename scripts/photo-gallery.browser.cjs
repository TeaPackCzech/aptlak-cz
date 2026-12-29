const {chromium}=require('/Users/filipnekvinda/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),assert=require('assert/strict');
const out='/Volumes/Filip Audio/GPT Projekty /web APT/APTLAK-final-video-2026-09-23/evidence/photo-update-20261012';
(async()=>{
const browser=await chromium.launch({headless:true,channel:'chrome'});const report=[];
const modes=[{name:'desktop',viewport:{width:1440,height:900}},{name:'mobile',viewport:{width:390,height:844},isMobile:true,hasTouch:true},{name:'tablet',viewport:{width:768,height:1024}},{name:'fallback',viewport:{width:1440,height:900},query:'?renderer=webgl'},{name:'reduced',viewport:{width:390,height:844},reducedMotion:'reduce'},{name:'manual-reduced',viewport:{width:1440,height:900},query:'?motion=reduce'}];
for(const mode of modes){
 const {name,query,...options}=mode;const page=await browser.newPage(options);const errors=[],bad=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push(`${r.status()} ${r.url()}`)});
 await page.goto('http://127.0.0.1:4197/'+(query||''));await page.waitForSelector('.service-photo');await page.waitForTimeout(1000);await page.evaluate(()=>document.documentElement.style.scrollBehavior='auto');
 const initial=await page.locator('.service-row').evaluateAll(rows=>rows.map(row=>({ready:row.classList.contains('service-enter-ready'),visible:row.classList.contains('service-visible'),opacity:getComputedStyle(row.querySelector('.service-name')).opacity,filter:getComputedStyle(row.querySelector('.service-name')).filter,transform:getComputedStyle(row.querySelector('.service-name')).transform})));
 assert.equal(initial.length,6);assert(initial.every(row=>row.ready));
 if(!name.includes('reduced'))assert(initial.every(row=>Number(row.opacity)===0));else assert(initial.every(row=>Number(row.opacity)===1&&row.filter==='none'));
 const rows=page.locator('.service-row');const transition=[];
 for(let i=0;i<6;i++){
  await rows.nth(i).evaluate(row=>scrollTo({top:scrollY+row.getBoundingClientRect().top-160,behavior:'instant'}));
  await page.waitForTimeout(90);
  transition.push(await rows.nth(i).evaluate(row=>({visible:row.classList.contains('service-visible'),children:[...row.children].map(el=>({opacity:getComputedStyle(el).opacity,filter:getComputedStyle(el).filter,transform:getComputedStyle(el).transform}))})));
  await page.waitForTimeout(1100);
  const settled=await rows.nth(i).evaluate(row=>[...row.children].map(el=>({opacity:getComputedStyle(el).opacity,filter:getComputedStyle(el).filter,transform:getComputedStyle(el).transform})));
  assert(settled.every(s=>Number(s.opacity)===1&&s.filter==='none'&&s.transform==='none'),`${name} row ${i} settles`);
  const inquiry=rows.nth(i).locator('.service-inquiry');const expected=await inquiry.getAttribute('data-inquiry');await inquiry.click();assert.equal(await page.locator('[name="service"]').inputValue(),expected);await page.keyboard.press('Escape');
  for(const img of await rows.nth(i).locator('img').all())await img.evaluate(el=>el.decode());
 }
 const serviceIds=await page.locator('.service-photo').evaluateAll(items=>items.map(p=>p.dataset.photoId));const collageIds=await page.locator('#gallery [data-photo-id]').evaluateAll(items=>items.map(p=>p.dataset.photoId));
 assert.equal(serviceIds.length,12);assert.equal(collageIds.length,18);assert.equal(new Set([...serviceIds,...collageIds]).size,30);
 assert.equal(await page.locator('#gallery').getAttribute('data-selected-gallery'),'all');
 await page.locator('.service-photo').first().click();await page.locator('#lightbox-image').evaluate(el=>el.decode());assert((await page.locator('#lightbox-caption').innerText()).includes('1 / 2'));await page.locator('.lightbox-prev').click();assert((await page.locator('#lightbox-caption').innerText()).includes('2 / 2'));await page.keyboard.press('Escape');assert.deepEqual(await page.locator('#gallery [data-photo-id]').evaluateAll(items=>items.map(p=>p.dataset.photoId)),collageIds);
 await page.locator('#sluzby').screenshot({path:`${out}/${name}-services.png`});
 for(const img of await page.locator('#gallery img').all()){await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());}
 await page.locator('#realizace').screenshot({path:`${out}/${name}-collage.png`});
 const catalogs={military:6,blasting:3,rail:3,fire:3,bodies:6,painting:9};
 for(const [category,count] of Object.entries(catalogs)){
  await page.locator(`[data-gallery="${category}"]`).click();assert.equal(await page.locator('#gallery .gallery-card').count(),count);assert.equal(await page.locator(`[data-gallery="${category}"]`).getAttribute('aria-pressed'),'true');
  await page.locator('#gallery .gallery-card').first().click();await page.locator('#lightbox-image').evaluate(el=>el.decode());assert((await page.locator('#lightbox-caption').innerText()).includes(`1 / ${count}`));await page.locator('.lightbox-prev').click();assert((await page.locator('#lightbox-caption').innerText()).includes(`${count} / ${count}`));await page.keyboard.press('ArrowRight');assert((await page.locator('#lightbox-caption').innerText()).includes(`1 / ${count}`));await page.keyboard.press('Escape');
  for(const img of await page.locator('#gallery img').all()){await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());}
 }
 // Actual touch-event handler path for mobile swipe.
 if(mode.hasTouch){await page.locator('#gallery .gallery-card').first().click();await page.locator('#lightbox').evaluate(el=>{el.dispatchEvent(new TouchEvent('touchstart',{changedTouches:[new Touch({identifier:1,target:el,clientX:250,clientY:150})]}));el.dispatchEvent(new TouchEvent('touchend',{changedTouches:[new Touch({identifier:1,target:el,clientX:100,clientY:150})]}));});assert((await page.locator('#lightbox-caption').innerText()).includes('2 / 9'));await page.keyboard.press('Escape');}
 await page.locator('[data-gallery="all"]').click();
 if(name==='desktop'){await page.locator('#motion-toggle').click();assert.equal(await page.locator('#motion-toggle').getAttribute('aria-pressed'),'true');assert(await page.locator('.service-row').evaluateAll(rows=>rows.every(row=>[...row.children].every(el=>getComputedStyle(el).filter==='none'))));await page.locator('#motion-toggle').click();}
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert(!overflow,name+' overflow');assert.deepEqual(errors,[],name+' JS errors');assert.deepEqual(bad,[],name+' HTTP errors');
 report.push({name,viewport:options.viewport,initial,transition,services:6,servicePhotos:12,collagePhotos:18,distinctProminentPhotos:30,catalogs,allPicturesDecoded:true,inquiries:true,lightboxWrapKeyboardEscape:true,serviceLightboxPreservesCollage:true,noOverflow:!overflow,errors,bad});await page.close();
}
await browser.close();fs.writeFileSync(out+'/browser-qa.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report.map(r=>({name:r.name,services:r.services,distinctProminentPhotos:r.distinctProminentPhotos,errors:r.errors,bad:r.bad}))));
})().catch(e=>{console.error(e);process.exit(1)});
