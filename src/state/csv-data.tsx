import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import Papa, { type ParseError, type ParseMeta } from "papaparse";
import { parseDateByFormat } from "@/utils/date-format";

export type CsvRow = Record<string, unknown>;

export type ColumnType = "string" | "number" | "boolean" | "date" | "enum";

export type ColumnDef = {
  id: string;
  /** Key used in raw rows */
  source: string;
  /** Display/name used in output rows */
  name: string;
  type: ColumnType;
  /** Allowed values when type === "enum" */
  enumValues?: string[];
  /** Expected date format when type === "date" (e.g. YYYY-MM-DD, DD.MM.YYYY, YYYY-MM-DD HH:mm:ss) */
  dateFormat?: string;
  /** Whether values in this column must be unique (null/blank values are ignored) */
  isUnique?: boolean;
};

export type CsvParseError = {
  code: string;
  message: string;
  row?: number;
};

export type CsvVerificationError = {
  code:
    | "InvalidValue"
    | "MissingColumnName"
    | "DuplicateColumnName"
    | "DuplicateValue"
    | "MissingEnumValues"
    | "MissingDateFormat";
  message: string;
  /** 0-based row index in parsed data */
  rowIndex?: number;
  rowData?: CsvRow;
  columnId?: string;
  columnSource?: string;
  columnName?: string;
  value?: unknown;
};

export type CsvDataState = {
  fileName: string | null;
  hasHeaderRow: boolean;
  isParsing: boolean;
  /** Raw parsed rows keyed by `ColumnDef.source` */
  rawRows: CsvRow[];
  /** Output rows keyed by `ColumnDef.name` and coerced by type */
  rows: CsvRow[];
  errors: CsvParseError[];
  meta: ParseMeta | null;
  columns: ColumnDef[];
  isVerified: boolean;
  verificationErrors: CsvVerificationError[];
  isSaved: boolean;
};

export type CsvDataApi = CsvDataState & {
  previewRows: CsvRow[];
  clear: () => void;
  clearSaved: () => void;
  loadSaved: () => void;
  setHasHeaderRow: (v: boolean) => void;
  parseFile: (file: File) => void;
  setColumnName: (id: string, name: string) => void;
  setColumnType: (id: string, type: ColumnType) => void;
  setColumnEnumValues: (id: string, values: string[]) => void;
  setColumnDateFormat: (id: string, format: string) => void;
  setColumnUnique: (id: string, isUnique: boolean) => void;
  verifyData: () => void;
  saveToLocalStorage: () => void;
  saveToLocalStorageWithoutErroredRows: () => void;
}

const CsvDataContext = createContext<CsvDataApi | null>(null);

const LOCAL_STORAGE_KEY = "hisobot:csv:v1";

function normalizeHeaderName(name: unknown, idx: number) {
  const n = String(name ?? "").trim();
  return n.length > 0 ? n : `Column ${idx + 1}`;
}

function isBlank(v: unknown) {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  return v === "";
}

function pruneSparseRows(rows: CsvRow[], keys: string[]) {
  if (rows.length === 0 || keys.length === 0) return rows;
  const minRequired = Math.min(3, keys.length);
  return rows.filter((r) => {
    let nonBlank = 0;
    for (const k of keys) {
      if (!isBlank(r?.[k])) nonBlank++;
      if (nonBlank >= minRequired) return true;
    }
    // Drop rows with fewer than minRequired filled cells across all columns.
    return false;
  });
}

function inferEnumValues(rows: CsvRow[], key: string, maxScan = 500, maxUnique = 50) {
  const set = new Set<string>();
  let scanned = 0;

  for (let i = 0; i < rows.length && scanned < maxScan; i++) {
    const v = rows[i]?.[key];
    if (isBlank(v)) continue;
    scanned++;
    const s = String(v).trim();
    if (s === "") continue;
    set.add(s);
    if (set.size > maxUnique) break;
  }

  return {
    scanned,
    values: Array.from(set),
    tooMany: set.size > maxUnique
  };
}

function inferType(rows: CsvRow[], key: string): { type: Exclude<ColumnType, "enum"> } {
  let seen = 0;
  let num = 0;
  let bool = 0;
  let date = 0;

  for (let i = 0; i < rows.length && seen < 30; i++) {
    const v = rows[i]?.[key];
    if (v === null || v === undefined || v === "") continue;
    seen++;

    if (typeof v === "number" && Number.isFinite(v)) {
      num++;
      continue;
    }
    if (typeof v === "boolean") {
      bool++;
      continue;
    }
    if (v instanceof Date && !Number.isNaN(v.valueOf())) {
      date++;
      continue;
    }
    if (typeof v === "string") {
      const s = v.trim();
      if (s === "") continue;
      const lower = s.toLowerCase();
      if (lower === "true" || lower === "false" || lower === "yes" || lower === "no") bool++;
      else if (!Number.isNaN(Number(s)) && s !== "") num++;
      else if (!Number.isNaN(Date.parse(s))) date++;
    }
  }

  let base: Exclude<ColumnType, "enum"> = "string";
  if (seen === 0) base = "string";
  else if (bool >= Math.max(num, date) && bool >= Math.ceil(seen * 0.6)) base = "boolean";
  else if (num >= Math.max(bool, date) && num >= Math.ceil(seen * 0.6)) base = "number";
  else if (date >= Math.max(bool, num) && date >= Math.ceil(seen * 0.6)) base = "date";
  else base = "string";

  return { type: base };
}

function coerceValue(
  v: unknown,
  type: ColumnType,
  enumValues?: string[],
  dateFormat?: string
) {
  if (v === null || v === undefined || v === "") return null;

  switch (type) {
    case "string":
      return String(v);
    case "number": {
      if (typeof v === "number") return Number.isFinite(v) ? v : null;
      const n = Number(String(v).trim());
      return Number.isFinite(n) ? n : null;
    }
    case "boolean": {
      if (typeof v === "boolean") return v;
      const s = String(v).trim().toLowerCase();
      if (s === "true" || s === "yes" || s === "1") return true;
      if (s === "false" || s === "no" || s === "0") return false;
      return null;
    }
    case "date": {
      if (v instanceof Date) return Number.isNaN(v.valueOf()) ? null : v.toISOString();
      if (dateFormat && dateFormat.trim().length > 0) {
        const parsed = parseDateByFormat(v, dateFormat);
        return parsed ? parsed.toISOString() : null;
      }
      const d = new Date(String(v));
      return Number.isNaN(d.valueOf()) ? null : d.toISOString();
    }
    case "enum": {
      const s = String(v).trim();
      if (!enumValues || enumValues.length === 0) return null;
      return enumValues.includes(s) ? s : null;
    }
  }
}

function buildOutputRows(rawRows: CsvRow[], columns: ColumnDef[]): CsvRow[] {
  if (rawRows.length === 0 || columns.length === 0) return [];
  return rawRows.map((r) => {
    const out: CsvRow = {};
    for (const c of columns) {
      out[c.name] = coerceValue(r[c.source], c.type, c.enumValues, c.dateFormat);
    }
    return out;
  });
}

function stableValueKey(v: unknown) {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return `s:${v}`;
  if (typeof v === "number") return `n:${Number.isFinite(v) ? v : "NaN"}`;
  if (typeof v === "boolean") return `b:${v ? 1 : 0}`;
  return `o:${String(v)}`;
}

export function CsvDataProvider({ children }: { children: React.ReactNode }) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [hasHeaderRow, setHasHeaderRow] = useState(true);
  const [isParsing, setIsParsing] = useState(false);
  const [rawRows, setRawRows] = useState<CsvRow[]>([]);
  const [columns, setColumns] = useState<ColumnDef[]>([]);
  const [rows, setRows] = useState<CsvRow[]>([]);
  const [errors, setErrors] = useState<CsvParseError[]>([]);
  const [meta, setMeta] = useState<ParseMeta | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [verificationErrors, setVerificationErrors] = useState<CsvVerificationError[]>([]);
  const [isSaved, setIsSaved] = useState(false);

  const previewRows = useMemo(() => rows.slice(0, 25), [rows]);

  function clear() {
    setFileName(null);
    setRawRows([]);
    setColumns([]);
    setRows([]);
    setErrors([]);
    setMeta(null);
    setIsParsing(false);
    setIsVerified(false);
    setVerificationErrors([]);
    setIsSaved(false);
  }

  function clearSaved() {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    setIsSaved(false);
  }

  function loadSaved() {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as {
        fileName: string | null;
        hasHeaderRow: boolean;
        rawRows: CsvRow[];
        columns: ColumnDef[];
      };

      const savedRawRows = Array.isArray(parsed.rawRows) ? parsed.rawRows : [];
      const savedColumns = Array.isArray(parsed.columns) ? parsed.columns : [];
      const keys =
        savedColumns.length > 0
          ? savedColumns.map((c) => c.source)
          : Object.keys(savedRawRows[0] ?? {});
      const cleanedRows = pruneSparseRows(savedRawRows, keys);

      setFileName(parsed.fileName ?? "Saved CSV");
      setHasHeaderRow(Boolean(parsed.hasHeaderRow));
      setRawRows(cleanedRows);
      setColumns(savedColumns);
      setRows(buildOutputRows(cleanedRows, savedColumns));
      setErrors([]);
      setMeta(null);
      setIsParsing(false);
      setIsVerified(false);
      setVerificationErrors([]);
      setIsSaved(true);
    } catch {
      // ignore corrupted saves
    }
  }

  useEffect(() => {
    // Auto-load if present and user hasn't uploaded anything yet.
    const hasSave = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (hasSave && rawRows.length === 0 && columns.length === 0) {
      loadSaved();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function parseFile(file: File) {
    clear();
    setFileName(file.name);
    setIsParsing(true);

    Papa.parse<CsvRow>(file, {
      header: hasHeaderRow,
      skipEmptyLines: true,
      dynamicTyping: true,
      complete: (result) => {
        const nextMeta = result.meta ?? null;
        const parseErrors: CsvParseError[] = (result.errors ?? []).map((e: ParseError) => ({
          code: e.code,
          message: e.message,
          row: typeof e.row === "number" ? e.row : undefined
        }));

        // Normalize to object rows always.
        let objectRows: CsvRow[] = [];
        let sourceKeys: string[] = [];

        if (hasHeaderRow) {
          objectRows = (result.data ?? []) as unknown as CsvRow[];
          const fromMeta = nextMeta?.fields?.filter(Boolean) ?? [];
          sourceKeys = fromMeta.length > 0 ? fromMeta.map((f, idx) => normalizeHeaderName(f, idx)) : Object.keys(objectRows[0] ?? {});
        } else {
          const data = (result.data ?? []) as unknown as unknown[];
          const arrRows = data.filter(Boolean) as unknown[];
          const maxLen = arrRows.reduce<number>(
            (m, r) => (Array.isArray(r) ? Math.max(m, r.length) : m),
            0
          );
          sourceKeys = Array.from({ length: maxLen }, (_, i) => `col_${i + 1}`);
          objectRows = arrRows.map((r) => {
            if (!Array.isArray(r)) return {};
            const obj: CsvRow = {};
            for (let i = 0; i < sourceKeys.length; i++) obj[sourceKeys[i]] = r[i];
            return obj;
          });
        }

        // Remove rows that only have 0-1 filled cells across all columns.
        const cleanedRows = pruneSparseRows(objectRows, sourceKeys);

        // Build default columns (name starts equal to source)
        const nextColumns: ColumnDef[] = sourceKeys.map((source, idx) => {
          const inferred = inferType(cleanedRows, source);
          return {
            id: `${idx}:${source}`,
            source,
            name: hasHeaderRow ? normalizeHeaderName(source, idx) : `Column ${idx + 1}`,
            type: inferred.type,
            enumValues: undefined,
            dateFormat: inferred.type === "date" ? "DD.MM.YYYY" : undefined,
            isUnique: false
          };
        });

        setMeta(nextMeta);
        setErrors(parseErrors);
        setRawRows(cleanedRows);
        setColumns(nextColumns);
        setRows(buildOutputRows(cleanedRows, nextColumns));
        setIsParsing(false);
        setIsVerified(false);
        setVerificationErrors([]);
        setIsSaved(false);
      },
      error: (err) => {
        setErrors([{ code: "FileError", message: err.message }]);
        setIsParsing(false);
      }
    });
  }

  function setColumnName(id: string, name: string) {
    setColumns((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, name } : c));
      setRows(buildOutputRows(rawRows, next));
      return next;
    });
    setIsVerified(false);
    setVerificationErrors([]);
    setIsSaved(false);
  }

  function setColumnType(id: string, type: ColumnType) {
    setColumns((prev) => {
      const next = prev.map((c) => {
        if (c.id !== id) return c;
        if (type === "enum") {
          const existing = c.enumValues?.length ? c.enumValues : inferEnumValues(rawRows, c.source).values;
          return { ...c, type, enumValues: existing, dateFormat: undefined };
        }
        if (type === "date") {
          const nextFormat = (c.dateFormat ?? "").trim() ? (c.dateFormat ?? "") : "DD.MM.YYYY";
          return { ...c, type, enumValues: undefined, dateFormat: nextFormat };
        }
        return { ...c, type, enumValues: undefined, dateFormat: undefined };
      });
      setRows(buildOutputRows(rawRows, next));
      return next;
    });
    setIsVerified(false);
    setVerificationErrors([]);
    setIsSaved(false);
  }

  function setColumnEnumValues(id: string, values: string[]) {
    setColumns((prev) => {
      const cleaned = values.map((v) => v.trim()).filter((v) => v.length > 0);
      const uniq = Array.from(new Set(cleaned));
      const next = prev.map((c) => (c.id === id ? { ...c, enumValues: uniq } : c));
      setRows(buildOutputRows(rawRows, next));
      return next;
    });
    setIsVerified(false);
    setVerificationErrors([]);
    setIsSaved(false);
  }

  function setColumnDateFormat(id: string, format: string) {
    setColumns((prev) => {
      const next = prev.map((c) =>
        c.id === id ? { ...c, dateFormat: format } : c
      );
      setRows(buildOutputRows(rawRows, next));
      return next;
    });
    setIsVerified(false);
    setVerificationErrors([]);
    setIsSaved(false);
  }

  function setColumnUnique(id: string, isUnique: boolean) {
    setColumns((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, isUnique } : c));
      return next;
    });
    setIsVerified(false);
    setVerificationErrors([]);
    setIsSaved(false);
  }

  function verifyData() {
    const vErrors: CsvVerificationError[] = [];
    const push = (e: CsvVerificationError) => {
      if (vErrors.length < 200) vErrors.push(e);
    };

    // Column name checks
    const nameCounts = new Map<string, number>();
    for (const c of columns) {
      const trimmed = (c.name ?? "").trim();
      if (!trimmed) {
        push({
          code: "MissingColumnName",
          message: `Column name cannot be empty (source: "${c.source}")`,
          columnId: c.id,
          columnSource: c.source
        });
        continue;
      }
      nameCounts.set(trimmed, (nameCounts.get(trimmed) ?? 0) + 1);
    }
    for (const [name, count] of nameCounts.entries()) {
      if (count > 1) {
        push({
          code: "DuplicateColumnName",
          message: `Duplicate column name "${name}". Column names must be unique.`,
          columnName: name
        });
      }
    }

    // Enum config checks
    for (const c of columns) {
      if (c.type === "enum" && (!c.enumValues || c.enumValues.length === 0)) {
        push({
          code: "MissingEnumValues",
          message: `Enum column "${c.name}" must have at least 1 allowed value.`,
          columnId: c.id,
          columnSource: c.source,
          columnName: c.name
        });
      }
    }

    // Date format checks
    for (const c of columns) {
      if (c.type === "date") {
        const f = (c.dateFormat ?? "").trim();
        if (!f) {
          push({
            code: "MissingDateFormat",
            message: `Date column "${c.name}" must have a date format (e.g. YYYY-MM-DD).`,
            columnId: c.id,
            columnSource: c.source,
            columnName: c.name
          });
        }
      }
    }

    // Row-level validation
    for (let i = 0; i < rawRows.length && vErrors.length < 200; i++) {
      const r = rawRows[i];
      for (const c of columns) {
        const raw = r?.[c.source];
        if (isBlank(raw)) continue;

        if (c.type === "string") continue;

        if (c.type === "enum") {
          const s = String(raw).trim();
          const ok = (c.enumValues ?? []).includes(s);
          if (!ok) {
            push({
              code: "InvalidValue",
              message: `Value "${s}" is not in enum for "${c.name}"`,
              rowIndex: i,
              rowData: r,
              columnId: c.id,
              columnSource: c.source,
              columnName: c.name,
              value: raw
            });
          }
          continue;
        }

        if (c.type === "date" && !(c.dateFormat ?? "").trim()) continue;

        const coerced = coerceValue(raw, c.type, c.enumValues, c.dateFormat);
        if (coerced === null) {
          push({
            code: "InvalidValue",
            message: `Invalid ${c.type} value for "${c.name}"`,
            rowIndex: i,
            rowData: r,
            columnId: c.id,
            columnSource: c.source,
            columnName: c.name,
            value: raw
          });
        }
      }
    }

    // Unique constraints (ignore blank/null and only validate if we didn't already exceed error cap)
    for (const c of columns) {
      if (!c.isUnique) continue;
      const seen = new Map<string, number>();
      for (let i = 0; i < rawRows.length && vErrors.length < 200; i++) {
        const r = rawRows[i];
        const raw = r?.[c.source];
        if (isBlank(raw)) continue;
        if (c.type === "date" && !(c.dateFormat ?? "").trim()) continue;

        const coerced = coerceValue(raw, c.type, c.enumValues, c.dateFormat);
        if (coerced === null) continue; // invalid values are handled above

        const key = stableValueKey(coerced);
        const firstIdx = seen.get(key);
        if (typeof firstIdx === "number") {
          push({
            code: "DuplicateValue",
            message: `Duplicate value for "${c.name}" (also seen on row ${firstIdx + 1})`,
            rowIndex: i,
            rowData: r,
            columnId: c.id,
            columnSource: c.source,
            columnName: c.name,
            value: coerced
          });
        } else {
          seen.set(key, i);
        }
      }
    }

    setVerificationErrors(vErrors);
    setIsVerified(vErrors.length === 0);
  }

  function saveToLocalStorage() {
    // Save both schema + raw rows so user can reconfigure types after reload.
    const payload = {
      version: 1,
      savedAt: new Date().toISOString(),
      fileName,
      hasHeaderRow,
      rawRows,
      columns
    };
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    setIsSaved(true);
  }

  function saveToLocalStorageWithoutErroredRows() {
    const errored = new Set<number>();
    for (const e of verificationErrors) {
      if (typeof e.rowIndex === "number") errored.add(e.rowIndex);
    }
    const filteredRows =
      errored.size === 0 ? rawRows : rawRows.filter((_, idx) => !errored.has(idx));

    const payload = {
      version: 1,
      savedAt: new Date().toISOString(),
      fileName,
      hasHeaderRow,
      rawRows: filteredRows,
      columns
    };
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
    setIsSaved(true);
  }

  const value: CsvDataApi = {
    fileName,
    hasHeaderRow,
    isParsing,
    rawRows,
    rows,
    errors,
    meta,
    columns,
    isVerified,
    verificationErrors,
    isSaved,
    previewRows,
    clear,
    clearSaved,
    loadSaved,
    setHasHeaderRow,
    parseFile,
    setColumnName,
    setColumnType,
    setColumnEnumValues,
    setColumnDateFormat,
    setColumnUnique,
    verifyData,
    saveToLocalStorage,
    saveToLocalStorageWithoutErroredRows
  };

  return <CsvDataContext.Provider value={value}>{children}</CsvDataContext.Provider>;
}

export function useCsvData() {
  const ctx = useContext(CsvDataContext);
  if (!ctx) throw new Error("useCsvData must be used within CsvDataProvider");
  return ctx;
}

