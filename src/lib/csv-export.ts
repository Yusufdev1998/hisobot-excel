export type CsvExportValue = string | number | boolean | null | undefined;

function escapeCsvCell(v: CsvExportValue) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (s.includes('"') || s.includes(",") || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toCsv(headers: string[], rows: Record<string, CsvExportValue>[]) {
  const head = headers.map(escapeCsvCell).join(",");
  const lines = rows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(","));
  return [head, ...lines].join("\n");
}

export function downloadTextFile(
  filename: string,
  contents: string,
  mimeType = "text/plain"
) {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function copyTextToClipboard(text: string) {
  // Prefer the modern async clipboard API.
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // Fallback for older browsers / restricted contexts.
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

