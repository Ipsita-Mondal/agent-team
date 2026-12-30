// The Jarvis page, the two cards on the home page and the weather switch.
import { setWeather, setJarvis } from './scene.js';
import { SKIES } from './weather.js';

const MODES = [['studio', 'Studio'], ['snow', 'Snow'], ['rain', 'Rain'], ['sun', 'Sunny'], ['sunset', 'Sunset'], ['night', 'Night'], ['live', 'Live weather']];
const JOBS = [['health', 'Health check'], ['leads', 'New freelance leads'], ['tokens', 'Claude usage and cost'], ['github', 'GitHub improvements']];
const rupees = (n) => `${n < 0 ? '-' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;

export async function jarvisPage({ $, el, post, linked, go, start, words, faces }) {
  let state = await (await fetch('/jarvis')).json();
  let timer, spoken = state.briefAt;
  const call = async (path, data = {}) => {
    const r = await post(`/jarvis/${path}`, data).catch(() => null);
    if (!r?.ok) throw new Error((r && await r.text()) || 'The app did not answer');
    return r.json();
  };
  const button = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, className, onclick });
  const when = (iso) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });

  /* ---------- voice ---------- */
  let speaking = 0;
  async function speak(text) { // the Mac's own voice; an empty text stops it
    const mine = ++speaking;
    $('orb').classList.toggle('talking', Boolean(text));
    await call('say', { text }).catch((e) => { $('reply').textContent = e.message; });
    if (mine !== speaking) return; // something newer is being said
    speaking = 0;
    $('orb').classList.remove('talking');
  }

  /* ---------- weather ---------- */
  let shown = '';
  async function weather() {
    let mode = state.settings.weather, label = MODES.find(([m]) => m === mode)[1];
    if (mode === 'live') {
      try { const w = await call('weather'); [mode, label] = [w.mode, w.text]; } catch (e) { [mode, label] = ['snow', e.message]; }
      if (state.settings.weather !== 'live') return; // changed while we were asking
    }
    $('weatherName').textContent = label;
    for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.mode === state.settings.weather);
    if (mode === shown) return;
    shown = mode;
    setWeather(mode, words);
    document.body.dataset.weather = mode;
    document.body.dataset.tone = mode === 'studio' || mode === 'night' ? 'dark' : 'light';
    const [top, bottom] = SKIES[mode] ?? ['#1d1d20', '#1a1a1c'];
    document.body.style.setProperty('--sky', document.body.dataset.tone === 'dark' ? `linear-gradient(${top}, ${bottom})` : `linear-gradient(color-mix(in srgb, ${top} 38%, white), color-mix(in srgb, ${bottom} 60%, white))`);
  }
  for (const b of $('modes').children) b.onclick = async () => {
    await set({ weather: b.dataset.mode });
    if (b.dataset.mode === 'live' && !state.settings.city) { go('jarvis'); $('city').focus(); }
  };
  setInterval(() => state.settings.weather === 'live' && weather(), 30 * 60000);

  /* ---------- drawing ---------- */
  async function set(data) {
    try { state = await call('set', data); draw(); await weather(); } catch (e) { $('reply').textContent = e.message; }
  }
  const toggle = (key, text) => {
    const input = el('input', { type: 'checkbox', checked: state.settings[key], onchange: () => set({ [key]: input.checked }) });
    return el('label', { className: 'switch' }, input, text);
  };
  const run = async (job) => { try { state = await call('run', { job }); draw(); } catch (e) { $('reply').textContent = e.message; } };

  function item(job, i) {
    const row = el('div', { className: 'item' }, el('b', { textContent: i.ok === undefined ? i.title : `${i.ok ? '✓' : '!'} ${i.title}`, className: i.ok === false ? 'bad' : i.ok ? 'good' : '' }), el('span', { textContent: i.text }));
    if (job === 'github') row.append(el('div', { className: 'actions' }, button('Let the team fix it', () => start(i.ask))));
    if (job === 'leads') {
      const copy = button('Copy message', async () => { await navigator.clipboard.writeText(i.message); copy.textContent = 'Copied'; });
      row.append(el('details', {}, el('summary', { textContent: 'First message' }), el('p', { textContent: i.message })),
        el('div', { className: 'actions' }, el('a', { href: i.url, target: '_blank', rel: 'noreferrer', textContent: 'Open the post' }), copy));
    }
    return row;
  }
  function drawJob(job, title) {
    const r = state.reports[job], busy = state.running.includes(job);
    const card = $(`job-${job}`);
    const again = button(busy ? 'Checking…' : 'Check now', () => run(job));
    again.disabled = busy;
    // earlier leads stay in reach when today brings none
    const items = job === 'leads' && !r?.items.length ? state.leads.map((l) => ({ ...l, text: `${l.why} Budget: ${l.budget}. Found ${l.date}.` })) : r?.items ?? [];
    card.classList.toggle('busy', busy);
    card.replaceChildren(el('div', { className: 'kind' }, title, again), el('h3', { textContent: r?.headline ?? 'Not checked yet' }),
      ...(r?.lines ?? []).map((l) => el('p', { className: 'soft' }, ...linked(l))), ...items.map((i) => item(job, i)),
      ...(job === 'tokens' ? [toggle('saver', 'Saver mode: the team uses the small, cheap model')] : []),
      ...(r ? [el('small', { textContent: `Checked ${when(r.at)}` })] : []));
  }
  let linking = false, sheetNote = '';
  async function sheet(data) {
    [linking, sheetNote] = [!data.off, ''];
    drawMoney();
    try { state = await call('sheet', data); } catch (e) { sheetNote = e.message; }
    linking = false;
    draw();
  }
  function sheetBox() {
    const s = state.sheet;
    const go = button(linking ? 'Working…' : s ? 'Sync now' : 'Connect a Google Sheet', () => sheet(s ? { sync: true } : {}));
    go.disabled = linking;
    const note = sheetNote || (linking && !s ? 'If your browser opens, sign in to Google there. Then I make a private sheet called “Jarvis budget”.' : !s ? '' : s.error ? `Not synced. ${s.error}` : `Synced ${s.at ? when(s.at) : 'soon'}.${s.unread ? ` ${s.unread} rows need a date and an amount.` : ''}`);
    return [el('div', { className: 'actions' }, ...(s ? [el('a', { href: s.url, target: '_blank', rel: 'noreferrer', textContent: 'Open the sheet' })] : []), go, ...(s ? [button('Disconnect', () => sheet({ off: true }))] : [])),
      ...(note ? [el('p', { className: 'soft', role: 'status', textContent: note })] : [])];
  }
  function drawMoney() {
    const m = state.money;
    const budget = el('input', { type: 'number', min: 0, value: m.budget || '', placeholder: '10000', onchange: () => set({ budget: Number(budget.value) }) });
    const used = m.budget ? Math.min(100, (m.spent / m.budget) * 100) : 0;
    const fill = el('i');
    fill.style.width = `${used}%`;
    $('money').classList.toggle('over', used >= 85);
    $('money').replaceChildren(el('div', { className: 'kind' }, 'Money this month', el('label', { className: 'inline' }, 'Budget ₹', budget)),
      el('strong', { className: 'stat', textContent: rupees(m.budget ? m.left : m.spent) }), el('p', { className: 'soft', textContent: state.moneyLine }),
      el('div', { className: 'bar' }, fill), ...(m.earned ? [el('p', { textContent: `Earned ${rupees(m.earned)}` })] : []),
      ...m.categories.slice(0, 5).map(([name, n]) => el('div', { className: 'row' }, el('span', { textContent: name }), el('b', { textContent: rupees(n) }))),
      ...(m.recent.length ? [el('details', {}, el('summary', { textContent: 'Latest entries' }), ...m.recent.map((e) => {
        const gone = button('×', async () => { state = await call('forget', { id: e.id }); draw(); });
        gone.ariaLabel = `Remove ${e.note || e.category}`;
        return el('div', { className: 'row' }, el('span', { textContent: `${e.type === 'earned' ? '+' : ''}${rupees(e.amount)} ${e.note || e.category}` }), gone);
      }))] : []),
      ...sheetBox(),
      el('small', { textContent: 'Tell Jarvis “I spent 250 on lunch” to add to it. Saved on this Mac, and shared with Claude when you talk to Jarvis.' }));
  }
  let sorting = null; // what the cleaner would move, by folder
  function drawCleaner(note = '') {
    const total = sorting?.reduce((n, [, c]) => n + c, 0) ?? 0;
    const act = (path, text) => async () => {
      try { const r = await call(path); state = r.state; sorting = await call('preview'); drawCleaner(text(r.moved)); } catch (e) { drawCleaner(e.message); }
    };
    const tidy = button('Tidy now', act('clean', (n) => `Put away ${n} files.`), 'primary');
    tidy.disabled = !total;
    $('cleaner').replaceChildren(el('div', { className: 'kind', textContent: 'Dusty, the night cleaner' }),
      el('h3', { textContent: !sorting ? 'Looking at Desktop and Downloads…' : total ? `${total} loose files to put away` : 'Desktop and Downloads are tidy' }),
      ...(sorting ?? []).map(([name, n]) => el('div', { className: 'row' }, el('span', { textContent: name }), el('b', { textContent: n }))),
      toggle('clean', 'Tidy every night after 3:00'),
      el('div', { className: 'actions' }, tidy, ...(state.tidy.moved ? [button(`Undo last tidy (${state.tidy.moved})`, act('undo', (n) => `Moved ${n} files back.`))] : [])),
      ...(note ? [el('p', { role: 'status', textContent: note })] : []),
      el('small', { textContent: 'Moves files into a “Sorted” folder in the same place. Never deletes. Leaves folders and files from the last 3 days alone.' }));
  }
  function drawSettings() {
    const s = state.settings;
    const field = (label, key, props, tag = 'input') => { const f = el(tag, { value: s[key], ...props, onchange: () => set({ [key]: f.value }) }); return el('label', { className: 'field' }, label, f); };
    $('settings').replaceChildren(el('div', { className: 'kind', textContent: 'Every morning' }), toggle('morning', 'Run all checks and brief me'), field('At', 'time', { type: 'time' }),
      toggle('voice', 'Read it aloud'), field('City for live weather', 'city', { id: 'city', placeholder: 'Your city', maxLength: 60 }), field('The work you want leads for', 'profile', { rows: 4, maxLength: 600 }, 'textarea'),
      el('small', { textContent: 'Works while this app is open and the Mac is awake. If it was asleep, it catches up when you come back.' }));
  }
  function draw() {
    const busy = state.running.length > 0;
    setJarvis(busy);
    $('orb').classList.toggle('busy', busy);
    for (const [job, title] of JOBS) drawJob(job, title);
    drawMoney();
    drawCleaner();
    if (!$('settings').contains(document.activeElement)) drawSettings(); // never while you type in it
    $('brief').textContent = state.brief || 'No briefing yet. Run the morning check and I will tell you how things stand.';
    $('homeBrief').textContent = state.brief || 'I can check your Mac, your Claude usage, your GitHub and new freelance leads.';
    for (const id of ['morning', 'homeRun']) $(id).disabled = busy;
    $('morning').textContent = busy ? 'Checking…' : 'Run the morning check';
    $('homeStat').textContent = state.money.budget ? rupees(state.money.left) : faces().length;
    $('homeStatText').textContent = state.money.budget ? state.money.days > 1 ? `left this month, about ${rupees(state.money.perDay)} a day` : 'left this month' : 'on your team, ready to work';
    $('homeFaces').replaceChildren(...faces().slice(0, 5).map((src) => el('img', { className: 'face', src, alt: '' })));
    if (state.briefAt !== spoken) { spoken = state.briefAt; if (state.settings.voice) speak(state.brief); }
    clearTimeout(timer);
    timer = setTimeout(refresh, busy ? 1500 : 30000);
  }
  async function refresh() {
    const next = await fetch('/jarvis').then((r) => r.json()).catch(() => null);
    if (next && JSON.stringify(next) !== JSON.stringify(state)) { state = next; draw(); } else timer = setTimeout(refresh, 30000);
  }

  /* ---------- controls ---------- */
  $('morning').onclick = $('homeRun').onclick = () => run('morning');
  $('say').onclick = $('homeSay').onclick = () => speak(speaking ? '' : (state.brief || $('homeBrief').textContent));
  $('homeOpen').onclick = $('homeInfo').onclick = () => go('jarvis');
  $('talkForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const message = $('talkBox').value.trim();
    if (!message) return;
    $('talkSend').disabled = true;
    $('reply').textContent = 'One moment…';
    $('orb').classList.add('busy');
    try {
      const r = await call('talk', { message });
      state = r.state;
      $('talkBox').value = '';
      draw();
      $('reply').textContent = r.reply;
      if (state.settings.voice) speak(r.reply);
    } catch (e) { $('reply').textContent = `Not done. ${e.message}`; }
    $('orb').classList.toggle('busy', state.running.length > 0);
    $('talkSend').disabled = false;
  };
  $('stage').addEventListener('helper', (e) => {
    go('jarvis');
    if (e.detail === 'Dusty') $('cleaner').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  draw();
  await weather();
  return { opened: async () => { if (state.sheet && !linking) sheet({ sync: true }); try { sorting = await call('preview'); drawCleaner(); } catch (e) { drawCleaner(e.message); } } };
}
