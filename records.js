// Fixed benchmarks make results comparable across activities and independent of seasons.
export const benchmarks = {
  Ride: [5, 15, 30, 60, 90, 120, 180, 300, 600, 1200, 1800, 3600],
  Run: [400, 800, 1000, 1500, 3000, 5000, 10000, 21097.5, 42195],
  Swim: [50, 100, 200, 400, 800, 1000, 1500]
};

// Only calendar dates are compared. UTC arithmetic here prevents DST shifts.
export function windowStarts(day) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - 89);
  return { rolling: date.toISOString().slice(0, 10), year: day.slice(0, 4) + '-01-01' };
}

export function effortKey(award) {
  if (award.type === 'BEST_POWER') return 'power-' + award.secs;
  if (award.type === 'BEST_PACE') return 'pace-' + award.distance;
  return award.type;
}

function effort(sport, point, value) {
  return sport === 'Ride'
    ? { type: 'BEST_POWER', secs: point, watts: value }
    : { type: 'BEST_PACE', distance: point, secs: value };
}

// Compare each activity against earlier efforts, never against later uploads.
// A record that has since been surpassed stays on the day it was set.
export function powerRecords(payload, ids) {
  if (!Array.isArray(payload?.secs) || !Array.isArray(payload.curves)) throw new Error('Missing power curves');
  const results = new Map();
  const rows = payload.curves.filter(row => row?.id != null && Array.isArray(row.watts)
    && /^\d{4}-\d{2}-\d{2}/.test(row.start_date_local))
    .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local));
  const history = new Map();
  for (const row of rows) {
    const id = String(row.id);
    const starts = windowStarts(row.start_date_local.slice(0, 10));
    const awards = [];
    payload.secs.forEach((point, i) => {
      const watts = Number(row.watts[i]);
      if (!(watts > 0) || !benchmarks.Ride.includes(Number(point))) return;
      const earlier = history.get(point) || [];
      if (ids.has(id)) {
        const award = effort('Ride', Number(point), watts);
        for (const [period, start] of Object.entries(starts)) {
          let best = 0;
          for (let j = earlier.length - 1; j >= 0 && earlier[j].date >= start; j--) {
            if (earlier[j].date < row.start_date_local && earlier[j].id !== id) best = Math.max(best, earlier[j].watts);
          }
          if (best && watts > best) award[period] = best;
        }
        if (award.year || award.rolling) awards.push(award);
      }
      earlier.push({ id, date: row.start_date_local, watts });
      history.set(point, earlier);
    });
    if (awards.length) results.set(id, awards);
  }
  return results;
}

// The athlete curve identifies the owning activity for each duration or distance.
export function curveLeaders(sport, curve) {
  const axis = sport === 'Ride' ? curve?.secs : curve?.distance;
  if (!Array.isArray(axis) || !Array.isArray(curve.values)) return [];
  return benchmarks[sport].flatMap(point => {
    const i = axis.findIndex(x => Number(x) === point);
    const value = Number(curve.values[i]);
    return i >= 0 && value > 0 ? [{ ...effort(sport, point, value), id: curve.activity_id?.[i] }] : [];
  });
}

export function paceRecords(sport, before, through, period, results) {
  const prior = new Map(curveLeaders(sport, before).map(a => [a.distance, a.secs]));
  for (const award of curveLeaders(sport, through)) {
    const previous = prior.get(award.distance);
    if (award.id == null || !(previous > award.secs)) continue;
    const id = String(award.id);
    const awards = results.get(id) || [];
    const existing = awards.find(a => a.distance === award.distance);
    if (existing) existing[period] = previous;
    else awards.push({ ...award, [period]: previous });
    results.set(id, awards);
  }
}

export function mergeRecords(native, calculated = []) {
  const rows = native.map(award => ({ ...award, native: true }));
  for (const award of calculated) {
    const match = rows.find(a => effortKey(a) === effortKey(award));
    if (match) Object.assign(match, award);
    else rows.push(award);
  }
  return rows;
}
