const EXAMPLE = {
  text: `Top queries,Clicks,Impressions,CTR,Position
atlas coffee,412,690,59.7%,1.0
buy coffee beans online,188,1450,12.97%,2.1
fresh roasted coffee,164,820,20%,1.3
coffee subscription,96,1310,7.33%,3.2
single origin beans,143,980,14.59%,2.4
coffee gift box,24,1220,1.97%,2.2
espresso beans,131,1540,8.51%,2.8
decaf beans,52,640,8.13%,3.1
arabica beans 1kg,49,560,8.75%,2.9
moka pot coffee,38,890,4.27%,4.4
best beans for espresso,61,2900,2.1%,5.2
french press grind size,45,1760,2.56%,4.8
cold brew ratio,72,1890,3.81%,4.6
coffee grinder manual,31,1040,2.98%,5.3
how to store coffee beans,58,3400,1.71%,6.7
coffee beans near me,29,1720,1.69%,7.4
organic coffee beans,22,1350,1.63%,8.1
light roast vs dark roast,4,2600,0.15%,7.2
ethiopian coffee beans,18,980,1.84%,8.8
coffee tasting kit,11,610,1.8%,9.3
pour over kettle,6,1430,0.42%,12.3
coffee machine for office,5,2100,0.24%,14.1
espresso at home guide,3,1660,0.18%,11.6
wholesale coffee beans,7,1180,0.59%,13.4
colombian coffee beans,4,870,0.46%,15.2
coffee scale,1,540,0.19%,18.7`,
  brand: 'atlas', min: '100',
};
const BLANK = { text: '', brand: '', min: '100' };
const WHY = {
  title: (w) => `Others at this position get ${(w.target * 100).toFixed(1)}%. This one gets ${(w.ctr * 100).toFixed(1)}%.`,
  top3: (w) => (w.target == null ? 'Already on page one, just below the top.' : `Your top 3 results get ${(w.target * 100).toFixed(1)}%. This one gets ${(w.ctr * 100).toFixed(1)}%.`),
  page2: () => 'Google shows it on the second page, where few people look.',
};

let state = storage.load() || structuredClone(EXAMPLE);
let found = { wins: [] };
let filter = 'all';

const visible = () => found.wins.filter((w) => filter === 'all' || w.kind === filter);

function update() {
  found = Core.analyse({ text: state.text, brand: state.brand, min: Number(state.min) || 0 });
  const wrong = state.text.trim() && found.missing.length > 0;
  $('data').setAttribute('aria-invalid', String(Boolean(wrong)));
  $('error').replaceChildren(...(wrong ? [message('error', `No column found for: ${found.missing.join(', ')}. Paste the export with its first line.`)] : []));
  render();
  storage.save(state);
}

function render() {
  if (!found.wins.length) {
    $('result').replaceChildren(!found.total ? empty('Add your export', 'In Search Console, open Performance, choose Export, then CSV. Unzip it and open Queries.csv here.')
      : empty('Nothing stands out', `${plural(found.used, 'search', 'searches')} checked. Lower the minimum impressions to look at smaller ones.`));
    return;
  }
  const count = (kind) => found.wins.filter((w) => w.kind === kind).length;
  const options = [['all', `All ${found.wins.length}`], ...Object.entries(Core.KINDS).filter(([k]) => count(k)).map(([k, label]) => [k, `${label} ${count(k)}`])];
  if (!options.some(([k]) => k === filter)) filter = 'all';
  $('result').replaceChildren(
    h('div', { class: 'head' }, h('div', {}, h('h2', {}, `${plural(found.wins.length, 'search', 'searches')} worth working on`),
      h('p', { class: 'note' }, `Out of ${fmt(found.used)} checked. Extra clicks are an estimate from the CTR in your own export.`)),
    segmented(options, filter, (k) => { filter = k; render(); }, 'Show', 'pills')),
    dataTable([['Search'], ['What to do'], ['Position', 1], ['Impressions', 1], ['Clicks', 1], ['Extra clicks', 1]], visible().map((w) => [
      h('strong', {}, w.query), h('div', {}, Core.KINDS[w.kind], h('span', { class: 'note' }, WHY[w.kind](w))), fmt(w.position, 1), fmt(w.impressions), fmt(w.clicks),
      w.gain == null ? h('span', { class: 'why' }, 'Unknown') : h('strong', {}, w.gain ? '+' + fmt(w.gain) : '0'),
    ]), 'Searches worth working on'));
}

function set(next) {
  state = next;
  $('data').value = state.text;
  $('brand').value = state.brand;
  $('min').value = state.min;
  update();
}

for (const [id, key] of [['data', 'text'], ['brand', 'brand'], ['min', 'min']]) $(id).addEventListener('input', () => { state[key] = $(id).value; update(); });
setupFile($('open'), $('data'), () => { state.text = $('data').value; update(); });
setupReset({ get: () => state, set, example: EXAMPLE, blank: BLANK });
setupExport(() => ({ formats: [{ label: 'CSV', file: 'quick-wins.csv', type: 'text/csv', text: found.wins.length ? Core.toCsv(visible()) : '' }], note: filter === 'all' ? '' : 'Only the searches shown now.' }));
set(state);
