import { apiError, isEnglish, locale, t, translateDisplayedMessage } from './language.js';
import { paperFor } from './postits.js';

const $ = (id) => document.getElementById(id);

// O teclado touch reduz o viewport visual, mesmo quando o viewport de layout mantém a altura.
function keepInputVisible() {
  const viewport = window.visualViewport;
  document.documentElement.style.setProperty('--visible-height', (viewport?.height ?? window.innerHeight) + 'px');
  document.documentElement.style.setProperty('--visible-top', (viewport?.offsetTop ?? 0) + 'px');
  requestAnimationFrame(() => {
    const input = document.activeElement;
    if (input?.matches('input:not([type=hidden]), textarea')) {
      input.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });
}
window.visualViewport?.addEventListener('resize', keepInputVisible);
window.visualViewport?.addEventListener('scroll', keepInputVisible);
window.addEventListener('resize', keepInputVisible);
document.addEventListener('focusin', keepInputVisible);
keepInputVisible();
let labels, monthFormat, dayFormat, shortDate, euro;
function refreshFormatters() {
  labels = { extra: t('Horas extra'), vacation: t('Férias'), freelance: t('Freelance') };
  monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  dayFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' });
  shortDate = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'UTC' });
  euro = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
}
refreshFormatters();
const iso = (date) => date.toISOString().slice(0, 10);
const localToday = () => {
  const now = new Date();
  return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
};
const formatMoney = (cents) => euro.format(cents / 100);
const moneyInput = (cents) => (cents == null ? '' : (cents / 100).toFixed(2).replace('.', isEnglish ? '.' : ','));

function parseMoney(raw) {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value))
    throw new Error(t('Introduz um valor em euros com até duas casas decimais.'));
  const [whole, fraction = ''] = value.split(/[.,]/);
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents > 100_000_000) throw new Error(t('O valor máximo é 1 000 000 €.'));
  return cents;
}

const count = (value) => `${value} ${value === 1 ? t('dia') : t('dias')}`;
const duration = (minutes) =>
  minutes < 60 && minutes > 0
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
let selected = localToday();
let month = selected.slice(0, 7);
let entries = [];
let account;
let accountVersion = 0;
let request = 0;
let loading = false;
let loadFailed = false;
let register = true;
let editing = null;

async function api(path, method = 'GET', body) {
  const res = await fetch('/api/' + path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && account) setAccount(null);
    throw new Error(apiError((typeof data === 'string' ? data : data?.error) ||
      'Ocorreu um erro. Tenta novamente.', res.status));
  }
  return data;
}

function setAccount(user) {
  account = user;
  accountVersion++;
  applyTheme(readTheme(user));
  calendarTheme.value = readCalendarTheme(user);
  $('auth').hidden = Boolean(user);
  $('dashboard').hidden = $('account').hidden = !user;
  if (user) {
    $('username').textContent = user.name;
    $('auth-form').reset();
    selected = localToday();
    month = selected.slice(0, 7);
    entries = [];
    refresh();
    if (deletionRequested) openDeleteAccount();
  } else {
    showMonthPicker(false);
    if (profileDialog.open) profileDialog.close();
    if (deleteDialog.open) deleteDialog.close();
    if (dayDialog.open) dayDialog.close();
    if ($('editor').open) $('editor').close();
  }
}

function mode(value) {
  register = value;
  $('sign-in').setAttribute('aria-pressed', String(!value));
  $('sign-up').setAttribute('aria-pressed', String(value));
  $('name-field').hidden = !value;
  $('auth-form').elements.name.required = value;
  $('auth-form').elements.password.autocomplete = value ? 'new-password' : 'current-password';
  renderAuthMode();
  $('auth-error').textContent = '';
}

function renderAuthMode() {
  $('auth-title').textContent = register ? t('Cria a tua conta') : t('Entra na tua conta');
  $('auth-submit').textContent = register ? t('Criar conta') : t('Entrar');
}

$('sign-in').onclick = () => mode(false);
$('sign-up').onclick = () => mode(true);
$('auth-form').onsubmit = async (event) => {
  event.preventDefault();
  $('auth-submit').disabled = true;
  $('auth-error').textContent = '';
  try {
    const user = await api(
      register ? 'register' : 'login',
      'POST',
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    setAccount(user);
  } catch (err) {
    $('auth-error').textContent = err.message;
  } finally {
    $('auth-submit').disabled = false;
  }
};

$('logout').onclick = async () => {
  try {
    await api('logout', 'POST');
    setAccount(null);
    mode(false);
    $('notice').textContent = '';
  } catch (err) {
    $('notice').textContent = err.message;
  }
};

function bounds() {
  const first = new Date(month + '-01T00:00:00Z');
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return { first, last };
}

async function refresh() {
  const id = ++request;
  const version = accountVersion;
  const { first, last } = bounds();
  // Uma resposta antiga não pode substituir o mês aberto mais recentemente.
  loading = true;
  loadFailed = false;
  $('notice').textContent = '';
  render();
  try {
    const result = await api(`entries?from=${iso(first)}&to=${iso(last)}`);
    if (id !== request || version !== accountVersion) return;
    entries = result;
    loading = false;
    render();
  } catch (err) {
    if (id !== request || version !== accountVersion) return;
    loading = false;
    loadFailed = true;
    $('notice').textContent = err.message;
    render();
  }
}

function changeMonth(offset) {
  const { first } = bounds();
  first.setUTCMonth(first.getUTCMonth() + offset);
  const date = iso(first);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '1900-01-01') return;
  viewDate(date);
}
$('prev').onclick = () => changeMonth(-1);
$('next').onclick = () => changeMonth(1);
$('today').onclick = () => viewDate(localToday());

function viewDate(date) {
  const nextMonth = date.slice(0, 7);
  if (nextMonth !== month) entries = [];
  selected = date;
  month = nextMonth;
  refresh();
}

const picker = $('month-picker');
const pickerForm = $('month-picker-form');
const pickerMonth = $('jump-month');
const pickerYear = $('jump-year');
function renderMonthOptions() {
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  $('month-options').replaceChildren(...Array.from({ length: 12 }, (_, index) => {
    const value = String(index + 1).padStart(2, '0');
    const button = element('button', '', monthName.format(new Date(Date.UTC(2024, index, 1))));
    button.type = 'button';
    button.setAttribute('aria-pressed', String(value === pickerMonth.value));
    button.onclick = () => { pickerMonth.value = value; pickerForm.requestSubmit(); };
    return button;
  }));
}
renderMonthOptions();

function showMonthPicker(show) {
  $('jump').setAttribute('aria-expanded', String(show));
  if (show) {
    [pickerYear.value, pickerMonth.value] = month.split('-');
    renderMonthOptions();
    if (!picker.open) picker.showModal();
    $('month-options').querySelector('[aria-pressed=true]')?.focus();
  } else if (picker.open) picker.close();
}

$('jump').onclick = () => showMonthPicker(true);
$('close-month-picker').onclick = () => showMonthPicker(false);
picker.onclose = () => { $('jump').setAttribute('aria-expanded', 'false'); };
pickerForm.onsubmit = (event) => {
  event.preventDefault();
  const year = Number(pickerYear.value);
  if (!Number.isInteger(year) || year < 1900 || year > 9999) return;
  showMonthPicker(false);
  $('jump').focus();
  viewDate(year + '-' + pickerMonth.value + '-01');
};

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function render() {
  const { first, last } = bounds();
  const today = localToday();
  const sticky = calendarTheme.value === 'sticky';
  $('days').closest('.calendar').classList.toggle('sticky-board', sticky);
  const offset = (first.getUTCDay() + 6) % 7;
  $('month').textContent = monthFormat.format(first);
  $('prev').disabled = month === '1900-01';
  $('next').disabled = month === '9999-12';
  $('days').setAttribute('aria-busy', String(loading));
  if (picker.open) [pickerYear.value, pickerMonth.value] = month.split('-');
  const cells = Array.from({ length: offset }, () => element('div', 'blank'));
  // Datas únicas evitam contar duas vezes registos sobrepostos.
  const vacation = new Set();
  const freelance = new Set();
  const projects = new Map();
  for (let day = 1; day <= last.getUTCDate(); day++) {
    const date = new Date(first);
    date.setUTCDate(day);
    const value = iso(date);
    const types = new Map();
    let recordCount = 0;
    let noteDetail = '';
    for (const entry of entries) {
      if (entry.start > value || entry.end < value) continue;
      recordCount++;
      if (sticky && !noteDetail) noteDetail = entry.project || entry.note;
      types.set(entry.kind, (types.get(entry.kind) || 0) + (entry.kind === 'extra' ? entry.minutes : 1));
      if (entry.kind === 'vacation') vacation.add(value);
      if (entry.kind === 'freelance') {
        freelance.add(value);
        if (!projects.has(entry.project)) projects.set(entry.project, new Set());
        projects.get(entry.project).add(value);
      }
    }
    const button = element('button', 'day');
    if (sticky) {
      const paper = paperFor(value);
      button.style.setProperty('--paper', paper.color);
      button.style.setProperty('--tilt', paper.rotation + 'deg');
      button.style.setProperty('--paper-x', paper.x + 'px');
      button.style.setProperty('--paper-y', paper.y + 'px');
    }
    button.dataset.date = value;
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-pressed', String(value === selected));
    button.setAttribute(
      'aria-label',
      [dayFormat.format(date), ...Array.from(types.keys(), (type) => labels[type])].join(', '),
    );
    if (value === today) button.setAttribute('aria-current', 'date');
    button.append(element('span', 'number', day));
    if (sticky) {
      const preview = element('span', 'note-preview');
      for (const [type, total] of Array.from(types).slice(0, 2)) {
        const label = type === 'extra' ? duration(total) + t(' extra') : labels[type];
        const line = element('span', 'note-line', label);
        if (type === 'freelance') line.dataset.compact = 'Freel.';
        if (type === 'extra') line.dataset.compact = duration(total);
        preview.append(line);
      }
      if (types.size > 2) preview.append(element('span', 'note-more', '+' + (types.size - 2)));
      else if (recordCount > types.size) preview.append(element('span', 'note-more', recordCount + t(' reg.')));
      if (noteDetail) preview.append(element('span', 'note-detail', noteDetail));
      preview.setAttribute('aria-hidden', 'true');
      button.append(preview);
    } else {
      const markers = element('span', 'markers');
      for (const [type, total] of types) {
        const label = type === 'extra' ? duration(total) + t(' extra') : labels[type];
        markers.append(element('span', 'day-tag ' + type, label));
      }
      markers.setAttribute('aria-hidden', 'true');
      button.append(markers);
    }
    button.onclick = () => {
      selected = value;
      const previous = $('days').querySelector('[aria-pressed=true]');
      previous?.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      if (!loading && !loadFailed && !entries.some(entry => includesDay(entry, value))) {
        openEditor();
      } else {
        renderAgenda();
        dayDialog.showModal();
      }
    };
    cells.push(button);
  }
  // A grelha reserva seis semanas, incluindo nos meses mais curtos.
  while (cells.length < 6 * 7) cells.push(element('div', 'blank'));
  const focusedDate = $('days').contains(document.activeElement) && document.activeElement.dataset.date;
  $('days').replaceChildren(...cells);
  if (focusedDate)
    $('days')
      .querySelector('[data-date="' + focusedDate + '"]')
      ?.focus({ preventScroll: true });
  const extraMinutes = entries.reduce(
    (total, entry) => total + (entry.kind === 'extra' ? entry.minutes : 0),
    0,
  );
  const available = !loading && !loadFailed;
  $('month-summary').hidden = !available || !(extraMinutes || vacation.size || freelance.size);
  $('extra-metric').hidden = !extraMinutes;
  $('vacation-metric').hidden = !vacation.size;
  $('freelance-metric').hidden = !freelance.size;
  $('extra-total').textContent = duration(extraMinutes);
  renderEarnings(first, last, extraMinutes);
  $('vacation-total').textContent = count(vacation.size);
  $('freelance-total').textContent = count(freelance.size);
  $('project-section').hidden = !projects.size;
  $('projects').replaceChildren(
    ...Array.from(projects, ([project, dates]) => {
      const row = element('li');
      row.append(element('span', '', project || t('Sem projeto')), element('strong', '', count(dates.size)));
      return row;
    }),
  );
  renderAgenda();
}

function renderEarnings(first, last, extraMinutes) {
  const overtimeRate = account?.overtime_rate_cents;
  const overtime = overtimeRate == null ? 0 : Math.round((extraMinutes * overtimeRate) / 60);
  let freelance = 0;
  let missingFreelance = false;
  let hasFreelance = false;
  let hasKnownFreelance = false;
  for (const entry of entries) {
    if (entry.kind !== 'freelance') continue;
    if (entry.amount_cents != null && entry.start < iso(first)) continue;
    hasFreelance = true;
    // Um valor fixo entra uma vez, no mês de início. Uma diária acompanha os dias de cada mês.
    if (entry.amount_cents != null) {
      freelance += entry.amount_cents;
      hasKnownFreelance = true;
    } else if (entry.daily_rate_cents != null) {
      const from = Math.max(Date.parse(entry.start), first.getTime());
      const to = Math.min(Date.parse(entry.end), last.getTime());
      freelance += ((to - from) / 86400000 + 1) * entry.daily_rate_cents;
      hasKnownFreelance = true;
    } else {
      missingFreelance = true;
    }
  }
  const missingOvertime = extraMinutes > 0 && overtimeRate == null;
  const unavailable = loading || loadFailed;
  $('month-earnings').hidden = unavailable || !(extraMinutes || hasFreelance);
  // Uma única origem de rendimento já está representada pelo total.
  $('earnings-breakdown').hidden = unavailable || !(extraMinutes && hasFreelance);
  $('overtime-pay').textContent = unavailable || missingOvertime ? '—' : formatMoney(overtime);
  $('freelance-pay').textContent = unavailable || !hasKnownFreelance ? '—' : formatMoney(freelance);
  const hasKnownPay = (extraMinutes > 0 && overtimeRate != null) || hasKnownFreelance;
  $('total-pay').textContent = unavailable || !hasKnownPay ? '—' : formatMoney(overtime + freelance);
  const notes = [];
  if (missingOvertime) notes.push(t('Define o valor da hora extra no perfil para completar o total.'));
  if (missingFreelance) notes.push(t('Há trabalhos freelance sem valor definido.'));
  $('earnings-note').hidden = unavailable || !notes.length;
  $('earnings-note').textContent = notes.join(' ');
}

const includesDay = (entry, date) => entry.start <= date && entry.end >= date;
const dayDialog = $('day-dialog');
$('close-day').onclick = () => dayDialog.close();
$('new-day-entry').onclick = () => openEditor();

function renderAgenda() {
  $('day-title').textContent = dayFormat.format(new Date(selected));
  const matches = entries.filter((entry) => includesDay(entry, selected));
  $('new-day-entry').disabled = loading;
  $('agenda-empty').hidden = Boolean(matches.length);
  $('agenda-empty').textContent = loading
    ? t('A carregar registos…')
    : loadFailed
      ? t('Não foi possível carregar os registos.')
      : t('Sem registos para este dia.');
  $('agenda-list').replaceChildren(
    ...matches.map((entry) => {
      const row = element('li');
      const button = element('button');
      button.append(element('strong', entry.kind, labels[entry.kind]));
      const span =
        entry.start !== entry.end
          ? shortDate.formatRange(new Date(entry.start), new Date(entry.end))
          : '';
      const price =
        entry.kind !== 'freelance'
          ? ''
          : entry.amount_cents != null
            ? formatMoney(entry.amount_cents) + t(' pelo trabalho')
            : entry.daily_rate_cents != null
              ? formatMoney(entry.daily_rate_cents) + t('/dia')
              : t('Sem valor definido');
      const detail = [
        entry.kind === 'extra' ? duration(entry.minutes) : '',
        entry.project,
        span,
        price,
        entry.note,
      ]
        .filter(Boolean)
        .join(' · ');
      if (detail) button.append(element('small', '', detail));
      button.onclick = () => openEditor(entry);
      row.append(button);
      return row;
    }),
  );
}

// As setas percorrem a grelha. Enter e Espaço selecionam o dia em foco.
$('days').onkeydown = (event) => {
  const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const offset = offsets[event.key];
  if (!offset || !event.target.dataset.date) return;
  event.preventDefault();
  const date = new Date(event.target.dataset.date);
  date.setUTCDate(date.getUTCDate() + offset);
  $('days')
    .querySelector('[data-date="' + iso(date) + '"]')
    ?.focus();
};

const editor = $('editor');
const form = $('entry-form');
const fields = form.elements;
function editorFields() {
  const extra = fields.kind.value === 'extra';
  $('duration').hidden = !extra;
  $('end-field').hidden = extra;
  $('start-label').textContent = extra ? t('Data') : t('De');
  fields.end.required = !extra;
  const freelance = fields.kind.value === 'freelance';
  $('project-field').hidden = $('amount-field').hidden = $('amount-hint').hidden = !freelance;
}
fields.kind.onchange = editorFields;
fields.start.onchange = () => {
  if (fields.end.value < fields.start.value) fields.end.value = fields.start.value;
};
function renderAmountHint(entry) {
  const rate = entry?.daily_rate_cents ?? account?.labor_rate_cents;
  $('amount-hint').textContent =
    rate == null
      ? t('O valor fixo é contabilizado no mês em que o trabalho começa.')
      : t('Em branco, aplica {rate} por dia. Um valor fixo entra no mês de início.').replace('{rate}', formatMoney(rate));
}
function openEditor(entry) {
  editing = entry?.id || null;
  fields.kind.value = entry?.kind || 'extra';
  fields.start.value = entry?.start || selected;
  fields.end.value = entry?.end || selected;
  fields.hours.value = Math.floor((entry?.minutes || 0) / 60);
  fields.minutes.value = (entry?.minutes || 0) % 60;
  fields.project.value = entry?.project || '';
  fields.amount.value = moneyInput(entry?.amount_cents);
  renderAmountHint(entry);
  fields.note.value = entry?.note || '';
  $('entry-error').textContent = '';
  $('editor-title').textContent = editing ? t('Editar registo') : t('Novo registo');
  $('delete-entry').hidden = !editing;
  editorFields();
  editor.showModal();
}
$('add').onclick = () => openEditor();
let saving = false;
$('close-editor').onclick = () => {
  if (!saving) editor.close();
};
async function save(method, data) {
  if (saving) return;
  saving = $('save-entry').disabled = $('delete-entry').disabled = true;
  $('entry-error').textContent = '';
  try {
    await api(editing ? 'entries/' + editing : 'entries', method, data);
    const date = data?.start;
    if (date && (selected < date || selected > data.end)) {
      selected = date;
      if (!date.startsWith(month)) entries = [];
      month = date.slice(0, 7);
    }
    editor.close();
    await refresh();
  } catch (err) {
    $('entry-error').textContent = err.message;
  } finally {
    saving = $('save-entry').disabled = $('delete-entry').disabled = false;
  }
}
form.onsubmit = (event) => {
  event.preventDefault();
  const kind = fields.kind.value;
  const start = fields.start.value;
  let amount = null;
  try {
    if (kind === 'freelance') amount = parseMoney(fields.amount.value);
  } catch (error) {
    $('entry-error').textContent = error.message;
    fields.amount.focus();
    return;
  }
  save(editing ? 'PUT' : 'POST', {
    kind,
    start,
    end: kind === 'extra' ? start : fields.end.value,
    minutes: Number(fields.hours.value) * 60 + Number(fields.minutes.value),
    project: fields.project.value,
    amount_cents: amount,
    note: fields.note.value,
  });
};
$('delete-entry').onclick = () => {
  if (!saving && window.confirm(t('Eliminar este registo?'))) save('DELETE');
};
editor.oncancel = (event) => {
  if (saving) event.preventDefault();
};

// A preferência visual não depende da ligação à base de dados.
const themeKey = user => 'ritmo:theme:' + user.id;
const darkMode = $('dark-mode');
const calendarTheme = $('calendar-theme');
const calendarThemeKey = user => 'ritmora:calendar-theme:' + user.id;

function readCalendarTheme(user) {
  try {
    return user && localStorage.getItem(calendarThemeKey(user)) === 'sticky' ? 'sticky' : 'classic';
  } catch {
    return 'classic';
  }
}

calendarTheme.onchange = () => {
  try { localStorage.setItem(calendarThemeKey(account), calendarTheme.value); } catch {}
  render();
};
function readTheme(user) {
  try { return Boolean(user) && localStorage.getItem(themeKey(user)) === 'dark'; }
  catch { return false; }
}
function applyTheme(enabled) {
  document.documentElement.dataset.theme = enabled ? 'dark' : 'light';
  darkMode.checked = enabled;
}
darkMode.onchange = () => {
  applyTheme(darkMode.checked);
  try {
    localStorage.setItem(themeKey(account), darkMode.checked ? 'dark' : 'light');
  } catch {
    // O tema continua ativo nesta sessão mesmo se o navegador bloquear o armazenamento.
  }
};

const profileDialog = $('profile-dialog');
const profileForm = $('profile-form');
const profileFields = profileForm.elements;
const profileSave = $('save-profile');
$('profile-button').onclick = () => {
  profileFields.overtime.value = moneyInput(account.overtime_rate_cents);
  profileFields.labor.value = moneyInput(account.labor_rate_cents);
  $('profile-error').textContent = '';
  profileDialog.showModal();
};
$('close-profile').onclick = () => {
  if (!profileSave.disabled) profileDialog.close();
};
function isProfileBackdrop(event) {
  if (event.target !== profileDialog) return false;
  const { left, right, top, bottom } = profileDialog.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}

// Só fecha quando o clique começa e termina fora do perfil.
let profileBackdropPressed = false;
profileDialog.onpointerdown = (event) => {
  profileBackdropPressed = isProfileBackdrop(event);
};
profileDialog.onclick = (event) => {
  if (profileBackdropPressed && isProfileBackdrop(event) && !profileSave.disabled) profileDialog.close();
  profileBackdropPressed = false;
};
profileDialog.oncancel = (event) => {
  if (profileSave.disabled) event.preventDefault();
};
profileForm.onsubmit = async (event) => {
  event.preventDefault();
  profileSave.disabled = true;
  $('profile-error').textContent = '';
  const version = accountVersion;
  try {
    const updated = await api('profile', 'PUT', {
      overtime_rate_cents: parseMoney(profileFields.overtime.value),
      labor_rate_cents: parseMoney(profileFields.labor.value),
    });
    if (version !== accountVersion) return;
    account = updated;
    profileDialog.close();
    render();
  } catch (error) {
    $('profile-error').textContent = error.message;
  } finally {
    profileSave.disabled = false;
  }
};

const deleteDialog = $('delete-account-dialog');
const deleteForm = $('delete-account-form');
const deleteButton = $('confirm-delete-account');
const params = new URLSearchParams(location.search);
const deletionKey = 'ritmora:delete-account';
let deletionRequested = params.get('eliminar-conta') === '1';
try {
  if (deletionRequested) sessionStorage.setItem(deletionKey, '1');
  deletionRequested ||= sessionStorage.getItem(deletionKey) === '1';
} catch {}
if (deletionRequested) mode(false);

function openDeleteAccount() {
  deletionRequested = false;
  try { sessionStorage.removeItem(deletionKey); } catch {}
  if (params.has('eliminar-conta')) history.replaceState(null, '', location.pathname);
  $('delete-account-email').textContent = account.email;
  $('delete-account-error').textContent = '';
  deleteForm.reset();
  deleteDialog.showModal();
}

$('open-delete-account').onclick = openDeleteAccount;
$('cancel-delete-account').onclick = () => {
  if (!deleteButton.disabled) deleteDialog.close();
};
deleteDialog.oncancel = event => { if (deleteButton.disabled) event.preventDefault(); };
deleteForm.onsubmit = async event => {
  event.preventDefault();
  if (deleteButton.disabled) return;
  deleteButton.disabled = true;
  $('delete-account-error').textContent = '';
  const deletingAccount = account;
  try {
    await api('profile', 'DELETE', {
      confirmation: isEnglish && deleteForm.elements.confirmation.value === 'DELETE'
        ? 'ELIMINAR' : deleteForm.elements.confirmation.value,
      accountId: deletingAccount.id,
    });
    try {
      localStorage.removeItem(themeKey(deletingAccount));
      localStorage.removeItem(calendarThemeKey(deletingAccount));
    } catch {}
    setAccount(null);
    mode(false);
    $('notice').textContent = t('A tua conta e os dados associados foram eliminados.');
  } catch (error) {
    (deleteDialog.open ? $('delete-account-error') : $('notice')).textContent = error.message;
  } finally {
    deleteButton.disabled = false;
  }
};

const googleResult = new URLSearchParams(location.search).get('google');
if (googleResult) {
  const messages = {
    existing: t('Já existe uma conta com esse email. Entra com a tua palavra-passe.'),
    failed: t('O início de sessão com Google foi cancelado ou falhou. Tenta novamente.'),
    unavailable: t('O início de sessão com Google está temporariamente indisponível.'),
  };
  $('notice').textContent = messages[googleResult] || messages.failed;
  history.replaceState(null, '', location.pathname);
}
document.addEventListener('ritmora:languagechange', () => {
  refreshFormatters();
  renderAuthMode();
  renderMonthOptions();
  if (account) {
    // Conserva as opções que o utilizador já introduziu no seletor de mês.
    const pendingMonth = pickerMonth.value;
    const pendingYear = pickerYear.value;
    render();
    if (picker.open) {
      pickerMonth.value = pendingMonth;
      pickerYear.value = pendingYear;
      renderMonthOptions();
    }
  }
  if (editor.open) {
    editorFields();
    renderAmountHint(entries.find(entry => entry.id === editing));
    $('editor-title').textContent = editing ? t('Editar registo') : t('Novo registo');
  }
  for (const id of ['notice', 'auth-error', 'profile-error', 'entry-error', 'delete-account-error']) {
    const message = $(id);
    if (message.textContent) message.textContent = translateDisplayedMessage(message.textContent);
  }
});

api('auth/options').then(({ google }) => { $('google-login').hidden = !google; }).catch(() => {});

api('session')
  .then(setAccount)
  .catch((err) => {
    $('notice').textContent = err.message;
    setAccount(null);
  });
