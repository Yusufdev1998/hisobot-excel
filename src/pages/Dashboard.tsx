import { type ChangeEvent, useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { type ColumnType, useCsvData } from "../state/csv-data";
import { copyTextToClipboard, downloadTextFile, toCsv } from "@/lib/csv-export";
import type { GenderFilter } from "@/utils/report-generators";
import {
  reportAdults50to65Years,
  reportAdults65PlusYears,
  reportChildren1to5Years,
  reportChildren6to14Years,
  reportMen15to39Years,
  reportMen40to49Years,
  reportPeople0to12Months,
  reportWomen15to39Years,
  reportWomen40to49Years,
} from "@/utils/report-generators";

const DATE_FORMAT_OPTIONS = ["DD.MM.YYYY"] as const;

type ReportId =
  | "children_0_12_months"
  | "children_1_5_years"
  | "children_6_14_years"
  | "women_15_39_years"
  | "women_40_49_years"
  | "men_15_39_years"
  | "men_40_49_years"
  | "adults_50_65_years"
  | "adults_65_plus_years";

function parseCsvList(s: string) {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function guessGenderBuckets(values: string[]) {
  const womenHints = new Set([
    "ayol",
    "ayollar",
    "aёл",
    "женщина",
    "female",
    "f",
    "woman",
  ]);
  const menHints = new Set([
    "erkak",
    "erkaklar",
    "мужчина",
    "male",
    "m",
    "man",
  ]);
  const women: string[] = [];
  const men: string[] = [];
  for (const v of values) {
    const n = v.trim();
    const lower = n.toLowerCase();
    if (womenHints.has(lower)) women.push(n);
    else if (menHints.has(lower)) men.push(n);
  }
  return { women, men };
}

function formatRowForDisplay(row: unknown) {
  try {
    const s = JSON.stringify(row, null, 0);
    if (!s) return "—";
    return s.length > 600 ? `${s.slice(0, 600)}…` : s;
  } catch {
    return String(row);
  }
}

export default function DashboardPage() {
  const {
    fileName,
    hasHeaderRow,
    setHasHeaderRow,
    isParsing,
    rows,
    rawRows,
    columns,
    errors,
    isVerified,
    verificationErrors,
    isSaved,
    previewRows,
    clear,
    clearSaved,
    loadSaved,
    parseFile,
    setColumnName,
    setColumnType,
    setColumnEnumValues,
    setColumnDateFormat,
    setColumnUnique,
    verifyData,
    saveToLocalStorage,
    saveToLocalStorageWithoutErroredRows,
  } = useCsvData();

  const erroredRowCount = new Set(
    verificationErrors
      .map((e) => e.rowIndex)
      .filter((v): v is number => typeof v === "number")
  ).size;

  const dateColumns = useMemo(
    () => columns.filter((c) => c.type === "date"),
    [columns]
  );
  const [birthDateColumnId, setBirthDateColumnId] = useState<string>("");
  const [reportSortOrder, setReportSortOrder] = useState<"asc" | "desc">("asc");
  const [reportId, setReportId] = useState<ReportId>("children_0_12_months");
  const [genderColumnId, setGenderColumnId] = useState<string>("");
  const [womanValuesText, setWomanValuesText] = useState<string>("");
  const [manValuesText, setManValuesText] = useState<string>("");

  const selectedBirthCol = useMemo(
    () => dateColumns.find((c) => c.id === birthDateColumnId) ?? null,
    [dateColumns, birthDateColumnId]
  );

  const selectedGenderCol = useMemo(
    () => columns.find((c) => c.id === genderColumnId) ?? null,
    [columns, genderColumnId]
  );

  const reportDefs = useMemo(
    () =>
      [
        {
          id: "children_0_12_months" as const,
          label: "0–12 oylik bolalar",
          fileStem: "report-0-12-months-children",
          needsGender: false,
          run: reportPeople0to12Months,
        },
        {
          id: "children_1_5_years" as const,
          label: "1–5 yosh bolalar",
          fileStem: "report-1-5-years-children",
          needsGender: false,
          run: reportChildren1to5Years,
        },
        {
          id: "children_6_14_years" as const,
          label: "6–14 yosh bolalar",
          fileStem: "report-6-14-years-children",
          needsGender: false,
          run: reportChildren6to14Years,
        },
        {
          id: "women_15_39_years" as const,
          label: "15–39 yosh kattalar ayollar",
          fileStem: "report-15-39-years-women",
          needsGender: true,
          run: reportWomen15to39Years,
        },
        {
          id: "women_40_49_years" as const,
          label: "40–49 yosh kattalar ayollar",
          fileStem: "report-40-49-years-women",
          needsGender: true,
          run: reportWomen40to49Years,
        },
        {
          id: "men_15_39_years" as const,
          label: "15–39 yosh kattalar erkaklar",
          fileStem: "report-15-39-years-men",
          needsGender: true,
          run: reportMen15to39Years,
        },
        {
          id: "men_40_49_years" as const,
          label: "40–49 yosh kattalar erkaklar",
          fileStem: "report-40-49-years-men",
          needsGender: true,
          run: reportMen40to49Years,
        },
        {
          id: "adults_50_65_years" as const,
          label: "50–65 yosh kattalar",
          fileStem: "report-50-65-years-adults",
          needsGender: false,
          run: reportAdults50to65Years,
        },
        {
          id: "adults_65_plus_years" as const,
          label: "65dan va yuqori kattalar",
          fileStem: "report-65-plus-years-adults",
          needsGender: false,
          run: reportAdults65PlusYears,
        },
      ] as const,
    []
  );

  const selectedReportDef = useMemo(
    () => reportDefs.find((d) => d.id === reportId) ?? reportDefs[0],
    [reportDefs, reportId]
  );

  useEffect(() => {
    // Try to pre-fill woman/man lists when an enum gender column is selected.
    if (!selectedGenderCol?.enumValues?.length) return;
    if (womanValuesText.trim() !== "" || manValuesText.trim() !== "") return;
    const guess = guessGenderBuckets(selectedGenderCol.enumValues);
    if (guess.women.length === 0 && guess.men.length === 0) return;
    setWomanValuesText(guess.women.join(", "));
    setManValuesText(guess.men.join(", "));
  }, [selectedGenderCol, womanValuesText, manValuesText]);

  const allSources = useMemo(() => columns.map((c) => c.source), [columns]);
  const [reportIncludedSources, setReportIncludedSources] = useState<string[]>(
    []
  );
  const [showReportColumnsPicker, setShowReportColumnsPicker] =
    useState<boolean>(false);
  const [reportColumnsQuery, setReportColumnsQuery] = useState<string>("");
  const [reportCopied, setReportCopied] = useState<null | "copied" | "failed">(
    null
  );

  useEffect(() => {
    // Default: include all columns. Keep existing selections if possible.
    setReportIncludedSources((prev) => {
      if (allSources.length === 0) return [];
      if (prev.length === 0) return allSources;
      const next = prev.filter((s) => allSources.includes(s));
      return next.length === 0 ? allSources : next;
    });
  }, [allSources]);

  const reportHeaders =
    reportIncludedSources.length > 0 ? reportIncludedSources : allSources;

  function buildGenderFilter(): GenderFilter | undefined {
    if (!selectedGenderCol) return undefined;
    const womanValues = parseCsvList(womanValuesText);
    const manValues = parseCsvList(manValuesText);
    if (womanValues.length === 0 && manValues.length === 0) return undefined;
    return {
      genderColumnSource: selectedGenderCol.source,
      womanValues,
      manValues,
      // Will be overridden by gender-specific report wrapper.
      include: "woman",
    };
  }

  function buildReportRows(now: Date, genderFilter: GenderFilter | undefined) {
    if (!selectedBirthCol) return null;
    if (!selectedBirthCol.dateFormat) return null;
    if (selectedReportDef.needsGender && !genderFilter) return null;
    return selectedReportDef.run({
      rawRows,
      birthDateColumnSource: selectedBirthCol.source,
      birthDateFormat: selectedBirthCol.dateFormat,
      sortOrder: reportSortOrder,
      now,
      genderFilter,
    }).rows;
  }

  function buildCsv(now: Date, genderFilter: GenderFilter | undefined) {
    const reportRows = buildReportRows(now, genderFilter);
    if (!reportRows) return null;

    // Keep original column names (source) and original values from rawRows,
    // but allow excluding columns from export.
    const headers = reportHeaders;
    const orderColumn = headers[0];
    const finalRows = orderColumn
      ? reportRows.map((r, i) => ({
          ...(r as Record<string, unknown>),
          [orderColumn]: i + 1,
        }))
      : reportRows;
    return toCsv(
      headers,
      finalRows as unknown as Record<
        string,
        string | number | boolean | null | undefined
      >[]
    );
  }

  function downloadSelectedReport() {
    const now = new Date();
    const genderFilter = buildGenderFilter();
    const csv = buildCsv(now, genderFilter);
    if (!csv) return;
    const dateStamp = now.toISOString().slice(0, 10);
    downloadTextFile(
      `${selectedReportDef.fileStem}-${dateStamp}.csv`,
      csv,
      "text/csv"
    );
  }

  async function copySelectedReport() {
    setReportCopied(null);
    const now = new Date();
    const genderFilter = buildGenderFilter();
    const csv = buildCsv(now, genderFilter);
    if (!csv) return;
    try {
      await copyTextToClipboard(csv);
      setReportCopied("copied");
      window.setTimeout(() => setReportCopied(null), 1200);
    } catch {
      setReportCopied("failed");
      window.setTimeout(() => setReportCopied(null), 2000);
    }
  }

  const reportGenderFilter = buildGenderFilter();
  const reportActionsDisabledReason =
    rows.length === 0
      ? "No data loaded"
      : !selectedBirthCol
      ? "Select birth date column"
      : selectedReportDef.needsGender && !selectedGenderCol
      ? "Select gender column"
      : selectedReportDef.needsGender && !reportGenderFilter
      ? "Enter woman/man values"
      : null;
  const reportActionsDisabled = reportActionsDisabledReason !== null;

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    parseFile(file);
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
          {isParsing ? <Badge variant="secondary">Parsing…</Badge> : null}
          {isSaved ? <Badge variant="secondary">Saved</Badge> : null}
          {rows.length > 0 && isVerified ? <Badge>Verified</Badge> : null}
        </div>
        <p className="text-sm text-muted-foreground">
          Upload a CSV file, configure columns, verify data types, then save to
          localStorage.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload</CardTitle>
          <CardDescription>
            We parse locally in your browser using PapaParse.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-[1fr_auto_auto] md:items-end">
            <div className="space-y-2">
              <Label htmlFor="csvFile">CSV file</Label>
              <Input
                id="csvFile"
                type="file"
                accept=".csv,text/csv"
                onChange={onFileChange}
              />
            </div>

            <div className="flex items-center gap-2 pt-2 md:pt-0">
              <Checkbox
                id="hasHeaderRow"
                checked={hasHeaderRow}
                onCheckedChange={(v) => setHasHeaderRow(v === true)}
              />
              <Label
                htmlFor="hasHeaderRow"
                className="cursor-pointer select-none"
              >
                First row is header
              </Label>
            </div>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                type="button"
                onClick={loadSaved}
                disabled={isParsing}
              >
                Load saved
              </Button>
              <Button
                variant="secondary"
                type="button"
                onClick={clear}
                disabled={isParsing && rows.length === 0 && errors.length === 0}
              >
                Clear
              </Button>
              <Button
                variant="secondary"
                type="button"
                onClick={clearSaved}
                disabled={isParsing}
              >
                Clear saved
              </Button>
            </div>
          </div>

          <Separator />

          <div className="grid gap-3 md:grid-cols-4">
            <Card className="py-0">
              <CardHeader className="pb-3">
                <CardDescription>File</CardDescription>
                <CardTitle className="text-base">{fileName ?? "—"}</CardTitle>
              </CardHeader>
            </Card>
            <Card className="py-0">
              <CardHeader className="pb-3">
                <CardDescription>Rows</CardDescription>
                <CardTitle className="text-base">
                  {rows.length.toLocaleString()}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card className="py-0">
              <CardHeader className="pb-3">
                <CardDescription>Errors</CardDescription>
                <CardTitle className="text-base">
                  {errors.length.toLocaleString()}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card className="py-0">
              <CardHeader className="pb-3">
                <CardDescription>Status</CardDescription>
                <CardTitle className="text-base">
                  {isParsing ? "Parsing" : isVerified ? "Verified" : "Ready"}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={verifyData}
              disabled={isParsing || rows.length === 0 || errors.length > 0}
            >
              Verify data
            </Button>

            <Button
              type="button"
              onClick={saveToLocalStorage}
              disabled={isParsing || rows.length === 0}
            >
              Save
            </Button>

            {verificationErrors.length > 0 ? (
              <Button
                type="button"
                variant="secondary"
                onClick={saveToLocalStorageWithoutErroredRows}
                disabled={
                  isParsing || rows.length === 0 || erroredRowCount === 0
                }
              >
                Save without errored rows
              </Button>
            ) : null}

            {!isVerified && verificationErrors.length > 0 ? (
              <Badge variant="destructive">
                {verificationErrors.length.toLocaleString()} verification errors
              </Badge>
            ) : null}
          </div>

          {errors.length > 0 ? (
            <Card className="border-destructive/30 bg-destructive/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Parse errors</CardTitle>
                <CardDescription>Showing up to 10 errors.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {errors.slice(0, 10).map((err, idx) => (
                    <li key={`${err.code}-${idx}`}>
                      <Badge variant="destructive" className="mr-2">
                        {err.code}
                      </Badge>
                      <span>{err.message}</span>
                      {typeof err.row === "number" ? (
                        <span className="text-muted-foreground">
                          {" "}
                          (row {err.row})
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {verificationErrors.length > 0 ? (
            <Card className="border-destructive/30 bg-destructive/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Verification errors</CardTitle>
                <CardDescription>Showing up to 10 errors.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {verificationErrors.slice(0, 10).map((err, idx) => (
                    <li key={`${err.code}-${idx}`}>
                      <Badge variant="destructive" className="mr-2">
                        {err.code}
                      </Badge>
                      <span>{err.message}</span>
                      {typeof err.rowIndex === "number" ? (
                        <span className="text-muted-foreground">
                          {" "}
                          (row {err.rowIndex + 1})
                        </span>
                      ) : null}
                      {err.rowData ? (
                        <div className="mt-1 max-w-full overflow-auto rounded-md border bg-muted/30 p-2 font-mono text-xs text-foreground">
                          {formatRowForDisplay(err.rowData)}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Columns</CardTitle>
            <CardDescription>
              Rename columns and set data types.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {columns.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                Upload a CSV to configure columns.
              </div>
            ) : (
              <div className="space-y-3">
                {columns.map((c) => (
                  <div
                    key={c.id}
                    className="grid gap-2 rounded-lg border p-3 md:grid-cols-[1fr_180px] md:items-center"
                  >
                    <div className="space-y-1">
                      <div className="text-xs text-muted-foreground">
                        Original: {c.source}
                      </div>
                      <Label htmlFor={`col-name-${c.id}`}>Column name</Label>
                      <Input
                        id={`col-name-${c.id}`}
                        value={c.name}
                        onChange={(e) => setColumnName(c.id, e.target.value)}
                        placeholder="Column name"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={`col-unique-${c.id}`}
                          checked={c.isUnique === true}
                          onCheckedChange={(v) =>
                            setColumnUnique(c.id, v === true)
                          }
                        />
                        <Label
                          htmlFor={`col-unique-${c.id}`}
                          className="cursor-pointer select-none"
                        >
                          Unique
                        </Label>
                      </div>

                      <Label>Type</Label>
                      <Select
                        value={c.type}
                        onValueChange={(v) =>
                          setColumnType(c.id, v as ColumnType)
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="string">String</SelectItem>
                          <SelectItem value="number">Number</SelectItem>
                          <SelectItem value="boolean">Boolean</SelectItem>
                          <SelectItem value="date">Date</SelectItem>
                          <SelectItem value="enum">Enum / tuple</SelectItem>
                        </SelectContent>
                      </Select>

                      {c.type === "enum" ? (
                        <div className="space-y-2">
                          <Label htmlFor={`col-enum-${c.id}`}>
                            Allowed values (comma-separated)
                          </Label>
                          <Input
                            id={`col-enum-${c.id}`}
                            value={(c.enumValues ?? []).join(", ")}
                            onChange={(e) =>
                              setColumnEnumValues(
                                c.id,
                                e.target.value.split(",").map((s) => s.trim())
                              )
                            }
                            placeholder="e.g. Pending, Paid, Cancelled"
                          />
                          <div className="text-xs text-muted-foreground">
                            Define the allowed values for this column.
                          </div>
                        </div>
                      ) : null}

                      {c.type === "date" ? (
                        <div className="space-y-2">
                          <Label>Date format</Label>
                          <Select
                            value={
                              DATE_FORMAT_OPTIONS.includes(
                                (c.dateFormat ??
                                  "") as (typeof DATE_FORMAT_OPTIONS)[number]
                              )
                                ? (c.dateFormat as string)
                                : "custom"
                            }
                            onValueChange={(v) => {
                              if (v === "custom") {
                                setColumnDateFormat(c.id, "");
                                return;
                              }
                              setColumnDateFormat(c.id, v);
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select date format" />
                            </SelectTrigger>
                            <SelectContent>
                              {DATE_FORMAT_OPTIONS.map((opt) => (
                                <SelectItem key={opt} value={opt}>
                                  {opt}
                                </SelectItem>
                              ))}
                              <SelectItem value="custom">Custom…</SelectItem>
                            </SelectContent>
                          </Select>

                          {!DATE_FORMAT_OPTIONS.includes(
                            (c.dateFormat ??
                              "") as (typeof DATE_FORMAT_OPTIONS)[number]
                          ) ? (
                            <div className="space-y-2">
                              <Label htmlFor={`col-datefmt-${c.id}`}>
                                Custom format
                              </Label>
                              <Input
                                id={`col-datefmt-${c.id}`}
                                value={(c.dateFormat ?? "") as string}
                                onChange={(e) =>
                                  setColumnDateFormat(c.id, e.target.value)
                                }
                                placeholder="e.g. YYYY-MM-DD or YYYY-MM-DD HH:mm:ss"
                              />
                              <div className="text-xs text-muted-foreground">
                                Supported tokens: YYYY, YY, MM, DD, HH, mm, ss.
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>JSON preview</CardTitle>
            <CardDescription>
              {rows.length === 0
                ? "Upload a CSV to see results."
                : `Showing first ${previewRows.length} rows.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="max-h-[520px] overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-xs leading-relaxed">
              {rows.length === 0 ? "—" : JSON.stringify(previewRows, null, 2)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Reports</CardTitle>
          <CardDescription>
            Download reports from your loaded/saved data.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Section 1: Report + Actions */}
          <div className="grid gap-4 lg:grid-cols-3 lg:items-end">
            <div className="space-y-2 lg:col-span-1">
              <div className="flex items-center justify-between gap-2">
                <Label>Report</Label>
                <Badge variant="secondary">{selectedReportDef.label}</Badge>
              </div>
              <Select
                value={reportId}
                onValueChange={(v) => setReportId(v as ReportId)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a report" />
                </SelectTrigger>
                <SelectContent>
                  {reportDefs.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 lg:col-span-1">
              <Label>Sort</Label>
              <Select
                value={reportSortOrder}
                onValueChange={(v) => setReportSortOrder(v as "asc" | "desc")}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select sort order" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asc">Birth date: ASC</SelectItem>
                  <SelectItem value="desc">Birth date: DESC</SelectItem>
                </SelectContent>
              </Select>
              <div className="text-xs text-muted-foreground">
                Sorting is by parsed birth date.
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-start gap-2 lg:justify-end">
              <Button
                type="button"
                onClick={downloadSelectedReport}
                disabled={reportActionsDisabled}
              >
                Download CSV
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={copySelectedReport}
                disabled={reportActionsDisabled}
              >
                Copy CSV
              </Button>
              {reportCopied === "copied" ? (
                <Badge variant="secondary">Copied</Badge>
              ) : null}
              {reportCopied === "failed" ? (
                <Badge variant="destructive">Copy failed</Badge>
              ) : null}
              {reportActionsDisabledReason ? (
                <div className="text-xs text-muted-foreground">
                  {reportActionsDisabledReason}
                </div>
              ) : null}
            </div>
          </div>

          <Separator />

          {/* Section 2: Filters */}
          <div className="space-y-2">
            <Label className="text-sm">Filters</Label>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="space-y-2 rounded-lg border p-3">
                <Label>Birth date column</Label>
                <Select
                  value={birthDateColumnId}
                  onValueChange={(v) => setBirthDateColumnId(v)}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        dateColumns.length
                          ? "Select a date column"
                          : "No date columns available"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {dateColumns.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="text-xs text-muted-foreground">
                  Tip: set a column’s type to Date (and format) above, then
                  Verify.
                </div>
              </div>

              {selectedReportDef.needsGender ? (
                <div className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label>Gender</Label>
                    <Badge variant="secondary">Required for this report</Badge>
                  </div>
                  <div className="grid gap-2 md:grid-cols-3">
                    <div className="space-y-2 md:col-span-1">
                      <Label>Gender column</Label>
                      <Select
                        value={genderColumnId}
                        onValueChange={(v) => setGenderColumnId(v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select a column" />
                        </SelectTrigger>
                        <SelectContent>
                          {columns.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2 md:col-span-1">
                      <Label>Woman values</Label>
                      <Input
                        value={womanValuesText}
                        onChange={(e) => setWomanValuesText(e.target.value)}
                        placeholder='e.g. "Ayol, Female, F"'
                      />
                    </div>
                    <div className="space-y-2 md:col-span-1">
                      <Label>Man values</Label>
                      <Input
                        value={manValuesText}
                        onChange={(e) => setManValuesText(e.target.value)}
                        placeholder='e.g. "Erkak, Male, M"'
                      />
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Matching is case-insensitive after trimming. If your Gender
                    column is Enum, set enum values above first.
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border p-3 text-sm text-muted-foreground">
                  No extra filters for this report.
                </div>
              )}
            </div>
          </div>

          <Separator />

          {/* Section 3: Advanced (Columns) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label>Advanced: Columns</Label>
                <span className="text-sm text-muted-foreground">
                  {reportHeaders.length}/{allSources.length} selected
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowReportColumnsPicker((v) => !v)}
                  disabled={allSources.length === 0}
                >
                  {showReportColumnsPicker ? "Hide" : "Edit"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setReportIncludedSources(allSources)}
                  disabled={allSources.length === 0}
                >
                  Select all
                </Button>
              </div>
            </div>

            {showReportColumnsPicker ? (
              <div className="space-y-3 rounded-lg border p-3">
                <div className="grid gap-2 md:grid-cols-[1fr_auto] md:items-end">
                  <div className="space-y-2">
                    <Label htmlFor="report-columns-search">
                      Search columns
                    </Label>
                    <Input
                      id="report-columns-search"
                      value={reportColumnsQuery}
                      onChange={(e) => setReportColumnsQuery(e.target.value)}
                      placeholder="Type to filter…"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setReportIncludedSources([])}
                    disabled={allSources.length === 0}
                  >
                    Select none
                  </Button>
                </div>

                {allSources.length === 0 ? (
                  <div className="text-sm text-muted-foreground">
                    No columns yet.
                  </div>
                ) : (
                  <div className="max-h-64 overflow-auto rounded-md border">
                    <div className="grid gap-2 p-2 sm:grid-cols-2">
                      {columns
                        .filter((c) =>
                          c.source
                            .toLowerCase()
                            .includes(reportColumnsQuery.toLowerCase().trim())
                        )
                        .map((c) => {
                          const checked = reportIncludedSources.includes(
                            c.source
                          );
                          return (
                            <div
                              key={`report-col-${c.id}`}
                              className="flex items-center gap-2 rounded-md px-2 py-1"
                            >
                              <Checkbox
                                id={`report-col-${c.id}`}
                                checked={checked}
                                onCheckedChange={(v) => {
                                  const nextChecked = v === true;
                                  setReportIncludedSources((prev) => {
                                    if (nextChecked) {
                                      return prev.includes(c.source)
                                        ? prev
                                        : [...prev, c.source];
                                    }
                                    return prev.filter((s) => s !== c.source);
                                  });
                                }}
                              />
                              <Label
                                htmlFor={`report-col-${c.id}`}
                                className="cursor-pointer select-none text-sm"
                              >
                                {c.source}
                              </Label>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            <div className="text-xs text-muted-foreground">
              Excluding columns only affects downloads; it doesn’t change saved
              data.
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
