import type { CsvRow } from "@/state/csv-data";
import { parseDateByFormat } from "@/utils/date-format";

export function ageInMonths(birth: Date, now: Date) {
  let months =
    (now.getFullYear() - birth.getFullYear()) * 12 +
    (now.getMonth() - birth.getMonth());
  if (now.getDate() < birth.getDate()) months -= 1;
  return months;
}

export function ageInYears(birth: Date, now: Date) {
  let years = now.getFullYear() - birth.getFullYear();
  const mDiff = now.getMonth() - birth.getMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < birth.getDate())) years -= 1;
  return years;
}

function norm(v: unknown) {
  return String(v ?? "")
    .trim()
    .toLowerCase();
}

export type GenderFilter = {
  genderColumnSource: string;
  womanValues: string[];
  manValues: string[];
  include: "woman" | "man";
};

export type AgeRange =
  | { unit: "months"; min: number; max: number }
  | { unit: "years"; min: number; max?: number };

export type AgeGenderReportParams = {
  rawRows: CsvRow[];
  /** Column key in `rawRows` (use ColumnDef.source) */
  birthDateColumnSource: string;
  /** Date format for parsing the raw value (use ColumnDef.dateFormat) */
  birthDateFormat: string;
  sortOrder?: "asc" | "desc";
  now?: Date;
  genderFilter?: GenderFilter;
};

export function reportByAgeAndGender(params: {
  rawRows: CsvRow[];
  /** Column key in `rawRows` (use ColumnDef.source) */
  birthDateColumnSource: string;
  /** Date format for parsing the raw value (use ColumnDef.dateFormat) */
  birthDateFormat: string;
  ageRange: AgeRange;
  genderFilter?: GenderFilter;
  sortOrder?: "asc" | "desc";
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const birthKey = params.birthDateColumnSource;
  const fmt = params.birthDateFormat;
  const sortOrder = params.sortOrder ?? "asc";
  const range = params.ageRange;

  const gender = params.genderFilter;
  const womanSet = gender
    ? new Set(
        gender.womanValues
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => s.toLowerCase())
      )
    : null;
  const manSet = gender
    ? new Set(
        gender.manValues
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => s.toLowerCase())
      )
    : null;

  const out = params.rawRows
    .map((r, idx) => {
      const raw = r[birthKey];
      if (raw === null || raw === undefined || raw === "") return null;
      const birth = parseDateByFormat(raw, fmt);
      if (!birth) return null;

      const months = ageInMonths(birth, now);
      const years = ageInYears(birth, now);
      if (months < 0 || years < 0) return null;

      if (range.unit === "months") {
        if (months < range.min || months > range.max) return null;
      } else {
        if (years < range.min) return null;
        if (typeof range.max === "number" && years > range.max) return null;
      }

      if (gender) {
        const g = norm(r[gender.genderColumnSource]);
        if (!g) return null;
        if (gender.include === "woman") {
          if (!womanSet || womanSet.size === 0) return null;
          if (!womanSet.has(g)) return null;
        } else {
          if (!manSet || manSet.size === 0) return null;
          if (!manSet.has(g)) return null;
        }
      }

      // IMPORTANT: keep original column names + original values.
      return { r: r as Record<string, unknown>, t: birth.getTime(), idx };
    })
    .filter(
      (x): x is { r: Record<string, unknown>; t: number; idx: number } =>
        x !== null
    );

  // Sort by parsed date (day/month/year exact), stable by original row order.
  out.sort((a, b) => {
    const diff = a.t - b.t;
    if (diff !== 0) return sortOrder === "asc" ? diff : -diff;
    return a.idx - b.idx;
  });

  return { rows: out.map((x) => x.r) };
}

/**
 * Convenience wrappers for common reports used by the Dashboard.
 * NOTE: We intentionally avoid overlapping buckets:
 * - "0–12 months" means 0..11 months (< 1 year)
 * - "50–65" means 50..64 years (65+ is separate bucket)
 */
export function reportPeople0to12Months(params: AgeGenderReportParams) {
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "months", min: 0, max: 11 },
  });
}

export function reportChildren1to5Years(params: AgeGenderReportParams) {
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "years", min: 1, max: 5 },
  });
}

export function reportChildren6to14Years(params: AgeGenderReportParams) {
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "years", min: 6, max: 14 },
  });
}

export function reportWomen15to39Years(params: AgeGenderReportParams) {
  if (!params.genderFilter) return { rows: [] as Record<string, unknown>[] };
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "years", min: 15, max: 39 },
    genderFilter: { ...params.genderFilter, include: "woman" },
  });
}

export function reportWomen40to49Years(params: AgeGenderReportParams) {
  if (!params.genderFilter) return { rows: [] as Record<string, unknown>[] };
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "years", min: 40, max: 49 },
    genderFilter: { ...params.genderFilter, include: "woman" },
  });
}

export function reportMen15to39Years(params: AgeGenderReportParams) {
  if (!params.genderFilter) return { rows: [] as Record<string, unknown>[] };
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "years", min: 15, max: 39 },
    genderFilter: { ...params.genderFilter, include: "man" },
  });
}

export function reportMen40to49Years(params: AgeGenderReportParams) {
  if (!params.genderFilter) return { rows: [] as Record<string, unknown>[] };
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "years", min: 40, max: 49 },
    genderFilter: { ...params.genderFilter, include: "man" },
  });
}

export function reportAdults50to65Years(params: AgeGenderReportParams) {
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "years", min: 50, max: 64 },
  });
}

export function reportAdults65PlusYears(params: AgeGenderReportParams) {
  return reportByAgeAndGender({
    ...params,
    ageRange: { unit: "years", min: 65 },
  });
}
