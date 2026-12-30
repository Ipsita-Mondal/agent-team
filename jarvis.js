// Jarvis: the morning jobs (health, tokens, GitHub, leads), the budget and the night cleaner.
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { execFile, spawn } = require('child_process');
const { createSheet } = require('./sheet');

const DAY = 864e5;
const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sh = (cmd, args) => new Promise((resolve, reject) => execFile(cmd, args, { timeout: 30000, maxBuffer: 2e7 }, (e, out, err) => (e ? reject(new Error(err.trim().slice(0, 200) || e.message)) : resolve(out))));

/* ---------- money ---------- */
function moneyState({ budget, entries }, now = new Date()) {
  const month = dayOf(now).slice(0, 7);
  const mine = entries.filter((e) => e.date.startsWith(month));
  const sum = (type) => mine.filter((e) => e.type === type).reduce((n, e) => n + e.amount, 0);
  const spent = sum('spent'), earned = sum('earned');
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1; // today counts
  const by = {};
  for (const e of mine) if (e.type === 'spent') by[e.category] = (by[e.category] ?? 0) + e.amount;
  return { budget, spent, earned, left: budget - spent, days, perDay: Math.max(0, Math.floor((budget - spent) / days)), categories: Object.entries(by).sort((a, b) => b[1] - a[1]), recent: mine.slice(-8).reverse() };
}
const rupees = (n) => `${n < 0 ? '-' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
function moneyLine(m) {
  const days = `${m.days} ${m.days > 1 ? 'days' : 'day'}`;
  if (!m.budget) return `You have spent ${rupees(m.spent)} this month. Tell me your monthly budget and I will keep watch.`;
  if (m.left < 0) return `You are ${rupees(-m.left)} over your ${rupees(m.budget)} budget with ${days} to go.`;
  return `You have ${rupees(m.left)} left of ${rupees(m.budget)}. ${m.days > 1 ? `That is about ${rupees(m.perDay)} a day for ${days}` : 'This is the last day of the month'}.`;
}

/* ---------- the cleaner: moves loose files into folders, never deletes, never overwrites ---------- */
const KINDS = Object.entries({
  Pictures: 'png jpg jpeg gif webp svg heic avif', PDFs: 'pdf', Documents: 'doc docx txt md rtf pages', Slides: 'ppt pptx key', Spreadsheets: 'xls xlsx csv numbers',
  Videos: 'mp4 mov mkv webm', Audio: 'mp3 wav m4a aac ogg', Archives: 'zip rar 7z tar gz tgz', Installers: 'dmg pkg', 'Web pages': 'html htm',
}).flatMap(([folder, exts]) => exts.split(' ').map((ext) => [ext, folder]));
const folderFor = Object.fromEntries(KINDS);
const RECENT = 3 * DAY; // files you may still be using stay where they are

function planTidy(dirs, now = Date.now()) {
  return dirs.flatMap((dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const folder = folderFor[path.extname(f.name).slice(1).toLowerCase()];
    if (!f.isFile() || f.name.startsWith('.') || !folder) return [];
    const from = path.join(dir, f.name);
    const { mtimeMs, ctimeMs } = fs.statSync(from);
    return now - Math.max(mtimeMs, ctimeMs) < RECENT ? [] : [{ from, folder, to: path.join(dir, 'Sorted', folder, f.name) }];
  }));
}
function move(from, to) {
  const { dir, name, ext } = path.parse(to);
  fs.mkdirSync(dir, { recursive: true });
  let target = to;
  for (let i = 2; fs.existsSync(target); i++) target = path.join(dir, `${name} ${i}${ext}`);
  fs.renameSync(from, target);
  return target;
}

/* ---------- tokens ---------- */
// USD per million tokens: input, output, cache read. Cache writes cost 1.25x (5 min) or 2x (1 hour) the input price.
const PRICES = [[/fable|mythos/, [8, 40, 0.2]], [/opus/, [4, 20, 0.2]], [/sonnet/, [2, 10, 0.1]], [/haiku/, [0.1, 0.5, 0.01]]];
function costOf(model, u) {
  const p = PRICES.find(([re]) => re.test(model))?.[1];
  if (!p) return 0;
  const hour = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const short = (u.cache_creation_input_tokens ?? 0) - hour;
  return ((u.input_tokens ?? 0) * p[0] + (u.output_tokens ?? 0) * p[1] + (u.cache_read_input_tokens ?? 0) * p[2] + short * p[0] * 1.25 + hour * p[0] * 2) / 1e6;
}
async function readUsage(root, since) {
  const seen = new Map(); // one reply is logged several times while it streams; the last one counts
  const files = !fs.existsSync(root) ? [] : fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(root, f)).filter((f) => fs.statSync(f).mtimeMs > since);
  for (const file of files) {
    for await (const line of readline.createInterface({ input: fs.createReadStream(file) })) {
      if (!line.includes('"type":"assistant"') || !line.includes('"usage"')) continue;
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      const u = e.message?.usage;
      if (e.type !== 'assistant' || !u || Date.parse(e.timestamp) < since) continue;
      seen.set(e.message.id ?? e.uuid, { model: e.message.model ?? '', day: dayOf(new Date(e.timestamp)), project: path.basename(e.cwd ?? '') || 'Other', session: e.sessionId, cost: costOf(e.message.model ?? '', u), context: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) });
    }
  }
  return [...seen.values()];
}
const usd = (n) => `$${n.toFixed(2)}`;
function tokenReport(rows, app, today) {
  const total = (list) => list.reduce((n, r) => n + r.cost, 0);
  const group = (key) => Object.entries(rows.reduce((o, r) => ({ ...o, [r[key]]: (o[r[key]] ?? 0) + r.cost }), {})).sort((a, b) => b[1] - a[1]);
  const week = total(rows);
  const appWeek = Object.values(app).reduce((n, v) => n + v, 0);
  const tips = [];
  const big = total(rows.filter((r) => /opus|fable|mythos/.test(r.model)));
  if (week && big / week > 0.6) tips.push(`${Math.round((big / week) * 100)}% went to the largest models. Using Sonnet for simple edits and questions costs about half as much as Opus.`);
  const long = rows.filter((r) => r.context > 150000);
  if (week && total(long) / week > 0.25) tips.push(`${Math.round((total(long) / week) * 100)}% came from very long chats. Start a new chat, or use /compact, when you change topic.`);
  const [top] = group('session');
  if (top && top[1] / week > 0.4) tips.push(`One single chat used ${usd(top[1])} of it.`);
  if (!tips.length) tips.push('Nothing wasteful stands out this week.');
  return { headline: `${usd(total(rows.filter((r) => r.day === today)) + (app[today] ?? 0))} today, ${usd(week + appWeek)} in 7 days`, lines: [...tips, `This app's agents: ${usd(appWeek)} in 7 days.`, ...group('project').slice(0, 3).map(([name, cost]) => `${name}: ${usd(cost)}`), 'Estimated at public API prices. A Claude plan is not billed this way.'] };
}

/* ---------- GitHub ---------- */
function repoReport(repos, now = Date.now()) {
  const mine = repos.filter((r) => !r.isFork && !r.isArchived);
  const shown = mine.filter((r) => !r.isPrivate);
  const items = shown.map((r) => ({ name: r.name, url: r.url, missing: [!r.description && 'a description', !r.repositoryTopics?.length && 'topics', !r.licenseInfo && 'a licence', !r.homepageUrl && 'a live link'].filter(Boolean), stale: now - Date.parse(r.pushedAt) > 90 * DAY }))
    .filter((r) => r.missing.length).sort((a, b) => b.missing.length - a.missing.length);
  return { headline: items.length ? `${items.length} of ${shown.length} public repos can look better` : 'Your public repos look complete',
    lines: [`${mine.length} repos of your own, ${mine.length - shown.length} private.`], items: items.slice(0, 6).map((r) => ({ title: r.name, url: r.url, text: `Add ${r.missing.join(', ')}.`, ask: `Improve my public GitHub repo ${r.url}. Read the page, then write a clear description, topics and a better README I can paste.` })) };
}

/* ---------- voice ---------- */
// "₹7,550" and "1 thing(s)" as a voice should say them, one sentence at a time so it starts quickly.
const spokenLines = (text) => text.replace(/-?₹([\d,]*\d)/g, (m, n) => `${m[0] === '-' ? 'minus ' : ''}${n} rupees`).replace(/https?:\/\/\S+/g, 'the link').match(/[^.!?\n]+(?:[.!?]+(?!\s|$)[^.!?\n]*)*[.!?]*/g)?.map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s)) ?? [];

// Uses the Kokoro voice engine of the permission buddy; without it, the Mac's own voice.
function createVoice(home, start = spawn) {
  const python = path.join(home, '.claude/permission-buddy/kokoro-venv/bin/python');
  const snapshots = path.join(home, '.cache/huggingface/hub/models--hexgrad--Kokoro-82M/snapshots');
  const has = (name) => fs.existsSync(snapshots) && fs.readdirSync(snapshots).some((d) => fs.existsSync(path.join(snapshots, d, 'voices', `${name}.pt`)));
  const name = fs.existsSync(python) && ['bm_george', 'hm_omega'].find(has); // British first
  let engine, waiting = [], player, turn = 0, idle;
  function warm() {
    clearTimeout(idle);
    idle = setTimeout(() => engine?.stdin.end(), 10 * 60000); // it holds a lot of memory
    idle.unref();
    if (!name || engine) return;
    const mine = engine = start(python, ['-I', path.join(__dirname, 'voice.py')], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, HF_HUB_OFFLINE: '1' } });
    const gone = () => { if (engine === mine) { engine = null; waiting.splice(0).forEach((w) => w({})); } };
    mine.on('error', gone).on('close', gone);
    mine.stdin.on('error', () => {}).on('finish', gone);
    readline.createInterface({ input: mine.stdout }).on('line', (l) => { if (engine === mine) waiting.shift()?.(JSON.parse(l)); });
  }
  const make = (text) => new Promise((resolve) => {
    warm();
    if (!engine) return resolve({});
    waiting.push(resolve);
    engine.stdin.write(`${JSON.stringify({ text, voice: name })}\n`);
  });
  const play = (cmd, args, text) => new Promise((resolve, reject) => {
    player = start(cmd, args);
    player.on('error', reject).on('close', resolve);
    player.stdin.on('error', () => {}).end(text); // through stdin, so text can never be read as an option
  });
  async function say(text) { // an empty text stops it
    const mine = ++turn;
    player?.kill();
    const lines = spokenLines(text);
    let next = lines.length ? make(lines[0]) : null;
    for (let i = 0; i < lines.length; i++) {
      const clip = await next;
      if (mine !== turn) break;
      next = i + 1 < lines.length ? make(lines[i + 1]) : null; // ready before this one ends
      await (clip.path ? play('afplay', [clip.path]) : play('say', ['-v', 'Daniel'], lines[i]));
      if (mine !== turn) break;
    }
    return {};
  }
  return { say, warm };
}

/* ---------- Jarvis ---------- */
const str = { type: 'string' }, num = { type: 'number' };
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const JOBS = ['health', 'tokens', 'github', 'leads'];
const LEADS = obj({ leads: { type: 'array', items: obj({ title: str, url: str, why: str, budget: str, message: str }) } });
const TALK = obj({ reply: str, budget: num, add: { type: 'array', items: obj({ amount: num, type: { type: 'string', enum: ['spent', 'earned'] }, category: str, note: str }) }, run: { type: 'array', items: { type: 'string', enum: JOBS } } });
const FRESH = {
  settings: { time: '07:30', morning: true, clean: false, voice: true, saver: false, weather: 'snow', city: '', profile: 'Freelance software developer.' },
  money: { budget: 0, entries: [] }, sheet: null, reports: {}, leads: [], usage: {}, tidy: null, last: {}, brief: '',
};

function createJarvis({ ask, accounts, call, link, dir, home = os.homedir(), now = () => new Date() }) {
  const file = path.join(dir, 'jarvis.json');
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const data = { ...structuredClone(FRESH), ...saved, settings: { ...FRESH.settings, ...saved.settings } };
  const running = new Set();
  const rooms = ['Desktop', 'Downloads'].map((d) => path.join(home, d)).filter((d) => fs.existsSync(d));
  const save = () => {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(data, null, 1), { mode: 0o600 }); // your money is in here
    fs.renameSync(`${file}.tmp`, file);
  };
  const week = () => { const since = dayOf(new Date(now() - 6 * DAY)); return Object.fromEntries(Object.entries(data.usage).filter(([d]) => d >= since)); };

  const work = {
    async health() {
      const items = [];
      const add = (ok, title, text) => items.push({ ok, title, text });
      const disk = fs.statfsSync(home);
      const free = (disk.bavail * disk.bsize) / 1e9, full = 1 - disk.bavail / disk.blocks;
      add(free > 30, 'Storage', `${Math.round(free)} GB free, ${Math.round(full * 100)}% full`);
      const battery = await sh('pmset', ['-g', 'batt']).catch(() => '');
      const level = Number(battery.match(/(\d+)%/)?.[1]);
      const plugged = battery.includes("'AC Power'");
      if (level) add(plugged || level > 25, 'Battery', `${level}%${plugged ? ', plugged in' : level > 25 ? '' : ', plug it in soon'}`);
      const memory = Number((await sh('memory_pressure', ['-Q']).catch(() => '')).match(/free percentage: (\d+)/)?.[1]);
      if (memory) add(memory > 15, 'Memory', `${memory}% free`);
      const days = os.uptime() / 86400;
      add(days < 10, 'Last restart', days < 1 ? 'today' : `${Math.floor(days)} ${days < 2 ? 'day' : 'days'} ago${days < 10 ? '' : ', a restart would help'}`);
      for (const [name, who] of await accounts()) add(Boolean(who), name, who ? `connected as ${who}` : 'not connected');
      const bad = items.filter((i) => !i.ok);
      return { headline: bad.length ? `${bad.length} ${bad.length > 1 ? 'things need' : 'thing needs'} attention: ${bad.map((i) => i.title.toLowerCase()).join(', ')}` : 'Everything is healthy', lines: [], items };
    },
    async tokens() { return tokenReport(await readUsage(path.join(home, '.claude/projects'), now() - 6 * DAY - (now() - new Date(now()).setHours(0, 0, 0, 0))), week(), dayOf(now())); },
    async github() { return repoReport(JSON.parse(await sh('gh', ['repo', 'list', '--limit', '200', '--json', 'name,description,homepageUrl,repositoryTopics,licenseInfo,isPrivate,isFork,isArchived,pushedAt,url']))); },
    async leads() {
      const seen = [];
      const known = new Set(data.leads.map((l) => l.url));
      const { leads } = await ask(`You are Scout, who finds freelance work. Find up to 5 real, open freelance or contract requests posted in the last two weeks that fit the user. Prefer public posts by the client (job boards, forums, community threads) over agencies and listicles, and skip unpaid work. "url" is the exact address of that one post, which you must have seen in a search result or opened. "budget" is what the post says, or "not stated". "why" is one short sentence. "message" is a first message of at most 80 words from the user, plain and specific, with [brackets] for facts about the user you do not know. Return fewer, or none, rather than guess.`,
        `Today is ${dayOf(now())}. The user: ${data.settings.profile}\nAlready shown, do not repeat:\n${[...known].slice(-40).join('\n')}`, LEADS, (step) => seen.push(step.title, step.text));
      const text = seen.join('\n');
      const fresh = leads.filter((l) => /^https?:\/\//.test(l.url) && text.includes(l.url) && !known.has(l.url)).map((l) => ({ ...l, date: dayOf(now()) })); // an address nobody saw is made up
      data.leads = [...data.leads, ...fresh].slice(-60);
      return { headline: fresh.length ? `${fresh.length} new freelance ${fresh.length > 1 ? 'leads' : 'lead'}` : 'No new leads that fit today', lines: [], items: fresh.map((l) => ({ title: l.title, url: l.url, text: `${l.why} Budget: ${l.budget}.`, message: l.message })) };
    },
  };

  async function run(job) {
    if (!JOBS.includes(job)) throw new Error('Unknown job');
    if (running.has(job)) return;
    running.add(job);
    try { data.reports[job] = { items: [], ...(await work[job]()), at: now().toISOString() }; } catch (e) { data.reports[job] = { headline: 'This check did not finish', lines: [e.message], items: [], failed: true, at: now().toISOString() }; } finally { running.delete(job); save(); }
  }
  function brief() {
    const h = now().getHours();
    const say = [`Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}.`];
    for (const [job, name] of [['health', 'Health check'], ['leads', ''], ['github', 'GitHub'], ['tokens', 'Claude usage']]) if (data.reports[job]) say.push(`${name && `${name}: `}${data.reports[job].headline}.`);
    if (data.tidy?.moves.length && data.last.clean === dayOf(now())) say.push(`The cleaner put away ${data.tidy.moves.length} files last night.`);
    say.push(moneyLine(moneyState(data.money, now())));
    data.brief = say.join(' ');
    save();
    return data.brief;
  }
  async function morning() {
    if (running.has('morning')) return;
    running.add('morning');
    if (data.settings.voice) voice.warm();
    try { await Promise.all([...JOBS.map(run), data.sheet && sheet.sync()]); brief(); data.last.brief = now().toISOString(); save(); } finally { running.delete('morning'); }
  }
  function clean() {
    const moves = [];
    for (const { from, to } of planTidy(rooms, now().getTime())) try { moves.push({ from, to: move(from, to) }); } catch { /* in use or not allowed: leave it where it is */ }
    if (moves.length) data.tidy = { at: now().toISOString(), moves };
    data.last.clean = dayOf(now());
    save();
    return moves.length;
  }
  function undo() {
    const moves = data.tidy?.moves ?? [];
    const left = [];
    for (const m of moves) try { if (fs.existsSync(m.to)) move(m.to, m.from); } catch { left.push(m); }
    data.tidy = left.length ? { ...data.tidy, moves: left } : null;
    save();
    return moves.length - left.length;
  }
  // shortcut: only runs while the app is open (it catches up when the Mac wakes), use a login item if it must run closed
  function tick() {
    if (sheet.due()) sheet.sync();
    const t = now(), today = dayOf(t), clock = t.toTimeString().slice(0, 5);
    if (data.settings.clean && clock >= '03:00' && data.last.clean !== today) clean();
    if (data.settings.morning && clock >= data.settings.time && data.last.morning !== today) { data.last.morning = today; save(); return morning(); }
  }

  async function talk(message) {
    if (data.settings.voice) voice.warm(); // loads while Claude thinks
    const facts = { today: dayOf(now()), money: moneyState(data.money, now()), reports: Object.fromEntries(Object.entries(data.reports).map(([k, r]) => [k, [r.headline, ...r.lines, ...r.items.slice(0, 6).map((i) => `${i.title}: ${i.text}`)]])) };
    const r = await ask('You are Jarvis, a calm, dry, polite assistant like a British butler. Never call the user sir, madam or anything gendered. Answer in 1 to 3 short sentences, using only the facts given. When the user reports money, put each payment in "add" (rupees, a one-word category such as Food, Travel, Rent, Shopping, Bills, Fun, Work) and do not state totals: the app adds them. Do not mention the budget unless the user does. "budget" is the new monthly budget if the user sets one, otherwise -1. Put a job in "run" only if the user asks for a fresh check. You cannot pay, move money or give investment advice.',
      `Facts: ${JSON.stringify(facts)}\n\nUser: ${message}`, TALK, null, 'haiku');
    const add = r.add.filter((e) => Number.isFinite(e.amount) && e.amount > 0 && e.amount < 1e8);
    for (const e of add) {
      const entry = { id: `${now().getTime()}-${data.money.entries.length}`, amount: e.amount, type: e.type, category: e.category.slice(0, 20) || 'Other', note: e.note.slice(0, 80), date: dayOf(now()) };
      sheet.added(entry);
      data.money.entries.push(entry);
    }
    if (r.budget >= 0 && r.budget < 1e9) { data.money.budget = r.budget; sheet.budgeted(); }
    save();
    if (data.sheet && (add.length || r.budget >= 0)) sheet.sync();
    for (const job of r.run) run(job);
    return { reply: add.length || r.budget >= 0 ? `${r.reply} ${moneyLine(moneyState(data.money, now()))}` : r.reply };
  }
  const voice = createVoice(home);
  const sheet = createSheet({ data, save, call, now });
  async function connectSheet() {
    if (!data.sheet) await link(); // opens Google's sign-in in the browser when needed
    const r = await sheet.connect();
    if (r?.error) throw new Error(r.error);
  }
  function set(input) {
    const s = data.settings;
    for (const key of ['morning', 'clean', 'voice', 'saver']) if (typeof input[key] === 'boolean') s[key] = input[key];
    if (Number.isFinite(input.budget) && input.budget >= 0 && input.budget < 1e9) { data.money.budget = input.budget; sheet.budgeted(); if (data.sheet) sheet.sync(); }
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) s.time = input.time;
    if (WEATHER.includes(input.weather)) s.weather = input.weather;
    for (const [key, max] of [['city', 60], ['profile', 600]]) if (typeof input[key] === 'string') s[key] = input[key].trim().slice(0, max);
    save();
  }
  async function weather() { // sends only the city you typed
    if (!data.settings.city) throw new Error('Type your city first');
    const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('The weather service did not answer'); return r.json(); };
    const place = (await get(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(data.settings.city)}`)).results?.[0];
    if (!place) throw new Error('I cannot find that city');
    const { current } = await get(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,is_day`);
    return { mode: weatherMode(current), text: `${place.name}, ${Math.round(current.temperature_2m)}°C` };
  }
  const state = () => {
    return { settings: data.settings, running: [...running], reports: data.reports, money: moneyState(data.money, now()), moneyLine: moneyLine(moneyState(data.money, now())), sheet: data.sheet && { url: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(data.sheet.id)}/edit`, at: data.sheet.at, error: data.sheet.error, unread: data.sheet.unread }, leads: data.leads.slice(-12).reverse(), brief: data.brief, briefAt: data.last.brief ?? '', tidy: { moved: data.tidy?.moves.length ?? 0, at: data.tidy?.at ?? '' } };
  };
  return { data, run, morning, brief, clean, undo, tick, talk, say: voice.say, set, weather, state,
    removeEntry(id) {
      sheet.removed(data.money.entries.find((e) => e.id === id));
      data.money.entries = data.money.entries.filter((e) => e.id !== id);
      save();
      if (data.sheet) sheet.sync();
    },
    connectSheet, syncSheet: sheet.sync, disconnectSheet: sheet.disconnect,
    preview: () => Object.entries(planTidy(rooms, now().getTime()).reduce((o, m) => ({ ...o, [m.folder]: (o[m.folder] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]),
    spend(cost) { const d = dayOf(now()); data.usage[d] = (data.usage[d] ?? 0) + cost; save(); } };
}
const WEATHER = ['studio', 'snow', 'rain', 'sun', 'sunset', 'night', 'live'];
function weatherMode({ weather_code: c, is_day }) {
  if ([71, 73, 75, 77, 85, 86].includes(c)) return 'snow';
  if (c >= 51) return 'rain';
  return is_day ? 'sun' : 'night';
}
module.exports = { createJarvis, moneyState, moneyLine, planTidy, costOf, tokenReport, repoReport, weatherMode, readUsage, spokenLines, createVoice };
