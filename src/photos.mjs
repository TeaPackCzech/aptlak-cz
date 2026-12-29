import registry from './photo-registry.json' with { type: 'json' };
import allocation from '../photo-allocation.json' with { type: 'json' };

export const photos = registry.photos;
export const categories = registry.categories;
export { allocation };
const byId = new Map(photos.map(photo => [photo.id, photo]));
const fromIds = ids => ids.map(id => {
  const photo = byId.get(id);
  if (!photo) throw new Error(`Unknown selected photograph: ${id}`);
  return photo;
});

export function galleryPhotos(category = 'all') {
  return fromIds(category === 'all' ? allocation.defaultCollage : allocation.categoryCatalog[category] || []);
}

export function servicePhotos(category) {
  return fromIds(allocation.services[category] || []);
}

// The suffix is a longer-side limit, not necessarily the image's width.
export function imageVariants(photo) {
  return [...new Map(photo.variants.map(variant => [variant.width, variant])).values()]
    .sort((a, b) => a.width - b.width);
}

export function imageSrcset(photo, base = '/') {
  return imageVariants(photo).map(variant => `${base}${variant.path} ${variant.width}w`).join(', ');
}

export function wrapPhotoIndex(index, length) {
  if (!Number.isInteger(length) || length < 1) throw new RangeError('A lightbox requires photographs');
  return ((index % length) + length) % length;
}
