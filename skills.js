// The skill packs in ./skills: which ones exist, the method text an agent follows, and the packs' own checking tools.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const DIR = path.join(__dirname, 'skills');
const PACKS = { ig: 'Instagram', li: 'LinkedIn', founder: 'Business' };
const LABELS = { 'founder-cfo': 'Unit economics', 'founder-board': 'Idea test', 'founder-consumer': 'Buyer panel', 'founder-ops': 'Operations', 'founder-plan': 'Business plan', 'founder-launch': 'Launch plan', 'founder-competitors': 'Competitor map',
  'ig-viral': 'Viral Reel research', 'ig-human': 'Natural Instagram wording', 'li-human': 'Natural LinkedIn wording', 'ig-dm': 'Instagram DMs', 'li-dm': 'LinkedIn DMs', 'ig-plan': 'Instagram week plan', 'li-plan': 'LinkedIn week plan',
  'ig-reel': 'Instagram Reels', 'ig-story': 'Instagram Stories', 'ig-caption': 'Instagram captions', 'li-post': 'LinkedIn posts', 'ig-carousel': 'Instagram carousels', 'li-carousel': 'LinkedIn carousels', 'ig-repurpose': 'Long content into Reels', 'li-repurpose': 'Long content into posts',
  'ig-comment': 'Instagram comments', 'li-comment': 'LinkedIn comments', 'ig-reply': 'Instagram replies', 'li-reply': 'LinkedIn replies' };
const label = (name) => {
  const [pack, word] = name.split('-');
  return LABELS[name] ?? (pack === 'founder' ? word[0].toUpperCase() + word.slice(1) : `${PACKS[pack]} ${word}`);
};
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } };

const SKILLS = fs.readdirSync(DIR).filter((name) => fs.existsSync(path.join(DIR, name, 'SKILL.md'))).map((name) => {
  const [, head, body] = read(path.join(DIR, name, 'SKILL.md')).split(/^---$/m);
  const about = head.match(/^description:\s*(?:>-?)?\s*([\s\S]*?)(?=^\S|(?![\s\S]))/m)[1].replace(/\s+/g, ' ').trim();
  const extras = ['hooks.json', 'rubric.json', 'lenses.md', 'example.json'].map((f) => [f, read(path.join(DIR, name, f))]).filter(([, text]) => text);
  return { name, label: label(name), pack: PACKS[name.split('-')[0]], about, body: body + extras.map(([f, text]) => `\n\nFile ${f}:\n${text}`).join('') };
});

// What this user already told the packs about their voice, winners and past posts.
function notes(names) {
  return Object.entries({ ig: 'instagram', li: 'linkedin' }).filter(([pack]) => names.some((n) => n.startsWith(`${pack}-`)))
    .flatMap(([, folder]) => ['voice.md', 'swipe.md', 'plan.md', 'log.md'].map((f) => [`${folder}/${f}`, read(path.join(os.homedir(), '.claude', folder, f)).slice(0, 6000)]))
    .filter(([, text]) => text).map(([f, text]) => `\n\nThe user's ${f}:\n${text}`).join('');
}

function method(names) {
  const used = SKILLS.filter((s) => names.includes(s.name));
  if (!used.length) return '';
  return ` Work by the skills below: follow their thinking, structure and rules. You are inside an app, so adapt them: you cannot run their scripts, write files, start other agents or ask questions. The app itself runs the hook, beat, caption, wording and money checks on what you return. Never report a score, a check, a buyer panel or a verdict you were not given, and do not mention scripts or tools at all, run or not run. Where a skill would ask the user, make the most sensible choice and name it as an assumption, and list what you still need from them in "report". For unknown facts write [what is missing] in square brackets.${used.map((s) => `\n\n=== Skill ${s.name} ===\n${s.body}`).join('')}${notes(names)}`;
}

function python(script, args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', path.join(DIR, script), ...args], { timeout: 20000 });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    child.stderr.resume();
    child.on('error', reject);
    child.on('close', () => (out ? resolve(out) : reject(new Error('The checking tool gave no answer')))); // these tools exit 1 for "not good enough"
    child.stdin.on('error', () => {}).end(input);
  });
}
const tool = async (script, input, args = []) => JSON.parse(await python(script, [...args, '--json'], input));

// Em dashes and curly quotes are the two marks every pack bans; swapping them never changes the meaning.
const tidy = (text) => text.replace(/\s*—\s*/g, ', ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");

// Runs the packs' tools on one draft. Each result is { name, ok, detail }.
async function check({ kind, body }) {
  if (!['email', 'linkedin', 'instagram', 'x', 'reel'].includes(kind) || !body.trim()) return [];
  try {
    const words = (await tool('ig-human/humanize.py', body)).report.lexical.map((w) => w.find);
    const results = [{ name: 'Wording', ok: words.length < 2, detail: words.length ? `stock words: ${words.join(', ')}` : 'no stock words' }];
    if (kind === 'instagram') {
      const { checks } = await tool('ig-caption/caption.py', body);
      const bad = checks.filter((c) => c.status === 'FAIL');
      results.push({ name: 'Caption', ok: !bad.length, detail: bad.map((c) => c.detail).join('; ') || 'passes the caption rules' });
    }
    if (kind === 'reel') {
      const { beats, total_seconds: seconds } = await tool('ig-reel/beats.py', body);
      const hook = await tool('ig-reel/hookscore.py', '', [`--hook=${beats[0].text}`]);
      results.push({ name: `Hook ${Math.round(hook.score)}/100`, ok: hook.score >= 50, detail: `weakest part: ${hook.weakest.toLowerCase()}` });
      results.push({ name: `${Math.round(seconds)} seconds`, ok: beats[0].dur <= 3.5 && seconds <= 90, detail: `opening line takes ${beats[0].dur.toFixed(1)}s` });
    }
    return results;
  } catch {
    return [{ name: 'Not checked', ok: true, detail: 'the checking tools did not run' }];
  }
}

// The CFO skill's own calculator, so money figures are computed and never guessed.
const money = async ({ currency = '$', ...numbers }) => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'agent-team-cfo-')), 'numbers.json');
  try {
    fs.writeFileSync(file, JSON.stringify({ ...numbers, capacity_per_day: numbers.capacity_per_day || undefined }));
    return (await python('founder-cfo/unit_economics.py', [file], '')).replace(/\*\*/g, '').replace(/\$/g, () => currency); // the tool always prints dollars
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
};

module.exports = { SKILLS, method, check, tidy, money };
