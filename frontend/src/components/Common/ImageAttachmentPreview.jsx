import { useEffect, useState } from "react";
import { FiEye, FiX } from "react-icons/fi";
import * as XLSX from "xlsx";
import { apiRequest } from "../../services/apiClient.js";

function parseDelimitedText(text, fallbackDelimiter = ",") {
  const firstLine = String(text).split(/\r?\n/, 1)[0] || "";
  const candidates = [",", "\t", ";"];
  let delimiter = fallbackDelimiter;
  let maxCount = -1;
  for (const candidate of candidates) {
    let quoted = false;
    let count = 0;
    for (let index = 0; index < firstLine.length; index += 1) {
      if (firstLine[index] === '"') {
        if (quoted && firstLine[index + 1] === '"') index += 1;
        else quoted = !quoted;
      } else if (!quoted && firstLine[index] === candidate) count += 1;
    }
    if (count > maxCount) {
      maxCount = count;
      delimiter = candidate;
    }
  }

  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = String(text).replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    if (row.some((value) => value !== "")) rows.push(row);
  }
  return rows;
}

function findHeaderRow(rows) {
  const scanRows = rows.slice(0, 30);
  let headerIndex = 0;
  let maxFilledCells = 0;
  scanRows.forEach((row, index) => {
    const filledCells = row.filter((value) => String(value ?? "").trim() !== "").length;
    if (filledCells > maxFilledCells) {
      maxFilledCells = filledCells;
      headerIndex = index;
    }
  });
  return headerIndex;
}

export default function ImageAttachmentPreview({ src, name = "Attachment", type = "image" }) {
  const [open, setOpen] = useState(false);
  const [previewSrc, setPreviewSrc] = useState("");
  const [loadedSource, setLoadedSource] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [textPreview, setTextPreview] = useState(null);
  const [tablePreview, setTablePreview] = useState(null);
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [canEmbedDocument, setCanEmbedDocument] = useState(false);

  const openPreview = async () => {
    setOpen(true);
    setError("");
    if (loadedSource === src && previewSrc) return;
    setTextPreview(null);
    setTablePreview(null);
    setPage(0);
    setCanEmbedDocument(false);
    setLoading(true);
    try {
      const rawSrc = String(src);
      let value;
      if (/^(data:|blob:)/i.test(rawSrc)) {
        const response = await fetch(rawSrc);
        value = await response.blob();
      } else {
        const parsedUrl = new URL(rawSrc, window.location.href);
        const isApiAttachment = rawSrc.startsWith("/api/")
          || parsedUrl.pathname.startsWith("/api/transactions/attachments/")
          || parsedUrl.pathname.startsWith("/api/items/images/");
        if (isApiAttachment) {
          value = await apiRequest(`${parsedUrl.pathname}${parsedUrl.search}`);
        } else {
          const response = await fetch(rawSrc, { credentials: "include" });
          if (!response.ok) throw new Error(`Could not load this attachment (${response.status}).`);
          value = await response.blob();
        }
      }
      if (!(value instanceof Blob)) throw new Error("The attachment response was not a file.");
      if (type === "document") {
        const extension = String(name).split(".").pop()?.toLowerCase();
        const isText = value.type.startsWith("text/") || ["csv", "txt", "json", "xml", "md", "log"].includes(extension);
        if (["csv", "tsv"].includes(extension)) {
          const contents = await value.text();
          const rows = parseDelimitedText(contents, extension === "tsv" ? "\t" : ",");
          setTablePreview(rows);
          setHeaderRowIndex(findHeaderRow(rows));
        } else if (["xlsx", "xls"].includes(extension)) {
          const workbook = XLSX.read(await value.arrayBuffer(), { type: "array" });
          const firstSheet = workbook.SheetNames[0];
          if (!firstSheet) throw new Error("This spreadsheet has no sheets to display.");
          const rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { header: 1, defval: "" })
            .filter((row) => row.some((cell) => String(cell ?? "").trim() !== ""));
          setTablePreview(rows);
          setHeaderRowIndex(findHeaderRow(rows));
        } else if (isText) setTextPreview(await value.text());
        else setCanEmbedDocument(value.type === "application/pdf" || extension === "pdf");
      }
      setPreviewSrc(URL.createObjectURL(value));
      setLoadedSource(src);
    } catch (err) {
      setError(err?.message || "Could not load this attachment.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  useEffect(() => () => {
    if (previewSrc.startsWith("blob:") && loadedSource !== previewSrc) URL.revokeObjectURL(previewSrc);
  }, [previewSrc, loadedSource]);

  if (!src) return null;
  const dataRows = tablePreview?.slice(headerRowIndex + 1) || [];
  const pageCount = Math.max(1, Math.ceil(dataRows.length / pageSize));
  const visibleRows = dataRows.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <>
      <button
        type="button"
        onClick={openPreview}
        className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
        title={`View ${type === "image" ? "image" : "document"}`}
        aria-label={`View ${name}`}
      >
        <FiEye className="h-4 w-4" /> View
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-4"
          onClick={() => setOpen(false)}
          role="presentation"
        >
          <section
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Attached image preview"
          >
            <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-3">
              <h2 className="truncate text-sm font-semibold text-slate-800">{name}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Close image preview"
              >
                <FiX />
              </button>
            </header>
            <div className="grid min-h-[240px] min-w-0 flex-1 place-items-center overflow-auto bg-slate-100 p-4">
              {loading && <p className="text-sm text-slate-500">Loading attachment…</p>}
              {error && <p className="max-w-xl text-center text-sm text-rose-600">{error}</p>}
              {!loading && !error && previewSrc && (type === "image" ? (
                <img src={previewSrc} alt={name} className="max-h-[75vh] max-w-full rounded object-contain" />
              ) : textPreview !== null ? (
                <div className="flex h-[70vh] w-full flex-col gap-2">
                  <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded border border-slate-200 bg-white p-4 text-left text-sm text-slate-800">{textPreview}</pre>
                  <a href={previewSrc} download={name} className="self-end text-sm font-medium text-blue-700 hover:underline">Download document</a>
                </div>
              ) : tablePreview !== null ? (
                <div className="flex h-[70vh] w-full flex-col gap-2">
                  <div className="min-h-0 flex-1 overflow-auto rounded border border-slate-200 bg-white">
                    {tablePreview.length ? <table className="min-w-full border-collapse text-left text-sm">
                      <thead className="sticky top-0 bg-slate-100 text-slate-700">
                        <tr>{(tablePreview[headerRowIndex] || []).map((heading, index) => <th key={index} className="whitespace-nowrap border-b border-r border-slate-200 px-3 py-2 font-semibold">{heading || `Column ${index + 1}`}</th>)}</tr>
                      </thead>
                      <tbody>
                        {visibleRows.map((values, rowIndex) => (
                          <tr key={page * pageSize + rowIndex} className="odd:bg-white even:bg-slate-50">
                            {(tablePreview[headerRowIndex] || []).map((_, columnIndex) => <td key={columnIndex} className="max-w-[360px] border-b border-r border-slate-100 px-3 py-2 align-top text-slate-700">{values[columnIndex] || ""}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table> : <p className="p-4 text-sm text-slate-500">This CSV file has no rows to display.</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <span className="text-slate-500">{dataRows.length ? `Rows ${page * pageSize + 1}–${Math.min((page + 1) * pageSize, dataRows.length)} of ${dataRows.length}` : "No data rows"}</span>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-2 text-slate-600">Rows per page
                        <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} className="rounded border border-slate-300 bg-white px-2 py-1">
                          {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                        </select>
                      </label>
                      <button type="button" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))} className="rounded border border-slate-300 px-3 py-1 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
                      <span className="min-w-16 text-center text-slate-600">Page {page + 1} of {pageCount}</span>
                      <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} className="rounded border border-slate-300 px-3 py-1 text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">Next</button>
                    </div>
                    <a href={previewSrc} download={name} className="font-medium text-blue-700 hover:underline">Download file</a>
                  </div>
                </div>
              ) : (
                <div className="flex h-[70vh] w-full flex-col gap-2">
                  {canEmbedDocument ? <iframe title={name} src={previewSrc} className="min-h-0 flex-1 rounded border border-slate-200 bg-white" /> : <div className="grid min-h-0 flex-1 place-items-center rounded border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">This file type can’t be previewed here. Use Download file to open it in a compatible app.</div>}
                  <a href={previewSrc} download={name} className="self-end text-sm font-medium text-blue-700 hover:underline">Download file</a>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
