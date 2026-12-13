import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Animated, Image, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { languageKey, translatedError, translator } from './language.js';

const origin = 'https://gestao-ritmora.vercel.app';
const googleReturn = 'gestao.ritmora.app://google';
const entryLabels = { extra: 'Horas extra', vacation: 'Férias', freelance: 'Freelance' };
const calendarThemes = { classic: 'Clássico', sticky: 'Post-its' };
// As cores correspondem às colunas do mural Post-its na versão web.
const paperColors = ['#AFE5F4', '#DBB7F4', '#E4F4FA', '#FFC4DF', '#FFEB9E', '#C6EDAC', '#D8E7FF'];
const paperInk = '#272137';
const dateString = d => d.toISOString().slice(0, 10);
const now = new Date();
const today = dateString(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
const formatters = Object.fromEntries(['pt-PT', 'en-GB'].map(locale => [locale, {
  month: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  day: new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
  money: new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }),
}]));
const dayMs = 86400000;
let cookie;
async function api(path, method = 'GET', data) {
  const result = await fetch(origin + '/api/' + path, {
    method,
    credentials: 'omit',
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
  const payload = await result.json();
  if (!result.ok) throw Object.assign(new Error(typeof payload === 'string' ? payload : 'O pedido falhou.'), { status: result.status });
  const set = result.headers.get('set-cookie');
  const session = set?.match(/__Host-ritmora=[\w.-]+/)?.[0];
  if (['register', 'login', 'auth/google/mobile/exchange'].includes(path) && !session) throw Error('Não foi possível guardar a sessão.');
  if (session) {
    cookie = session;
    await SecureStore.setItemAsync('ritmora-session', session);
  }
  return payload;
}
function cents(input) {
  const value = input.trim();
  if (!value) return null;
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(value)) throw Error('Introduz um valor válido em euros.');
  return Math.round(Number(value.replace(',', '.')) * 100);
}
const time = minutes => Math.floor(minutes / 60) + ' h' + (minutes % 60 ? ' ' + minutes % 60 + ' min' : '');

export default function App() {
  return <SafeAreaProvider><Ritmora /></SafeAreaProvider>;
}

function Ritmora() {
  const [language, setLanguage] = useState(null);
  const [user, setUser] = useState(null);
  const [starting, setStarting] = useState(true);
  const [google, setGoogle] = useState(false);
  const googleVerifier = useRef(null);
  const bodyScroll = useRef(null);
  const sheetScroll = useRef(null);
  const focusedInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [register, setRegister] = useState(false);
  const [auth, setAuth] = useState({ name: '', email: '', password: '' });
  const systemTheme = useColorScheme();
  const [dark, setDark] = useState(systemTheme === 'dark');
  const [calendarTheme, setCalendarTheme] = useState('classic');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [entries, setEntries] = useState([]);
  const [day, setDay] = useState(null);
  const [draft, setDraft] = useState(null);
  const [profile, setProfile] = useState(null);
  const [deleteText, setDeleteText] = useState(null);
  const [monthJump, setMonthJump] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sheetError, setSheetError] = useState('');
  const t = translator(language);
  const english = language === 'en';
  const confirmationWord = english ? 'DELETE' : 'ELIMINAR';
  const formats = formatters[english ? 'en-GB' : 'pt-PT'];
  const labels = Object.fromEntries(Object.entries(entryLabels).map(([kind, label]) => [kind, t(label)]));
  const dayCount = count => count + ' ' + t(count === 1 ? 'dia' : 'dias');
  const editMoney = value => value == null ? '' : (value / 100).toFixed(2).replace('.', english ? '.' : ',');
  const p = dark ? { bg: '#0B1220', surface: '#111827', text: '#F1F5F9', muted: '#94A3B8', primary: '#3B82F6', accent: '#10B981', border: '#344155' }
    : { bg: '#E0F2FE', surface: '#F8FAFC', text: '#0F172A', muted: '#64748B', primary: '#2563EB', accent: '#0E766E', border: '#B4C6DD' };
  const first = new Date(month + '-01T00:00:00Z');
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  const from = dateString(first), to = dateString(last);
  const sheet = Boolean(day || draft || profile || monthJump !== null);

  function revealInput() {
    const focused = focusedInput.current;
    focused?.scroll.current?.scrollResponderScrollNativeHandleToKeyboard(focused.target, 24, true);
  }
  useEffect(() => {
    const keyboard = Keyboard.addListener('keyboardDidShow', revealInput);
    return () => keyboard.remove();
  }, []);

  useEffect(() => {
    SecureStore.getItemAsync(languageKey)
      .then(saved => setLanguage(saved === 'en' ? 'en' : 'pt'))
      .catch(() => setLanguage('pt'));
  }, []);
  useEffect(() => {
    (async () => {
      try {
        cookie = await SecureStore.getItemAsync('ritmora-session');
        const account = await api('session');
        setUser(account);
      } catch (e) { setError(e.message); }
      finally { setStarting(false); }
    })();
  }, []);
  useEffect(() => {
    api('auth/options').then(options => setGoogle(options.googleMobile === true)).catch(() => {});
  }, []);
  useEffect(() => {
    let current = true;
    if (!user?.id) return;
    Promise.all([SecureStore.getItemAsync('theme-' + user.id), SecureStore.getItemAsync('calendar-theme-' + user.id)])
      .then(([appearance, theme]) => {
        if (!current) return;
        setDark(appearance === 'dark');
        setCalendarTheme(theme === 'sticky' ? 'sticky' : 'classic');
      }).catch(() => {});
    return () => { current = false; };
  }, [user?.id]);
  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    setLoading(true);
    setError('');
    api('entries?' + new URLSearchParams({ from, to }))
      .then(data => { if (current) setEntries(data); })
      .catch(e => { if (current) { setError(e.message); if (e.status === 401) setUser(null); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [user?.id, from, to, revision]);

  async function task(work, setMessage = setError) {
    if (busy) return;
    setMessage('');
    setBusy(true);
    try { await work(); } catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  }
  function move(offset) {
    const next = new Date(first);
    next.setUTCMonth(next.getUTCMonth() + offset);
    const date = dateString(next);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '1900-01-01' || date.slice(0, 7) === month) return;
    setEntries([]); setMonth(date.slice(0, 7));
  }
  function openEntry(date, existing) {
    setSheetError('');
    setDraft(existing ? {
      ...existing, hours: String(Math.floor(existing.minutes / 60)), remainder: String(existing.minutes % 60),
      amount: editMoney(existing.amount_cents),
    } : { kind: 'extra', start: date, end: date, hours: '0', remainder: '0', project: '', amount: '', note: '' });
  }
  function openDay(date) {
    setSheetError('');
    if (entries.some(item => item.start <= date && item.end >= date)) setDay(date);
    else openEntry(date);
  }
  function chooseLanguage(next) {
    setLanguage(next);
    SecureStore.setItemAsync(languageKey, next).catch(() => setError('O idioma foi aplicado, mas não ficou guardado.'));
  }
  function chooseCalendarTheme(theme) {
    setCalendarTheme(theme);
    SecureStore.setItemAsync('calendar-theme-' + user.id, theme).catch(() => setSheetError('O tema foi aplicado, mas não ficou guardado.'));
  }
  function clearSession() {
    cookie = null;
    return SecureStore.deleteItemAsync('ritmora-session');
  }
  function close() {
    if (busy) return;
    setSheetError('');
    if (deleteText !== null) setDeleteText(null);
    else if (monthJump !== null) setMonthJump(null);
    else if (draft) setDraft(null);
    else { setDay(null); setProfile(null); }
  }
  const monthEntries = entries.filter(item => item.start <= to && item.end >= from);
  const minutes = monthEntries.reduce((sum, item) => sum + (item.kind === 'extra' ? item.minutes : 0), 0);
  const uniqueDays = kind => Array.from({ length: last.getUTCDate() }, (_, i) => month + '-' + String(i + 1).padStart(2, '0'))
    .filter(date => monthEntries.some(item => item.kind === kind && item.start <= date && item.end >= date)).length;
  const vacation = uniqueDays('vacation'), freelance = uniqueDays('freelance');
  const projects = new Map();
  let freelanceCents = 0;
  let hasFreelancePay = false;
  let knownFreelancePay = false;
  let missingFreelancePay = false;
  for (const entry of monthEntries.filter(item => item.kind === 'freelance')) {
    const start = Math.max(Date.parse(from), Date.parse(entry.start));
    const end = Math.min(Date.parse(to), Date.parse(entry.end));
    const days = projects.get(entry.project || '') ?? new Set();
    for (let stamp = start; stamp <= end; stamp += dayMs) days.add(stamp);
    projects.set(entry.project || '', days);
    // Um preço fixo conta no mês de início e uma diária acompanha os dias do mês.
    if (entry.amount_cents != null && entry.start < from) continue;
    hasFreelancePay = true;
    if (entry.amount_cents != null || entry.daily_rate_cents != null) {
      knownFreelancePay = true;
      freelanceCents += entry.amount_cents ?? ((end - start) / dayMs + 1) * entry.daily_rate_cents;
    } else {
      missingFreelancePay = true;
    }
  }
  const knownExtraPay = minutes > 0 && user?.overtime_rate_cents != null;
  const extraCents = knownExtraPay ? Math.round(minutes * user.overtime_rate_cents / 60) : 0;
  const pay = value => formats.money.format(value / 100);
  const field = (label, value, onChangeText, props = {}) => <View style={styles.field}>
    <Text style={{ color: p.text, fontWeight: '600' }}>{label}</Text>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholderTextColor={p.muted}
      onFocus={event => {
        focusedInput.current = { target: event.target, scroll: sheet ? sheetScroll : bodyScroll };
        requestAnimationFrame(revealInput);
      }}
      onBlur={() => { focusedInput.current = null; }}
      onContentSizeChange={() => requestAnimationFrame(revealInput)}
      style={[styles.input, props.multiline && styles.notesInput, { color: p.text, backgroundColor: p.surface, borderColor: p.border }]} {...props} />
  </View>;
  const button = (title, action, primary = false, disabled = false, accessibilityLabel) => <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={action} disabled={disabled}
    style={[styles.button, { backgroundColor: primary ? p.primary : p.surface, borderColor: primary ? p.primary : p.border, opacity: disabled ? .55 : 1 }]}>
    <Text style={{ color: primary ? (dark ? '#0B1220' : '#FFF') : p.text, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
  </Pressable>;
  const sticky = calendarTheme === 'sticky';
  const leadingDays = (first.getUTCDay() + 6) % 7;
  const monthDays = last.getUTCDate();
  const card = { backgroundColor: p.surface, borderColor: p.border };
  const text = { color: p.text };
  const muted = { color: p.muted };
  const summaryItem = (label, value, payment = false) => <View style={styles.summaryItem}>
    <Text style={[styles.summaryLabel, muted]}>{label}</Text>
    <Text style={[styles.summaryValue, { color: payment ? p.primary : p.text }]}>{value}</Text>
  </View>;
  const patch = (setter, key) => value => setter(current => ({ ...current, [key]: value }));

  if (starting || language === null) return <Startup palette={p} subtitle={language && t('Gestão de Tempo')} />;
  return <SafeAreaView style={[styles.screen, { backgroundColor: p.bg }]}>
    <View style={[styles.header, card]}>
      <Image source={require('./icon.png')} style={styles.icon} />
      <Text style={[styles.brand, text]}>Ritmora</Text>
      {button(english ? 'PT' : 'EN', () => chooseLanguage(english ? 'pt' : 'en'), false, false, english ? 'Português' : 'English')}
      {user && button(t('Perfil'), () => { setSheetError(''); setProfile({ overtime: editMoney(user.overtime_rate_cents), labor: editMoney(user.labor_rate_cents) }); })}
    </View>
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={bodyScroll} onLayout={revealInput} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {error ? <Text accessibilityRole="alert" style={[styles.message, text]}>{translatedError(language, error)}</Text> : null}
      {!user ? <View style={[styles.card, card]}>
        <Text style={[styles.title, text]}>{t('Gestão de Tempo')}</Text>
        <Text style={muted}>{t('Regista horas extra, férias e trabalho freelance.')}</Text>
        {register && field(t('Nome'), auth.name, patch(setAuth, 'name'))}
        {field('Email', auth.email, patch(setAuth, 'email'), { keyboardType: 'email-address', autoCapitalize: 'none' })}
        {field(t('Palavra-passe'), auth.password, patch(setAuth, 'password'), { secureTextEntry: true })}
        {button(register ? t('Criar conta') : t('Entrar'), () => task(async () => {
          const account = await api(register ? 'register' : 'login', 'POST', auth);
          setUser(account); setAuth({ name: '', email: '', password: '' });
        }), true, busy)}
        {google && button(t('Continuar com Google'), () => task(async () => {
          const bytes = await Crypto.getRandomBytesAsync(32);
          const verifier = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
          googleVerifier.current = verifier;
          const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier);
          try {
            const result = await WebBrowser.openAuthSessionAsync(
              origin + '/api/auth/google?mobile_challenge=' + challenge, googleReturn,
            );
            if (result.type !== 'success') return;
            const url = new URL(result.url);
            if (url.protocol !== 'gestao.ritmora.app:' || url.hostname !== 'google' || !googleVerifier.current) {
              throw Error('Não foi possível entrar com Google. Tenta novamente.');
            }
            const code = url.searchParams.get('code');
            if (!code) throw Error(url.searchParams.get('error') === 'existing'
              ? 'Já existe uma conta com esse email. Entra com palavra-passe.'
              : 'Não foi possível entrar com Google. Tenta novamente.');
            await api('auth/google/mobile/exchange', 'POST', { code, verifier });
            setUser(await api('session'));
          } finally {
            googleVerifier.current = null;
          }
        }), false, busy)}
        {button(register ? t('Já tenho conta') : t('Criar conta'), () => { setRegister(!register); setError(''); })}
      </View> : <>
        <View style={styles.heading}><Text style={[styles.title, text, { flex: 1 }]}>{t('Calendário de trabalho')}</Text>{button(t('Novo'), () => openEntry(month === today.slice(0, 7) ? today : from), true)}</View>
        <View style={[styles.card, card, sticky && { backgroundColor: dark ? '#1A2332' : '#E7E3DA' }]}>
          <View style={styles.heading}>
            <Text style={[styles.subtitle, text, sticky && styles.paperHeading]}>{formats.month.format(first)}</Text>
            {loading && <ActivityIndicator color={p.primary} />}
          </View>
          <View style={styles.row}>
            {button(t('Anterior'), () => move(-1))}
            {button(t('Hoje'), () => { if (month !== today.slice(0, 7)) { setEntries([]); setMonth(today.slice(0, 7)); } })}
            {button(t('Seguinte'), () => move(1))}
            {button(t('Escolher mês'), () => { setSheetError(''); setMonthJump(month); })}
          </View>
          <View style={styles.grid}>
            {['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(label => <Text key={label} style={[styles.week, muted]}>{t(label)}</Text>)}
            {/* Reserva seis semanas para manter a altura ao mudar de mês. */}
            {Array.from({ length: 6 * 7 }, (_, slot) => {
              const i = slot - leadingDays;
              if (i < 0 || i >= monthDays) {
                return <View key={'blank' + slot} style={sticky ? styles.paperSlot : styles.cell} />;
              }
              const date = month + '-' + String(i + 1).padStart(2, '0');
              const records = monthEntries.filter(entry => entry.start <= date && entry.end >= date);
              const kinds = [...new Set(records.map(entry => entry.kind))];
              const weekday = slot % 7;
              const isToday = date === today;
              const detail = records.find(entry => entry.project || entry.note);
              const accessibilityLabel = [formats.day.format(new Date(date)), ...kinds.map(kind => labels[kind])].join(', ');
              if (sticky) return <Pressable key={date} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
                onPress={() => openDay(date)} style={styles.paperSlot}>
                <View style={[styles.paper, {
                  backgroundColor: paperColors[weekday],
                  borderColor: isToday ? '#204185' : 'transparent',
                  transform: [{ rotate: i % 2 ? '.7deg' : '-.7deg' }],
                }]}>
                  <Text style={[styles.paperDay, isToday && styles.paperToday]}>{i + 1}</Text>
                  {kinds.slice(0, 2).map(kind => <Text key={kind} numberOfLines={1} style={styles.paperLine}>
                    {kind === 'extra' ? time(records.reduce((sum, entry) => sum + (entry.kind === 'extra' ? entry.minutes : 0), 0)) : kind === 'vacation' ? t('Férias') : 'Freel.'}
                  </Text>)}
                  {kinds.length > 2 ? <Text style={styles.paperDetail}>+{kinds.length - 2}</Text> :
                    detail ? <Text numberOfLines={1} style={styles.paperDetail}>{detail.project || detail.note}</Text> : null}
                </View>
              </Pressable>;
              return <Pressable key={date} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
                onPress={() => openDay(date)} style={[styles.cell, { borderColor: isToday ? p.primary : p.border }]}>
                <Text style={[text, isToday && { color: p.primary, fontWeight: '800' }]}>{i + 1}</Text>
                <View style={styles.dots}>{kinds.map(kind => <View key={kind} style={[styles.dot, {
                  backgroundColor: kind === 'extra' ? p.primary : kind === 'freelance' ? p.accent : p.text,
                }]} />)}</View>
              </Pressable>;
            })}
          </View>
          {!sticky && <View style={styles.row}>{Object.entries(labels).map(([kind, label]) =>
            <Text key={kind} style={muted}><Text style={{ color: kind === 'extra' ? p.primary : kind === 'freelance' ? p.accent : p.text }}>● </Text>{label}</Text>
          )}</View>}
        </View>
        {(minutes || vacation || freelance) ? <View style={[styles.summaryCard, card]}>
          <View style={styles.summaryItems}>
            {minutes > 0 && summaryItem(t('Horas extra'), time(minutes))}
            {vacation > 0 && summaryItem(t('Férias'), dayCount(vacation))}
            {freelance > 0 && summaryItem('Freelance', dayCount(freelance))}
            {Boolean(minutes || hasFreelancePay) && summaryItem(t('A receber (estimativa)'), knownExtraPay || knownFreelancePay ? pay(extraCents + freelanceCents) : '—', true)}
          </View>
          {minutes > 0 && hasFreelancePay && <View style={[styles.summaryBreakdown, { borderColor: p.border }]}>
            <Text style={[styles.summaryLabel, muted]}>{labels.extra} {knownExtraPay ? pay(extraCents) : '—'}</Text>
            <Text style={[styles.summaryLabel, muted]}>Freelance {knownFreelancePay ? pay(freelanceCents) : '—'}</Text>
          </View>}
          {minutes > 0 && !knownExtraPay && <Text style={[styles.summaryLabel, muted]}>{t('Define a tarifa de hora extra no Perfil.')}</Text>}
          {missingFreelancePay && <Text style={[styles.summaryLabel, muted]}>{t('Há trabalhos freelance sem valor definido.')}</Text>}
        </View> : null}
        {projects.size > 0 && <View style={[styles.card, card]}><Text style={[styles.subtitle, text]}>{t('Freelance por projeto')}</Text>
          {[...projects].map(([project, days]) => <Text key={project} style={text}>{project || t('Sem projeto')} · {dayCount(days.size)}</Text>)}</View>}
      </>}
    </ScrollView>
    </KeyboardAvoidingView>
    <Modal visible={sheet} transparent animationType="fade" onRequestClose={close}>
      <SafeAreaView style={styles.overlay}>
        <KeyboardAvoidingView style={[styles.keyboardSheet, monthJump !== null && styles.monthOverlay]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable accessibilityLabel={t('Fechar')} onPress={close} style={StyleSheet.absoluteFill} />
        <ScrollView ref={sheetScroll} onLayout={revealInput} style={[styles.sheet, card, monthJump !== null && styles.monthPopup]} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <Text style={[styles.subtitle, text]}>{deleteText !== null ? t('Eliminar conta') : monthJump !== null ? t('Escolher mês') : draft ? (draft.id ? t('Editar registo') : t('Novo registo')) : profile ? t('Perfil') : day && formats.day.format(new Date(day))}</Text>
            {button(t('Fechar'), close, false, busy)}
          </View>
          {sheetError ? <Text accessibilityRole="alert" style={text}>{translatedError(language, sheetError)}</Text> : null}
          {deleteText !== null ? <>
            <Text style={text}>{t('A conta {email}, os registos e as sessões serão apagados definitivamente.').replace('{email}', () => user?.email || '')}</Text>
            {field(t('Escreve ELIMINAR para confirmar'), deleteText, setDeleteText, { autoCapitalize: 'characters' })}
            {button(t('Eliminar definitivamente'), () => task(async () => {
              await api('profile', 'DELETE', { confirmation: deleteText === confirmationWord ? 'ELIMINAR' : '', accountId: user.id });
              await clearSession();
              await Promise.all(['theme-', 'calendar-theme-'].map(key => SecureStore.deleteItemAsync(key + user.id).catch(() => {})));
              setCalendarTheme('classic');
              setDeleteText(null); setProfile(null); setUser(null); setDark(false); setEntries([]);
            }, setSheetError), false, busy || deleteText !== confirmationWord)}
          </> : monthJump !== null ? <>
            <View style={styles.heading}>
              {button('‹', () => setMonthJump((Number(monthJump.slice(0, 4)) - 1) + monthJump.slice(4)), false, monthJump.startsWith('1900'), t('Ano anterior'))}
              <Text style={[styles.subtitle, text]}>{monthJump.slice(0, 4)}</Text>
              {button('›', () => setMonthJump((Number(monthJump.slice(0, 4)) + 1) + monthJump.slice(4)), false, monthJump.startsWith('9999'), t('Ano seguinte'))}
            </View>
            <View style={styles.monthGrid}>
              {Array.from({ length: 12 }, (_, index) => {
                const value = monthJump.slice(0, 4) + '-' + String(index + 1).padStart(2, '0');
                const label = new Intl.DateTimeFormat(english ? 'en-GB' : 'pt-PT', { month: 'long', timeZone: 'UTC' }).format(new Date(value + '-01T00:00:00Z'));
                return <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: value === month }}
                  onPress={() => {
                    if (value !== month) { setEntries([]); setMonth(value); }
                    setMonthJump(null);
                  }} style={[styles.monthOption, { backgroundColor: value === month ? p.primary : p.surface, borderColor: p.border }]}>
                  <Text style={{ color: value === month ? '#FFF' : p.text, textAlign: 'center', textTransform: 'capitalize' }}>{label}</Text>
                </Pressable>;
              })}
            </View>
          </> : draft ? <>
            <View style={styles.row}>{Object.entries(labels).map(([kind, label]) => <React.Fragment key={kind}>{button(label, () => setDraft({ ...draft, kind }), draft.kind === kind)}</React.Fragment>)}</View>
            {field(t('Data inicial (AAAA-MM-DD)'), draft.start, patch(setDraft, 'start'))}
            {draft.kind !== 'extra' && field(t('Data final (AAAA-MM-DD)'), draft.end, patch(setDraft, 'end'))}
            {draft.kind === 'extra' && <>
              {field(t('Horas'), draft.hours, patch(setDraft, 'hours'), { keyboardType: 'number-pad' })}
              {field(t('Minutos'), draft.remainder, patch(setDraft, 'remainder'), { keyboardType: 'number-pad' })}
            </>}
            {draft.kind === 'freelance' && <>
              {field(t('Projeto'), draft.project, patch(setDraft, 'project'))}
              {field(t('Valor fixo (€)'), draft.amount, patch(setDraft, 'amount'), { keyboardType: 'decimal-pad' })}
            </>}
            {field(t('Notas'), draft.note, patch(setDraft, 'note'), { multiline: true })}
            {button(t('Guardar'), () => task(async () => {
              const { id, kind, start, end, hours, remainder, project, amount, note } = draft;
              await api(id ? 'entries/' + id : 'entries', id ? 'PUT' : 'POST', {
                kind, start, end: kind === 'extra' ? start : end, minutes: Number(hours) * 60 + Number(remainder),
                project, note, amount_cents: kind === 'freelance' ? cents(amount) : null,
              });
              setDraft(null); setRevision(n => n + 1);
            }, setSheetError), true, busy)}
            {draft.id && button(t('Eliminar registo'), () => Alert.alert(t('Eliminar registo?'), t('Esta ação é definitiva.'), [
              { text: t('Cancelar'), style: 'cancel' }, { text: t('Eliminar'), style: 'destructive', onPress: () => task(async () => {
                await api('entries/' + draft.id, 'DELETE'); setDraft(null); setRevision(n => n + 1);
              }, setSheetError) },
            ]), false, busy)}
          </> : profile ? <>
            <Text style={muted}>{user?.email}</Text>
            {field(t('Hora extra (€/hora)'), profile.overtime, patch(setProfile, 'overtime'), { keyboardType: 'decimal-pad' })}
            {field(t('Mão de obra (€/dia)'), profile.labor, patch(setProfile, 'labor'), { keyboardType: 'decimal-pad' })}
            <View style={styles.heading}><Text style={text}>{t('Modo escuro')}</Text><Switch value={dark} onValueChange={value => {
              setDark(value); SecureStore.setItemAsync('theme-' + user.id, value ? 'dark' : 'light').catch(() => {});
            }} /></View>
            <Text style={[styles.subtitle, text]}>{t('Tema do calendário')}</Text>
            <View style={styles.row}>
              {Object.entries(calendarThemes).map(([theme, label]) => <Pressable key={theme}
                accessibilityRole="radio" accessibilityState={{ checked: calendarTheme === theme }}
                onPress={() => chooseCalendarTheme(theme)}
                style={[styles.button, { borderColor: calendarTheme === theme ? p.primary : p.border, backgroundColor: p.surface }]}>
                <Text style={{ color: p.text, fontWeight: calendarTheme === theme ? '800' : '500' }}>
                  {calendarTheme === theme ? '✓ ' : ''}{t(label)}
                </Text>
              </Pressable>)}
            </View>
            <Text style={muted}>{t('O tema fica guardado neste dispositivo.')}</Text>
            {button(t('Guardar tarifas'), () => task(async () => {
              setUser(await api('profile', 'PUT', { overtime_rate_cents: cents(profile.overtime), labor_rate_cents: cents(profile.labor) }));
              setProfile(null);
            }, setSheetError), true, busy)}
            <Pressable accessibilityRole="link" onPress={() => task(() => Linking.openURL(origin + '/privacidade?lang=' + language), setSheetError)} style={{ paddingVertical: 8, alignItems: 'center' }}>
              <Text style={{ color: p.primary, fontWeight: '700' }}>{t('Política de privacidade')}</Text>
            </Pressable>
            {button(t('Eliminar conta'), () => setDeleteText(''), false, busy)}
            {button(t('Sair'), () => task(async () => {
              await api('logout', 'POST'); await clearSession(); setProfile(null); setUser(null); setDark(false); setCalendarTheme('classic');
            }, setSheetError), false, busy)}
          </> : <>
            {monthEntries.filter(item => day && item.start <= day && item.end >= day).map(item => <React.Fragment key={item.id}>
              {button([labels[item.kind], item.project, item.kind === 'extra' ? time(item.minutes) : ''].filter(Boolean).join(' · '), () => openEntry(day, item))}
            </React.Fragment>)}
            {day && button(t('Novo registo'), () => openEntry(day), true)}
          </>}
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  </SafeAreaView>;
}

function Startup({ palette, subtitle }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!mounted) return;
      if (reduced) progress.setValue(1);
      else Animated.timing(progress, { toValue: 1, duration: 520, useNativeDriver: true }).start();
    }).catch(() => progress.setValue(1));
    return () => { mounted = false; progress.stopAnimation(); };
  }, [progress]);
  return <SafeAreaView style={[styles.startup, { backgroundColor: palette.bg }]}>
    <Animated.View style={{ alignItems: 'center', gap: 12, opacity: progress, transform: [{
      scale: progress.interpolate({ inputRange: [0, 1], outputRange: [.9, 1] }),
    }] }}>
      <Image source={require('./icon.png')} style={{ width: 98, height: 98, borderRadius: 18 }} />
      <Text style={{ color: palette.text, fontSize: 40, fontWeight: '800' }}>Ritmora</Text>
      <Text style={{ color: palette.muted, fontSize: 18 }}>{subtitle}</Text>
    </Animated.View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  startup: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 9, gap: 10, borderBottomWidth: 1 },
  icon: { width: 37, height: 37, borderRadius: 9 },
  brand: { fontWeight: '800', fontSize: 22, flex: 1 },
  body: { padding: 16, gap: 14, flexGrow: 1 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1, gap: 12 },
  title: { fontWeight: '800', fontSize: 26 },
  subtitle: { fontWeight: '800', fontSize: 20 },
  field: { gap: 5 },
  input: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, minHeight: 45, paddingVertical: 8, fontSize: 16 },
  notesInput: { minHeight: 100, maxHeight: 160, textAlignVertical: 'top' },
  button: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 10, justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  monthOption: { width: '31%', flexGrow: 1, minHeight: 52, borderWidth: 1, borderRadius: 9, padding: 6, justifyContent: 'center' },
  monthOverlay: { justifyContent: 'center', paddingHorizontal: 16 },
  monthPopup: { borderRadius: 20, width: '100%', maxWidth: 460, alignSelf: 'center' },
  summaryCard: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 11, paddingVertical: 8, gap: 5 },
  summaryItems: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  summaryItem: { flexGrow: 1, flexBasis: 110 },
  summaryLabel: { fontSize: 13 },
  summaryValue: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  summaryBreakdown: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 5, borderTopWidth: 1 },
  message: { paddingVertical: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  week: { width: '14.28%', textAlign: 'center', paddingBottom: 8, fontSize: 12 },
  cell: { width: '14.28%', height: 48, borderWidth: .7, borderColor: 'transparent', justifyContent: 'center', alignItems: 'center', gap: 5 },
  paperHeading: { alignSelf: 'flex-start', backgroundColor: '#FFEDB4', color: '#3D2E09', paddingHorizontal: 9, paddingVertical: 3, transform: [{ rotate: '-1deg' }] },
  paperSlot: { width: '14.28%', height: 57, padding: 2 },
  paper: { flex: 1, minHeight: 53, borderWidth: 1.5, borderRadius: 2, paddingHorizontal: 2, paddingTop: 1, elevation: 2, overflow: 'hidden' },
  paperDay: { alignSelf: 'flex-end', color: paperInk, fontSize: 11, fontWeight: '800', paddingHorizontal: 2 },
  paperToday: { color: '#FFF', backgroundColor: '#204185', borderRadius: 3 },
  paperLine: { color: paperInk, fontSize: 8.5, fontWeight: '800' },
  paperDetail: { color: '#4A4152', fontSize: 8 },
  dots: { flexDirection: 'row', gap: 2, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0B122099' },
  keyboardSheet: { flex: 1, justifyContent: 'flex-end' },
  sheet: { flexGrow: 0, maxHeight: '92%', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1 },
  sheetContent: { padding: 18, paddingBottom: 28, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
