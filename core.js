(function (root) {
  'use strict';

  // --- reading exports -------------------------------------------------------
  const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim();

  function parseCsv(text, sep, limit = Infinity) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length && rows.length < limit; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (c === '"' && !cell) quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // Reads 1,234.5 and 1 234,5 alike. "1,234" is taken as a thousand, "0,123" and "3,4" as decimals.
  function toNumber(value) {
    let s = String(value ?? '').replace(/[^\d.,-]/g, '').replace(/^[.,]+|[.,]+$/g, '');
    const comma = s.lastIndexOf(',');
    const dot = s.lastIndexOf('.');
    if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (comma >= 0) s = /^-?[1-9]\d{0,2}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (s.split('.').length > 2) s = s.replace(/\./g, '');
    return Number(s) || 0;
  }

  // Finds the header row by name, so extra columns, report titles and any separator are fine.
  function readTable(text, columns, required) {
    let best = { map: {}, size: 0 };
    for (const sep of ['\t', ',', ';']) {
      parseCsv(text, sep, 12).forEach((cells, at) => {
        const header = cells.map(plain);
        const map = {};
        for (const [key, names] of Object.entries(columns)) {
          const i = header.findIndex((name) => names.includes(name));
          if (i >= 0) map[key] = i;
        }
        const size = Object.keys(map).length;
        if (size > best.size) best = { map, size, sep, at };
      });
    }
    const missing = required.filter((key) => !(key in best.map));
    if (missing.length) return { rows: [], missing, map: best.map };
    const rows = parseCsv(text, best.sep).slice(best.at + 1)
      .filter((cells) => cells.some((c) => c.trim()) && !/^total ?:/.test(plain(cells[0])))
      .map((cells) => Object.fromEntries(Object.entries(best.map).map(([key, i]) => [key, (cells[i] || '').trim()])));
    return { rows, missing, map: best.map };
  }

  // A cell that starts like a formula gets a quote mark, so a spreadsheet shows it instead of running it.
  function csvLine(cells) {
    return cells.map((v) => {
      const s = typeof v === 'string' && /^[=+@-]/.test(v) ? "'" + v : String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(',');
  }
  // ---------------------------------------------------------------------------

  const COLUMNS = {
    query: ['top queries', 'queries', 'query', 'requetes les plus frequentes', 'requetes', 'requete', 'top pages', 'pages', 'page', 'pages les plus populaires', 'url', 'keyword', 'mot cle'],
    clicks: ['clicks', 'clics', 'url clicks'],
    impressions: ['impressions', 'impr.'],
    position: ['position', 'average position', 'avg. position', 'position moyenne'],
  };
  const BUCKETS = [[1, 1], [2, 2], [3, 3], [4, 5], [6, 10], [11, 20]];
  const ENOUGH = 4; // rows needed before an average means anything

  const bucketOf = (position) => BUCKETS.findIndex(([from, to]) => Math.round(position) >= from && Math.round(position) <= to);

  // CTR is compared with the other rows of the same export at the same position,
  // because a "normal" CTR changes with the market, the device and the result page.
  function analyse({ text, brand = '', min = 0 }) {
    const { rows, missing } = readTable(text, COLUMNS, ['query', 'clicks', 'impressions', 'position']);
    const words = brand.split(',').map(plain).filter(Boolean);
    const used = rows.map((r) => ({ query: r.query, clicks: toNumber(r.clicks), impressions: toNumber(r.impressions), position: toNumber(r.position) }))
      .filter((r) => r.impressions > 0 && r.impressions >= min && !words.some((w) => plain(r.query).includes(w)));
    const sums = BUCKETS.map(() => ({ rows: 0, clicks: 0, impressions: 0 }));
    for (const r of used) {
      r.ctr = r.clicks / r.impressions;
      r.bucket = bucketOf(r.position);
      const s = sums[r.bucket];
      if (s) { s.rows++; s.clicks += r.clicks; s.impressions += r.impressions; }
    }
    const rate = (s) => (s.rows >= ENOUGH && s.impressions ? s.clicks / s.impressions : null);
    const add = (list) => list.reduce((a, s) => ({ rows: a.rows + s.rows, clicks: a.clicks + s.clicks, impressions: a.impressions + s.impressions }));
    const topThree = rate(add(sums.slice(0, 3)));
    const pageOne = rate(sums[4]);

    const wins = [];
    for (const r of used) {
      const s = sums[r.bucket];
      if (!s) continue;
      const usual = rate({ rows: s.rows - 1, clicks: s.clicks - r.clicks, impressions: s.impressions - r.impressions });
      // Five expected clicks at least: below that, a low CTR is mostly chance.
      const low = r.bucket < 5 && usual != null && r.ctr < usual / 2 && usual * r.impressions >= 5;
      const kind = low ? 'title' : r.bucket === 5 ? 'page2' : r.bucket >= 3 ? 'top3' : null;
      if (!kind) continue;
      const target = kind === 'title' ? usual : kind === 'top3' ? topThree : pageOne;
      const gain = target == null ? null : Math.max(0, Math.round((target - r.ctr) * r.impressions));
      wins.push({ query: r.query, clicks: r.clicks, impressions: r.impressions, position: r.position, ctr: r.ctr, kind, target, gain });
    }
    wins.sort((a, b) => (b.gain ?? -1) - (a.gain ?? -1) || b.impressions - a.impressions);
    return { wins, missing, total: rows.length, used: used.length };
  }

  const KINDS = { title: 'Rewrite the title', top3: 'Push into the top 3', page2: 'Bring to page one' };

  function toCsv(wins) {
    return [csvLine(['search', 'action', 'position', 'impressions', 'clicks', 'ctr', 'possible extra clicks']),
      ...wins.map((w) => csvLine([w.query, KINDS[w.kind], w.position, w.impressions, w.clicks, (w.ctr * 100).toFixed(2) + '%', w.gain ?? '']))].join('\n');
  }

  const api = { analyse, bucketOf, toCsv, toNumber, readTable, KINDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
