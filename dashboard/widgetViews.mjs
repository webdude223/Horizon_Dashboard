export function freshSinceFive(at, now = new Date()) {
  const start = new Date(now);
  start.setHours(5, 0, 0, 0);
  if (now < start) start.setDate(start.getDate() - 1);
  return at != null && at >= start.getTime() && at <= now.getTime();
}

export function weatherScene(
  { conditions, daytime },
  hour = new Date().getHours(),
) {
  const day = daytime ?? (hour >= 6 && hour < 18);
  if (/thunder|lightning|storm/i.test(conditions)) return 4;
  if (/snow|sleet|blizzard/i.test(conditions)) return 5;
  if (/rain|drizzle|shower/i.test(conditions)) return 3;
  if (/fog|haze|mist/i.test(conditions)) return 6;
  if (/cloud|overcast/i.test(conditions))
    return day ? (/part|scattered|mostly sunny/i.test(conditions) ? 1 : 2) : 8;
  return day ? 0 : 7;
}

export function taskGroups(tasks, today, time, daysAhead) {
  const end = new Date(today + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + daysAhead);
  const last = end.toISOString().slice(0, 10);
  const ordered = [...tasks].sort((a, b) =>
    (a.date + (a.due ?? "24:00")).localeCompare(b.date + (b.due ?? "24:00")),
  );
  return [
    ordered.filter((t) => t.date === today),
    ordered.filter(
      (t) => !t.done && (t.date < today || (t.date === today && t.due < time)),
    ),
    ordered.filter((t) => t.date > today && t.date <= last),
  ];
}

// Older batches encoded dates as "Mon Dec 28: ..." without a year.
// Match a nearby date including the weekday, even across New Year.
export function taskDate(task, batchDate) {
  if (task.dueDate) return task.dueDate;
  const prefix = task.title.match(
    /^(?:DEMO · )?([A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}): /,
  );
  if (prefix) {
    const base = Date.parse(batchDate + "T12:00:00Z");
    for (let offset = -7; offset <= 7; offset++) {
      const date = new Date(base + offset * 86400000);
      if (
        date
          .toUTCString()
          .slice(0, 11)
          .replace(/(\w+), 0?(\d+) (\w+)/, "$1 $3 $2") === prefix[1]
      )
        return date.toISOString().slice(0, 10);
    }
  }
  return batchDate;
}
