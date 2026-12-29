import {defineConfig} from 'vite';
import {copyFile, mkdir, readdir, rm} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {runtimeAssets} from './scripts/runtime-assets.mjs';
export default defineConfig({
  build: {copyPublicDir: false, emptyOutDir: true, rollupOptions: {input: {
    main: resolve('index.html'),
    careers: resolve('volna-mista/index.html'),
    crm: resolve('sprava-mist/index.html'),
    visits: resolve('sprava-mist/navstevnost/index.html'),
    gallery: resolve('sprava-mist/realizace/index.html'),
  }}},
  plugins: [{
    name: 'explicit-runtime-assets',
    async closeBundle() {
      for (const path of runtimeAssets) {
        const target = resolve('dist', path);
        await mkdir(dirname(target), {recursive: true});
        await copyFile(resolve('public', path), target);
      }
      await copyFile('vercel.json', 'dist/vercel.json');
      // macOS can create AppleDouble metadata while copying to this volume.
      async function removeAppleDouble(dir) {
        for (const entry of await readdir(dir, {withFileTypes: true})) {
          const path = resolve(dir, entry.name);
          if (entry.name.startsWith('._')) await rm(path, {recursive: true, force: true});
          else if (entry.isDirectory()) await removeAppleDouble(path);
        }
      }
      await removeAppleDouble('dist');
    },
  }],
});
