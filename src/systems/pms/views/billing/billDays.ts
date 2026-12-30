// One row per calendar day of the billing period (days without an approved work log included), plus the totals row.
export function billDays(from: string, to: string, logs: any[]) {
  const byDay: Record<string, any[]> = {};
  for (const l of logs) (byDay[String(l.date).slice(0, 10)] ||= []).push(l);

  const rows: { key: string; date: string; log: any | null }[] = [];
  const end = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
  for (let t = Date.parse(`${from.slice(0, 10)}T00:00:00Z`); t <= end; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    const found = byDay[date];
    if (found) found.forEach((log) => rows.push({ key: String(log.id), date, log }));
    else rows.push({ key: date, date, log: null });
  }

  const ran = new Set(logs.filter((l) => l.runtimeHours > 0 || l.meterTo > l.meterFrom).map((l) => String(l.date).slice(0, 10)));
  const days = new Set(rows.map((r) => r.date)).size;
  return {
    rows,
    total: {
      days,
      ranDays: ran.size,
      idleDays: days - ran.size,
      hours: Math.round(logs.reduce((s, l) => s + Number(l.runtimeHours || 0), 0) * 100) / 100,
      meterFrom: logs.length ? logs[0].meterFrom : null,
      meterTo: logs.length ? logs[logs.length - 1].meterTo : null,
    },
  };
}
