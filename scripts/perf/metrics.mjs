export function mean(values) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function summary({ frames, elapsedMs, population }) {
  const intervals = frames.map(f => f.interval).filter(Number.isFinite).sort((a, b) => a - b);
  const percentile = p => intervals[Math.ceil(p * intervals.length / 100) - 1] ?? null;
  const above = t => intervals.filter(x => x > t).length;
  function averages(rows, omit) {
    const keys = new Set(rows.flatMap(row => Object.keys(row)));
    return Object.fromEntries([...keys].filter(k => !omit.includes(k)).map(k =>
      [k, mean(rows.map(row => row[k]).filter(Number.isFinite))]));
  }
  return {
    count: frames.length, fps: elapsedMs ? intervals.length * 1000 / elapsedMs : null,
    mean: mean(intervals), p50: percentile(50), p90: percentile(90), p95: percentile(95), p99: percentile(99),
    worst: percentile(100), above: elapsedMs ? [16.67, 33.34, 50, 100].map(above) : null,
    frame: averages(frames, ["interval"]), gpuSamples: frames.filter(f => f.gpu != null).length,
    population: averages(population, ["physics", "at", "sim", "activity", "resources", "blocked", "closed", "flow", "heap", "odo", "x", "y"]),
  };
}
