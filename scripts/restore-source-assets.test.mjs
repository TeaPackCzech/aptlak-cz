import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { restoreSourceAssets } from './restore-source-assets.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'aptlak-restore-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bytes = Buffer.from('A complete binary model, reconstructed without loss.');
  await mkdir(join(root, 'source-assets'), { recursive: true });
  const manifest = [{ target: 'public/models/test.glb', bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    parts: ['source-assets/000.part', 'source-assets/001.part'] }];
  await writeFile(join(root, 'source-assets/manifest.json'), JSON.stringify(manifest));
  await writeFile(join(root, manifest[0].parts[0]), bytes.subarray(0, 20));
  await writeFile(join(root, manifest[0].parts[1]), bytes.subarray(20));
  return { root, bytes, output: join(root, manifest[0].target) };
}

test('a fresh deployment reconstructs the exact model without a hidden directory', async t => {
  const { root, bytes, output } = await fixture(t);
  assert.equal(await restoreSourceAssets(root), 1);
  assert.deepEqual(await readFile(output), bytes);
  await rm(join(root, 'source-assets/000.part'));
  assert.equal(await restoreSourceAssets(root), 1, 'Already verified full models need no chunk reads');
});

test('missing manifest reports the required directory and does not silently pass', async t => {
  const { root } = await fixture(t);
  await rm(join(root, 'source-assets/manifest.json'));
  await assert.rejects(restoreSourceAssets(root), /Missing deployment asset: source-assets\/manifest.json.*complete source-assets directory/);
});

test('missing chunk fails before writing an incomplete model', async t => {
  const { root, output } = await fixture(t);
  await rm(join(root, 'source-assets/001.part'));
  await assert.rejects(restoreSourceAssets(root), /Missing deployment asset: source-assets\/001.part/);
  await assert.rejects(readFile(output), { code: 'ENOENT' });
});

test('corrupt chunks cannot replace an existing local model', async t => {
  const { root, output } = await fixture(t);
  const previous = Buffer.from('preserved local file');
  await mkdir(join(root, 'public/models'), { recursive: true });
  await writeFile(output, previous);
  await writeFile(join(root, 'source-assets/000.part'), 'corrupted');
  await assert.rejects(restoreSourceAssets(root), /integrity check failed/);
  assert.deepEqual(await readFile(output), previous);
});
