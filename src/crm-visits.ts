import './style.css';
import './crm.css';

type Visit = {startedAt: number; durationMs: number};
type Report = {count: number; averageMs: number; page: number; pageSize: number; visits: Visit[]};
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $('crm-status');
const filter = $<HTMLFormElement>('visit-filter');
const date = $<HTMLInputElement>('visit-date');
const report = $('visit-report');
const details = $('visit-details');
const rows = $('visit-rows');
const pagination = $('visit-pagination');
const prev = $<HTMLButtonElement>('visit-prev');
const next = $<HTMLButtonElement>('visit-next');
const dateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit',
});
const timeFormat = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const numberFormat = new Intl.NumberFormat('cs-CZ');
let page = 1;
let requestId = 0;

date.value = date.max = dateFormat.format(Date.now());

function duration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 1) return '< 1 s';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours ? `${hours} h` : '', minutes ? `${minutes} min` : '', `${seconds % 60} s`].filter(Boolean).join(' ');
}

function message(text: string, isError = false) {
  status.textContent = text;
  status.classList.toggle('is-error', isError);
}

function render(data: Report) {
  $('visit-count').textContent = numberFormat.format(data.count);
  $('visit-average').textContent = data.count ? duration(data.averageMs) : '—';
  const entries = data.visits.map(visit => {
    const row = document.createElement('tr');
    row.insertCell().textContent = timeFormat.format(visit.startedAt);
    row.insertCell().textContent = duration(visit.durationMs);
    return row;
  });
  rows.replaceChildren(...entries);
  details.hidden = !entries.length;
  const totalPages = Math.max(1, Math.ceil(data.count / data.pageSize));
  page = data.page;
  prev.disabled = page === 1;
  next.disabled = page === totalPages;
  pagination.hidden = totalPages === 1;
  $('visit-page').textContent = `Strana ${page} z ${totalPages}`;
}

async function load(requestedPage = 1) {
  const id = ++requestId;
  message('Načítáme návštěvnost…');
  const params = new URLSearchParams({action: 'visits', date: date.value, page: String(requestedPage)});
  try {
    const response = await fetch(`/api/vacancies?${params}`, {cache: 'no-store'});
    const data = await response.json();
    if (id !== requestId) return;
    if (response.status === 401) {
      render({count: 0, averageMs: 0, page: 1, pageSize: 50, visits: []});
      report.hidden = true;
      $('visit-login').hidden = false;
      message('Pro zobrazení návštěvnosti se přihlaste do správy.');
      return;
    }
    if (!response.ok) throw new Error(data.error);
    render(data as Report);
    report.hidden = false;
    message(data.count ? 'Přehled pro vybraný den je načtený.' : 'Ve vybraný den zatím nejsou zaznamenané návštěvy.');
  } catch {
    if (id !== requestId) return;
    render({count: 0, averageMs: 0, page: 1, pageSize: 50, visits: []});
    $('visit-count').textContent = '—';
    report.hidden = false;
    message('Návštěvnost se nepodařilo načíst. Zkuste ji načíst znovu.', true);
  }
}

filter.addEventListener('submit', event => { event.preventDefault(); void load(); });
date.addEventListener('change', () => { if (date.validity.valid) void load(); });
prev.addEventListener('click', () => void load(page - 1));
next.addEventListener('click', () => void load(page + 1));
void load();
