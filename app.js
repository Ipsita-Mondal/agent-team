import { portraits, setTeam, setCrowd, setState, setLabel, setMeeting, handOver, setBoard, setPanel } from './scene.js';
import { jarvisPage } from './jarvis-page.js';

const $ = (id) => document.getElementById(id);
const post = (url, data) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
function el(tag, props = {}, ...children) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
}

// Text with web addresses turned into links (they open in your normal browser).
function linked(text) {
  return text.split(/(https?:\/\/[^\s<>"')\]]*[^\s<>"')\].,;:!?])/).map((part, i) => (i % 2 ? el('a', { href: part, target: '_blank', rel: 'noreferrer', textContent: part }) : part));
}

const BOSS = { name: 'Mira', job: 'Boss', look: 'boss', boss: true };
const faces = portraits();
let agents = [];
const faceOf = (name) => faces[name === BOSS.name ? BOSS.look : agents.find((a) => a.name === name)?.look] ?? faces.fox;
const avatar = (name) => el('img', { className: 'face', src: faceOf(name), alt: '' });

/* ---------- pages ---------- */
let jarvis;
function go(view) {
  document.body.dataset.view = view;
  if (view === 'jarvis') jarvis?.opened();
  document.querySelectorAll('nav button').forEach((b) => (b.dataset.go === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
}
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => go(b.dataset.go)));
const hour = new Date().getHours();
const words = ['Good', hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'];
$('greeting').textContent = `${words.join(' ')}.`;
$('bossFace').src = $('bossMini').src = faces.boss;
$('ready').onclick = () => { $('ready').hidden = true; go('chat'); };
$('crowd').onclick = () => {
  const on = $('crowd').getAttribute('aria-pressed') !== 'true';
  $('crowd').setAttribute('aria-pressed', on);
  $('crowd').textContent = on ? 'Just Mira' : 'Call the team';
  setCrowd(on);
};

/* ---------- office ---------- */
const skills = await (await fetch('/skills')).json();
const firstWords = (about) => about.split(/(?<=[a-z)])(?:\. | - | \()/)[0];
function setAgents(list) {
  agents = list;
  setTeam([BOSS, ...list]);
}
let open = null; // whose profile is showing
function profile(name) {
  const a = name === BOSS.name ? BOSS : agents.find((o) => o.name === name);
  open = a?.name ?? null;
  $('profile').hidden = !a;
  setPanel(a ? 340 : 0);
  if (!a) return;
  const job = briefs.get(a.name);
  const own = skills.filter((s) => a.skills?.includes(s.name));
  const close = el('button', { className: 'close', textContent: '×', ariaLabel: 'Close' });
  close.onclick = () => profile(null);
  const give = el('button', { className: 'primary', textContent: a.boss ? 'Talk to Mira' : `Give ${a.name} work` });
  give.onclick = () => { $('box').value = a.boss ? '' : `${a.name}, `; $('box').focus(); };
  const remove = el('button', { textContent: 'Remove' });
  remove.onclick = async () => {
    if (!confirm(`Remove ${a.name} from the team?${own.length ? ' Its skills leave with it.' : ''}`)) return;
    const res = await post('/agents/remove', { name: a.name });
    if (res.ok) { profile(null); setAgents(await res.json()); }
  };
  $('profile').replaceChildren(close, el('div', { className: 'who' }, avatar(a.name), el('div', {}, el('h2', { textContent: a.name }), el('p', { className: 'soft', textContent: a.job }))),
    el('p', { textContent: a.boss ? 'Plans every request, hands out the work and checks it before you see it.' : a.does }),
    ...(job ? [el('div', { className: 'card' }, el('small', { textContent: missions.get(a.name)?.querySelector('small').textContent.split(' · ')[1] ?? '' }), el('b', { textContent: job.title }),
      ...(job.after.length ? [el('small', { textContent: `Uses work from ${job.after.join(' and ')}` })] : []))] : []),
    ...(own.length ? [el('div', { className: 'label', textContent: `What ${a.name} is trained in` }), el('div', { id: 'own' }, ...own.map((s) => {
      const b = el('button', { title: s.about }, el('b', { textContent: s.label }), el('small', { textContent: firstWords(s.about) }));
      b.onclick = () => { $('box').value = `/${s.name} `; $('box').focus(); };
      return b;
    }))] : []),
    el('div', { className: 'actions' }, give, ...(a.boss ? [] : [remove])));
}
$('stage').addEventListener('pick', (e) => profile(e.detail));
function board(title) {
  setBoard(title, [...briefs.values()].map((b) => ({ ...b, state: missions.get(b.agent)?.className.split(' ').at(-1) })));
}

/* ---------- live window: types out briefs and drafts one after another ---------- */
const queue = [];
let typing = false;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function play(item) {
  if (item.kind === 'Draft') for (let i = queue.length; i--;) if (queue[i].kind !== 'Draft') queue.splice(i, 1); // real work beats briefs
  else while (queue.length > 1 && queue[0].kind !== 'Draft') queue.shift(); // stay close to what is happening now
  queue.push(item);
  if (typing) return;
  typing = true;
  $('liveLabel').textContent = 'Live now';
  $('live').hidden = $('liveLabel').hidden = false;
  while (queue.length) {
    const { kind, agent, title, text } = queue.shift();
    $('liveKind').textContent = kind;
    $('liveTitle').textContent = title;
    $('cursorName').textContent = `${agent} · ${{ Draft: 'typing', Search: 'searching' }[kind] ?? 'reading'}`;
    const perTick = Math.max(1, Math.ceil(text.length / 130)); // about 4 seconds whatever the length
    for (let i = 0; i <= text.length + perTick; i += perTick) {
      $('liveText').textContent = text.slice(0, i);
      $('liveBody').scrollTop = $('liveBody').scrollHeight;
      if (i % (perTick * 6) === 0) {
        const a = $('live').getBoundingClientRect(), c = $('caret').getBoundingClientRect();
        $('cursor').style.transform = `translate(${Math.min(c.left - a.left + 14, a.width - 120)}px, ${Math.min(c.top - a.top + 16, a.height - 40)}px)`;
      }
      await pause(30);
    }
    await pause(900);
  }
  typing = false;
  $('liveLabel').textContent = 'Latest';
}

/* ---------- chat ---------- */
function bubble(name, content) {
  $('empty').hidden = true;
  const n = name ? el('div', { className: 'msg' }, avatar(name), content) : content;
  $('thinking').before(n);
  n.scrollIntoView({ block: 'end', behavior: 'smooth' });
}
const thinking = (text) => {
  $('thinking').hidden = !text;
  $('thinkingText').textContent = text ?? '';
};
function bossStatus(state, title, percent) {
  $('bossState').textContent = state;
  $('progress').hidden = !title;
  $('progressTitle').textContent = title ?? '';
  $('percent').textContent = `${percent ?? 0}%`;
  $('fill').style.width = `${percent ?? 0}%`;
}

const briefs = new Map();
const working = new Set();
function rest(agent) {
  working.delete(agent);
  thinking(working.size ? `${[...working].join(', ')} working…` : 'Mira is checking…');
}
let missions = new Map(); // agents on the current request
let finished = 0;
let request = '';
function mission(agent, state, label) {
  const m = missions.get(agent);
  if (!m) return;
  m.className = `mission who ${state}`;
  m.querySelector('small').textContent = `${agent} · ${label}`;
  setLabel(agent, label);
  board(request);
  if (open === agent) profile(agent);
}
const following = () => bossStatus('Working…', 'Following the team', Math.round((finished / (missions.size + 1)) * 100));

const CHANNELS = {
  email: { label: 'Email', go: 'Approve and send', from: 'Sends from', busy: 'Sending…', done: 'Sent from' },
  linkedin: { label: 'LinkedIn post', go: 'Approve and post', from: 'Posts publicly as', busy: 'Posting…', done: 'Posted as' },
  instagram: { label: 'Instagram post', go: 'Approve and post', from: 'Posts publicly as', busy: 'Posting…', done: 'Posted as' },
};
let myEmail = '';
fetch('/me').then((r) => r.json()).then((me) => { myEmail = me.email; });

// Instagram only takes JPEG photos, so any other picture is converted here.
async function toJpeg(file) {
  const picture = await createImageBitmap(file);
  const canvas = el('canvas', { width: picture.width, height: picture.height });
  canvas.getContext('2d').drawImage(picture, 0, 0);
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
}

function draftCard({ id, kind, to, title, body, checks = [] }) {
  const channel = CHANNELS[kind];
  const label = channel?.label ?? ({ x: 'X post', reel: 'Reel script' }[kind] ?? 'Document');
  const note = el('div', { className: 'pages', role: 'status' });
  const file = el('button', { textContent: 'Save to outbox', className: channel || kind === 'x' ? '' : 'primary' });
  const go = el('button', { className: 'primary', disabled: true });
  const address = el('input', { value: to || myEmail, ariaLabel: 'To', autocomplete: 'off', spellcheck: false });
  const picker = el('input', { type: 'file', accept: 'image/*,video/mp4', ariaLabel: 'Photo or video' });
  const preview = el('div', { className: 'preview' });
  let account = '';
  const subject = el('input', { value: title, ariaLabel: 'Subject', autocomplete: 'off' });
  const text = el('textarea', { value: body, ariaLabel: 'Text', rows: Math.min(14, body.split('\n').length + Math.ceil(body.length / 75)) });
  const busy = (on) => { for (const n of [file, go, address, picker, subject, text]) n.disabled = on; };
  const send = async (url, data) => {
    const r = await post(url, data).catch(() => null);
    if (r?.ok) return r;
    throw new Error((r && await r.text()) || 'The app did not answer');
  };
  const act = async (text, work) => {
    busy(true);
    note.textContent = text;
    try { await work(); } catch (e) { note.textContent = `Not done. ${e.message}`; busy(false); }
  };
  const connect = async () => {
    go.disabled = true;
    note.textContent = 'Checking your account…';
    try {
      account = (await (await send('/whoami', { kind })).json()).name;
      note.textContent = `${channel.from} ${account}.`;
    } catch (e) {
      account = '';
      note.textContent = `Not connected yet. ${e.message}`;
    }
    go.textContent = account ? channel.go : 'Check connection again';
    go.disabled = false;
  };
  file.onclick = () => act('Saving…', async () => {
    await send('/approve', { id, body: text.value, ...(kind === 'email' ? { title: subject.value } : {}) });
    note.textContent = 'Saved to the outbox folder.';
  });
  go.onclick = () => (account ? act(channel.busy, async () => {
    try {
      await send('/deliver', { id, to: address.value, as: account, body: text.value, ...(kind === 'email' ? { title: subject.value } : {}) });
    } catch (e) {
      if (/^The connected account is now/.test(e.message)) { busy(false); await connect(); return; }
      throw e;
    }
    note.textContent = `${channel.done} ${account}.`;
  }) : connect());
  picker.onchange = () => picker.files[0] && act('Adding the file…', async () => {
    const [chosen] = picker.files;
    const video = chosen.type === 'video/mp4';
    const data = video ? chosen : await toJpeg(chosen).catch(() => { throw new Error('This picture cannot be read. Try a JPEG or PNG'); });
    const r = await fetch(`/media/${id}`, { method: 'POST', headers: { 'content-type': video ? 'video/mp4' : 'image/jpeg' }, body: data });
    if (!r.ok) throw new Error(await r.text());
    preview.replaceChildren(el(video ? 'video' : 'img', { src: URL.createObjectURL(data), ...(video ? { controls: true } : { alt: 'The photo to post' }) }));
    busy(false);
    note.textContent = account ? `${channel.from} ${account}.` : 'File added.';
  });
  if (channel) { go.textContent = channel.go; connect(); }
  const openX = el('a', { className: 'primary', target: '_blank', rel: 'noreferrer', textContent: 'Approve and open X' });
  openX.onclick = (e) => {
    const blank = text.value.match(/\[[^\]\n]+\]/);
    if (blank) { e.preventDefault(); note.textContent = `Not done. Fill in ${blank[0]} first`; }
    openX.href = `https://x.com/intent/post?text=${encodeURIComponent(text.value)}`;
  };
  openX.href = 'https://x.com/';
  if (kind === 'x') note.textContent = 'Opens X with this text filled in. You press Post there.';
  return el('div', { className: 'card' }, el('div', { className: 'kind', textContent: label }), el('h3', { textContent: title }),
    ...(kind === 'email' ? [el('label', { className: 'to' }, 'To', address), el('label', { className: 'to' }, 'Subject', subject)] : []),
    channel || kind === 'x' || kind === 'reel' ? text : el('div', {}, ...linked(body)),
    ...(kind === 'instagram' ? [el('label', { className: 'to' }, 'Photo or video', picker), preview] : []),
    ...(checks.length ? [el('div', { className: 'checks' }, ...checks.map((c) => el('div', { className: c.ok ? '' : 'bad' }, el('b', { textContent: `${c.ok ? '✓' : '!'} ${c.name}` }), `  ${c.detail}`)))] : []),
    el('div', { className: 'actions' }, ...(channel ? [go] : kind === 'x' ? [openX] : []), file), note);
}

// The calculator answers in simple Markdown: headings, tables and lines.
function figures(text) {
  const box = el('div', { className: 'figures' });
  for (const block of text.split(/\n\n+/)) {
    const lines = block.trim().split('\n');
    if (lines[0].startsWith('|')) {
      const rows = lines.filter((l) => !/^\|[\s:|-]+$/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
      box.append(el('table', {}, ...rows.map((r, i) => el('tr', {}, ...r.map((c) => el(i ? 'td' : 'th', { textContent: c }))))));
    } else if (lines[0].startsWith('#')) box.append(el('h4', { textContent: lines[0].replace(/^#+ /, '') }));
    else box.append(el('p', { textContent: lines.join('\n') }));
  }
  return box;
}

function handle(e) {
  if (e.type === 'say') {
    bubble(BOSS.name, el('div', {}, ...linked(e.text)));
  } else if (e.type === 'task') {
    setMeeting(false); // the plan is made, everybody back to their desk
    setLabel(BOSS.name, 'Following the team');
    const row = el('div', {}, avatar(e.agent), el('div', {}, el('b', { textContent: e.title }), el('small')));
    missions.set(e.agent, row);
    $('missionLabel').hidden = false;
    $('missions').append(row);
    briefs.set(e.agent, e);
    mission(e.agent, 'waiting', e.after.length ? `Waits for ${e.after.join(' and ')}` : 'Starting');
    following();
  } else if (e.type === 'start') {
    const { title, task } = briefs.get(e.agent);
    mission(e.agent, 'working', 'Working');
    setState(e.agent, 'working');
    working.add(e.agent);
    thinking(`${[...working].join(', ')} working…`);
    play({ kind: 'Brief', agent: e.agent, title, text: task });
  } else if (e.type === 'improve') {
    mission(e.agent, 'working', 'Fixing what the checks found');
  } else if (e.type === 'web') {
    if (e.text) play({ kind: e.kind, agent: e.agent, title: e.title, text: e.text });
    else mission(e.agent, 'working', e.kind === 'Search' ? `Searching “${e.title}”` : `Reading ${URL.canParse(e.title) ? new URL(e.title).hostname : 'a page'}`);
  } else if (e.type === 'draft') {
    play({ kind: 'Draft', agent: e.agent, title: e.draft.title, text: e.draft.body });
    bubble(e.agent, draftCard(e.draft));
  } else if (e.type === 'report') {
    finished++;
    mission(e.agent, 'done', 'Done');
    rest(e.agent);
    setState(e.agent, 'done');
    const next = [...briefs.values()].filter((b) => b.after.includes(e.agent));
    for (const to of next.length ? next.map((b) => b.agent) : [BOSS.name]) handOver(e.agent, to, `${to}, “${briefs.get(e.agent).title}” is ready`);
    following();
    bubble(e.agent, el('details', { className: 'card', open: true }, el('summary', { textContent: `${e.agent}'s report` }), ...linked(e.text),
      ...(e.figures ? [figures(e.figures)] : []),
      ...(e.pages.length ? [el('div', { className: 'pages' }, `Pages ${e.agent} opened:\n`, ...linked(e.pages.join('\n')))] : [])));
  } else if (e.type === 'review') {
    setState(BOSS.name, 'working');
    setLabel(BOSS.name, 'Checking the work');
    bossStatus('Working…', "Checking everybody's work", Math.round((finished / (missions.size + 1)) * 100));
  } else if (e.type === 'error') {
    finished++;
    mission(e.agent, 'failed', 'Failed');
    rest(e.agent);
    setState(e.agent, 'failed');
    bubble(e.agent, el('div', { textContent: `Something went wrong: ${e.error}` }));
  }
}

$('box').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!$('send').disabled) $('form').requestSubmit(); }
};
$('form').onsubmit = async (ev) => {
  ev.preventDefault();
  const message = $('box').value.trim();
  if (!message) return;
  $('box').value = '';
  $('send').disabled = $('newAgent').disabled = true;
  missions = new Map();
  finished = 0;
  let failed = false;
  if (document.body.dataset.view !== 'org') go('chat');
  request = message;
  briefs.clear();
  board(message);
  $('ready').hidden = true;
  profile(null);
  setMeeting(true);
  bubble(null, el('div', { className: 'you', textContent: message }));
  setState(BOSS.name, 'working');
  $('missions').replaceChildren();
  working.clear();
  thinking('Mira is planning…');
  setLabel(BOSS.name, 'Planning with the team');
  bossStatus('Working…', 'Planning the work', 0);
  try {
    const res = await post('/ask', { message });
    if (!res.ok) throw new Error('server said ' + res.status);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (buf + value).split('\n');
      buf = lines.pop();
      for (const e of lines.map((l) => JSON.parse(l))) {
        if (e.type === 'error' && e.agent === BOSS.name) failed = true;
        handle(e);
      }
    }
  } catch (err) {
    failed = true;
    handle({ type: 'error', agent: BOSS.name, error: err.message });
  }
  thinking();
  setMeeting(false);
  $('ready').textContent = failed ? 'Something went wrong. See it in Chat' : 'Work is ready. Open it in Chat';
  $('ready').hidden = false;
  if (failed) { setState(BOSS.name, 'failed'); setLabel(BOSS.name, 'Stopped'); bossStatus('Stopped'); }
  else {
    setState(BOSS.name, 'done');
    missions.size ? bossStatus('Everything is checked', 'All done', 100) : bossStatus('Ready');
  }
  $('send').disabled = $('newAgent').disabled = false;
};

/* ---------- new agent ---------- */
const JOBS = [
  ['Head of Sales', 'Sets sales targets, offers and the plan to reach them.'],
  ['Appointment Setter', 'Writes messages that turn replies into booked calls.'],
  ['Partnerships Manager', 'Finds partner ideas and writes the pitch to them.'],
  ['Script Writer', 'Writes short video scripts with a strong hook.'],
  ['SEO Specialist', 'Plans keywords, article outlines and page titles.'],
  ['Recruiter', 'Writes job posts, interview questions and candidate messages.'],
  ['Personal Assistant', 'Organises days, to-do lists, reminders and replies.'],
  ['Study Coach', 'Makes study plans, explains topics and writes practice questions.'],
];
const panels = [...document.querySelectorAll('.step')];
const fields = { name: $('aName'), job: $('aJob'), does: $('aDoes'), voice: $('aVoice') };
let at = 0;
let look = '';

function draw() {
  panels.forEach((p, i) => (p.hidden = i !== at));
  [...$('steps').children].forEach((li, i) => (i === at ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current')));
  $('previewFace').hidden = !look;
  if (look) $('previewFace').src = faces[look];
  $('previewName').textContent = fields.name.value || 'Its name';
  $('previewJob').textContent = fields.job.value || 'Its job';
  $('back').textContent = at ? 'Back' : 'Cancel';
  $('next').textContent = at === 2 ? 'Create agent' : 'Continue';
  $('next').disabled = [!look, !fields.name.value.trim() || !fields.job.value.trim(), !fields.does.value.trim()][at];
  [...$('faces').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.look === look));
}
$('faces').append(...Object.keys(faces).filter((id) => id !== 'boss').map((id) => {
  const b = el('button', { type: 'button', ariaLabel: id }, el('img', { src: faces[id], alt: '' }));
  b.dataset.look = id;
  b.onclick = () => { look = id; draw(); };
  return b;
}));
$('jobs').append(...JOBS.map(([job, does]) => {
  const b = el('button', { type: 'button' }, el('b', { textContent: job }), el('small', { textContent: does }));
  b.onclick = () => { fields.job.value = job; fields.does.value = does; draw(); };
  return b;
}));
$('train').append(...skills.map((s) => el('label', { title: s.about }, el('input', { type: 'checkbox', value: s.name }), s.label)));
$('wizard').oninput = draw;
$('newAgent').onclick = () => {
  $('wizard').reset();
  at = 0;
  look = '';
  $('problem').textContent = '';
  draw();
  $('dialog').showModal();
};
$('back').onclick = () => { $('problem').textContent = ''; if (at) { at--; draw(); } else $('dialog').close(); };
$('wizard').onsubmit = async (ev) => {
  ev.preventDefault();
  if ($('next').disabled) return;
  if (at < 2) { at++; draw(); return; }
  $('next').disabled = true;
  const res = await post('/agents', { look, ...Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.value])), skills: [...$('train').querySelectorAll(':checked')].map((c) => c.value) }).catch(() => null);
  if (!res?.ok) { $('problem').textContent = res ? await res.text() : 'Could not reach the app'; draw(); return; }
  setAgents(await res.json());
  $('dialog').close();
  go('org');
  profile(fields.name.value.trim());
};

/* ---------- starting ideas ---------- */
function start(text) {
  go('chat');
  $('box').value = text;
  $('box').focus();
}
const IDEAS = [
  ['Plan my Instagram week', '5 posts with angles and hooks', 'Plan my week on Instagram. What happened this week: '],
  ['Write a Reel', 'Scored hook and timed script', 'Write a Reel about '],
  ['Write a LinkedIn post', 'In your own voice', 'Write a LinkedIn post about '],
  ['Test a business idea', 'Competitors, price and the numbers', 'Test this business idea. Research the competitors first, then price it and do the numbers: '],
];
$('ideas').append(...IDEAS.map(([title, sub, text]) => {
  const b = el('button', {}, el('b', { textContent: title }), el('small', { textContent: sub }));
  b.onclick = () => start(text);
  return b;
}));
go('home');
setAgents(await (await fetch('/agents')).json());
jarvis = await jarvisPage({ $, el, post, linked, go, start, words, faces: () => [BOSS, ...agents].map((a) => faces[a.look]) });
