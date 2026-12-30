import test from 'node:test';
import assert from 'node:assert/strict';
import { achievements, clockTime, compliance, complianceColor, effortLabel, recordComparison, thresholdUpdates, weekProgress, zones } from '../training.js';

test('paired compliance prefers Intervals.icu and respects ignored results', () => {
  const plan = { moving_time: 3600, icu_training_load: 60 };
  const ride = { moving_time: 3000, icu_training_load: 48 };
  assert.equal(compliance({ ...ride, compliance: 91 }, plan), 91);
  assert.equal(compliance({ ...ride, compliance: -1 }, plan), null);
  assert.equal(compliance(ride, plan), 80);
  assert.equal(compliance({ elapsed_time: 1800 }, plan), 50);
  assert.equal(compliance({}, plan), null);
  assert.equal(compliance(ride, null), null);
  assert.deepEqual([49, 50, 79, 80, 120, 121, 150, 151].map(complianceColor),
    ['red', 'amber', 'amber', 'green', 'green', 'amber', 'amber', 'red']);
});

test('weekly totals keep actuals, future plans and missed plans separate across New Year', () => {
  const plans = ['2026-12-28', '2026-12-29', '2027-01-01', '2027-01-03'].map((day, i) => ({
    start_date_local: day + 'T09:00:00', id: i + 1, workout_doc: { duration: 1800, distance: 5000 }, icu_training_load: 40
  }));
  const activities = [
    { paired_event_id: '1', moving_time: 1740, icu_training_load: 36, distance: 4700 },
    { moving_time: 900, icu_training_load: 10 }
  ];
  const stats = weekProgress(plans, activities, '2027-01-01');
  assert.equal(stats.paired, 1);
  assert.equal(stats.missed, 1);
  assert.equal(stats.compliance, 45);
  assert.deepEqual(stats.done, { time: 2640, distance: 4700, load: 46 });
  assert.deepEqual(stats.remaining, { time: 3600, distance: 10000, load: 80 });
  assert.deepEqual(stats.planned, { time: 7200, distance: 20000, load: 160 });
  assert.equal(weekProgress([], activities, '2027-01-01').compliance, null);
});

test('weekly compliance uses time if load is missing and skips ignored pairs', () => {
  const plans = [{ id: 8, start_date_local: '2026-12-29', moving_time: 1200 }];
  const activity = { paired_event_id: 8, moving_time: 900 };
  assert.equal(weekProgress(plans, [activity], '2026-12-30').compliance, 75);
  assert.equal(weekProgress(plans, [{ ...activity, compliance: -1 }], '2026-12-30').compliance, null);
});

test('power zones exclude overlapping sweet spot time and keep HR and pace independent', () => {
  const groups = zones({ icu_zone_times: [{ id: 'Z1', secs: 45 }, { id: 'Z2', secs: 75 }, { id: 'SS', secs: 30 }],
    icu_hr_zone_times: [0, 60, 120], pace_zone_times: [45, 50] });
  assert.deepEqual(groups.map(g => g.total), [120, 180, 95]);
  assert.deepEqual(groups[1].rows[2], { name: 'Z3', seconds: 120 });
  assert.deepEqual(zones({ icu_hr_zone_times: [0, 0] }), []);
  assert.equal(clockTime(3605), '1:00:05');
});

test('threshold updates stay separate from records and label effort watts with their duration', () => {
  const ftp = { type: 'FTP_UP', watts: 301, secs: 365, value: 250 };
  const activity = { icu_ftp: 240, icu_achievements: [ftp, { type: 'LTHR_UP', value: 169 }] };
  assert.deepEqual(achievements(activity), []);
  assert.equal(effortLabel(ftp), '');
  assert.deepEqual(thresholdUpdates(activity), [
    'Estimated FTP increased after an effort of 301 W for 6:05', 'Threshold heart rate increased'
  ]);
  assert.equal(thresholdUpdates({ ...activity, icu_pm_ftp_watts: 289, icu_pm_ftp_secs: 600 })[0],
    'Estimated FTP increased after an effort of 289 W for 10 min');
});

test('an incomplete effort never borrows a duration, generic value or FTP setting', () => {
  const ftp = { type: 'FTP_UP', value: 301, message: 'FTP up · 301 W' };
  for (const fields of [{}, { secs: 300 }, { watts: 301 }, { watts: 301, secs: -1 }]) {
    assert.deepEqual(thresholdUpdates({
      icu_ftp: 240, icu_pm_ftp_secs: 420, icu_achievements: [{ ...ftp, ...fields }]
    }), ['Estimated FTP increased']);
  }
  assert.deepEqual(thresholdUpdates({ icu_pm_ftp_watts: 301, icu_pm_ftp_secs: 300 }), []);
});

test('only the winning activity gets gold for a strictly better matching curve point', () => {
  const award = { type: 'BEST_POWER', watts: 285, secs: 1200 };
  const activity = { id: 'a', icu_achievements: [award, { type: 'FTP_UP' }, { type: 'LTHR_UP' }, {}] };
  const before = { secs: [1200], values: [275] };
  const through = { secs: [60, 1200], values: [450, 285], activity_id: ['b', 'a'] };
  assert.deepEqual(achievements(activity), [award]);
  assert.equal(effortLabel(award), '20 min · 285 W');
  assert.match(recordComparison(activity, award, before, through), /\+10 W/);
  assert.equal(recordComparison(activity, award, null, through), null);
  assert.equal(recordComparison(activity, award, through, through), null);
  assert.equal(recordComparison({ id: 'b' }, award, before, through), null);
  assert.equal(recordComparison(activity, { ...award, watts: 320 }, before, through), null);
});

test('a faster pace effort needs less time at the same distance', () => {
  const award = { type: 'BEST_PACE', secs: 1288, distance: 5000 };
  const before = { distance: [5000], values: [1302] };
  const through = { distance: [5000], values: [1288], activity_id: [1] };
  assert.equal(effortLabel(award), '5 km · 21:28');
  assert.equal(recordComparison({ id: '1' }, award, before, through), 'Previous 21:42 · 0:14 faster');
  assert.equal(recordComparison({ id: '1' }, { ...award, distance: 1000 }, before, through), null);
});
