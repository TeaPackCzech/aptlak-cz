import {categories, imageSrcset, imageVariants, wrapPhotoIndex} from './photos.mjs';
import type {Photo, PhotoVariant} from './photos.mjs';

export type GalleryPhoto = Pick<Photo, 'id' | 'category' | 'categoryLabel' | 'title' | 'alt' | 'width' | 'height'> & {
  variants: Pick<PhotoVariant, 'path' | 'width'>[];
};
export interface GalleryData {
  order: Record<string, string[]>;
  photos: GalleryPhoto[];
}

const base = import.meta.env.BASE_URL;
export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]!));
}

export function photoImage(photo: GalleryPhoto, sizes: string) {
  const variants = imageVariants(photo);
  const variant = variants.find(image => image.width >= 600) || variants.at(-1)!;
  return `<img src="${base}${escapeHtml(variant.path)}" srcset="${escapeHtml(imageSrcset(photo, base))}" sizes="${sizes}" alt="${escapeHtml(photo.alt)}" loading="lazy" decoding="async" width="${photo.width}" height="${photo.height}" />`;
}

export function setupPhotoLightbox(dialog: HTMLDialogElement) {
  let photos: GalleryPhoto[] = [], index = 0, touchX = 0;
  const image = dialog.querySelector<HTMLImageElement>('#lightbox-image')!;
  const caption = dialog.querySelector('#lightbox-caption')!;
  function show(next: number) {
    index = wrapPhotoIndex(next, photos.length);
    const photo = photos[index];
    image.src = `${base}${imageVariants(photo).at(-1)!.path}`;
    image.alt = photo.alt;
    caption.textContent = `${index + 1} / ${photos.length} · ${photo.alt}`;
  }
  dialog.querySelector('.lightbox-next')!.addEventListener('click', () => show(index + 1));
  dialog.querySelector('.lightbox-prev')!.addEventListener('click', () => show(index - 1));
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      show(index + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  dialog.addEventListener('touchstart', event => { touchX = event.changedTouches[0].clientX; }, {passive: true});
  dialog.addEventListener('touchend', event => {
    const distance = event.changedTouches[0].clientX - touchX;
    if (Math.abs(distance) > 50) show(index + (distance < 0 ? 1 : -1));
  }, {passive: true});
  return (selection: GalleryPhoto[], first: number) => {
    photos = selection;
    show(first);
    dialog.showModal();
  };
}

export function renderGallery(
  section: HTMLElement, data: GalleryData, category: string,
  openPhoto: ReturnType<typeof setupPhotoLightbox>, editable = false,
) {
  const grid = section.querySelector<HTMLElement>('#gallery')!;
  const catalog = new Map(data.photos.map(photo => [photo.id, photo]));
  const photos = data.order[category].map(id => catalog.get(id)!);
  const sizes = editable ? '(max-width: 700px) 90vw, 42vw' : '(max-width: 650px) 90vw, (max-width: 1000px) 44vw, 42vw';
  grid.dataset.selectedGallery = category;
  grid.classList.toggle('is-collage', category === 'all');
  grid.innerHTML = photos.map((photo, index) => {
    const title = escapeHtml(photo.title);
    const label = `aria-label="Zvětšit: ${escapeHtml(photo.alt)}"`;
    const attrs = `data-photo-id="${escapeHtml(photo.id)}" data-category="${escapeHtml(photo.category)}"`;
    const content = `<div class="gallery-card-content"><div class="gallery-image">${photoImage(photo, sizes)}</div><p><span>${escapeHtml(photo.categoryLabel)}</span>${title}</p></div>`;
    if (!editable) return `<button class="gallery-card" type="button" data-photo="${index}" ${attrs} ${label}>${content}</button>`;
    return `<article class="gallery-card" ${attrs} draggable="true"><button class="gallery-preview-button" type="button" data-photo="${index}" ${label}>${content}</button><button class="gallery-remove" type="button" aria-label="Odebrat z webu: ${title}" title="Odebrat z webu">×</button></article>`;
  }).join('');
  grid.querySelectorAll<HTMLButtonElement>('[data-photo]').forEach(button => {
    button.addEventListener('click', () => openPhoto(photos, Number(button.dataset.photo)));
  });
  section.querySelectorAll<HTMLButtonElement>('[data-gallery]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.gallery === category));
  });
  const area = category === 'all' ? 'Všechny oblasti' : categories[category];
  const count = photos.length;
  const noun = count === 1 ? 'fotografie' : count >= 2 && count <= 4 ? 'fotografie' : 'fotografií';
  section.querySelector('#gallery-status')!.textContent = `${count} ${noun} · ${area}`;
}

export class GalleryRequestError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export async function requestGallery(action = '', options: RequestInit = {}): Promise<GalleryData> {
  const response = await fetch(`/api/realizace${action ? '?action=' + action : ''}`, {cache: 'no-store', ...options});
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new GalleryRequestError(data?.error || 'Galerie je dočasně nedostupná. Zkuste to prosím znovu.', response.status);
  }
  return data;
}
