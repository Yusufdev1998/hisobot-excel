function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Strict date parsing by a provided format.
 * Supported tokens: YYYY, YY, MM, DD, HH, mm, ss
 *
 * Returns a Date in UTC if the string matches exactly, otherwise null.
 */
export function parseDateByFormat(input: unknown, format: string): Date | null {
  const s = String(input ?? "").trim();
  const f = String(format ?? "").trim();
  if (!s || !f) return null;

  let regex = "^";
  let i = 0;
  const parts: Partial<Record<"Y" | "M" | "D" | "H" | "m" | "S", number>> = {};

  const add = (key: keyof typeof parts, width: number) => {
    regex += `(?<${key}>\\d{${width}})`;
  };

  while (i < f.length) {
    if (f.startsWith("YYYY", i)) {
      add("Y", 4);
      i += 4;
      continue;
    }
    if (f.startsWith("YY", i)) {
      add("Y", 2);
      i += 2;
      continue;
    }
    if (f.startsWith("MM", i)) {
      add("M", 2);
      i += 2;
      continue;
    }
    if (f.startsWith("DD", i)) {
      add("D", 2);
      i += 2;
      continue;
    }
    if (f.startsWith("HH", i)) {
      add("H", 2);
      i += 2;
      continue;
    }
    if (f.startsWith("mm", i)) {
      add("m", 2);
      i += 2;
      continue;
    }
    if (f.startsWith("ss", i)) {
      add("S", 2);
      i += 2;
      continue;
    }

    regex += escapeRegex(f[i]);
    i += 1;
  }
  regex += "$";

  const re = new RegExp(regex);
  const match = re.exec(s);
  if (!match) return null;

  const groups = (match.groups ?? {}) as Partial<Record<string, string>>;
  const yearRaw = groups.Y;
  const monthRaw = groups.M;
  const dayRaw = groups.D;
  const hourRaw = groups.H;
  const minuteRaw = groups.m;
  const secondRaw = groups.S;

  if (!yearRaw || !monthRaw || !dayRaw) return null;

  let year = Number(yearRaw);
  if (!Number.isFinite(year)) return null;
  if (yearRaw.length === 2) {
    // Interpret YY as 2000-2099
    year = 2000 + year;
  }

  const month = Number(monthRaw);
  const day = Number(dayRaw);
  const hour = hourRaw ? Number(hourRaw) : 0;
  const minute = minuteRaw ? Number(minuteRaw) : 0;
  const second = secondRaw ? Number(secondRaw) : 0;

  if (![month, day, hour, minute, second].every(Number.isFinite)) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  if (hour < 0 || hour > 23) return null;
  if (minute < 0 || minute > 59) return null;
  if (second < 0 || second > 59) return null;

  const ms = Date.UTC(year, month - 1, day, hour, minute, second);
  const d = new Date(ms);
  // Validate that JS didn't overflow into the next month, etc.
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day ||
    d.getUTCHours() !== hour ||
    d.getUTCMinutes() !== minute ||
    d.getUTCSeconds() !== second
  ) {
    return null;
  }
  return d;
}

