import test from 'node:test';
import assert from 'node:assert/strict';
import { monthStats, monthSeries, matTime, notebook, monthName } from '../src/analysis.js';

const notes = { rows: [
  { row: 5, cells: ['28/12/25', 'Gym', 1.5] },
  { row: 6, cells: ['2/1/26', 'Gym', 1] },
  { row: 7, cells: ['9/1/26', 'Gym', '2'] },
  { row: 8, cells: ['9/2/26', 'Gym', 1] },
] };

test('this month and last month', () => {
  const [a, b] = monthStats(notes, '2026-01-15');
  assert.deepEqual([a.label, a.hours, a.sessions], ['Jan', 3, 2]);
  assert.deepEqual([b.label, b.hours, b.sessions], ['Dec', 1.5, 1]);
});

test('empty month and missing notes', () => {
  assert.equal(monthStats(notes, '2026-03-01')[0].sessions, 0);
  assert.equal(monthStats(null, '2026-03-01')[1].hours, 0);
});

test('hours per month for the last months, across a new year, oldest first', () => {
  const m = monthSeries(notes, '2026-02-10', 3);
  assert.deepEqual(m.map((x) => [x.key, x.label, x.hours, x.sessions]), [['2025-12', 'Dec', 1.5, 1], ['2026-01', 'Jan', 3, 2], ['2026-02', 'Feb', 1, 1]]);
  assert.deepEqual(monthSeries(null, '2026-02-10', 2).map((x) => x.hours), [0, 0]);
});

test('mat time: the sheet total, sessions, the first month in sheet order, the next round number', () => {
  const typo = { total_hours: '212.5', rows: [{ row: 5, cells: ['3/2/25', 'Gym', '1'] }, { row: 6, cells: ['9/9/24', 'Gym', '2'] }] };
  assert.deepEqual(matTime(typo), { hours: 212.5, sessions: 2, since: '2025-02', next: 250, toGo: 38 });
  assert.equal(matTime(notes).hours, 5.5); // no sheet total: the sum of the rows
  assert.deepEqual([matTime(notes).next, matTime(notes).toGo], [25, 20]);
  assert.equal(matTime({ rows: [], total_hours: '' }).since, '');
});

test('the notebook: every session newest first with its tips, rows without a date left out', () => {
  const book = notebook({ rows: [
    { row: 5, cells: ['3/11/26', 'Gym A', '1', 'Knee shield first', '', 'Then the underhook'] },
    { row: 6, cells: ['10/11/26', 'Gym A', '1.5', 'Deep half entry'] },
    { row: 7, cells: ['', '', '', 'stray'] },
  ] });
  assert.deepEqual(book.map((x) => [x.iso, x.hours, x.tips]), [['2026-11-10', 1.5, ['Deep half entry']], ['2026-11-03', 1, ['Knee shield first', 'Then the underhook']]]);
  assert.equal(monthName('2026-11'), 'November 2026');
});
