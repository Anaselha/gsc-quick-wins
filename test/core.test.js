const test = require('node:test');
const assert = require('node:assert/strict');
const { analyse, bucketOf, toCsv, toNumber, readTable } = require('../core.js');

const HEAD = 'Top queries,Clicks,Impressions,CTR,Position\n';
const five = (position, ctr) => [1, 2, 3, 4, 5].map((i) => `p${position}-${i},${10 * ctr},1000,,${position}`).join('\n');

test('reads numbers written in English and French', () => {
  const cases = [['1,234', 1234], ['1,234.5', 1234.5], ['1.234,5', 1234.5], ['1 234,5', 1234.5], ['1\u202f234', 1234], ['3,4 %', 3.4], ['0,123', 0.123], ['1,234,567', 1234567], ['12.5', 12.5], ['--', 0], ['', 0], ['MAD 12.50', 12.5], ['12.50 Dhs.', 12.5]];
  for (const [text, expected] of cases) assert.equal(toNumber(text), expected, text);
});

test('finds the columns in a French export with semicolons', () => {
  const { wins, missing } = analyse({ text: 'Requêtes les plus fréquentes;Clics;Impressions;CTR;Position\ncafé moulu;10;1 000;1 %;5,2' });
  assert.deepEqual(missing, []);
  assert.equal(wins[0].query, 'café moulu');
  assert.equal(wins[0].position, 5.2);
});

test('skips title lines above the header and total lines below', () => {
  const { rows } = readTable('Report\nJune\nQuery,Clicks\n"a, b",3\nTotal: all,3', { query: ['query'], clicks: ['clicks'] }, ['query']);
  assert.deepEqual(rows, [{ query: 'a, b', clicks: '3' }]);
});

test('names the missing columns', () => assert.deepEqual(analyse({ text: 'Query,Clicks\na,1' }).missing, ['impressions', 'position']));

test('position decides the group', () => {
  assert.deepEqual([1, 2.4, 3.4, 3.5, 5.4, 9.9, 11, 20.4, 21, 0].map(bucketOf), [0, 1, 2, 3, 3, 4, 5, 5, -1, -1]);
});

test('a CTR far below the others at the same position asks for a new title', () => {
  const { wins } = analyse({ text: HEAD + five(2, 10) + '\nweak,10,1000,,2' });
  assert.equal(wins.length, 1);
  assert.equal(wins[0].kind, 'title');
  assert.equal(wins[0].gain, 90);
});

test('says nothing about CTR without enough rows to compare', () => {
  assert.equal(analyse({ text: HEAD + 'a,100,1000,,2\nb,1,1000,,2' }).wins.length, 0);
});

test('near the top and page two get their own action, with an estimate only when there is a basis', () => {
  const text = HEAD + five(2, 10) + '\nnear,20,1000,,5\nsecond,1,1000,,12';
  const by = Object.fromEntries(analyse({ text }).wins.map((w) => [w.query, w]));
  assert.equal(by.near.kind, 'top3');
  assert.equal(by.near.gain, 80);
  assert.equal(by.second.kind, 'page2');
  assert.equal(by.second.gain, null);
});

test('leaves out brand words and small rows', () => {
  const { wins, used } = analyse({ text: HEAD + 'Átlas shop,1,900,,5\nsmall,1,50,,5\nbig,1,900,,5', brand: 'atlas, ', min: 100 });
  assert.equal(used, 1);
  assert.equal(wins[0].query, 'big');
});

test('the csv quotes commas and disarms formulas', () => {
  const { wins } = analyse({ text: HEAD + '"=a, b",1,900,,5' });
  assert.match(toCsv(wins).split('\n')[1], /^"'=a, b",Push into the top 3,5,900,1,0\.11%,$/);
});
