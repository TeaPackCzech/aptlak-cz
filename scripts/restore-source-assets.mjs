import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep deployment inputs in a visible directory so manual source uploads do
// not accidentally omit them. Runtime files are still verified byte-for-byte.
const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const hash = data => createHash('sha256').update(data).digest('hex');

async function readInput(root, path) {
  try { return await readFile(resolve(root, path)); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    throw new Error(`Missing deployment asset: ${path}. Upload the complete source-assets directory, including manifest.json and all .part files, next to package.json.`, { cause: error });
  }
}

export async function restoreSourceAssets(root = projectRoot) {
  const manifest = JSON.parse(await readInput(root, 'source-assets/manifest.json'));
  for (const asset of manifest) {
    const target = resolve(root, asset.target);
    let current;
    try { current = await readFile(target); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (current?.length === asset.bytes && hash(current) === asset.sha256) continue;
    const bytes = Buffer.concat(await Promise.all(asset.parts.map(part => readInput(root, part))));
    if (bytes.length !== asset.bytes || hash(bytes) !== asset.sha256) {
      throw new Error(`Source asset integrity check failed: ${asset.target}`);
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
  }
  return manifest.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(`Verified ${await restoreSourceAssets()} complete GLB source assets.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
