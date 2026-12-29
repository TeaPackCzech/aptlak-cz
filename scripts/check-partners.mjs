import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const html = await readFile('dist/index.html', 'utf8');
const section = html.match(/<section class="partners"[\s\S]*?<\/section>/)?.[0];
assert(section, 'Customer logo section exists in the production homepage');
assert(section.includes('<h2 id="partners-title">Důvěřují nám ...</h2>'), 'Exact requested heading');
assert(section.includes('aria-label="Pozastavit střídání log"') && section.includes('aria-label="Předchozí zákazník"') && section.includes('aria-label="Následující zákazník"'), 'Automatic and reduced-motion navigation controls');

const provenance = JSON.parse(await readFile('evidence/partner-rotation-20261013/logo-sources.json', 'utf8'));
const sourcePage = await readFile('evidence/partner-rotation-20261013/csg-official-page.html', 'utf8');
assert(sourcePage.includes('CSG logo') && sourcePage.includes('63ea31d0978710d2fc58cf470a21467ed31def9a-150x48-svg'), 'Official CSG page identifies the downloaded header asset as its CSG logo');
const parsNovaPage = await readFile('evidence/partner-rotation-20261013/pars-nova-official-archive-home.html', 'utf8');
const parsNovaCss = await readFile('evidence/partner-rotation-20261013/pars-nova-official-archive-screen.css', 'utf8');
assert(parsNovaPage.includes('<title>Pars nova a.s.') && parsNovaCss.includes('../images/pars-nova-logo.gif'), 'Archived former official Pars nova homepage and stylesheet identify the exact subsidiary logo asset');
const csg = provenance.brands.find(entry => entry.brand === 'Czechoslovak Group');
assert.equal(csg.sourceUrl, 'https://cdn.sanity.io/images/j8c4kujk/production/63ea31d0978710d2fc58cf470a21467ed31def9a-150x48.svg', 'CSG provenance points to the official referenced asset');
assert(!/blackfish/i.test((await readFile('public/partners/csg.svg')).toString()), 'CSG asset contains no BLACKFISH attribution');
const carouselSource = await readFile('src/partners.ts', 'utf8');
assert(carouselSource.includes('partnerTrack(') && carouselSource.includes("clone.dataset.clone = 'true'") && carouselSource.includes('list.animate(') && carouselSource.includes('iterations: Infinity') && carouselSource.includes("easing: 'linear'"), 'Continuous linear infinite carousel retains the visual tail for a seamless loop');
const expected = ['THT Polička','SŽDC','Škoda Transportation','CZ LOKO','HZS ČR','HOBES','KOBIT','Ravensburger','GDK','GLOCAR','DIRIGERE servis','ABNER','MS Robotics','CARGOdesign','ZETOR','Milacron','ELDIS','RETIA','TATRA TRUCKS','Czechoslovak Group','KARBOX','PARS NOVA A.S.'];
assert.equal(provenance.count, expected.length, 'Mandatory roster count');
assert.deepEqual(provenance.brands.map(entry => entry.brand), expected, 'Manifest roster and order');
const records = [...section.matchAll(/<li class="partner-slide" data-brand="([^"]+)"><img src="\/partners\/([^\"]+)" alt="([^\"]+)"/g)];
assert.equal(records.length, expected.length, 'All customer slots have authentic logo image files');
assert.equal(new Set(records.map(([,brand]) => brand)).size, expected.length, 'One unique slide per customer');
assert.equal(new Set(records.map(([, ,alt]) => alt)).size, expected.length, 'Unique accessible customer names');

for (let index = 0; index < expected.length; index++) {
  const entry = provenance.brands[index];
  const [, brand, file, alt] = records[index];
  assert.equal(entry.file, file, `Manifest path matches markup for ${entry.brand}`);
  assert.equal(brand, entry.file.replace(/\.[^.]+$/, '').replace('kobit','kobit').replace('milacron','milacron').replace('zetor','zetor').replace('eldis','eldis').replace('retia','retia').replace('tatra','tatra').replace('csg','csg').replace('karbox','karbox').replace('dirigere','dirigere').replace('abner','abner').replace('msrobotics','msrobotics').replace('cargodesign','cargodesign').replace('ravensburger','ravensburger').replace('glocar','glocar').replace('gdk','gdk').replace('hobes','hobes').replace('tht','tht').replace('szdc','szdc').replace('skoda','skoda').replace('cz-loko','cz-loko').replace('hzs','hzs'), `Stable brand id present for ${entry.brand}`);
  assert(entry.sourceUrl && entry.sourceFilename && entry.sourceSha256 && entry.sourceDimensions, `Complete provenance for ${entry.brand}`);
  const source = await readFile(entry.sourceFile);
  const asset = await readFile(`public/partners/${file}`);
  assert.equal(hash(source), entry.sourceSha256, `Preserved source hash for ${entry.brand}`);
  assert.equal(hash(asset), entry.finalSha256, `Final source hash for ${entry.brand}`);
  assert.deepEqual(asset, source, `Authentic source asset preserved without image alteration for ${entry.brand}`);
  assert.deepEqual(await readFile(`dist/partners/${file}`), asset, `Production asset parity for ${entry.brand}`);
  assert((await stat(`dist/partners/${file}`)).size > 100, `Non-empty logo asset for ${entry.brand}`);
  if (file.endsWith('.svg')) {
    const svg = asset.toString();
    assert(svg.includes('<svg'), `SVG markup for ${entry.brand}`);
    assert(!/<script|<foreignObject|(?:href|xlink:href)=["']https?:/i.test(svg), `Self-contained SVG for ${entry.brand}`);
  }
  assert(alt.length > 1, `Accessible customer label for ${entry.brand}`);
}

for (const [file, digest] of Object.entries({
  'tht.svg':'f2e3f3ad61ccf51e90125a318667134dce005d95a5765832897bbaf7e1fac932',
  'szdc.svg':'abe707ead1312030d5839d07cd3e93848456520c57ccdab3a25ff7b6f814cbe5',
  'skoda.png':'7aa51127b55f6ddeb92bbb6e48d85b563655fc9b897235d732b98fad69b986a9',
  'cz-loko.png':'1dea5905a67158e99fa3e7456c62b3b106a9476e821decc7c7484567b54d0e8e',
  'hzs.png':'7b6c730155755a19d6ee5a90689faa3ec21726d1f1423305c029ca5b311c0d43',
})) assert.equal(hash(await readFile(`public/partners/${file}`)), digest, `Original logo bytes preserved: ${file}`);

assert.equal(provenance.brands.length, 22, 'All requested and referenced customer brands have genuine logo assets');
assert.deepEqual(provenance.limitations, [], 'No customer brand is omitted');
console.log('Partners passed: 22 authentic customer marks, exact heading, source and production byte parity, provenance, unique accessible labels, and preservation hashes.');
