import {get, put} from '@vercel/blob';
import {createBlobStore} from '../server/blob-store.mjs';
import {handleGallery, initialGallery} from '../server/gallery.mjs';

const crm = createBlobStore();
const gallery = createBlobStore('crm/realizace-v1.json', initialGallery);
const assets = {
  put: (path, bytes) => put(path, bytes, {
    access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'image/jpeg',
  }),
  async get(path, etag) {
    const file = await get(path, {access: 'private', ifNoneMatch: etag ?? undefined});
    return file && {stream: file.stream, etag: file.blob.etag, status: file.statusCode};
  },
};

export default {
  fetch: request => handleGallery(request, gallery, assets, crm),
};
