import {createHash} from 'node:crypto';
import {allocation, categories, photos} from '../src/photos.mjs';
import {hasCrmSession} from './crm.mjs';

export const maxGalleryUpload = 4_100_000;
const maxPhotoBytes = 4_000_000;
const uploadId = /^upload-[a-f0-9]{64}$/;
const imagePath = id => `crm/realizace/photos/${id}.jpg`;
const categoryExists = category => Object.hasOwn(categories, category);
const builtIn = new Map(photos.map(photo => [photo.id, photo]));

export function initialGallery() {
  return {
    order: structuredClone({all: allocation.defaultCollage, ...allocation.categoryCatalog}),
    uploads: [],
  };
}

const json = (data, status = 200, headers = {}) => Response.json(data, {
  status,
  headers: {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers},
});
const fail = (message, status) => json({error: message}, status);
const published = (state, id) => Object.values(state.order).some(list => list.includes(id));

function galleryData(state, admin) {
  const publishedIds = new Set(Object.values(state.order).flat());
  const catalog = [...state.uploads, ...photos].filter(photo => admin || publishedIds.has(photo.id));
  return {
    order: state.order,
    photos: catalog.map(({id, category, categoryLabel, title, alt, width, height, variants}) => ({
      id, category, categoryLabel, title, alt, width, height,
      variants: variants.map(({path, width}) => ({path, width})),
    })),
  };
}

function jpegDimensions(bytes) {
  if (bytes.length < 13 || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return null;
  // Canvas produces a baseline or progressive JPEG. Read the dimensions from its frame header.
  for (let offset = 2; offset + 9 < bytes.length;) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > bytes.length || marker === 0xda) return null;
    if (marker === 0xc0 || marker === 0xc2) {
      if (length < 8 || bytes[offset + 4] !== 8) return null;
      const height = bytes.readUInt16BE(offset + 5), width = bytes.readUInt16BE(offset + 7);
      return width > 0 && height > 0 && Math.max(width, height) <= 2048 ? {width, height} : null;
    }
    offset += 2 + length;
  }
  return null;
}

async function upload(req, store, assets) {
  if (Number(req.headers.get('content-length')) > maxGalleryUpload) return fail('Fotografie je příliš velká.', 413);
  const form = await req.formData().catch(() => null);
  const file = form?.get('photo'), category = form?.get('category');
  if (!(file instanceof File) || file.type !== 'image/jpeg' || typeof category !== 'string' || !categoryExists(category)) {
    return fail('Vyberte fotografii a její kategorii.', 400);
  }
  if (file.size > maxPhotoBytes) return fail('Fotografie je příliš velká.', 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const dimensions = jpegDimensions(bytes);
  if (!dimensions) return fail('Soubor není platná fotografie JPEG.', 400);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const id = `upload-${sha256}`;
  const current = await store.read();
  if (current.uploads.some(photo => photo.id === id)) return json(galleryData(current, true));

  const title = file.name.replace(/\.[^.]*$/, '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120) || 'Fotografie realizace';
  const photo = {
    id, category, categoryLabel: categories[category], title, alt: title, ...dimensions,
    variants: [{path: `api/realizace?action=image&id=${id}`, width: dimensions.width}],
  };
  // A retry writes the same bytes to the same key. The catalog only references completed uploads.
  await assets.put(imagePath(id), bytes);
  const state = await store.mutate(state => {
    if (!state.uploads.some(photo => photo.id === id)) state.uploads.unshift(photo);
    return state;
  });
  return json(galleryData(state, true), 201);
}

async function changeOrder(req, store, remove) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.id !== 'string' || body.id.length > 80 ||
      (!remove && (typeof body.view !== 'string' || (body.view !== 'all' && !categoryExists(body.view)) ||
        (body.before !== null && (typeof body.before !== 'string' || body.before.length > 80))))) {
    return fail('Neplatná změna v galerii.', 400);
  }
  const updated = await store.mutate(state => {
    const photo = builtIn.get(body.id) || state.uploads.find(photo => photo.id === body.id);
    if (!photo) return false;
    if (remove) {
      for (const list of Object.values(state.order)) {
        const index = list.indexOf(photo.id);
        if (index >= 0) list.splice(index, 1);
      }
    } else {
      if (body.view !== 'all' && body.view !== photo.category) return false;
      const list = state.order[body.view];
      if (body.before === photo.id) return false;
      if (body.before !== null && !list.includes(body.before)) return false;
      const index = list.indexOf(photo.id);
      if (index >= 0) list.splice(index, 1);
      list.splice(body.before === null ? list.length : list.indexOf(body.before), 0, photo.id);
      for (const other of [state.order.all, state.order[photo.category]]) {
        if (!other.includes(photo.id)) other.push(photo.id);
      }
    }
    return state;
  });
  if (!updated) return fail('Galerie mezitím změnila své pořadí nebo vybranou fotku. Obnovte stránku a zkuste to znovu.', 409);
  return json(galleryData(updated, true));
}

export async function handleGallery(req, store, assets, crm) {
  try {
    const url = new URL(req.url);
    const action = url.searchParams.get('action');
    if (req.method === 'GET' && action === 'image') {
      const id = url.searchParams.get('id');
      if (!id || !uploadId.test(id)) return fail('Fotografie nebyla nalezena.', 404);
      const state = await store.read();
      if (!state.uploads.some(photo => photo.id === id) || (!published(state, id) && !await hasCrmSession(req, crm))) {
        return fail('Fotografie nebyla nalezena.', 404);
      }
      const file = await assets.get(imagePath(id), req.headers.get('if-none-match'));
      if (!file) return fail('Fotografie nebyla nalezena.', 404);
      return new Response(file.stream, {status: file.status, headers: {
        'Cache-Control': 'private, no-cache',
        'Content-Type': 'image/jpeg',
        'X-Content-Type-Options': 'nosniff',
        'ETag': file.etag,
      }});
    }
    if (req.method === 'GET' && !action) return json(galleryData(await store.read(), false));
    if (!['GET', 'POST', 'DELETE'].includes(req.method)) return json({error: 'Nepovolený požadavek.'}, 405, {Allow: 'GET, POST, DELETE'});
    if (req.method !== 'GET' && (req.headers.get('origin') !== url.origin || req.headers.get('x-apt-crm') !== '1')) {
      return fail('Nepovolený původ požadavku.', 403);
    }
    if (!await hasCrmSession(req, crm)) return fail('Přihlaste se do správy webu.', 401);
    if (req.method === 'GET' && action === 'admin') return json(galleryData(await store.read(), true));
    if (req.method === 'POST' && action === 'upload') return await upload(req, store, assets);
    if (action === 'placement' && req.method !== 'GET') return await changeOrder(req, store, req.method === 'DELETE');
    return fail('Požadavek nebyl nalezen.', 404);
  } catch (error) {
    console.error('Gallery request failed:', error.name, error.message);
    return fail('Galerie je dočasně nedostupná. Zkuste to prosím znovu.', 503);
  }
}
