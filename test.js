const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
process.env.MY_EMAIL = 'me@x.co';
process.env.JARVIS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-'));
const { createJarvis, moneyState, costOf, repoReport, weatherMode, readUsage, spokenLines, createVoice } = require('./jarvis');
const { TALENTS, run, approve, drafts, addAgent, removeAgent, webStep, deliver, whoami, saveMedia, MY_EMAIL } = require('./server');

const { SKILLS, method, check, tidy, money } = require('./skills');

async function jarvisTest() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
  const at = new Date(2026, 5, 21, 8, 0);
  const old = new Date(at - 10 * 864e5);
  const file = (name, text = name) => { const p = path.join(home, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); fs.utimesSync(p, old, old); return p; };
  for (const n of ['Downloads/a.png', 'Downloads/b.pdf', 'Downloads/.hidden.png', 'Downloads/keep.crdownload', 'Downloads/project/c.png', 'Desktop/a.png']) file(n);
  file('Downloads/Sorted/Pictures/a.png', 'an older one');
  const later = new Date(Date.now() + 30 * 864e5); // the files look a month old to the cleaner
  const answers = [];
  const j = createJarvis({ ask: async (s, p, schema, onWeb) => { const a = answers.shift(); if (a.web) onWeb(a.web); return a; }, accounts: async () => [['Gmail', 'me'], ['LinkedIn', '']], dir: path.join(home, 'data'), home, now: () => later });
  assert.deepStrictEqual(j.preview(), [['Pictures', 2], ['PDFs', 1]]);
  assert.strictEqual(j.clean(), 3);
  assert.strictEqual(fs.readFileSync(path.join(home, 'Downloads/Sorted/Pictures/a.png'), 'utf8'), 'an older one', 'never overwrites');
  assert(fs.existsSync(path.join(home, 'Downloads/Sorted/Pictures/a 2.png')) && fs.existsSync(path.join(home, 'Downloads/project/c.png')));
  assert.strictEqual(j.clean(), 0);
  assert.strictEqual(j.undo(), 3, 'the last real tidy can still be undone');
  assert(['Downloads/a.png', 'Downloads/b.pdf', 'Desktop/a.png'].every((n) => fs.existsSync(path.join(home, n))));
  assert.strictEqual(createJarvis({ home, dir: path.join(home, 'x') }).preview().length, 0, 'recent files stay');

  answers.push({ reply: 'Noted.', budget: 9000, add: [{ amount: 250, type: 'spent', category: 'Food', note: 'lunch' }, { amount: -5, type: 'spent', category: 'Bad', note: '' }], run: [] });
  assert((await j.talk('budget 9000, spent 250 on lunch')).reply.includes('₹8,750 left of ₹9,000'));
  assert.deepStrictEqual(moneyState({ budget: 3000, entries: [{ amount: 1000, type: 'spent', category: 'A', date: '2026-06-02' }, { amount: 9, type: 'spent', category: 'A', date: '2026-05-31' }] }, at).perDay, 200);
  j.removeEntry(j.state().money.recent[0].id);
  assert.strictEqual(j.state().money.spent, 0);

  const lead = (url) => ({ title: 't', url, why: 'w', budget: 'b', message: 'm' });
  answers.push({ web: { title: 'q', text: 'x\nhttps://real.com/1' }, leads: [lead('https://real.com/1'), lead('https://made.up/2')] });
  await j.run('leads');
  assert.deepStrictEqual(j.data.leads.map((l) => l.url), ['https://real.com/1'], 'made-up addresses are dropped');
  await j.run('health');
  assert(j.data.reports.health.items.some((i) => i.title === 'LinkedIn' && !i.ok));
  await j.run('tokens');
  let asked;
  const j2 = createJarvis({ ask: async (s, p) => { asked = p; return { reply: 'Fine.', budget: -1, add: [], run: [] }; }, dir: path.join(home, 'data'), home, now: () => later });
  assert.strictEqual((await j2.talk('how is my Mac?')).reply, 'Fine.');
  assert(asked.includes('LinkedIn'), 'Jarvis answers from every report');
  await assert.rejects(j.run('toString'), /Unknown/);
  j.set({ time: '25:00', weather: 'lava', clean: true });
  assert.deepStrictEqual([j.data.settings.time, j.data.settings.weather, j.data.settings.clean], ['07:30', 'snow', true]);

  const say = (id, out) => JSON.stringify({ type: 'assistant', timestamp: at.toISOString(), sessionId: 's', cwd: '/x/app', message: { id, model: 'claude-opus-5-6', usage: { input_tokens: 0, output_tokens: out } } });
  file('logs/p/a.jsonl', [say('1', 5), say('1', 1e6), 'broken "type":"assistant" "usage"'].join('\n'));
  const rows = await readUsage(path.join(home, 'logs'), old - 1);
  assert.deepStrictEqual(rows.map((r) => [r.project, r.cost]), [['app', 20]], 'a streamed reply counts once');
  assert.strictEqual(costOf('claude-sonnet-5-6', { cache_creation_input_tokens: 1e6, cache_creation: { ephemeral_1h_input_tokens: 1e6 } }), 4);
  assert.strictEqual(repoReport([{ name: 'a', pushedAt: at.toISOString() }, { name: 'f', isFork: true }]).items.length, 1);
  assert.strictEqual(weatherMode({ weather_code: 75, is_day: 1 }), 'snow');
  assert.deepStrictEqual(spokenLines('Good morning. Usage: $28.36 today, 2 in 7 days. You have ₹7,550 left.'), ['Good morning.', 'Usage: $28.36 today, 2 in 7 days.', 'You have 7,550 rupees left.']);
  const { EventEmitter } = require('events');
  const played = [];
  const voice = createVoice(home, (cmd) => { // no engine here, so the Mac's voice is used
    const p = Object.assign(new EventEmitter(), { kill: () => p.emit('close'), stdin: Object.assign(new EventEmitter(), { end: (t) => { played.push([cmd, t]); if (t !== 'Long one.') setImmediate(() => p.emit('close')); } }) });
    return p;
  });
  await voice.say('One. Two.');
  const long = voice.say('Long one. Never said.');
  await new Promise((r) => setTimeout(r, 20));
  await voice.say('');
  await long;
  assert.deepStrictEqual(played, [['say', 'One.'], ['say', 'Two.'], ['say', 'Long one.']], 'stopping skips the rest');
  fs.rmSync(home, { recursive: true });
}

// A pretend Google Sheet: a grid that answers the four calls the app makes.
async function sheetTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-'));
  let grid = [], fail = '', made = 0;
  const serial = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(v) / 864e5 + 25569 : typeof v === 'string' ? v.replace(/^'/, '') : v);
  const call = async (tool, i) => {
    if (fail === tool) throw new Error('offline');
    if (tool.includes('CREATE')) { made++; return { spreadsheetId: 'abc' }; }
    if (tool.includes('GET')) return { values: structuredClone(grid) };
    const [, col, row] = i.range.match(/^([A-F])(\d+)/);
    if (tool.includes('CLEAR')) grid[row - 1] = [];
    else i.values.forEach((cells, r) => { const at = row - 1 + r; while (grid.length <= at) grid.push([]); cells.forEach((v, c) => { grid[at][col.charCodeAt(0) - 65 + c] = serial(v); }); });
    if (fail === 'after') throw new Error('answer lost');
    return {};
  };
  const day = new Date(2026, 5, 10, 9);
  let add = [];
  const pay = (amount, note) => ({ amount, note, type: 'spent', category: 'Food' });
  const j = createJarvis({ ask: async () => ({ reply: 'Ok.', budget: -1, add, run: [] }), accounts: async () => [], call, link: async () => {}, dir, home: dir, now: () => day });
  j.set({ budget: 5000 });
  add = [pay(100, '=1+1')];
  await j.talk('x');
  await j.connectSheet();
  assert.deepStrictEqual([grid[0][1], grid[3][2], grid[3][4]], [5000, 100, '=1+1'], 'what was here goes to the sheet, notes as plain text');
  grid[0][1] = 6000; // you edit the sheet by hand
  grid.push([serial('2026-06-09'), '', '₹50', 'Travel'], ['soon', 'spent', 9]);
  await j.syncSheet();
  assert.deepStrictEqual([j.state().money.budget, j.state().money.spent, j.state().sheet.unread], [6000, 150, 1]);
  fail = 'after'; // the row is written but the answer is lost
  add = [pay(30, 'tea')];
  await j.talk('x');
  await j.syncSheet();
  fail = '';
  await j.syncSheet();
  assert.deepStrictEqual([grid.filter((r) => r[4] === 'tea').length, j.state().money.spent], [1, 180], 'no double entry');
  j.removeEntry(j.data.money.entries.find((e) => e.note === 'tea').id);
  j.set({ budget: 7000 });
  await j.syncSheet();
  assert.deepStrictEqual([grid.some((r) => r[4] === 'tea'), grid[0][1], j.state().money.spent], [false, 7000, 150]);
  const kept = grid;
  grid = [['something else']];
  await j.syncSheet();
  assert(j.state().sheet.error.includes('headings') && j.state().money.spent === 150 && grid.length === 1, 'an unknown sheet changes nothing');
  grid = kept;
  j.disconnectSheet();
  assert.strictEqual(j.state().money.spent, 150);
  assert.strictEqual(made, 1);
  fs.rmSync(dir, { recursive: true });
}

(async () => {
  await jarvisTest();
  await sheetTest();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-team-'));
  const file = path.join(dir, 'agents.json');
  const zed = { name: 'Zed', job: 'Tester', does: 'Tests', look: 'panda', voice: '' };
  assert(addAgent(zed, file).some((a) => a.name === 'Zed'));
  assert(JSON.parse(fs.readFileSync(file, 'utf8')).some((a) => a.name === 'Zed'), 'agents are saved');
  assert.throws(() => addAgent({ ...zed, name: 'zed' }, file), /taken/);
  assert.throws(() => addAgent({ ...zed, name: 'mira' }, file), /taken/);
  assert.throws(() => addAgent({ ...zed, name: '<b>' }, file), /name/);
  assert.throws(() => addAgent({ ...zed, name: 'Yan', does: '' }, file), /does/);

  assert.deepStrictEqual(addAgent({ ...zed, name: 'Yan', skills: ['li-post', 'ig-reel', 'made-up'] }, file).at(-1).skills, ['ig-reel', 'li-post'], 'only real skills are kept');

  const fake = async (system) => {
    if (system.includes('Split the request')) return { reply: 'On it', tasks: [{ agent: 'Zed', title: 'A', task: 'a' }, { agent: 'Yan', title: 'B', task: 'b' }, { agent: 'Nobody', title: 'C', task: 'c' }] };
    if (system.includes('Check your team')) return { reply: 'Checked' };
    if (system.startsWith('You are Yan')) throw new Error('boom');
    return { report: 'done', drafts: [{ kind: 'email', to: '', title: 'Hi', body: 'Hello' }] };
  };
  const events = [];
  await run('find clients', (e) => events.push(e), fake);
  assert.strictEqual(events.filter((e) => e.type === 'task').length, 2, 'unknown agents are dropped');
  assert(events.some((e) => e.agent === 'Yan' && e.error === 'boom'), 'one agent failing is reported');
  assert.deepStrictEqual(events.at(-1), { type: 'say', text: 'Checked' });

  assert.deepStrictEqual(Object.values(TALENTS).flat().sort(), SKILLS.map((s) => s.name).sort(), 'every skill belongs to exactly one agent');
  assert.strictEqual(SKILLS.length, 35);
  assert(SKILLS.every((s) => s.pack && s.about.length > 40 && s.body.length > 500));
  assert(method(['ig-reel']).includes('File hooks.json'));
  assert.strictEqual(method([]), '');
  const reel = await check({ kind: 'reel', body: 'I billed four hours a week for formatting.\nOne template fixed it.' });
  assert(reel.some((c) => c.name === 'Hook 52/100' && c.ok), JSON.stringify(reel));
  assert(!(await check({ kind: 'instagram', body: 'Hi ' + '#a '.repeat(12) })).find((c) => c.name === 'Caption').ok);
  assert.strictEqual(tidy('a \u2014 \u201cb\u201d'), 'a, "b"');
  assert((await money(JSON.parse(fs.readFileSync(path.join(__dirname, 'skills/founder-cfo/example.json'))))).includes('Break-even: 186'));
  const rupees = await money({ ...JSON.parse(fs.readFileSync(path.join(__dirname, 'skills/founder-cfo/example.json'))), currency: '₹' });
  assert(rupees.includes('₹6.50') && !rupees.includes('$'));

  const order = [], seen = [];
  let tries = 0;
  await run('/li-post hello', (e) => seen.push(e), async (system, prompt) => {
    if (system.includes('Split the request')) return { reply: 'ok', tasks: [{ agent: 'Zed', title: 'R', task: 'r', after: ['Yan', 'Zed'], skills: [] }, { agent: 'Yan', title: 'W', task: 'w', after: ['Zed'], skills: ['ig-reel', 'founder-cfo'] }] };
    if (system.includes('Check your team')) return { reply: 'fine' };
    order.push(system.slice(8, 11));
    if (system.startsWith('You are Zed')) { await new Promise((r) => setTimeout(r, 20)); return { report: 'FACT', drafts: [] }; }
    assert(prompt.includes('FACT') && system.includes('=== Skill li-post ==='), 'the writer gets the research and the skill the user named');
    assert(!system.includes('founder-cfo'), 'an agent never uses a skill it does not have');
    return { report: 'x', drafts: [{ kind: 'x', to: '', title: 'T', body: tries++ ? 'Clean words.' : 'We leverage a robust landscape.' }] };
  });
  assert.deepStrictEqual(order, ['Zed', 'Yan', 'Yan'], 'research first, then one rewrite after a failed check');
  assert.strictEqual(seen.find((e) => e.type === 'draft').draft.body, 'Clean words.');
  drafts.delete(seen.find((e) => e.type === 'draft').draft.id);

  const calls = new Map();
  const say = (c) => ({ message: { content: [c] } });
  assert.deepStrictEqual(webStep(say({ type: 'tool_use', id: '1', name: 'WebSearch', input: { query: 'q' } }), calls), { kind: 'Search', title: 'q', text: '' });
  assert.strictEqual(webStep(say({ type: 'tool_result', tool_use_id: '1', content: 'Links: [{"title":"A \\"b\\"","url":"https://a.com"}]' }), calls).text, 'A "b"\nhttps://a.com');
  assert.strictEqual(webStep(say({ type: 'tool_result', tool_use_id: 'other', content: 'x' }), calls), null);
  assert.strictEqual(webStep({ type: 'result' }, calls), null);

  const { draft } = events.find((e) => e.type === 'draft');
  const good = {
    GMAIL_GET_PROFILE: { emailAddress: MY_EMAIL }, GMAIL_SEND_EMAIL: { id: 'm1' },
    LINKEDIN_GET_MY_INFO: { id: 'abc', localizedFirstName: 'A', localizedLastName: 'B' }, LINKEDIN_CREATE_LINKED_IN_POST: { x_restli_id: 'p1' },
    INSTAGRAM_GET_USER_INFO: { id: '7', username: 'me' }, INSTAGRAM_POST_IG_USER_MEDIA: { id: 'c1' }, INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH: { id: 'i1' },
  };
  let used = [];
  const fakeCall = (replies) => async (tool, input) => {
    used.push([tool, input]);
    if (replies[tool] instanceof Error) throw replies[tool];
    return replies[tool];
  };
  const tools = () => used.splice(0).map(([tool]) => tool);
  const mine = { to: 'a@b.co, c@d.co', as: MY_EMAIL };
  await assert.rejects(deliver(draft.id, { ...mine, to: 'nope' }, fakeCall(good), dir), /address/);
  await assert.rejects(deliver(draft.id, { ...mine, to: '' }, fakeCall(good), dir), /address/);
  await assert.rejects(deliver(draft.id, mine, fakeCall({ ...good, GMAIL_GET_PROFILE: { emailAddress: 'other@x.co' } }), dir), /other@x\.co/);
  await assert.rejects(deliver(draft.id, { ...mine, as: 'someone else' }, fakeCall(good), dir), /connected account is now/);
  assert(!tools().includes('GMAIL_SEND_EMAIL'), 'a wrong address or account never sends');
  await assert.rejects(deliver(draft.id, mine, fakeCall({ ...good, GMAIL_SEND_EMAIL: new Error('timeout') }), dir), /may still have gone out/);
  assert(drafts.has(draft.id), 'a failed send keeps the draft');
  assert(tools().includes('GMAIL_SEND_EMAIL'));
  await assert.rejects(deliver(draft.id, { ...mine, body: 'Hi [Name]' }, fakeCall(good), dir), /Fill in \[Name\]/);
  await assert.rejects(deliver(draft.id, { ...mine, body: ' ' }, fakeCall(good), dir), /empty/);
  assert.deepStrictEqual(tools(), [], 'blanks are never sent');
  drafts.get(draft.id).body = 'Hello';

  drafts.set(99, { agent: 'Zed', kind: 'email', title: 'S', body: 'B' });
  const twice = await Promise.allSettled([deliver(99, mine, fakeCall(good), dir), deliver(99, mine, fakeCall(good), dir)]);
  assert.deepStrictEqual(twice.map((r) => r.status), ['fulfilled', 'rejected'], 'a double tap sends once');
  const { recipient_email, extra_recipients, subject, body } = used[1][1];
  assert.deepStrictEqual([recipient_email, extra_recipients, subject, body], ['a@b.co', ['c@d.co'], 'S', 'B']);
  assert.deepStrictEqual(tools(), ['GMAIL_GET_PROFILE', 'GMAIL_SEND_EMAIL']);
  await assert.rejects(deliver(99, mine, fakeCall(good), dir), /already handled/);

  drafts.set(98, { agent: 'Zed', kind: 'linkedin', title: 'S', body: 'Post' });
  await deliver(98, { as: 'A B' }, fakeCall(good), dir);
  assert.strictEqual(used[1][1].author, 'urn:li:person:abc');
  tools();

  drafts.set(97, { agent: 'Zed', kind: 'instagram', title: 'S', body: 'Cap' });
  await assert.rejects(deliver(97, { as: '@me' }, fakeCall(good), dir), /photo or video/);
  await saveMedia(97, 'image/jpeg', Readable.from([Buffer.from('jpg')]));
  const { media } = drafts.get(97);
  assert.strictEqual(fs.readFileSync(path.join(media.dir, media.name), 'utf8'), 'jpg');
  await deliver(97, { as: '@me' }, fakeCall(good), dir);
  assert.strictEqual(used[1][1].image_file, 'photo.jpg');
  assert.strictEqual(used[2][1].creation_id, 'c1');
  await assert.rejects(whoami('toString', fakeCall(good)), /Unknown/);
  drafts.set(96, { agent: 'Zed', kind: 'other', title: 'S', body: 'B' });
  await assert.rejects(deliver(96, { as: 'x' }, fakeCall(good), dir), /cannot be sent/);
  drafts.delete(96);

  const saved = approve(draft.id, dir);
  assert.strictEqual(fs.readFileSync(path.join(dir, saved), 'utf8'), 'Hi\n\nHello\n');
  assert.strictEqual(approve(draft.id, dir), null, 'a draft cannot be approved twice');
  assert.strictEqual(drafts.size, 0);
  assert(!removeAgent('Zed', file).some((a) => a.name === 'Zed'));
  fs.rmSync(dir, { recursive: true });
  fs.rmSync(process.env.JARVIS_DIR, { recursive: true });
  console.log('ok');
})();
