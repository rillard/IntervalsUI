// Calendar calculations use local wall dates, seconds, metres and training load.
export function clockTime(seconds) {
  const total = Math.round(Number(seconds));
  if (!Number.isFinite(total) || total <= 0) return '—';
  const minutes = Math.floor(total / 60);
  const two = n => String(n).padStart(2, '0');
  return (minutes >= 60 ? Math.floor(minutes / 60) + ':' + two(minutes % 60) : minutes) + ':' + two(total % 60);
}

const positive = (...values) => values.map(Number).find(n => Number.isFinite(n) && n > 0) || 0;
export const duration = item => positive(item.moving_time, item.workout_doc?.duration, item.duration, item.elapsed_time);
export const distance = item => positive(item.distance, item.workout_doc?.distance);
export const load = item => positive(item.icu_training_load);

export function compliance(activity, plan) {
  if (!plan || activity.compliance < 0) return null;
  let value = activity.compliance;
  if (value == null) {
    if (load(plan) && activity.icu_training_load != null) value = load(activity) / load(plan) * 100;
    else if (duration(plan) && duration(activity)) value = duration(activity) / duration(plan) * 100;
  }
  return value == null || !Number.isFinite(Number(value)) ? null : Math.round(value);
}

export function complianceColor(value) {
  const difference = Math.abs(value - 100);
  return difference <= 20 ? 'green' : difference <= 50 ? 'amber' : 'red';
}

export function totals(items) {
  return items.reduce((sum, item) => {
    sum.time += duration(item);
    sum.load += load(item);
    sum.distance += distance(item);
    return sum;
  }, { time: 0, load: 0, distance: 0 });
}

export function weekProgress(plans, activities, today) {
  const byPlan = new Map(activities.filter(a => a.paired_event_id != null).map(a => [String(a.paired_event_id), a]));
  const paired = plans.filter(p => byPlan.has(String(p.id)));
  const remaining = plans.filter(p => !byPlan.has(String(p.id)) && p.start_date_local.slice(0, 10) >= today);
  const due = plans.filter(p => !remaining.includes(p) && !(byPlan.get(String(p.id))?.compliance < 0));
  const matched = due.map(p => byPlan.get(String(p.id))).filter(Boolean);
  // Compare like units across the whole set. Missed plans contribute to the denominator only.
  const metric = due.every(p => load(p) > 0) && matched.every(a => a.icu_training_load != null)
    ? 'load' : due.every(p => duration(p) > 0) && matched.every(a => duration(a) > 0) ? 'time' : null;
  const planned = metric && totals(due)[metric];
  return {
    done: totals(activities), planned: totals(plans), remaining: totals(remaining),
    paired: paired.length, missed: plans.length - remaining.length - paired.length,
    compliance: planned ? Math.round(100 * totals(matched)[metric] / planned) : null,
    basis: metric
  };
}

export function zones(activity) {
  const sets = [
    ['Power', activity.icu_zone_times],
    ['Heart rate', activity.icu_hr_zone_times],
    ['Pace', activity.pace_zone_times]
  ];
  return sets.flatMap(([label, times]) => {
    if (!Array.isArray(times)) return [];
    const rows = times.map((value, i) => ({
      name: String(value?.id || 'Z' + (i + 1)), seconds: Math.max(0, Number(value?.secs ?? value) || 0)
    }));
    // Sweet spot overlaps other power zones, so it isn't part of the denominator.
    const total = rows.reduce((sum, row) => /^Z\d+$/i.test(row.name) ? sum + row.seconds : sum, 0);
    return total ? [{ label, rows, total }] : [];
  });
}

function activityAchievements(activity) {
  return Array.isArray(activity.icu_achievements) ? activity.icu_achievements : [];
}

export function achievements(activity) {
  return activityAchievements(activity).filter(a => a?.type === 'BEST_POWER' || a?.type === 'BEST_PACE');
}

function effortDuration(secs) {
  return secs < 60 ? secs + 's' : secs % 60 ? clockTime(secs) : secs / 60 + ' min';
}

export function thresholdUpdates(activity) {
  const updates = [];
  const awards = activityAchievements(activity);
  const ftp = awards.find(a => a?.type === 'FTP_UP');
  if (ftp) {
    // Keep power and duration from the same effort. Neither watts nor the
    // generic achievement value is a reliable FTP setting.
    const effort = [
      { watts: activity.icu_pm_ftp_watts, secs: activity.icu_pm_ftp_secs },
      ftp
    ].find(({ watts, secs }) => Number.isInteger(watts) && watts > 0 && Number.isInteger(secs) && secs > 0);
    updates.push(effort
      ? 'Estimated FTP increased after an effort of ' + effort.watts + ' W for ' + effortDuration(effort.secs)
      : 'Estimated FTP increased');
  }
  if (awards.some(a => a?.type === 'LTHR_UP')) updates.push('Threshold heart rate increased');
  return updates;
}

export function effortLabel(award) {
  const { type, message, watts, secs, distance } = award;
  if (type === 'BEST_POWER' && secs > 0 && watts > 0) {
    return effortDuration(secs) + ' · ' + watts + ' W';
  }
  if (type === 'BEST_PACE' && distance > 0 && secs > 0) {
    return (distance >= 1000 ? distance / 1000 + ' km' : distance + ' m') + ' · ' + clockTime(secs);
  }
  if (type === 'BEST_POWER') return message || 'Best power';
  if (type === 'BEST_PACE') return message || 'Best pace';
  return '';
}

// Compare the same point on the athlete's historical curves before and through
// the award date. A later record must not erase a PB earned in an older month.
export function recordComparison(activity, award, before, through) {
  const power = award.type === 'BEST_POWER';
  const axis = power ? 'secs' : 'distance';
  const point = Number(power ? award.secs : award.distance);
  if (!point || !before || !through || activity.id == null) return null;
  const find = curve => curve[axis]?.findIndex(x => Number(x) === point);
  const i = find(through);
  const current = Number(through.values?.[i]);
  const previous = Number(before.values?.[find(before)]);
  if (String(through.activity_id?.[i]) !== String(activity.id) || !(previous > 0 && current > 0)) return null;
  const reported = Number(power ? award.watts : award.secs);
  if (reported && Math.abs(reported - current) > 1) return null;
  const gain = power ? current - previous : previous - current;
  if (gain <= 0) return null;
  return power ? 'Previous ' + previous + ' W · +' + gain + ' W'
    : 'Previous ' + clockTime(previous) + ' · ' + clockTime(gain) + ' faster';
}
