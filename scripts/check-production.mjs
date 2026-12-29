import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const html=await readFile('dist/index.html','utf8');
for(const id of ['uvod','promena','sluzby','realizace','kontakt','inquiry-dialog','lightbox','process-video'])assert(html.includes(`id="${id}"`),id);
assert(html.includes('id="kde-nas-najdete"') && html.includes('class="location-nav" href="#kde-nas-najdete"'), 'Contact maps and header anchor');
for (const place of ['borova', 'policka']) {
 const file = `maps/aptlak-${place}.svg`;
 assert.deepEqual(await readFile(`dist/${file}`), await readFile(`public/${file}`), 'Map delivery parity: '+place);
 assert((await stat(`dist/${file}`)).size < 400000, 'Static map size budget: '+place);
}
for (const coordinates of ['49.733869,16.166539', '49.7196994,16.2602958']) {
 assert(html.includes('destination='+coordinates), 'Exact navigation destination: '+coordinates);
}
assert(!html.includes('id="process-placeholder"'),'All five chapters use actual footage');
const processVideo = html.match(/<video id="process-video"[^>]*>/)?.[0];
assert(processVideo, 'Process video exists');
assert(processVideo.includes('data-src="/video/aptweb23-scrub.mp4"'), 'Current supplied process film deferred');
assert(!/(?:^|\s)src=/.test(processVideo), 'No eager process source');
assert(processVideo.includes('preload="none"'), 'No initial process preload');
assert(processVideo.includes('muted') && processVideo.includes('playsinline'), 'Muted inline priming retained');
assert.equal((html.match(/data-stage="/g)||[]).length,5);
assert.equal((html.match(/class="service-row"/g)||[]).length,6);
for(const name of ['Vlastní autodoprava','Otryskání','Oprava / Plnič / Základ','Mokré lakování','Hotový výsledek'])assert(html.includes(name),name);
assert(!html.includes('<canvas'),'Process uses actual footage');
for(const name of ['aptweb23-scrub.mp4','lakyrnik-silent.mp4']){
 const film=await readFile('public/video/'+name);
 assert.deepEqual(await readFile('dist/video/'+name),film);
 assert(film.indexOf(Buffer.from('moov'))<film.indexOf(Buffer.from('mdat')),'fast-start');
 assert(!film.includes(Buffer.from('soun')),'silent video');
 assert(film.length<(name==='aptweb23-scrub.mp4'?32:3)*1024*1024,'video budget');
}
for(const file of ['video/aptweb23-poster.jpg','brand/aptlak-528.png']){
 assert((await stat('dist/'+file)).size>1000,file);
 assert.deepEqual(await readFile('dist/'+file),await readFile('public/'+file));
}
assert.equal(createHash('sha256').update(await readFile('dist/video/lakyrnik-silent.mp4')).digest('hex'),'d836d91ce603f484727af761de06374f46373c92080b9de02b947be3f38af870','Accepted Safari hero preserved');
assert.equal(createHash('sha256').update(await readFile('dist/video/aptweb23-scrub.mp4')).digest('hex'), 'fa4828441672a5236ba8fdf3d22682c55be82da3b09f8af729a226e841ac4512', 'Full supplied 26-second process film preserved');
const {photos, categories, allocation, galleryPhotos, servicePhotos, imageVariants, wrapPhotoIndex} = await import('../src/photos.mjs');
assert.equal(photos.length,33);
const byId = new Map(photos.map(photo=>[photo.id,photo]));
assert.equal(byId.size,33);
assert.equal(new Set(photos.map(photo=>photo.sourceSha256)).size,33);
const serviceIds = Object.values(allocation.services).flat();
const prominentIds = [...serviceIds,...allocation.defaultCollage];
assert.equal(serviceIds.length,24);
assert.equal(allocation.defaultCollage.length,18);
assert.equal(new Set(serviceIds.map(id=>byId.get(id).sourceSha256)).size,24,'Four distinct sources per service, with no repeats across service rows');
assert.equal(new Set(allocation.defaultCollage.map(id=>byId.get(id).sourceSha256)).size,18,'No repeats within the preserved initial collage');
assert.equal(new Set(prominentIds).size,33,'All selected pictures appear in prominent placements');
assert.equal(new Set(galleryPhotos().map(p=>p.category)).size,6,'Collage covers all work categories');
for(const category of Object.keys(categories)){
 assert(html.includes(`data-gallery="${category}"`),`Category filter ${category}`);
 assert(html.includes(`data-service-gallery="${category}"`),`Service photographs ${category}`);
 const catalog=galleryPhotos(category);
 assert(catalog.length>=3);
 assert.equal(servicePhotos(category).length,4);
 assert(servicePhotos(category).every(photo=>photo.category===category),'Correct service category');
 assert.equal(wrapPhotoIndex(-1,catalog.length),catalog.length-1);
 assert.equal(wrapPhotoIndex(catalog.length,catalog.length),0);
}
assert(html.includes('data-gallery="all" aria-pressed="true"'),'Initial mixed collage');
for(const photo of photos){
 const variants=imageVariants(photo);
 assert.equal(new Set(variants.map(v=>v.width)).size,variants.length,'Actual width srcset deduplication');
 for(const variant of photo.variants){
  const original=await readFile('public/'+variant.path);
  assert.equal(createHash('sha256').update(original).digest('hex'),variant.sha256,variant.path+' retains selected photograph');
  assert.deepEqual(await readFile('dist/'+variant.path),original,'Built responsive asset parity');
 }
}
console.log('Production passed: 6 services with 4 distinct photographs each, 33 original photographs, preserved 18-photo collage, 6 category filters, variable lightboxes, responsive photo parity and preserved footage.');

await import('./check-partners.mjs');

const {runtimeAssets} = await import('./runtime-assets.mjs');
const {readdir} = await import('node:fs/promises');
async function files(dir, prefix = '') {
 const entries = await readdir(dir, {withFileTypes: true});
 return (await Promise.all(entries.map(e => e.isDirectory() ? files(dir+'/'+e.name, prefix+e.name+'/') : prefix+e.name))).flat();
}
const built = await files('dist');
assert.equal(new Set(runtimeAssets).size, runtimeAssets.length, 'Unique explicit asset allowlist');
const finalAssets = built.filter(file => /^assets\/hala-[A-Za-z0-9_-]{8,}\.png$/.test(file));
assert.equal(finalAssets.length,1,'Only approved Studio background');
assert.deepEqual(await readFile('dist/'+finalAssets[0]),await readFile('src/decor/hala.png'),'Exact approved Studio delivery');
assert((await stat('dist/'+finalAssets[0])).size<2000000,'Studio delivery size');
for (const file of built) assert(runtimeAssets.includes(file) || finalAssets.includes(file) || ['index.html','volna-mista/index.html','sprava-mist/index.html','sprava-mist/navstevnost/index.html','sprava-mist/realizace/index.html','vercel.json'].includes(file) || /^assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(js|css)$/.test(file), 'Only runtime assets: '+file);
for (const file of runtimeAssets) assert(built.includes(file), 'Required runtime asset: '+file);
assert.equal(createHash('sha256').update(await readFile('public/brand/aptlak.png')).digest('hex'), '9730370e91ddbdb9a0a530189744362fbea61d50da990b7940c887e9c15a6b0e', 'Canonical logo preserved');
assert((await stat('dist/brand/aptlak-528.png')).size < 100000, 'Logo delivery budget');
assert.equal((html.match(/\/brand\/aptlak-528.png/g)||[]).length, 3, 'Favicon and both brand marks use small faithful variant');
const config = JSON.parse(await readFile('dist/vercel.json','utf8'));
assert.equal(config.framework, null); assert.equal(config.buildCommand, null); assert.equal(config.installCommand, null);
assert(config.headers[0].headers[0].value.includes('must-revalidate'), 'Mutable paths revalidate');
assert(config.headers[1].source.includes('{8,}'), 'Immutable rule limited to content hashes');
console.log('Performance delivery passed: delayed process source, preserved originals, explicit runtime allowlist, small logo and static cache configuration.');

const careers = await readFile('dist/volna-mista/index.html','utf8');
assert(html.includes('href="/volna-mista/"'), 'Careers header link');
assert(html.includes('<option>Volná místa</option>'), 'Careers contact category');
assert(careers.includes('Volná místa'), 'Careers heading');
assert(careers.includes('class="careers-list"'), 'Dynamic shared vacancy list');
const crm=await readFile('dist/sprava-mist/index.html','utf8');
assert(crm.includes('name="username"')&&crm.includes('name="password"'),'CRM server login');
assert(crm.includes('noindex,nofollow'),'Private CRM not indexed');
assert(!html.includes('/sprava-mist/')&&!careers.includes('/sprava-mist/'),'No public admin navigation');
const visits=await readFile('dist/sprava-mist/navstevnost/index.html','utf8');
assert(crm.includes('href="/sprava-mist/navstevnost/"'),'CRM links to visitor report');
assert(visits.includes('noindex,nofollow'),'Visitor report not indexed');
const gallery=await readFile('dist/sprava-mist/realizace/index.html','utf8');
for (const entry of [crm, visits]) assert(entry.includes('href="/sprava-mist/realizace/"'),'CRM links to gallery editor');
assert(gallery.includes('noindex,nofollow'),'Gallery editor not indexed');
assert.deepEqual([...gallery.matchAll(/data-gallery="([^"]+)"/g)].map(match=>match[1]),
 [...html.matchAll(/data-gallery="([^"]+)"/g)].map(match=>match[1]),'Editor matches public gallery filters');
console.log('Careers delivery passed: separate page, shared background, header link and existing contact form category.');
