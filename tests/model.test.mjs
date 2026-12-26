import { test } from 'node:test';
import assert from 'node:assert/strict';
import { point, difference, ranking, pair, levels, csv } from '../site/model.mjs';

const record = (series) => ({ data: { rate: series } });
test('latest values retain zero and never fill a missing year', () => {
  const country = record({ 2022: [4], 2024: [0] });
  assert.equal(point(country, 'rate', 2023), null);
  assert.equal(point(country, 'rate').value, 0);
  assert.equal(difference(country, 'rate', point(country, 'rate'), 'pct'), null);
});
test('annual changes respect unit, series breaks, bounds and zero bases', () => {
  const delta = (start, end, kind = 'count') => {
    const c = record({ 2020: start, 2021: end });
    return difference(c, 'rate', point(c, 'rate'), kind);
  };
  assert.deepEqual(delta([2], [3], 'pct'), { value: 1, unit: 'pp' });
  assert.deepEqual(delta([2], [3]), { value: 50, unit: '%' });
  assert.equal(delta([0], [3]), null);
  assert.equal(delta([2], [3, { flag: 'Series break, Estimate' }]), null);
  assert.equal(delta([2, { bound: true }], [3]), null);
  assert.equal(delta([2], [3, { bound: true }]), null);
});
test('reported zeroes rank, missing and open-ended quantities do not', () => {
  const list = {
    a: record({ 2020: [0] }),
    b: record({ 2020: [2] }),
    c: record({ 2020: [2] }),
    d: record({ 2020: [7, { bound: true }] }),
    e: record({}),
  };
  assert.deepEqual(
    ranking(list, 'rate', 2020).map((x) => x.rank),
    [3, 1, 1, undefined, undefined],
  );
  assert.deepEqual(levels('burden', 'pct', []), [1, 2, 3, 4, 5]);
});
test('cross-rates align dates before dividing and handle the dollar leg', () => {
  const m = {
    GBP: [
      ['a', 0.8],
      ['b', 0.75],
    ],
    EUR: [
      ['a', 0.9],
      ['c', 0.89],
    ],
  };
  assert.deepEqual(pair(m, 'USD', 'EUR'), m.EUR);
  assert.deepEqual(pair(m, 'GBP', 'EUR'), [['a', 1.125]]);
  assert.equal(pair(m, 'GBP', 'USD')[0][1], 1.25);
});
test('CSV preserves zero, blanks and escaping', () => {
  assert.equal(csv([['Congo, Rep.', 0, null, 'a"b']]), '"Congo, Rep.","0","","a""b"\r\n');
});
