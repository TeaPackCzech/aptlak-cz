import './style.css';
import './crm.css';
import './crm-gallery.css';
import {categories} from './photos.mjs';
import {GalleryRequestError, photoImage, renderGallery, requestGallery, setupPhotoLightbox} from './gallery-view';
import type {GalleryData, GalleryPhoto} from './gallery-view';
import {node} from './vacancies';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const status = $('#crm-status');
const editor = $('#gallery-editor');
const preview = $('#gallery-preview');
const grid = $('#gallery');
const library = $('#gallery-library-list');
const form = $<HTMLFormElement>('#gallery-upload');
const files = $<HTMLInputElement>('#gallery-files');
const categoryInput = $<HTMLSelectElement>('#gallery-category');
const dialog = $<HTMLDialogElement>('#lightbox');
const openPhoto = setupPhotoLightbox(dialog);
const selectors = 'input, select, button';
const maxPhotoBytes = 4_000_000;
let data: GalleryData;
let view = 'all';
let busy = false;
let dragPhoto: string | null = null;
let dropTarget: HTMLElement | null = null;

function message(text: string, isError = false) {
  status.textContent = text;
  status.classList.toggle('is-error', isError);
}

function showError(error: unknown) {
  if (error instanceof GalleryRequestError && error.status === 401) {
    editor.hidden = true;
    $('#gallery-login').hidden = false;
  }
  message(error instanceof Error ? error.message : 'Změnu se nepodařilo uložit.', true);
}

function setBusy(value: boolean) {
  busy = value;
  editor.setAttribute('aria-busy', String(value));
  editor.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>(selectors).forEach(control => {
    control.disabled = value || control.hasAttribute('data-placed');
  });
}

function libraryItem(photo: GalleryPhoto, visible: Set<string>, placed: Set<string>) {
  const item = node('li', undefined, 'gallery-library-item');
  item.dataset.libraryId = photo.id;
  item.draggable = true;
  const figure = node('div', undefined, 'gallery-library-thumb');
  figure.innerHTML = photoImage(photo, '64px');
  const copy = node('div', undefined, 'gallery-library-copy');
  copy.append(node('strong', photo.title), node('small', photo.categoryLabel));
  if (visible.has(photo.id)) copy.append(node('small', 'Na webu', 'gallery-library-published'));
  const add = node('button', placed.has(photo.id) ? 'V mřížce' : 'Do mřížky', 'gallery-library-add');
  add.type = 'button';
  add.setAttribute('aria-label', `Přidat na web: ${photo.title}`);
  add.toggleAttribute('data-placed', placed.has(photo.id));
  add.disabled = placed.has(photo.id);
  add.addEventListener('click', () => void move(photo.id, null));
  item.append(figure, copy, add);
  return item;
}

function render() {
  renderGallery(preview, data, view, openPhoto, true);
  const visible = new Set(Object.values(data.order).flat());
  const placed = new Set(data.order[view]);
  const listed = data.photos.filter(photo => view === 'all' || photo.category === view);
  library.replaceChildren(...listed.map(photo => libraryItem(photo, visible, placed)));
  $('#gallery-library-status').textContent = listed.length ? '' : 'V této kategorii zatím nejsou žádné fotografie.';
}

async function changePlacement(id: string, remove: boolean, before: string | null) {
  if (busy) return;
  const hadPhoto = data.order[view].includes(id);
  setBusy(true);
  message(remove ? 'Odebíráme fotografii z webu…' : 'Ukládáme umístění fotografie…');
  try {
    data = await requestGallery('placement', {
      method: remove ? 'DELETE' : 'POST',
      headers: {'X-APT-CRM': '1', 'Content-Type': 'application/json'},
      body: JSON.stringify({id, view, before}),
    });
    render();
    message(remove ? 'Fotografie je odebraná z webu. Najdete ji v knihovně.' :
      hadPhoto ? 'Pořadí fotografií je uložené.' : 'Fotografie je zveřejněná na webu.');
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
}

function move(id: string, before: string | null) {
  return changePlacement(id, false, before);
}

function clearDropTarget() {
  dropTarget?.classList.remove('gallery-drop-target');
  dropTarget = null;
}

function endDrag() {
  clearDropTarget();
  dragPhoto = null;
  editor.classList.remove('gallery-dragging');
}

editor.addEventListener('dragstart', event => {
  const source = (event.target as HTMLElement).closest<HTMLElement>('[data-library-id], [data-photo-id]');
  const id = source?.dataset.libraryId || source?.dataset.photoId;
  if (!id || busy || !event.dataTransfer) {
    event.preventDefault();
    return;
  }
  dragPhoto = id;
  event.dataTransfer.setData('text/plain', id);
  event.dataTransfer.effectAllowed = 'move';
  editor.classList.add('gallery-dragging');
});
editor.addEventListener('dragend', endDrag);
preview.addEventListener('dragover', event => {
  if (!dragPhoto || busy || !event.dataTransfer) return;
  const target = (event.target as HTMLElement).closest<HTMLElement>('.gallery-card, #gallery-drop-end');
  clearDropTarget();
  if (!target) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  dropTarget = target;
  target.classList.add('gallery-drop-target');
});
preview.addEventListener('dragleave', event => {
  if (!(event.relatedTarget instanceof Node) || !preview.contains(event.relatedTarget)) clearDropTarget();
});
preview.addEventListener('drop', event => {
  if (!dragPhoto || !dropTarget || event.dataTransfer?.getData('text/plain') !== dragPhoto) return;
  event.preventDefault();
  const id = dragPhoto, before = dropTarget.dataset.photoId || null;
  endDrag();
  if (id !== before) void move(id, before);
});
grid.addEventListener('click', event => {
  const remove = (event.target as HTMLElement).closest('.gallery-remove');
  const id = remove?.closest<HTMLElement>('[data-photo-id]')?.dataset.photoId;
  if (id) void changePlacement(id, true, null);
});
preview.querySelectorAll<HTMLButtonElement>('[data-gallery]').forEach(button => {
  button.addEventListener('click', () => {
    view = button.dataset.gallery!;
    if (view !== 'all') categoryInput.value = view;
    render();
  });
});
for (const [value, label] of Object.entries(categories)) categoryInput.add(new Option(label, value));
dialog.querySelector('.dialog-close')!.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
    event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

async function preparePhoto(file: File) {
  if (file.type === 'image/svg+xml' || /\.svgz?$/i.test(file.name)) throw new Error('Vyberte fotografii ve formátu JPEG, PNG nebo WebP.');
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode().catch(() => {
      throw new Error('Tento formát zařízení nedokáže otevřít. Zkuste JPEG, PNG nebo WebP.');
    });
    const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', {alpha: false})!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.92, 0.78]) {
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (jpeg && jpeg.size <= maxPhotoBytes) return jpeg;
    }
    throw new Error('Fotografii se nepodařilo připravit k nahrání.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !files.files?.length) return;
  const selection = [...files.files];
  const category = categoryInput.value;
  setBusy(true);
  const errors: string[] = [];
  let uploaded = 0;
  try {
    for (const [index, file] of selection.entries()) {
      message(`Nahráváme fotografii ${index + 1} z ${selection.length}…`);
      try {
        const payload = new FormData();
        payload.append('photo', await preparePhoto(file), file.name.replace(/\.[^.]*$/, '') + '.jpg');
        payload.append('category', category);
        data = await requestGallery('upload', {method: 'POST', headers: {'X-APT-CRM': '1'}, body: payload});
        uploaded++;
      } catch (error) {
        if (error instanceof GalleryRequestError && error.status === 401) throw error;
        errors.push(`${file.name} – ${error instanceof Error ? error.message : 'Nahrání se nepodařilo.'}`);
      }
    }
    if (uploaded) {
      files.value = '';
      if (view !== 'all' && view !== category) view = category;
    }
    render();
    const result = uploaded === 1 ? 'Fotografie je v knihovně.' : `Fotografie v knihovně: ${uploaded} z ${selection.length}.`;
    message([uploaded ? result : '', ...errors].filter(Boolean).join(' '), Boolean(errors.length));
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
});

void requestGallery('admin').then(result => {
  data = result;
  render();
  editor.hidden = false;
  message('Změny v mřížce se ukládají přímo na veřejný web.');
}).catch(showError);
