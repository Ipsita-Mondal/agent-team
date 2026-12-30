// Keeps the budget and a Google Sheet the same. The sheet may be edited by hand (or on a phone).
// Row 1: budget and what is left. Row 3: headings. Row 4 on: one payment a row, with Jarvis's id in column F.
const FIRST = 4;
const HEAD = ['Date', 'Type', 'Amount', 'Category', 'Note', 'ID (leave this alone)'];
const LEFT = '=B1-SUMIFS(C4:C,B4:B,"<>Earned",A4:A,">"&EOMONTH(TODAY(),-1),A4:A,"<="&EOMONTH(TODAY(),0))';
const plain = (text) => (/^[=+\-@']/.test(text) ? `'${text}` : text); // a note must never run as a formula
const number = (v) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^\d.-]/g, '') || NaN));
function dateOf(v) { // Google counts days from 30 December 1899
  if (typeof v === 'number') return v > 20000 && v < 80000 ? new Date(Math.floor(v - 25569) * 864e5).toISOString().slice(0, 10) : '';
  return /^\d{4}-\d\d-\d\d$/.test(v) ? v : '';
}

function parse(values) {
  if (values?.[2]?.[0] !== HEAD[0] || values[2][2] !== HEAD[2]) throw new Error('The headings in row 3 of the sheet are missing, so I did not touch it');
  const rows = [], seen = new Set();
  let unread = 0;
  values.slice(FIRST - 1).forEach((cells, i) => {
    if (cells.slice(0, 5).every((c) => c === '' || c === null || c === undefined)) return;
    const [date, type, amount, category, note, id] = cells;
    const row = FIRST + i;
    const e = { id: id && !seen.has(String(id)) ? String(id) : `row:${row}`, amount: number(amount), type: /^earn/i.test(String(type ?? '').trim()) ? 'earned' : 'spent', category: String(category || 'Other').slice(0, 20), note: String(note ?? '').slice(0, 80), date: dateOf(date) };
    if (!e.date || !(e.amount > 0) || e.amount >= 1e8) { unread++; return; }
    seen.add(e.id);
    rows.push({ row, e });
  });
  const budget = number(values[0]?.[1]);
  return { rows, unread, end: Math.max(FIRST, values.length + 1), budget: budget >= 0 && budget < 1e9 ? budget : null };
}

function createSheet({ data, save, call, now }) {
  let queue = Promise.resolve(), planned = null;
  const put = (range, values) => call('GOOGLESHEETS_VALUES_UPDATE', { spreadsheet_id: data.sheet.id, range, values, value_input_option: 'USER_ENTERED' });

  async function connect() {
    if (data.sheet) return sync();
    const made = await call('GOOGLESHEETS_CREATE_GOOGLE_SHEET1', { title: 'Jarvis budget' });
    if (!made.spreadsheetId) throw new Error('Google did not say where the new sheet is');
    data.sheet = { id: made.spreadsheetId, ready: false, gone: [], budget: true, at: '', error: '', unread: 0 };
    for (const e of data.money.entries) e.fresh = true;
    save();
    return sync();
  }
  async function work() {
    const s = data.sheet;
    if (!s) return;
    if (!s.ready) {
      await put('A1:F3', [['Monthly budget', data.money.budget, 'Left this month', LEFT, '', ''], ['', '', '', '', '', ''], HEAD]);
      s.ready = true;
      save();
    }
    const got = parse((await call('GOOGLESHEETS_VALUES_GET', { spreadsheet_id: s.id, range: 'A1:F', value_render_option: 'UNFORMATTED_VALUE' })).values);
    let rows = got.rows;
    const gone = [...s.gone];
    for (const g of gone) {
      const hit = rows.find(({ e }) => e.id === g.id && e.amount === g.amount && e.date === g.date);
      if (!hit) continue;
      await call('GOOGLESHEETS_CLEAR_VALUES', { spreadsheet_id: s.id, range: `A${hit.row}:F${hit.row}` });
      rows = rows.filter((r) => r !== hit);
    }
    const there = new Set(rows.map(({ e }) => e.id)); // already written, though the answer got lost
    const add = data.money.entries.filter((e) => e.fresh && !there.has(e.id));
    if (add.length) await put(`A${got.end}:F${got.end + add.length - 1}`, add.map((e) => [e.date, e.type === 'earned' ? 'Earned' : 'Spent', e.amount, plain(e.category), plain(e.note), e.id]));
    const budget = data.money.budget, changed = s.budget;
    if (changed) await put('B1:B1', [[budget]]);
    if (data.sheet !== s) return; // disconnected meanwhile
    // Things you did in the app while this ran stay, and go out with the next round.
    const removed = new Set(s.gone.map((g) => g.id));
    const written = new Set(add);
    const late = data.money.entries.filter((e) => e.fresh && !written.has(e) && !there.has(e.id));
    data.money.entries = [...rows.map(({ e }) => e), ...add.map(({ fresh, ...e }) => e)].filter((e) => !removed.has(e.id)).concat(late);
    s.gone = s.gone.filter((g) => !gone.includes(g));
    if (changed) s.budget = data.money.budget !== budget;
    else if (got.budget !== null && !s.budget) data.money.budget = got.budget;
    Object.assign(s, { at: now().toISOString(), error: '', unread: got.unread });
    save();
  }
  function sync() { // one at a time; calls made while one waits share it
    planned ??= queue = queue.then(async () => {
      planned = null;
      const s = data.sheet;
      try { await work(); } catch (e) { if (s) { s.error = e.message; save(); } throw e; }
    }).catch((e) => ({ error: e.message }));
    return planned;
  }
  return {
    connect, sync,
    disconnect() { data.sheet = null; for (const e of data.money.entries) delete e.fresh; save(); },
    due: () => data.sheet && now() - Date.parse(data.sheet.at || 0) > 10 * 60000,
    added(e) { if (data.sheet) e.fresh = true; },
    removed(e) { if (data.sheet && e) data.sheet.gone.push(e); },
    budgeted() { if (data.sheet) data.sheet.budget = true; },
  };
}
module.exports = { createSheet, parse };
