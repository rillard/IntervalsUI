import test from 'node:test';
import assert from 'node:assert/strict';
import { windowStarts, powerRecords, paceRecords, curveLeaders, mergeRecords } from '../records.js';

const row = (id, when, ...watts) => ({ id, start_date_local: when, watts });

test('90 calendar days include the effort day, also across DST, leap years and January', () => {
  assert.deepEqual(windowStarts('2026-01-01'), { rolling: '2025-10-04', year: '2026-01-01' });
  assert.equal(windowStarts('2024-03-30').rolling, '2024-01-01');
  assert.equal(windowStarts('2026-04-01').rolling, '2026-01-02');
});

test('power history is chronological and independent of native awards, seasons and later PBs', () => {
  const payload = { secs: [5, 1200], curves: [
    row('later', '2026-05-01', 1000, 400),
    row('ride', '2026-04-01', 800, 275),
    row('old', '2026-01-01', 900, 245),
    row('prior', '2026-01-02', 775, 270)
  ] };
  const results = powerRecords(payload, new Set(['ride']));
  assert.deepEqual(results.get('ride'), [
    { type: 'BEST_POWER', secs: 5, watts: 800, rolling: 775 },
    { type: 'BEST_POWER', secs: 1200, watts: 275, year: 270, rolling: 270 }
  ]);
  assert.equal(results.size, 1);
});

test('January resets year bests but does not reset the last 90 days', () => {
  const payload = { secs: [300], curves: [
    row('dec', '2025-12-29T12:00:00', 350), row('am', '2026-01-02T09:00:00', 280),
    row('pm', '2026-01-02T17:00:00', 310), row('tie', '2026-01-03T08:00:00', 310)
  ] };
  const results = powerRecords(payload, new Set(['am', 'pm', 'tie']));
  assert.deepEqual([...results.keys()], ['pm']);
  assert.deepEqual(results.get('pm'), [{ type: 'BEST_POWER', secs: 300, watts: 310, year: 280 }]);
});

test('zero, missing and first efforts are not improvements', () => {
  const results = powerRecords({ secs: [60, 1200], curves: [
    row('x', '2026-04-01', 0, null), row('y', '2026-04-02', 430, 290)
  ] }, new Set(['x', 'y']));
  assert.equal(results.size, 0);
});

test('pace uses faster times, matching distances and the winning activity ID', () => {
  const results = new Map();
  const through = { distance: [1000, 5000], values: [250, 1300], activity_id: [4, 9] };
  paceRecords('Run', { distance: [5000, 1000], values: [1320, 250] }, through, 'rolling', results);
  paceRecords('Run', { distance: [5000], values: [1310] }, through, 'year', results);
  assert.deepEqual([...results.keys()], ['9']);
  assert.deepEqual(results.get('9'), [{ type: 'BEST_PACE', distance: 5000, secs: 1300, id: 9, rolling: 1320, year: 1310 }]);
  assert.deepEqual(curveLeaders('Swim', { distance: [100, 400], values: [80, 0], activity_id: ['s'] }),
    [{ type: 'BEST_PACE', distance: 100, secs: 80, id: 's' }]);
});

test('an all-time, annual and rolling best for the same point counts once', () => {
  const native = [{ type: 'BEST_POWER', secs: 90, watts: 445 }];
  const combined = mergeRecords(native, [{ ...native[0], year: 420, rolling: 415 }]);
  assert.equal(combined.length, 1);
  assert.equal(combined[0].native, true);
  assert.equal(combined[0].year, 420);
  assert.equal(combined[0].rolling, 415);
  assert.equal(native[0].rolling, undefined);
});
