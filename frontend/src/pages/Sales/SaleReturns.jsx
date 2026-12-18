import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { loadSalesInvoices } from "../../services/businessRecords";
import { FiCalendar, FiMoreHorizontal, FiPlus, FiPrinter, FiSearch, FiSettings, FiTrash2, FiX, FiEye } from "react-icons/fi";
import * as XLSX from "xlsx";
import Button from "../../components/Common/Button";
import Card from "../../components/Common/Card";
import ReportPrintPreviewModal from "../../components/Common/ReportPrintPreviewModal";
import { getParties } from "../../services/partiesStorage";
import { getInventoryItems } from "../../services/itemsStorage";
import { getSaleInvoices } from "../../services/salesStorage";
import { calculateSaleReturnRow, cancelSaleReturn, getSaleReturns, saveSaleReturn, saleReturnsStorageKey } from "../../services/saleReturnsStorage";
import { writeTransactionCollection } from "../../services/transactionRepository.js";
import { savePurchaseJobWorkToDatabase } from "../../services/purchaseJobWorkStorage";
import { itemsDb, transactionsDb } from "../../services/databaseRepository.js";
import { getScopedStorageKey } from "../../config/businessConfig.js";
import { getAllLocalTransactions, transactionTypes } from "../../services/transactionRecordsStorage";
import { ensureLocalTestData } from "../../services/localTransactionTestData";
import { taxPercent } from "../../utils/saleInvoice";
import { getAppSettings } from "../../services/appSettingsStorage";
import {
  buildUnifiedDocumentHtml,
  getEffectiveCompanyInfo,
  openPrintWindow,
} from "../../services/unifiedPrintService.js";
import {
  buildTransactionMessage,
  sendMetaWhatsAppMessage,
} from "../../services/transactionMessageService.js";
import { toast, ConfirmModal } from "../../components/Common/Toast.jsx";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const saleReturnTransactionTypes = transactionTypes.filter((type) => ![
  "Party to Party (Received)",
  "Party to Party (Paid)",
  "Manufacture",
  "Sale FA",
  "Purchase FA",
  "Journal Entry",
].includes(type));
const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateLabel = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB") : "—";
const invoiceCustomer = (invoice) => String(invoice.form?.customer || invoice.customer || invoice.partyName || invoice.party || invoice.customerName || "").trim();
const rowIdentity = (row) => String(row.id || row.sourceRowId || row.sourceItemId || row.item || row.itemName || "");
const asObject = (value) => {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") { try { const parsed = JSON.parse(value); return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {}; } catch {} }
  return {};
};
const getLinkedReturnId = (record) => String(record?.sourceReturnId || asObject(record?.additionalFields || record?.additional_fields).sourceReturnId || "");
const blankRow = (row, returned = 0) => {
  const soldQty = Number(row.qty ?? row.quantity ?? 0);
  const taxRate = row.taxRate || row.tax || "NONE";
  return {
    ...row,
    id: crypto.randomUUID(),
    sourceRowId: rowIdentity(row),
    sourceItemId: row.sourceItemId || row.itemId || row.id || "",
    item: row.item || row.itemName || "Item",
    soldQty,
    returnedQty: returned,
    remainingQty: Math.max(0, soldQty - returned),
    qty: "",
    price: String(row.price ?? row.unitPrice ?? ""),
    unit: row.unit || "",
    priceMode: row.priceMode || "Without Tax",
    discountPercent: String(row.discountPercent ?? row.discount ?? ""),
    discountMode: row.discountMode || "percent",
    sourceDiscountAmount: row.calculated?.discount ?? row.discountAmount ?? 0,
    discountAmount: row.discountMode === "amount" ? String(row.discountAmount || row.calculated?.discount || "") : "",
    taxRate,
    tax: taxRate === "NONE" || taxRate === "None" ? "NONE" : String(taxPercent(taxRate)),
    restockable: true,
  };
};
const newReturn = (type, records) => ({
  id: "",
  type,
  number: String(Math.max(0, ...records.map((record) => Number(record.number) || 0)) + 1),
  date: today(),
  party: "",
  partyId: "",
  phone: "",
  invoiceId: "",
  invoiceNumber: "",
  invoiceDate: "",
  rows: [],
  reason: "",
  settlementMode: "apply",
  paymentType: "Cash",
  received: "",
});

const createReturnFromInvoice = (invoice, records, targetItem) => {
  const partyName = invoiceCustomer(invoice) || "Cash Sale";
  const partyId = invoice.partyId || (partyName.toLowerCase() === "cash sale" ? "cash-sale" : `cust-${partyName.toLowerCase().replace(/\s+/g, "-")}`);
  const prior = records.filter((record) => record.invoiceId === invoice.id && !record.cancelled).flatMap((record) => record.rows || []);

  const invoiceRows = invoice.rows || invoice.items || [];
  const rows = invoiceRows.map((row) => {
    const id = rowIdentity(row);
    const returnedQty = prior.filter((returnRow) => String(returnRow.sourceRowId || returnRow.sourceItemId || returnRow.item || "") === id).reduce((sum, returnRow) => sum + Number(returnRow.qty || 0), 0);
    const blank = blankRow(row, returnedQty);
    if (targetItem) {
      const match = (targetItem.id && (row.sourceItemId === targetItem.id || row.itemId === targetItem.id)) ||
                    (targetItem.name && (row.item || row.itemName) === targetItem.name);
      if (match) {
        blank.qty = String(targetItem.qty != null ? targetItem.qty : blank.remainingQty);
      }
    } else {
      blank.qty = String(blank.remainingQty);
    }
    return blank;
  }).filter((row) => row.remainingQty > 0);

  return {
    id: "",
    type: "Credit Note",
    number: String(Math.max(0, ...records.map((record) => Number(record.number) || 0)) + 1),
    date: today(),
    party: partyName,
    partyId: partyId,
    phone: invoice.form?.phone || invoice.phone || "",
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber || invoice.form?.invoiceNumber || "",
    invoiceDate: invoice.form?.invoiceDate || invoice.invoiceDate || today(),
    rows,
    reason: targetItem ? `Return for ${targetItem.name || "item"}` : "Sales return",
    settlementMode: "apply",
    paymentType: invoice.form?.paymentType || "Cash",
    received: "",
  };
};
const readSavedReturns = () => {
  try { return { records: getSaleReturns(), error: "" }; }
  catch (error) { return { records: [], error: error.message }; }
};

async function backfillLegacyChallanReturns(existingCreditNotes, databaseChallans = []) {
  let challans = [];
  try {
    const key = getScopedStorageKey("ledgerly:deliveryChallans.v1");
    const parsed = JSON.parse(window.localStorage.getItem(key) || "[]");
    if (Array.isArray(parsed)) challans = parsed;
  } catch {
    return;
  }

  const existingReturnIds = new Set((existingCreditNotes || []).map((record) => {
    const fields = typeof record.additionalFields === "string"
      ? (() => { try { return JSON.parse(record.additionalFields); } catch { return {}; } })()
      : (record.additionalFields || {});
    return fields.sourceReturnId || record.sourceReturnId || "";
  }).filter(Boolean).map(String));

  let didBackfill = false;
  const localById = new Map(challans.map((challan) => [String(challan.id), challan]));
  const sourceChallans = databaseChallans.map((challan) => {
    const local = localById.get(String(challan.id));
    return {
      ...challan,
      ...local,
      rows: challan.rows?.length ? challan.rows : (local?.rows || []),
      returnHistory: local?.returnHistory?.length ? local.returnHistory : (challan.returnHistory || []),
      status: challan.status || local?.status,
      number: challan.number || challan.documentNumber || local?.number || "",
      party: challan.party || challan.partyName || local?.party || "Cash Sale",
    };
  });
  const seenChallanIds = new Set(sourceChallans.map((challan) => String(challan.id)));
  challans.forEach((challan) => {
    if (!seenChallanIds.has(String(challan.id))) sourceChallans.push(challan);
  });

  for (const challan of sourceChallans) {
    let histories = challan.returnHistory || [];
    // The older return flow saved the Fully Returned status to MySQL but kept
    // its detailed return history only in browser storage. If that cache was
    // replaced, reconstruct the full return from the saved challan quantities.
    if (!histories.length && String(challan.status || "").toLowerCase() === "fully returned") {
      const rows = challan.rows || challan.items || [];
      histories = [{
        id: `legacy-full-return:${challan.id}`,
        returnNumber: `GR-${challan.number || challan.documentNumber || challan.id}`,
        returnDate: challan.date || challan.transactionDate || today(),
        notes: "Backfilled from a previously fully returned delivery challan",
        items: rows.map((row) => ({
          rowId: row.id,
          itemId: row.itemId || row.sourceItemId || row.inventoryItemId,
          item: row.item || row.itemName || row.name,
          returnedQty: Number(row.qty ?? row.quantity ?? 0),
          unit: row.unit,
        })),
      }];
    }
    for (const history of histories) {
      const sourceReturnId = String(history.id || `${challan.id}:${history.returnNumber || history.returnedAt || "return"}`);
      if (existingReturnIds.has(sourceReturnId)) continue;
      const returnedRows = (history.items || []).map((returned, index) => {
        const source = (challan.rows || challan.items || []).find((row) =>
          (returned.rowId && String(row.id) === String(returned.rowId)) ||
          (String(row.item || row.itemName || row.name || "").trim().toLowerCase() === String(returned.item || "").trim().toLowerCase()
            && (!returned.unit || String(row.unit || "").trim().toLowerCase() === String(returned.unit).trim().toLowerCase()))
        ) || {};
        const inventoryItem = getInventoryItems().find((item) =>
          String(item.itemName || item.name || "").trim().toLowerCase() === String(returned.item || source.item || "").trim().toLowerCase()
        );
        const row = {
          ...source,
          id: `${sourceReturnId}:${index}`,
          itemId: returned.itemId || source.itemId || source.sourceItemId || inventoryItem?.id || null,
          sourceItemId: returned.itemId || source.sourceItemId || source.itemId || inventoryItem?.id || null,
          item: returned.item || source.item || source.itemName || "Item",
          qty: Number(returned.returnedQty ?? returned.qty ?? 0),
          unit: returned.unit || source.unit || "PCS",
          price: Number(returned.price ?? source.price ?? source.unitPrice ?? 0),
          discount: Number(returned.discount ?? source.discount ?? 0),
          tax: returned.tax || source.tax || "NONE",
          cess: returned.cess ?? source.cess ?? 0,
        };
        row.amount = calculateSaleReturnRow(row).amount;
        return row;
      }).filter((row) => row.qty > 0);
      if (!returnedRows.length) continue;

      const total = returnedRows.reduce((sum, row) => sum + row.amount, 0);
      const returnNumber = history.returnNumber || `GR-${Date.now()}`;
      const proposedId = `challan-return-${sourceReturnId}`;
      // transactions.id is VARCHAR(64); legacy synthetic return IDs can exceed it.
      const creditNoteId = proposedId.length <= 64
        ? proposedId
        : `cn-${sourceReturnId.slice(-61)}`;
      await transactionsDb.save({
        id: creditNoteId,
        transactionType: "credit_note",
        type: "credit_note",
        documentNumber: returnNumber,
        transactionDate: history.returnDate || history.date || challan.date || today(),
        partyId: challan.partyId || null,
        partyName: challan.party || challan.partyName || "Cash Sale",
        partyPhone: challan.phone || challan.partyPhone || null,
        subtotal: total,
        totalAmount: total,
        paidAmount: 0,
        balanceAmount: total,
        paymentMode: "Credit",
        status: "Customer Credit",
        items: returnedRows,
        rows: returnedRows,
        notes: history.notes || `Goods return from Delivery Challan ${challan.number || challan.documentNumber || ""}`,
        description: history.notes || "Goods returned from delivery challan",
        poNumber: challan.number || challan.documentNumber || "",
        additionalFields: {
          sourceDocumentType: "delivery_challan",
          sourceChallanId: challan.id,
          sourceChallanNumber: challan.number || challan.documentNumber || "",
          sourceReturnId,
          customerCreditAmount: total,
          returnedGoods: true,
          backfilled: true,
        },
      });
      didBackfill = true;
      existingReturnIds.add(sourceReturnId);
    }
  }
  if (didBackfill) {
    // The old flow may already have adjusted the browser cache. Refresh it from
    // MySQL so the newly restored DB stock is reflected without adding twice.
    try { await itemsDb.listAll(); } catch {}
  }
}

function calculateBreakdown(rows = []) {
  return rows.reduce((sum, row) => {
    const line = calculateSaleReturnRow(row);
    return { quantity: sum.quantity + Number(row.qty || 0), taxable: sum.taxable + line.taxable, discount: sum.discount + line.discount, tax: sum.tax + line.tax, total: sum.total + line.amount };
  }, { quantity: 0, taxable: 0, discount: 0, tax: 0, total: 0 });
}

function printCreditNote(record) {
  const info = getEffectiveCompanyInfo();
  const breakdown = calculateBreakdown(record.rows);
  const items = (record.rows || []).map((row) => {
    const line = calculateSaleReturnRow(row);
    return {
      name: row.item,
      qtyUnit: `${row.qty} ${row.unit || ""}`.trim(),
      price: row.price,
      discount: line.discount,
      tax: line.tax,
      amount: line.amount,
    };
  });
  const html = buildUnifiedDocumentHtml({
    docType: record.type || "Credit Note / Sale Return",
    docNumber: record.number,
    docDate: record.date,
    partyName: record.party,
    partyPhone: record.phone,
    metadataRows: [
      { label: record.sourceChallanId ? "Delivery Challan" : "Original Invoice", value: record.invoiceNumber || "—" },
      { label: "Status", value: record.status || "Credit Available" },
    ],
    items,
    columns: [
      { label: "Item", key: "name" },
      { label: "Return Qty", key: "qtyUnit", align: "center" },
      { label: "Price", align: "right", render: (r) => money(r.price) },
      { label: "Discount", align: "right", render: (r) => money(r.discount) },
      { label: "GST", align: "right", render: (r) => money(r.tax) },
      { label: "Credit", align: "right", render: (r) => money(r.amount) },
    ],
    totals: [
      { label: "Taxable Value", value: money(breakdown.taxable) },
      { label: "Discount", value: money(breakdown.discount) },
      { label: "GST", value: money(breakdown.tax) },
      ...(Number(record.received || 0) > 0 ? [{ label: "Refunded", value: money(record.received) }] : []),
      ...(Number(record.adjustedAmount || 0) > 0 ? [{ label: "Applied to Invoice", value: money(record.adjustedAmount) }] : []),
      ...(Number(record.customerCreditAmount || 0) > 0 ? [{ label: "Customer Credit", value: money(record.customerCreditAmount) }] : []),
      { label: "Total Credit", value: money(record.total), isGrand: true },
    ],
    totalAmount: record.total,
    notes: record.reason ? `Reason: ${record.reason}` : "",
    company: info,
    autoPrint: true,
  });
  openPrintWindow(html, true);
}

function CreditNoteEditor({ value, mode, records, parties, invoices, onChange, onClose, onSave }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selectedInvoice = invoices.find((invoice) => String(invoice.id) === String(value.invoiceId));
  const availableInvoices = invoices.filter((invoice) => {
    const customerMatches = !value.party || invoiceCustomer(invoice).toLowerCase() === value.party.toLowerCase();
    const active = !invoice.cancelled && !invoice.deleted && !invoice.isDeleted && String(invoice.status || "").toLowerCase() !== "cancelled";
    return customerMatches && active;
  });
  const breakdown = calculateBreakdown(value.rows);
  const invoiceTotal = selectedInvoice ? Number(selectedInvoice.totals?.finalTotal ?? selectedInvoice.totals?.grandTotal ?? selectedInvoice.totalAmount ?? selectedInvoice.total ?? 0) : 0;
  const invoiceReceived = selectedInvoice ? (selectedInvoice.saleType === "cash" ? invoiceTotal : Number(selectedInvoice.totals?.received ?? selectedInvoice.receivedAmount ?? 0)) : 0;
  const outstanding = selectedInvoice
    ? Math.max(0, invoiceTotal - invoiceReceived - Number(selectedInvoice.creditNoteAppliedAmount || 0))
    : 0;
  const priorRefunded = records.filter((record) => record.invoiceId === value.invoiceId && record.id !== value.id && !record.cancelled).reduce((sum, record) => sum + Number(record.received || 0), 0);
  const priorCredit = records.filter((record) => record.invoiceId === value.invoiceId && record.id !== value.id && !record.cancelled).reduce((sum, record) => sum + Number(record.total || 0), 0);
  const refundableLimit = Math.max(0, priorCredit + breakdown.total - Math.max(outstanding, 0) - priorRefunded);
  const received = value.settlementMode === "refund" ? Number(value.received || 0) : 0;
  const adjustedAmount = value.settlementMode === "apply" ? Math.min(breakdown.total, outstanding) : 0;
  const customerCreditAmount = Math.max(0, breakdown.total - received - adjustedAmount);

  const change = (key, nextValue) => onChange({ ...value, [key]: nextValue });
  const changeRow = (rowId, patch) => change("rows", (value.rows || value.items || []).map((row) => row.id === rowId ? { ...row, ...patch } : row));
  const chooseCustomer = (partyId) => {
    const party = parties.find((entry) => String(entry.id) === String(partyId));
    onChange({ ...value, partyId: party?.id || "", party: party?.partyName || party?.name || "", phone: party?.phone || "", invoiceId: "", invoiceNumber: "", invoiceDate: "", rows: [] });
  };
  const chooseInvoice = (invoiceId) => {
    const invoice = invoices.find((entry) => String(entry.id) === String(invoiceId));
    if (!invoice) { change("invoiceId", ""); return; }
    const prior = records.filter((record) => record.invoiceId === invoice.id && record.id !== value.id && !record.cancelled).flatMap((record) => record.rows || []);
    const invoiceRows = invoice.rows || invoice.items || [];
    const rows = invoiceRows.map((row) => {
      const id = rowIdentity(row);
      const returnedQty = prior.filter((returnRow) => String(returnRow.sourceRowId || returnRow.sourceItemId || returnRow.item || "") === id).reduce((sum, returnRow) => sum + Number(returnRow.qty || 0), 0);
      const blank = blankRow(row, returnedQty);
      blank.qty = String(blank.remainingQty);
      return blank;
    }).filter((row) => row.remainingQty > 0);
    const partyName = invoiceCustomer(invoice) || "Cash Sale";
    const partyId = invoice.partyId || value.partyId || (partyName.toLowerCase() === "cash sale" ? "cash-sale" : "");
    onChange({ ...value, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber || invoice.form?.invoiceNumber || invoice.documentNumber || "", invoiceDate: invoice.form?.invoiceDate || invoice.invoiceDate || invoice.transactionDate || "", party: partyName, partyId, phone: invoice.form?.phone || value.phone || "", rows });
  };
  const submit = () => {
    setError("");
    const selectedRows = (value.rows || value.items || []).filter((row) => Number(row.qty) > 0);
    let resolvedPartyId = value.partyId;
    if (!resolvedPartyId && value.party) {
      const match = parties.find((p) => (p.partyName || p.name || "").toLowerCase() === value.party.toLowerCase());
      if (match) resolvedPartyId = match.id;
      else if (value.party.toLowerCase() === "cash sale") resolvedPartyId = "cash-sale";
    }
    if (!resolvedPartyId || !parties.some((party) => String(party.id) === String(resolvedPartyId))) { setError("Select an existing customer."); return; }
    if (!selectedInvoice) { setError("Select an active sales invoice for this customer."); return; }
    if (!selectedRows.length) { setError("Enter a return quantity for at least one item."); return; }
    if (selectedRows.some((row) => !Number.isFinite(Number(row.qty)) || Number(row.qty) <= 0 || Number(row.qty) > row.remainingQty)) { setError("Each return quantity must be positive and no greater than its remaining quantity."); return; }
    if (value.settlementMode === "refund" && (received <= 0 || received > refundableLimit)) { setError(`Refund must be greater than zero and no more than ${money(refundableLimit)}.`); return; }
    const saved = {
      ...value,
      partyId: resolvedPartyId,
      invoice: selectedInvoice,
      rows: selectedRows,
      received,
      adjustedAmount,
      customerCreditAmount,
      total: breakdown.total,
      balance: customerCreditAmount,
      status: received > 0 ? (received + adjustedAmount >= breakdown.total ? "Refunded" : "Partially Refunded") : adjustedAmount >= breakdown.total ? "Adjusted" : adjustedAmount > 0 ? "Partially Adjusted / Credit" : "Customer Credit",
      reason: String(value.reason || "").trim(),
    };
    setSaving(true);
    try { onSave(saved); }
    catch (saveError) { setError(saveError.message); }
    finally { setSaving(false); }
  };
  const readOnly = mode === "view";

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6">
    <section role="dialog" aria-modal="true" aria-labelledby="credit-note-title" className="flex max-h-[95vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-7">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Sales · Returns</p><h2 id="credit-note-title" className="mt-1 text-xl font-bold text-slate-900">{mode === "new" ? `Create ${value.type}` : readOnly ? `View ${value.type}` : `Edit ${value.type}`} <span className="text-slate-400">#{value.number}</span></h2></div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            title="Settings"
            aria-label="Settings"
            onClick={() => navigate("/settings?tab=transaction")}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition cursor-pointer"
          >
            <FiSettings size={18} />
          </button>
          <button type="button" onClick={onClose} aria-label="Close form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 cursor-pointer"><FiX size={20}/></button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/80 px-4 py-5 sm:px-7">
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-slate-900">Customer and original invoice</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">Customer <span className="text-rose-600">*</span><select disabled={readOnly} value={value.partyId || ""} onChange={(event) => chooseCustomer(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-blue-500"><option value="">Select customer</option>{parties.map((party) => <option key={party.id} value={party.id}>{party.partyName || party.name}</option>)}</select></label>
              <label className="text-sm font-medium text-slate-700">Original invoice <span className="text-rose-600">*</span><select disabled={readOnly || !value.partyId} value={value.invoiceId || ""} onChange={(event) => chooseInvoice(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-blue-500"><option value="">{value.partyId ? "Select sales invoice" : "Select customer first"}</option>{availableInvoices.map((invoice) => <option key={invoice.id} value={invoice.id}>#{invoice.invoiceNumber || invoice.form?.invoiceNumber || invoice.id} · {dateLabel(invoice.form?.invoiceDate || invoice.invoiceDate || invoice.createdAt)} · {money(invoice.totals?.finalTotal ?? invoice.totalAmount ?? invoice.total)}</option>)}</select></label>
              <label className="text-sm font-medium text-slate-700">Credit Note number<input disabled={readOnly} value={value.number} onChange={(event) => change("number", event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-blue-500"/></label>
              <label className="text-sm font-medium text-slate-700">Date<input disabled={readOnly} type="date" value={value.date || today()} onChange={(event) => change("date", event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-blue-500"/></label>
            </div>
            {selectedInvoice && <p className="mt-4 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900">Invoice <b>#{value.invoiceNumber}</b> · Customer {value.party} · Previously returned {records.filter((record) => record.invoiceId === value.invoiceId && record.id !== value.id && !record.cancelled).reduce((sum, record) => sum + Number(record.total || 0), 0) > 0 ? "quantities are deducted below" : "no items returned yet"}</p>}
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-slate-900">Credit settlement</h3>
            <label className="mt-4 block text-sm font-medium text-slate-700">How should the credit be settled?<select disabled={readOnly} value={value.settlementMode || "apply"} onChange={(event) => change("settlementMode", event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3"><option value="apply">Apply to the original invoice</option><option value="credit">Keep as customer credit</option><option value="refund">Refund customer</option></select></label>
            {value.settlementMode === "refund" && <><label className="mt-3 block text-sm font-medium text-slate-700">Refund amount<input disabled={readOnly} type="number" min="0" max={refundableLimit} step="0.01" value={value.received || ""} onChange={(event) => change("received", event.target.value)} placeholder={`Up to ${money(refundableLimit)}`} className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3"/></label><label className="mt-3 block text-sm font-medium text-slate-700">Refund method<select disabled={readOnly} value={value.paymentType || "Cash"} onChange={(event) => change("paymentType", event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3">{["Cash", "Cheque", "Bank"].map((method) => <option key={method}>{method}</option>)}</select></label><p className="mt-2 text-xs text-slate-500">Maximum refundable after invoice balance and previous returns: {money(refundableLimit)}.</p></>}
            <label className="mt-4 block text-sm font-medium text-slate-700">Reason for return<textarea disabled={readOnly} rows="3" value={value.reason || ""} onChange={(event) => change("reason", event.target.value)} placeholder="Add a short reason" className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 outline-none focus:border-blue-500"/></label>
          </section>
        </div>

        <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-4 sm:px-5"><div><h3 className="font-semibold text-slate-900">Items being returned</h3><p className="mt-1 text-xs text-slate-500">Only quantities available from the selected invoice can be returned.</p></div>{selectedInvoice && <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{value.rows.length} returnable line{value.rows.length === 1 ? "" : "s"}</span>}</div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{["Item", "Sold", "Previously returned", "Available", "Return now", "Price", "Discount", "GST", "Restock"].map((label) => <th key={label} className="px-3 py-3 font-semibold">{label}</th>)}</tr></thead>
              <tbody>
                {value.rows.map((row) => <tr key={row.id} className="border-t border-slate-100">
                  <td className="px-3 py-3"><div className="font-medium text-slate-900">{row.item}</div><div className="mt-0.5 text-xs text-slate-500">{row.description || row.itemCode || "—"}</div></td>
                  <td className="px-3 py-3 text-slate-700">{row.soldQty} {row.unit}</td><td className="px-3 py-3 text-slate-600">{row.returnedQty}</td><td className="px-3 py-3 font-semibold text-slate-900">{row.remainingQty}</td>
                  <td className="px-3 py-3"><input aria-label={`Return quantity for ${row.item}`} disabled={readOnly} type="number" min="0" max={row.remainingQty} step="any" value={row.qty} onChange={(event) => changeRow(row.id, { qty: event.target.value })} className="h-9 w-24 rounded-md border border-slate-300 px-2 outline-none focus:border-blue-500"/></td>
                  <td className="px-3 py-3 text-slate-700">{money(row.price)}</td><td className="px-3 py-3 text-slate-700">{row.discountMode === "amount" ? money(calculateSaleReturnRow(row).discount) : `${row.discountPercent || 0}%`}</td><td className="px-3 py-3 text-slate-700">{row.taxRate || "None"}</td>
                  <td className="px-3 py-3"><label className="inline-flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" disabled={readOnly} checked={Boolean(row.restockable)} onChange={(event) => changeRow(row.id, { restockable: event.target.checked })} className="h-4 w-4 accent-blue-600"/>Restock</label></td>
                </tr>)}
                {!value.rows.length && <tr><td colSpan="9" className="px-4 py-12 text-center text-sm text-slate-500">{selectedInvoice ? "All invoice quantities have already been returned." : "Select a customer and invoice to load the original items."}</td></tr>}
              </tbody>
            </table>
          </div>
          {value.rows.length > 0 && <div className="grid gap-4 border-t border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-5"><Summary label="Return quantity" value={breakdown.quantity}/><Summary label="Taxable value" value={money(breakdown.taxable)}/><Summary label="Discount" value={money(breakdown.discount)}/><Summary label="GST" value={money(breakdown.tax)}/><Summary label="Credit Note total" value={money(breakdown.total)} emphasis/></div>}
        </section>
        {selectedInvoice && breakdown.total > 0 && <section className="mt-4 grid gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm sm:grid-cols-3"><Summary label="Refund" value={money(received)}/><Summary label="Applied to original invoice" value={money(adjustedAmount)}/><Summary label="Customer credit remaining" value={money(customerCreditAmount)} emphasis/></section>}
        {error && <div role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-white px-4 py-4 sm:px-7">
        <Button onClick={onClose} className="rounded-lg border border-slate-300 px-5 text-slate-700">{readOnly ? "Close" : "Cancel"}</Button>
        {!readOnly && <Button disabled={saving} onClick={submit} className="rounded-lg bg-blue-700 px-6 text-white hover:bg-blue-800 disabled:opacity-60">{saving ? "Saving…" : `Save ${value.type}`}</Button>}
      </footer>
    </section>
  </div>;
}

function Summary({ label, value, emphasis = false }) {
  return <div><p className="text-xs font-medium text-slate-500">{label}</p><p className={`mt-1 ${emphasis ? "text-lg font-bold text-blue-900" : "font-semibold text-slate-800"}`}>{value}</p></div>;
}

function ChallanReturnEditModal({ value, onChange, onClose, onSave, saving }) {
  const updateRow = (rowId, patch) => onChange({ ...value, rows: value.rows.map((row) => row.id === rowId ? { ...row, ...patch } : row) });
  const activeRows = value.rows.filter((row) => Number(row.qty) > 0);
  const total = activeRows.reduce((sum, row) => sum + calculateSaleReturnRow(row).amount, 0);
  return <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6">
    <section role="dialog" aria-modal="true" aria-labelledby="challan-return-edit-title" className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <header className="flex items-center justify-between border-b px-5 py-4 sm:px-7">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Credit Note · Linked Delivery Challan</p><h2 id="challan-return-edit-title" className="mt-1 text-xl font-bold">Edit returned goods · #{value.number}</h2><p className="mt-1 text-sm text-slate-500">Changes update the credit note, challan return quantities, and inventory stock together.</p></div>
        <button type="button" onClick={onClose} aria-label="Close edit return" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><FiX size={20}/></button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-slate-50 p-4 sm:p-6">
        <div className="grid gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2">
          <div><span className="text-xs text-slate-500">Customer</span><p className="mt-1 font-semibold">{value.party || "—"}</p></div>
          <div><span className="text-xs text-slate-500">Delivery Challan</span><p className="mt-1 font-semibold">#{value.challanNumber || "—"}</p></div>
          <label className="text-sm font-medium text-slate-700">Credit Note date<input type="date" value={value.date || today()} onChange={(event) => onChange({ ...value, date: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3"/></label>
          <label className="text-sm font-medium text-slate-700">Return notes<input value={value.notes || ""} onChange={(event) => onChange({ ...value, notes: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3"/></label>
        </div>
        <div className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase text-slate-600"><tr><th className="px-4 py-3">Item</th><th className="px-4 py-3">Dispatched</th><th className="px-4 py-3">Return quantity</th><th className="px-4 py-3">Unit price</th><th className="px-4 py-3">Discount %</th><th className="px-4 py-3">Tax</th><th className="px-4 py-3 text-right">Credit</th></tr></thead>
            <tbody>{value.rows.map((row) => <tr key={row.id} className="border-t">
              <td className="px-4 py-3 font-medium">{row.item}<div className="text-xs text-slate-500">{row.unit || ""}</div></td>
              <td className="px-4 py-3">{row.dispatchedQty}</td>
              <td className="px-4 py-3"><input aria-label={`Returned quantity for ${row.item}`} type="number" min="0" max={row.maxQty} step="any" value={row.qty} onChange={(event) => updateRow(row.id, { qty: event.target.value })} className="h-9 w-28 rounded border px-2"/><div className="mt-1 text-xs text-slate-500">Up to {row.maxQty}</div></td>
              <td className="px-4 py-3"><input aria-label={`Unit price for ${row.item}`} type="number" min="0" step="0.01" value={row.price} onChange={(event) => updateRow(row.id, { price: event.target.value })} className="h-9 w-28 rounded border px-2"/></td>
              <td className="px-4 py-3"><input aria-label={`Discount for ${row.item}`} type="number" min="0" max="100" step="0.01" value={row.discount} onChange={(event) => updateRow(row.id, { discount: event.target.value })} className="h-9 w-24 rounded border px-2"/></td>
              <td className="px-4 py-3"><select aria-label={`Tax for ${row.item}`} value={row.tax || "NONE"} onChange={(event) => updateRow(row.id, { tax: event.target.value })} className="h-9 rounded border bg-white px-2"><option value="NONE">No tax</option>{[5, 12, 18, 28].map((rate) => <option key={rate} value={String(rate)}>{rate}%</option>)}</select></td>
              <td className="px-4 py-3 text-right font-semibold">{money(calculateSaleReturnRow(row).amount)}</td>
            </tr>)}</tbody>
            <tfoot><tr className="border-t bg-slate-50 font-bold"><td colSpan="6" className="px-4 py-3 text-right">Updated Credit Note total</td><td className="px-4 py-3 text-right">{money(total)}</td></tr></tfoot>
          </table>
        </div>
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Reducing returned quantity will reduce available stock. Increasing it will add stock. Quantities cannot exceed the challan quantity after other returns.</p>
      </div>
      <footer className="flex justify-end gap-3 border-t bg-white px-5 py-4"><Button onClick={onClose} className="rounded-lg border border-slate-300 px-5">Cancel</Button><Button disabled={saving} onClick={onSave} className="rounded-lg bg-blue-700 px-6 text-white disabled:opacity-60">{saving ? "Saving…" : "Save linked return"}</Button></footer>
    </section>
  </div>;
}

function PurchaseJobWorkEditor({ initial, parties, items, onClose, onSave }) {
  const [value, setValue] = useState(() => initial ? { ...initial, sentRows: (initial.sentRows || []).map((row) => ({ ...row, id: row.id || crypto.randomUUID() })), receivedRows: (initial.receivedRows || []).map((row) => ({ ...row, id: row.id || crypto.randomUUID() })) } : { number: `JW-${Date.now()}`, date: today(), partyId: "", party: "", sentRows: [{ id: crypto.randomUUID(), itemId: "", item: "", qty: "" }], receivedRows: [], charges: "", status: "Pending", notes: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const updateRow = (collection, id, patch) => setValue((current) => ({ ...current, [collection]: current[collection].map((row) => row.id === id ? { ...row, ...patch } : row) }));
  const addRow = (collection) => setValue((current) => ({ ...current, [collection]: [...current[collection], { id: crypto.randomUUID(), itemId: "", item: "", qty: "" }] }));
  const removeRow = (collection, id) => setValue((current) => {
    const remaining = current[collection].filter((row) => row.id !== id);
    return { ...current, [collection]: remaining.length ? remaining : [{ id: crypto.randomUUID(), itemId: "", item: "", qty: "" }] };
  });
  const makeRows = (rows) => rows.map((row) => ({ ...row, id: row.id || crypto.randomUUID() }));
  const submit = async () => {
    const party = parties.find((entry) => String(entry.id) === String(value.partyId));
    if (!party) { setError("Select an existing vendor/party."); return; }
    const draft = { ...value, party: party.partyName || party.name, sentRows: makeRows(value.sentRows), receivedRows: makeRows(value.receivedRows) };
    setSaving(true);
    try { await onSave(await savePurchaseJobWorkToDatabase(draft)); }
    catch (saveError) { setError(saveError.message); }
    finally { setSaving(false); }
  };
  return <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6"><section role="dialog" aria-modal="true" className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"><header className="flex items-center justify-between border-b px-5 py-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Purchase · Job Work</p><h2 className="mt-1 text-xl font-bold">Record Job Work</h2></div><button onClick={onClose} aria-label="Close job work" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><FiX/></button></header><div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-slate-50 p-4 sm:p-6"><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm font-medium">Job-work reference<input value={value.number} onChange={(event) => setValue({ ...value, number: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border bg-white px-3"/></label><label className="text-sm font-medium">Date<input type="date" value={value.date} onChange={(event) => setValue({ ...value, date: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border bg-white px-3"/></label><label className="text-sm font-medium">Vendor / party<select value={value.partyId} onChange={(event) => setValue({ ...value, partyId: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border bg-white px-3"><option value="">Select existing party</option>{parties.map((party) => <option key={party.id} value={party.id}>{party.partyName || party.name}</option>)}</select></label></div>
    {[{ key: "sentRows", title: "Materials sent for processing" }, { key: "receivedRows", title: "Processed goods received" }].map(({ key, title }) => <section key={key} className="rounded-xl border bg-white p-4"><div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{title}</h3><button type="button" onClick={() => addRow(key)} className="text-sm font-semibold text-blue-700">+ Add item</button></div>{value[key].map((row) => <div key={row.id} className="mb-2 grid gap-2 sm:grid-cols-[1fr_150px_40px]"><select value={row.itemId} onChange={(event) => { const item = items.find((entry) => String(entry.id) === event.target.value); updateRow(key, row.id, { itemId: item?.id || "", item: item?.itemName || item?.name || "" }); }} className="h-10 rounded-lg border bg-white px-3"><option value="">Select item</option>{items.map((item) => <option key={item.id} value={item.id}>{item.itemName || item.name} · Stock {item.openingQuantity || item.stock || 0}</option>)}</select><input type="number" min="0" step="any" value={row.qty} onChange={(event) => updateRow(key, row.id, { qty: event.target.value })} placeholder="Quantity" className="h-10 rounded-lg border px-3"/><button type="button" title="Delete row" aria-label={`Delete ${title.toLowerCase()} row`} onClick={() => removeRow(key, row.id)} className="grid h-10 place-items-center rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700"><FiTrash2/></button></div>)}{key === "receivedRows" && !value.receivedRows.length && <p className="text-sm text-slate-500">No processed goods received yet.</p>}</section>)}
    <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-medium">Job-work charges<input type="number" min="0" step="0.01" value={value.charges} onChange={(event) => setValue({ ...value, charges: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border bg-white px-3"/></label><label className="text-sm font-medium">Progress status<select value={value.status} onChange={(event) => setValue({ ...value, status: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border bg-white px-3"><option>Pending</option><option>Partially Completed</option><option>Completed</option></select></label></div><label className="block text-sm font-medium">Notes<textarea rows="2" value={value.notes} onChange={(event) => setValue({ ...value, notes: event.target.value })} className="mt-1.5 w-full rounded-lg border bg-white p-3"/></label>{error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}</div><footer className="flex justify-end gap-3 border-t px-5 py-4"><Button onClick={onClose} className="rounded-lg border px-4 text-slate-700">Cancel</Button><Button disabled={saving} onClick={submit} className="rounded-lg bg-blue-700 px-5 text-white">{saving ? "Saving…" : "Save Job Work"}</Button></footer></section></div>;
}

function ViewTransactionModal({ record, onClose }) {
  if (!record) return null;
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/50 p-4" onMouseDown={onClose}>
      <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">{record.type}</p>
            <h2 className="text-lg font-bold text-slate-900">Transaction #{record.number}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <FiX size={20} />
          </button>
        </header>
        <div className="space-y-4 p-6 bg-slate-50/50 text-sm">
          <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-4">
            <div><span className="text-xs text-slate-500">Date</span><p className="font-semibold text-slate-800">{dateLabel(record.date)}</p></div>
            <div><span className="text-xs text-slate-500">Party / Reference</span><p className="font-semibold text-slate-800">{record.party}</p></div>
            <div><span className="text-xs text-slate-500">Status</span><p className="font-semibold text-slate-800">{record.status}</p></div>
            <div><span className="text-xs text-slate-500">Firm / Branch</span><p className="font-semibold text-slate-800">{record.firm || "Main Store"}</p></div>
          </div>
          <div className="grid grid-cols-3 gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-center">
            <div><span className="text-xs text-slate-500">Total Amount</span><p className="text-base font-bold text-slate-900">{money(record.total)}</p></div>
            <div><span className="text-xs text-slate-500">Received / Paid</span><p className="text-base font-bold text-slate-900">{money(record.received)}</p></div>
            <div><span className="text-xs text-slate-500">Balance</span><p className="text-base font-bold text-slate-900">{money(record.balance)}</p></div>
          </div>
          {record.raw?.notes && (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="text-xs font-semibold text-slate-500">Notes / Details</span>
              <p className="mt-1 text-slate-700">{record.raw.notes}</p>
            </div>
          )}
          {record.raw?.description && (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <span className="text-xs font-semibold text-slate-500">Description</span>
              <p className="mt-1 text-slate-700">{record.raw.description}</p>
            </div>
          )}
        </div>
        <footer className="flex justify-end border-t border-slate-200 bg-white px-6 py-3.5">
          <Button onClick={onClose} className="rounded-lg bg-blue-700 px-5 text-white">Close</Button>
        </footer>
      </div>
    </div>
  );
}

export default function SaleReturns() {
  const navigate = useNavigate();
  const location = useLocation();
  const [initial] = useState(readSavedReturns);
  const [records, setRecords] = useState(initial.records);
  const [loadError] = useState(initial.error);
  const [creditNoteLoadError, setCreditNoteLoadError] = useState("");
  const [editor, setEditor] = useState(null);
  const [linkedReturnEditor, setLinkedReturnEditor] = useState(null);
  const [linkedReturnSaving, setLinkedReturnSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [menuId, setMenuId] = useState("");
  const [jobWorkEditor, setJobWorkEditor] = useState(null);
  const [viewDetailModal, setViewDetailModal] = useState(null);
  const [fromDate, setFromDate] = useState(`${today().slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(today());
  const [datePreset, setDatePreset] = useState("This Month");
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [recordType, setRecordType] = useState("Credit Note");
  const displayedRecordType = recordType === "Sale Return" ? "Credit Note" : recordType;
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [customerFilter, setCustomerFilter] = useState("All customers");
  const [firmFilter, setFirmFilter] = useState("ALL FIRMS");
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [remoteInvoices, setRemoteInvoices] = useState([]);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    confirmColor: "red",
    onConfirm: null,
  });

  useEffect(() => {
    ensureLocalTestData();
    const refresh = () => {
      setRefreshTrigger((value) => value + 1);
      const { records: latest, error } = readSavedReturns();
      if (!error) setRecords(latest);
    };
    window.addEventListener("ledgerly:business-data-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("ledgerly:business-data-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadSalesInvoices().then((rows) => {
      if (active && Array.isArray(rows)) setRemoteInvoices(rows.filter((inv) => inv.transactionType !== "purchase"));
    }).catch(() => {});
    transactionsDb.listByType("credit_note", { throwOnError: true }).then(async (initialRows) => {
      const databaseChallans = await transactionsDb.listByType("delivery_challan", { throwOnError: true });
      await backfillLegacyChallanReturns(initialRows, databaseChallans);
      const rows = await transactionsDb.listByType("credit_note", { throwOnError: true });
      if (!active || !Array.isArray(rows)) return;
      const normalized = rows.map((r) => ({
        ...r,
        additionalFields: asObject(r.additionalFields || r.additional_fields),
        id: r.id,
        type: "Credit Note",
        number: r.number || r.documentNumber || "",
        date: r.date || r.transactionDate || today(),
        party: r.party || r.partyName || r.customerName || "Cash Sale",
        partyId: r.partyId || "",
        phone: r.phone || r.partyPhone || "",
        invoiceId: asObject(r.additionalFields || r.additional_fields).invoiceId || r.invoiceId || r.linkedInvoiceId || "",
        sourceChallanId: r.sourceChallanId || asObject(r.additionalFields || r.additional_fields).sourceChallanId || "",
        sourceChallanNumber: r.sourceChallanNumber || asObject(r.additionalFields || r.additional_fields).sourceChallanNumber || "",
        sourceReturnId: r.sourceReturnId || asObject(r.additionalFields || r.additional_fields).sourceReturnId || "",
        returnedGoods: Boolean(r.returnedGoods || asObject(r.additionalFields || r.additional_fields).returnedGoods),
        invoiceNumber: r.sourceChallanNumber || asObject(r.additionalFields || r.additional_fields).sourceChallanNumber
          ? `Challan #${r.sourceChallanNumber || asObject(r.additionalFields || r.additional_fields).sourceChallanNumber}`
          : asObject(r.additionalFields || r.additional_fields).invoiceNumber || r.poNumber || "",
        total: Number(r.total ?? r.totalAmount ?? 0),
        received: Number(r.received ?? r.paidAmount ?? 0),
        customerCreditAmount: Number(r.customerCreditAmount ?? r.balance ?? r.balanceAmount ?? 0),
        balance: Number(r.balance ?? r.balanceAmount ?? r.customerCreditAmount ?? 0),
        status: r.status || "Credit Available",
        rows: Array.isArray(r.rows) && r.rows.length > 0 ? r.rows : (r.items || []),
      }));
      setRecords(normalized);
      setCreditNoteLoadError("");
      try {
        writeTransactionCollection(saleReturnsStorageKey, normalized);
      } catch {}
    }).catch((error) => {
      if (active) {
        console.warn("Could not load/backfill delivery challan returns as credit notes:", error.message);
        setCreditNoteLoadError(error.message || "Could not load Credit Notes from the database.");
      }
    });
    return () => { active = false; };
  }, [refreshTrigger]);

  const parties = useMemo(() => getParties(), [refreshTrigger]);
  const inventoryItems = useMemo(() => getInventoryItems().filter((item) => item.type !== "service"), [refreshTrigger]);
  const invoices = useMemo(() => getSaleInvoices(), [refreshTrigger]);

  const allInvoices = useMemo(() => {
    const map = new Map();
    invoices.forEach((inv) => map.set(String(inv.id), inv));
    remoteInvoices.forEach((inv) => { if (!map.has(String(inv.id))) map.set(String(inv.id), inv); });
    if (location.state?.convertInvoice) {
      map.set(String(location.state.convertInvoice.id), location.state.convertInvoice);
    }
    return [...map.values()];
  }, [invoices, remoteInvoices, location.state]);

  const resolveInvoiceReference = (record) => {
    if (!record || record.sourceChallanId) return record;
    const fields = asObject(record.additionalFields || record.additional_fields);
    const linkedValue = String(fields.invoiceId || record.invoiceId || record.linkedInvoiceId || record.poNumber || "");
    const byId = allInvoices.find((invoice) => String(invoice.id) === linkedValue);
    if (byId) {
      const invoiceNumber = fields.invoiceNumber || record.invoiceNumber || byId.invoiceNumber || byId.form?.invoiceNumber || byId.documentNumber || "";
      return String(record.invoiceId || "") === String(byId.id) && record.invoiceNumber === invoiceNumber
        ? record
        : { ...record, invoiceId: String(byId.id), invoiceNumber };
    }

    const invoiceNumber = String(fields.invoiceNumber || record.poNumber || record.invoiceNumber || linkedValue);
    const partyId = String(record.partyId || "");
    const partyName = String(record.party || record.partyName || "").trim().toLowerCase();
    const matches = allInvoices.filter((invoice) => {
      const number = String(invoice.invoiceNumber || invoice.form?.invoiceNumber || invoice.documentNumber || "");
      if (number !== invoiceNumber) return false;
      if (partyId && String(invoice.partyId || invoice.form?.partyId || "") !== partyId) return false;
      return !partyName || invoiceCustomer(invoice).trim().toLowerCase() === partyName;
    });
    if (matches.length !== 1) return record;
    return String(record.invoiceId || "") === String(matches[0].id) && record.invoiceNumber === invoiceNumber
      ? record
      : { ...record, invoiceId: String(matches[0].id), invoiceNumber };
  };

  const allParties = useMemo(() => {
    const list = [...parties];
    if (!list.some((p) => (p.partyName || p.name || "").toLowerCase() === "cash sale")) {
      list.unshift({ id: "cash-sale", partyName: "Cash Sale", name: "Cash Sale" });
    }
    allInvoices.forEach((inv) => {
      const cust = invoiceCustomer(inv);
      if (cust && !list.some((p) => (p.partyName || p.name || "").toLowerCase() === cust.toLowerCase())) {
        list.push({ id: inv.partyId || `cust-${cust.toLowerCase().replace(/\s+/g, "-")}`, partyName: cust, name: cust });
      }
    });
    return list;
  }, [parties, allInvoices]);

  useEffect(() => {
    if (location.state?.editReturn || location.state?.editInvoice) {
      const incoming = location.state.editReturn || location.state.editInvoice;
      const normalizedValue = {
        ...incoming,
        party: incoming.party || incoming.partyName || incoming.customer || "",
        number: incoming.number || incoming.documentNumber || "",
        date: incoming.date || incoming.transactionDate || today(),
        rows: (incoming.rows || incoming.items || []).map((r) => ({
          ...r,
          id: r.id || crypto.randomUUID(),
          item: r.item || r.itemName || "Item",
          qty: String(r.qty ?? r.quantity ?? ""),
          price: String(r.price ?? r.unitPrice ?? ""),
          taxRate: r.taxRate || r.tax || "NONE",
          remainingQty: Number(r.remainingQty ?? r.qty ?? r.quantity ?? 1),
        })),
      };
      // Older credit notes stored the invoice's visible number in po_number,
      // while the editor needs the stable transaction ID. Resolve only when
      // the number and customer identify exactly one invoice.
      if (!normalizedValue.sourceChallanId) {
        const linkedValue = String(normalizedValue.invoiceId || normalizedValue.linkedInvoiceId || normalizedValue.poNumber || "");
        const byId = allInvoices.find((invoice) => String(invoice.id) === linkedValue);
        if (byId) {
          normalizedValue.invoiceId = String(byId.id);
        } else {
          const fields = asObject(normalizedValue.additionalFields || normalizedValue.additional_fields);
          const invoiceNumber = String(fields.invoiceNumber || normalizedValue.invoiceNumber || normalizedValue.poNumber || linkedValue);
          const partyId = String(normalizedValue.partyId || "");
          const partyName = String(normalizedValue.party || normalizedValue.partyName || "").trim().toLowerCase();
          const matches = allInvoices.filter((invoice) => {
            const number = String(invoice.invoiceNumber || invoice.form?.invoiceNumber || invoice.documentNumber || "");
            if (number !== invoiceNumber) return false;
            if (partyId && String(invoice.partyId || invoice.form?.partyId || "") !== partyId) return false;
            return !partyName || invoiceCustomer(invoice).trim().toLowerCase() === partyName;
          });
          if (matches.length === 1) normalizedValue.invoiceId = String(matches[0].id);
        }
      }
      setRecordType("Credit Note");
      setEditor({ mode: "edit", value: normalizedValue });
      window.history.replaceState({}, document.title);
      return;
    }

    if (location.state?.convertInvoice || location.state?.invoiceId) {
      const incomingInvoice = location.state.convertInvoice || allInvoices.find((inv) => String(inv.id) === String(location.state.invoiceId));
      if (incomingInvoice) {
        const targetItem = location.state.targetItemId || location.state.targetItemName ? {
          id: location.state.targetItemId,
          name: location.state.targetItemName,
          qty: location.state.targetQty,
        } : null;
        const initialReturn = createReturnFromInvoice(incomingInvoice, records, targetItem);
        setRecordType("Credit Note");
        setEditor({ mode: "new", value: initialReturn });
        window.history.replaceState({}, document.title);
      }
    }
  }, [location.state, allInvoices, records]);
  const transactionLoad = useMemo(() => {
    try { return { rows: getAllLocalTransactions(), error: "" }; }
    catch (error) { return { rows: [], error: error.message }; }
  }, [refreshTrigger]);

  const transactionRows = transactionLoad.rows;
  const firmNames = [...new Set(transactionRows.map((row) => row.firm).filter(Boolean))].sort();
  const partyNames = [...new Set([...parties.map((party) => party.partyName || party.name), ...transactionRows.map((row) => row.party)].filter(Boolean))].sort();
  const transactionStatuses = [...new Set([...records.map((record) => record.status), ...transactionRows.map((row) => row.status)].filter(Boolean))].sort();

  const filtered = records.filter((record) =>
    ["Credit Note", "Sale Return"].includes(record.type)
    && (!fromDate || (record.date && record.date >= fromDate))
    && (!toDate || (record.date && record.date <= toDate))
    && (customerFilter === "All customers" || record.party === customerFilter)
    && (statusFilter === "All statuses" || record.status === statusFilter)
    && `${record.party || ""} ${record.number || ""} ${record.invoiceNumber || ""}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  const filteredTransactions = transactionRows.filter((row) =>
    (displayedRecordType === "All Transaction" || row.type === displayedRecordType)
    && (!fromDate || (row.date && row.date >= fromDate))
    && (!toDate || (row.date && row.date <= toDate))
    && (customerFilter === "All customers" || row.party === customerFilter)
    && (firmFilter === "ALL FIRMS" || row.firm === firmFilter)
    && (statusFilter === "All statuses" || row.status === statusFilter)
    && `${row.party || ""} ${row.number || ""} ${row.type || ""} ${row.status || ""}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  const visibleTransactions = displayedRecordType === "Credit Note" ? filtered : filteredTransactions;

  const totalSum = displayedRecordType === "Credit Note"
    ? visibleTransactions.filter((r) => !r.cancelled).reduce((sum, r) => sum + Number(r.total || 0), 0)
    : visibleTransactions.filter((r) => r.type !== "Sale (Cancelled)" && !r.cancelled).reduce((sum, r) => sum + Number(r.total || 0), 0);

  const balanceSum = displayedRecordType === "Credit Note"
    ? visibleTransactions.filter((r) => !r.cancelled).reduce((sum, r) => sum + Number(r.customerCreditAmount ?? r.balance ?? 0), 0)
    : visibleTransactions.filter((r) => r.type !== "Sale (Cancelled)" && !r.cancelled).reduce((sum, r) => sum + Number(r.balance ?? 0), 0);

  const openNew = () => setEditor({ mode: "new", value: newReturn(displayedRecordType, records) });

  const save = async (value) => {
    const returnNumber = String(value.number || value.returnNumber || "1");
    const totalAmount = Number(value.total || 0);
    const returnId = value.id || crypto.randomUUID();

    // Persist to MySQL database transactions table FIRST
    try {
      await transactionsDb.save({
        id: returnId,
        transactionType: "credit_note",
        type: "credit_note",
        documentNumber: returnNumber,
        transactionDate: value.date || new Date().toISOString().slice(0, 10),
        partyId: value.partyId || null,
        partyName: value.party || value.customerName || "Cash Sale",
        partyPhone: value.phone || value.customerPhone || null,
        subtotal: totalAmount,
        totalAmount,
        paidAmount: Number(value.received || 0),
        balanceAmount: Number(value.customerCreditAmount ?? value.balance ?? (totalAmount - Number(value.received || 0))),
        paymentMode: value.paymentType || "Cash",
        status: value.status || "Credit Available",
        items: (value.rows || []).map((r) => ({
          itemId: r.itemId || r.sourceItemId || null,
          itemName: r.item || r.name || "Item",
          quantity: Number(r.qty || 1),
          unitPrice: Number(r.price || r.rate || 0),
          totalAmount: Number(r.amount ?? calculateSaleReturnRow(r).amount ?? (Number(r.qty || 1) * Number(r.price || 0))),
        })),
        notes: value.notes || value.description || `Credit Note for Invoice ${value.invoiceNumber || ""}`,
        description: value.description || value.notes || "",
        terms: value.terms || "",
        // po_number is the legacy storage column exposed as linkedInvoiceId.
        // Store the stable transaction ID there; keep the human-readable number
        // separately so the credit-note table still shows the original invoice.
        linkedInvoiceId: value.invoiceId || null,
        poNumber: value.invoiceId || null,
        additionalFields: {
          ...asObject(value.additionalFields || value.additional_fields),
          ...(value.invoiceId ? { invoiceId: String(value.invoiceId) } : {}),
          ...(value.invoiceNumber ? { invoiceNumber: String(value.invoiceNumber) } : {}),
          ...(!value.sourceChallanId ? { sourceDocumentType: "sale_invoice" } : {}),
        },
      });
    } catch (e) {
      console.error("[CreditNote MySQL Save Error]", e?.message);
      toast.error(e.message || "Failed to save credit note to MySQL database.");
      return;
    }

    const result = saveSaleReturn({ ...value, id: returnId });
    setRecords((current) => value.id ? current.map((record) => record.id === result.id ? result : record) : [result, ...current]);
    toast.success("Credit note saved successfully.");

    // Auto-dispatch Meta WhatsApp transaction message if enabled in settings
    try {
      const currentSettings = getAppSettings();
      if (currentSettings.txnMsgSendToParty && currentSettings.txnMsgAutoSalesReturn) {
        const targetPhone = (value.phone || value.customerPhone || "").trim();
        if (targetPhone) {
          const msg = buildTransactionMessage({
            type: "salesReturn",
            number: result.number || result.returnNumber || result.id,
            amount: result.total || 0,
            balance: result.customerCreditAmount || 0,
            settings: currentSettings,
          });
          sendMetaWhatsAppMessage({ phone: targetPhone, message: msg }).catch(() => {});
        }
      }
    } catch {
      // Non-blocking
    }

    setEditor(null);
  };

  const openLinkedReturnEdit = async (record) => {
    if (Number(record.received || 0) > 0 || Number(record.adjustedAmount || 0) > 0) {
      toast.error("This return has already been refunded or applied to an invoice, so its quantity cannot be changed safely.");
      return;
    }
    const sourceReturnId = getLinkedReturnId(record);
    if (!record.sourceChallanId || !sourceReturnId) {
      toast.error("The linked delivery challan return reference is missing.");
      return;
    }
    try {
      const challans = await transactionsDb.listByType("delivery_challan", { throwOnError: true });
      const challan = challans.find((entry) => String(entry.id) === String(record.sourceChallanId));
      if (!challan) throw new Error("The source delivery challan could not be found in the database.");
      const challanFields = asObject(challan.additionalFields || challan.additional_fields);
      const challanRows = challan.rows?.length ? challan.rows : (challanFields.deliveryChallanRows || challan.items || []);
      let history = Array.isArray(challan.returnHistory) ? challan.returnHistory : challanFields.returnHistory;
      if (!Array.isArray(history)) { try { history = JSON.parse(history || "[]"); } catch { history = []; } }
      let returnEntry = history.find((entry) => String(entry.id) === sourceReturnId);
      if (!returnEntry && sourceReturnId === `legacy-full-return:${challan.id}`) {
        returnEntry = {
          id: sourceReturnId,
          returnNumber: `GR-${challan.number || challan.documentNumber || challan.id}`,
          returnDate: challan.date || challan.transactionDate || today(),
          notes: "Backfilled from a previously fully returned delivery challan",
          items: challanRows.map((row) => ({ rowId: row.id, itemId: row.itemId || row.sourceItemId || row.inventoryItemId, item: row.item || row.itemName || row.name, returnedQty: Number(row.returnedQty ?? row.qty ?? row.quantity ?? 0), unit: row.unit })),
        };
        history = [...history, returnEntry];
      }
      if (!returnEntry) throw new Error("The return history is missing from the source challan. Refresh the page and try again.");
      const historyItems = returnEntry.items || [];
      const usedHistoryItems = new Set();
      const rows = (record.rows || record.items || []).map((row, index) => {
        const prefix = `${sourceReturnId}:`;
        const suffix = String(row.id || "").startsWith(prefix) ? String(row.id).slice(prefix.length) : "";
        let linkedHistoryItem = historyItems.find((entry, entryIndex) => !usedHistoryItems.has(entryIndex) && suffix && String(entry.rowId || "") === suffix);
        let historyIndex = linkedHistoryItem ? historyItems.indexOf(linkedHistoryItem) : -1;
        if (!linkedHistoryItem && row.sourceRowId) {
          linkedHistoryItem = historyItems.find((entry, entryIndex) => !usedHistoryItems.has(entryIndex) && String(entry.rowId || "") === String(row.sourceRowId));
          historyIndex = linkedHistoryItem ? historyItems.indexOf(linkedHistoryItem) : -1;
        }
        if (!linkedHistoryItem && row.itemId) {
          linkedHistoryItem = historyItems.find((entry, entryIndex) => !usedHistoryItems.has(entryIndex)
            && String(entry.itemId || "") === String(row.itemId)
            && Number(entry.returnedQty ?? entry.qty ?? 0) === Number(row.qty ?? row.quantity ?? 0)
            && Number(entry.price ?? entry.unitPrice ?? 0) === Number(row.price ?? row.unitPrice ?? 0));
          historyIndex = linkedHistoryItem ? historyItems.indexOf(linkedHistoryItem) : -1;
        }
        if (!linkedHistoryItem && row.itemId) {
          linkedHistoryItem = historyItems.find((entry, entryIndex) => !usedHistoryItems.has(entryIndex) && String(entry.itemId || "") === String(row.itemId));
          historyIndex = linkedHistoryItem ? historyItems.indexOf(linkedHistoryItem) : -1;
        }
        if (!linkedHistoryItem) {
          linkedHistoryItem = historyItems.find((entry, entryIndex) => !usedHistoryItems.has(entryIndex) && String(entry.item || "").trim().toLowerCase() === String(row.item || row.itemName || "").trim().toLowerCase() && (!entry.unit || String(entry.unit).toLowerCase() === String(row.unit || "").toLowerCase()));
          historyIndex = linkedHistoryItem ? historyItems.indexOf(linkedHistoryItem) : -1;
        }
        if (!linkedHistoryItem && historyItems[index] && !usedHistoryItems.has(index)) { linkedHistoryItem = historyItems[index]; historyIndex = index; }
        if (!linkedHistoryItem) throw new Error(`Could not match returned item “${row.item || row.itemName || "Item"}” to its saved challan row.`);
        usedHistoryItems.add(historyIndex);
        const suffixRow = suffix && challanRows.some((source) => String(source.id) === suffix) ? suffix : "";
        const sourceRow = challanRows.find((source) => String(source.id) === String(linkedHistoryItem.rowId || suffixRow))
          || challanRows.find((source) => linkedHistoryItem.itemId && String(source.itemId || source.sourceItemId || source.inventoryItemId || "") === String(linkedHistoryItem.itemId))
          || challanRows.find((source) => String(source.item || source.itemName || source.name || "").trim().toLowerCase() === String(linkedHistoryItem.item || row.item || "").trim().toLowerCase() && (!linkedHistoryItem.unit || String(source.unit || "").toLowerCase() === String(linkedHistoryItem.unit).toLowerCase()));
        if (!sourceRow) throw new Error(`The source challan line for “${row.item || "Item"}” is missing.`);
        const dispatchedQty = Number(sourceRow.qty ?? sourceRow.quantity ?? 0);
        const alreadyReturned = Number(sourceRow.returnedQty || 0);
        const currentReturnQty = Number(linkedHistoryItem.returnedQty ?? linkedHistoryItem.qty ?? row.qty ?? 0);
        const maxQty = Math.max(0, dispatchedQty - Math.max(0, alreadyReturned - currentReturnQty));
        return {
          ...row,
          id: `edit-row-${index}-${crypto.randomUUID()}`,
          originalRowId: row.id,
          historyRowId: String(linkedHistoryItem.rowId || sourceRow.id),
          challanRowId: String(sourceRow.id),
          originalReturnQty: Number(linkedHistoryItem.returnedQty ?? linkedHistoryItem.qty ?? row.qty ?? 0),
          itemId: row.itemId || row.sourceItemId || linkedHistoryItem.itemId || sourceRow.itemId || sourceRow.sourceItemId || sourceRow.inventoryItemId || "",
          item: row.item || row.itemName || linkedHistoryItem.item || sourceRow.item || sourceRow.itemName || "Item",
          unit: row.unit || linkedHistoryItem.unit || sourceRow.unit || "PCS",
          dispatchedQty,
          maxQty,
          qty: String(row.qty ?? row.quantity ?? linkedHistoryItem.returnedQty ?? 0),
          price: String(row.price ?? row.unitPrice ?? linkedHistoryItem.price ?? sourceRow.price ?? sourceRow.unitPrice ?? 0),
          discount: String(row.discount ?? row.discountPercent ?? linkedHistoryItem.discount ?? sourceRow.discount ?? 0),
          tax: String(row.tax ?? row.taxRate ?? linkedHistoryItem.tax ?? sourceRow.tax ?? "NONE"),
          cess: Number(row.cess ?? linkedHistoryItem.cess ?? sourceRow.cess ?? 0),
          discountMode: "percent",
          discountAmount: "",
          priceMode: "Without Tax",
        };
      });
      if (!rows.length) throw new Error("This credit note has no returned item rows to edit.");
      const sourceStatus = String(challan.status || "").toLowerCase();
      if ((sourceStatus.includes("converted") && sourceStatus.includes("sale")) || challan.convertedSaleId || challan.convertedInvoiceId || challanFields.convertedSaleId || challanFields.convertedInvoiceId) {
        throw new Error("This challan has already been converted to a sale. Edit the sale invoice first; its linked return quantities cannot be changed independently.");
      }
      setLinkedReturnEditor({
        id: record.id,
        number: record.number,
        date: record.date || today(),
        notes: record.notes || record.description || returnEntry.notes || "",
        party: record.party || record.partyName || challan.party || challan.partyName || "",
        challanId: challan.id,
        challanNumber: challan.number || challan.documentNumber || record.sourceChallanNumber || "",
        sourceReturnId,
        returnNumber: returnEntry.returnNumber || record.number,
        rows,
        originalRecord: record,
      });
    } catch (error) {
      toast.error(error.message || "Could not open this linked return for editing.");
    }
  };

  const saveLinkedReturnEdit = async () => {
    const draft = linkedReturnEditor;
    if (!draft || linkedReturnSaving) return;
    const activeRows = draft.rows.filter((row) => Number(row.qty) > 0);
    if (!activeRows.length) { toast.error("Keep at least one returned item with a quantity greater than zero."); return; }
    for (const row of draft.rows) {
      const qty = Number(row.qty);
      if (!Number.isFinite(qty) || qty < 0 || qty > Number(row.maxQty) + 1e-9) {
        toast.error(`Return quantity for “${row.item}” must be between 0 and ${row.maxQty}.`);
        return;
      }
      if (!Number.isFinite(Number(row.price)) || Number(row.price) < 0 || !Number.isFinite(Number(row.discount)) || Number(row.discount) < 0 || Number(row.discount) > 100) {
        toast.error(`Check the price and discount entered for “${row.item}”.`);
        return;
      }
    }
    setLinkedReturnSaving(true);
    try {
      const challans = await transactionsDb.listByType("delivery_challan", { throwOnError: true });
      const challan = challans.find((entry) => String(entry.id) === String(draft.challanId));
      if (!challan) throw new Error("The linked delivery challan no longer exists.");
      const challanFields = asObject(challan.additionalFields || challan.additional_fields);
      let challanRows = challan.rows?.length ? challan.rows : (challanFields.deliveryChallanRows || challan.items || []);
      let history = Array.isArray(challan.returnHistory) ? challan.returnHistory : challanFields.returnHistory;
      if (!Array.isArray(history)) { try { history = JSON.parse(history || "[]"); } catch { history = []; } }
      let historyIndex = history.findIndex((entry) => String(entry.id) === String(draft.sourceReturnId));
      if (historyIndex < 0 && draft.sourceReturnId === `legacy-full-return:${challan.id}`) {
        const legacyEntry = {
          id: draft.sourceReturnId,
          returnNumber: `GR-${challan.number || challan.documentNumber || challan.id}`,
          returnDate: challan.date || challan.transactionDate || today(),
          notes: "Backfilled from a previously fully returned delivery challan",
          items: challanRows.map((row) => ({ rowId: row.id, itemId: row.itemId || row.sourceItemId || row.inventoryItemId, item: row.item || row.itemName || row.name, returnedQty: Number(row.returnedQty || row.qty || row.quantity || 0), unit: row.unit, price: row.price || row.unitPrice || 0, discount: row.discount || 0, tax: row.tax || "NONE", cess: row.cess || 0 })),
        };
        history = [...history, legacyEntry];
        challanRows = challanRows.map((row) => ({ ...row, returnedQty: Number(row.returnedQty || row.qty || row.quantity || 0) }));
        historyIndex = history.length - 1;
      }
      if (historyIndex < 0) throw new Error("The linked return was changed or removed. Refresh Credit Notes and try again.");
      const oldHistory = history[historyIndex];
      const oldHistoryItems = oldHistory.items || [];
      const newItems = activeRows.map((row) => {
        const source = oldHistoryItems.find((entry) => String(entry.rowId || "") === row.historyRowId || String(entry.rowId || "") === row.challanRowId)
          || oldHistoryItems.find((entry) => String(entry.itemId || "") === String(row.itemId || "") && String(entry.item || "").toLowerCase() === String(row.item).toLowerCase());
        if (!source) throw new Error(`Return history for “${row.item}” no longer matches the challan.`);
        return {
          ...source,
          rowId: row.challanRowId,
          itemId: row.itemId || source.itemId || null,
          item: row.item,
          returnedQty: Number(row.qty),
          unit: row.unit,
          price: Number(row.price),
          discount: Number(row.discount),
          tax: row.tax || "NONE",
          cess: Number(row.cess || 0),
        };
      });
      const oldQtyByRow = new Map();
      draft.rows.forEach((row) => { const key = String(row.challanRowId); oldQtyByRow.set(key, (oldQtyByRow.get(key) || 0) + Number(row.originalReturnQty || 0)); });
      const newQtyByRow = new Map();
      newItems.forEach((entry) => { const key = String(entry.rowId || ""); newQtyByRow.set(key, (newQtyByRow.get(key) || 0) + Number(entry.returnedQty || 0)); });
      const updatedRows = challanRows.map((row) => {
        const key = String(row.id || "");
        const updatedReturned = Number(row.returnedQty || 0) - (oldQtyByRow.get(key) || 0) + (newQtyByRow.get(key) || 0);
        const dispatched = Number(row.qty ?? row.quantity ?? 0);
        if (updatedReturned < -1e-9 || updatedReturned > dispatched + 1e-9) throw new Error(`Returned quantity for “${row.item || row.itemName || "Item"}” would exceed its dispatched quantity.`);
        return { ...row, returnedQty: Math.max(0, updatedReturned) };
      });
      const updatedHistoryEntry = { ...oldHistory, returnDate: draft.date || today(), notes: draft.notes || "", items: newItems };
      const updatedHistory = history.map((entry, index) => index === historyIndex ? updatedHistoryEntry : entry);
      const deliveredQty = updatedRows.reduce((sum, row) => sum + Number(row.qty ?? row.quantity ?? 0), 0);
      const returnedQty = updatedRows.reduce((sum, row) => sum + Number(row.returnedQty || 0), 0);
      const status = returnedQty <= 1e-9 ? "Open" : returnedQty >= deliveredQty - 1e-9 && deliveredQty > 0 ? "Fully Returned" : "Partially Returned";
      const total = activeRows.reduce((sum, row) => sum + calculateSaleReturnRow({ ...row, qty: Number(row.qty), price: Number(row.price), discount: Number(row.discount), discountPercent: Number(row.discount), discountMode: "percent", tax: row.tax || "NONE", taxRate: row.tax || "NONE", discountAmount: "" }).amount, 0);
      const creditRows = activeRows.map((row) => {
        const line = calculateSaleReturnRow({ ...row, qty: Number(row.qty), price: Number(row.price), discount: Number(row.discount), discountPercent: Number(row.discount), discountMode: "percent", tax: row.tax || "NONE", taxRate: row.tax || "NONE", discountAmount: "" });
        return {
          ...row,
          id: row.originalRowId || `${draft.sourceReturnId}:${row.challanRowId}`,
          sourceRowId: row.challanRowId,
          itemId: row.itemId || null,
          sourceItemId: row.itemId || null,
          item: row.item,
          qty: Number(row.qty),
          price: Number(row.price),
          discount: Number(row.discount),
          discountPercent: Number(row.discount),
          discountMode: "percent",
          discountAmount: 0,
          unit: row.unit,
          tax: row.tax || "NONE",
          taxRate: row.tax || "NONE",
          cess: Number(row.cess || 0),
          amount: line.amount,
          calculated: line,
          restockable: true,
        };
      });
      const updatedChallan = {
        ...challan,
        rows: updatedRows,
        status,
        returnHistory: updatedHistory,
        additionalFields: { ...challanFields, deliveryChallanRows: updatedRows, returnHistory: updatedHistory },
      };
      const oldRecord = draft.originalRecord;
      const creditFields = asObject(oldRecord.additionalFields || oldRecord.additional_fields);
      const updatedCreditNote = {
        ...oldRecord,
        id: oldRecord.id,
        type: "credit_note",
        transactionType: "credit_note",
        documentNumber: oldRecord.number || oldRecord.documentNumber,
        transactionDate: draft.date || today(),
        partyId: oldRecord.partyId || challan.partyId || null,
        partyName: oldRecord.party || oldRecord.partyName || challan.party || challan.partyName || "Cash Sale",
        partyPhone: oldRecord.phone || oldRecord.partyPhone || challan.phone || challan.partyPhone || null,
        subtotal: total,
        totalAmount: total,
        paidAmount: 0,
        balanceAmount: total,
        paymentMode: "Credit",
        status: "Customer Credit",
        items: creditRows.map((row) => ({ itemId: row.itemId, itemName: row.item, quantity: row.qty, unit: row.unit, unitPrice: row.price, discountPercent: row.discount, discountAmount: row.calculated.discount, taxRate: taxPercent(row.tax), taxAmount: row.calculated.tax, cessAmount: row.calculated.cess, totalAmount: row.amount })),
        rows: creditRows,
        notes: draft.notes || `Goods return from Delivery Challan ${draft.challanNumber}`,
        description: draft.notes || "Goods returned from delivery challan",
        poNumber: draft.challanNumber,
        additionalFields: { ...creditFields, sourceDocumentType: "delivery_challan", sourceChallanId: challan.id, sourceChallanNumber: draft.challanNumber, sourceReturnId: draft.sourceReturnId, customerCreditAmount: total, returnedGoods: true },
      };
      const toTransactionPayload = (entry, isCreditNote) => ({
        ...entry,
        id: entry.id,
        transactionType: isCreditNote ? "credit_note" : "delivery_challan",
        type: isCreditNote ? "credit_note" : "delivery_challan",
        documentNumber: entry.documentNumber || entry.number,
        transactionDate: entry.transactionDate || entry.date,
        partyName: entry.partyName || entry.party,
        partyPhone: entry.partyPhone || entry.phone || "",
        totalAmount: Number(entry.totalAmount ?? entry.total ?? 0),
        items: isCreditNote ? (entry.items?.length ? entry.items : (entry.rows || []).map((row) => ({ ...row, itemName: row.item || row.itemName, quantity: Number(row.qty ?? row.quantity ?? 0), unitPrice: Number(row.price ?? row.unitPrice ?? 0), totalAmount: Number(row.totalAmount ?? row.amount ?? 0) }))) : (entry.rows || []).map((row) => ({ ...row, itemName: row.item || row.itemName, quantity: Number(row.qty ?? row.quantity ?? 0), unitPrice: Number(row.price ?? row.unitPrice ?? 0), totalAmount: Number(row.totalAmount ?? row.amount ?? 0) })),
      });
      const originalCreditPayload = toTransactionPayload(oldRecord, true);
      await transactionsDb.save(toTransactionPayload(updatedCreditNote, true));
      try {
        await transactionsDb.save(toTransactionPayload(updatedChallan, false));
      } catch (challanSaveError) {
        try {
          await transactionsDb.save(originalCreditPayload);
        } catch (rollbackError) {
          throw new AggregateError([challanSaveError, rollbackError], `The credit note saved but its challan update failed, and automatic rollback also failed: ${rollbackError.message}. Contact support before editing this return again.`, { cause: rollbackError });
        }
        throw challanSaveError;
      }
      let stockRefreshWarning = "";
      try { await itemsDb.listAll({ throwOnError: true }); }
      catch (error) { stockRefreshWarning = ` The database saved the stock change, but this screen could not refresh inventory: ${error.message}`; }
      const normalizedCredit = {
        ...oldRecord,
        ...updatedCreditNote,
        type: "Credit Note",
        number: updatedCreditNote.documentNumber,
        date: updatedCreditNote.transactionDate,
        party: updatedCreditNote.partyName,
        phone: updatedCreditNote.partyPhone,
        sourceChallanId: challan.id,
        sourceChallanNumber: draft.challanNumber,
        sourceReturnId: draft.sourceReturnId,
        invoiceNumber: `Challan #${draft.challanNumber}`,
        total,
        received: 0,
        customerCreditAmount: total,
        balance: total,
        rows: creditRows,
      };
      const nextRecords = records.map((record) => String(record.id) === String(normalizedCredit.id) ? normalizedCredit : record);
      writeTransactionCollection(saleReturnsStorageKey, nextRecords);
      setRecords(nextRecords);
      try {
        const nextChallans = challans.map((entry) => String(entry.id) === String(updatedChallan.id) ? { ...entry, ...updatedChallan } : entry);
        writeTransactionCollection("ledgerly:deliveryChallans.v1", nextChallans);
      } catch {}
      setLinkedReturnEditor(null);
      toast.success(`Credit Note and Delivery Challan updated. Inventory stock was recalculated.${stockRefreshWarning}`);
    } catch (error) {
      toast.error(error.message || "Could not update the linked return.");
    } finally {
      setLinkedReturnSaving(false);
    }
  };

  const runAction = async (action, record) => {
    setMenuId("");
    if (action === "Mark Refunded") {
      try {
        const total = Number(record.total || 0);
        const token = window.localStorage.getItem("usk_auth_token") || "";
        const res = await fetch(`/api/transactions/${encodeURIComponent(record.id)}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            ...record,
            id: record.id,
            transactionType: "credit_note",
            totalAmount: total,
            paidAmount: total,
            balanceAmount: 0,
            paymentStatus: "Refunded",
            status: "Refunded",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.success === false) {
          throw new Error(data.message || "Could not mark credit note as refunded.");
        }
        setRefreshTrigger((t) => t + 1);
        window.dispatchEvent(new CustomEvent("usk:business-data-changed"));
        toast.success(`Credit Note ${record.number || ""} marked as Refunded.`);
      } catch (err) {
        toast.error(err?.message || "Could not mark credit note as refunded.");
      }
      return;
    }
    if (action === "View") setEditor({ mode: "view", value: record });
    if (action === "Edit" && record.sourceChallanId) await openLinkedReturnEdit(record);
    if (action === "Edit" && !record.sourceChallanId) setEditor({ mode: "edit", value: resolveInvoiceReference(record) });
    if (action === "Print") printCreditNote(record);
    if (action === "Cancel") {
      setConfirmModal({
        isOpen: true,
        title: `Cancel ${record.type}`,
        message: `Cancel ${record.type} ${record.number}? Linked stock and balance effects will be reversed.`,
        confirmText: "Cancel Return",
        confirmColor: "red",
        onConfirm: async () => {
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
          try {
            await transactionsDb.remove(record.id);
            const next = cancelSaleReturn(record.id);
            setRecords((current) => current.map((entry) => entry.id === next.id ? next : entry));
            toast.success(`${record.type} ${record.number} cancelled`);
          } catch (error) {
            console.error("[CreditNote MySQL Cancel Error]", error?.message);
            toast.error(`Could not cancel ${record.type}: ${error.message}`);
          }
        },
      });
    }
  };

  const handleOpenRow = (record) => {
    const type = record.type;
    if (type === "Credit Note" || type === "Sale Return") {
      setEditor({ mode: "view", value: record.raw || record });
    } else if (type === "Purchase (Job Work)") {
      setJobWorkEditor(record.raw || record);
    } else if (type === "Debit Note") {
      navigate("/purchase-expense/purchase-return-debit-note");
    } else if (type === "Sale Order") {
      navigate("/sales/sale-order");
    } else if (type === "Purchase Order") {
      navigate("/purchase-expense/purchase-order");
    } else if (type === "Estimate") {
      navigate("/sales/estimate-quotation");
    } else if (type === "Proforma Invoice") {
      navigate("/sales/proforma-invoice");
    } else if (type === "Delivery Challan") {
      navigate("/sales/delivery-challan");
    } else if (type === "Expense") {
      navigate("/purchase-expense/expenses");
    } else if (type === "Payment-In") {
      navigate("/sales/payment-in");
    } else if (type === "Payment-Out") {
      navigate("/purchase-expense/payment-out");
    } else if (type === "Purchase") {
      navigate("/purchase-expense/purchase-bills");
    } else if (type === "Sale" || type === "Sale (Cancelled)") {
      navigate("/sales/sale-invoices");
    } else if (type.startsWith("Party to Party")) {
      navigate("/parties/party-details");
    } else {
      setViewDetailModal(record);
    }
  };

  const exportExcel = () => {
    const workbook = XLSX.utils.book_new();
    const data = visibleTransactions.map((record) => ({
      Date: record.date,
      Type: record.type || displayedRecordType,
      Reference: record.number,
      Party: record.party || record.partyName,
      Total: record.total,
      "Received / Paid": record.received,
      Balance: record.balance ?? record.customerCreditAmount,
      Status: record.status,
    }));
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(data), "Transactions");
    XLSX.writeFile(workbook, `Transactions_${displayedRecordType.replace(/\s+/g, "_")}_${today()}.xlsx`);
  };

  const changeDatePreset = (preset) => {
    setDatePreset(preset);
    if (preset === "All time") { setFromDate(""); setToDate(""); }
    else if (preset === "Today") { setFromDate(today()); setToDate(today()); }
    else { setFromDate(`${today().slice(0, 7)}-01`); setToDate(today()); }
  };

  return <main className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto bg-slate-100 p-3 text-slate-800 sm:p-5">
    {loadError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not load saved sales returns: {loadError}</div>}
    {displayedRecordType === "Credit Note" && creditNoteLoadError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not refresh Credit Notes from the database: {creditNoteLoadError} Showing any previously loaded records.</div>}
    {displayedRecordType !== "Credit Note" && transactionLoad.error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">Could not load transactions: {transactionLoad.error}</div>}
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-5 shadow-sm sm:px-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">Transactions</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">{displayedRecordType === "Credit Note" ? "Sales Return / Credit Note" : `${displayedRecordType} Transactions`}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {displayedRecordType === "Credit Note"
            ? "Record returned goods and apply or refund the customer credit."
            : `Track, filter, and inspect verified ${displayedRecordType} business records.`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {displayedRecordType === "Credit Note" && <Button onClick={openNew} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Credit Note</Button>}
        {displayedRecordType === "Debit Note" && <Button onClick={() => navigate("/purchase-expense/purchase-return-debit-note")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Debit Note</Button>}
        {displayedRecordType === "Purchase (Job Work)" && <Button onClick={() => setJobWorkEditor({})} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Record Job Work</Button>}
        {displayedRecordType === "Sale" && <Button onClick={() => navigate("/sales/sale-invoices/new")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Sale</Button>}
        {displayedRecordType === "Purchase" && <Button onClick={() => navigate("/purchase-expense/purchase-bills/new")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Purchase</Button>}
        {displayedRecordType === "Payment-In" && <Button onClick={() => navigate("/sales/payment-in")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Payment-In</Button>}
        {displayedRecordType === "Payment-Out" && <Button onClick={() => navigate("/purchase-expense/payment-out")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Payment-Out</Button>}
        {displayedRecordType === "Expense" && <Button onClick={() => navigate("/purchase-expense/expenses")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Expense</Button>}
        {displayedRecordType === "Sale Order" && <Button onClick={() => navigate("/sales/sale-order")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Sale Order</Button>}
        {displayedRecordType === "Purchase Order" && <Button onClick={() => navigate("/purchase-expense/purchase-order")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Purchase Order</Button>}
        {displayedRecordType === "Estimate" && <Button onClick={() => navigate("/sales/estimate-quotation")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Estimate</Button>}
        {displayedRecordType === "Proforma Invoice" && <Button onClick={() => navigate("/sales/proforma-invoice")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Proforma</Button>}
        {displayedRecordType === "Delivery Challan" && <Button onClick={() => navigate("/sales/delivery-challan")} className="h-11 rounded-lg bg-blue-700 px-5 font-semibold text-white hover:bg-blue-800"><FiPlus/> Add Challan</Button>}
      </div>
    </header>

    <Card className="shrink-0 p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[180px_1fr_1fr_200px_200px]">
        <label className="text-xs font-semibold text-slate-500">TRANSACTION TYPE<select value={displayedRecordType} onChange={(event) => setRecordType(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800">{saleReturnTransactionTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-500">DATE RANGE<select value={datePreset} onChange={(event) => changeDatePreset(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800"><option>This Month</option><option>Today</option><option>All time</option><option>Custom</option></select></label>
        <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold text-slate-500">FROM<input aria-label="From date" type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setDatePreset("Custom"); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-2 text-sm"/></label><label className="text-xs font-semibold text-slate-500">TO<input aria-label="To date" type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setDatePreset("Custom"); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-2 text-sm"/></label></div>
        <label className="text-xs font-semibold text-slate-500">PARTY<select value={customerFilter} onChange={(event) => setCustomerFilter(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800"><option>All customers</option>{partyNames.map((party) => <option key={party}>{party}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-500">STATUS<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800"><option>All statuses</option>{transactionStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
      </div>
    </Card>

    <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
        <label className="relative w-full max-w-md"><FiSearch className="absolute left-3 top-3 text-slate-400"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference, party or transaction" className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm outline-none focus:border-blue-500"/></label>
        <div className="flex items-center gap-2"><Button onClick={exportExcel} className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-700">Export</Button><Button onClick={() => setPrintModalOpen(true)} className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-700"><FiPrinter/> Print list</Button></div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr>{(displayedRecordType === "Credit Note" ? ["Credit Note No.", "Date", "Customer", "Original invoice", "Total amount", "Refunded", "Adjusted / credit", "Status", "Actions"] : ["Date", "Transaction Type", "Reference No.", "Party", "Total", "Received / Paid", "Balance", "Status", "Actions"]).map((label) => <th key={label} className="border-b border-slate-200 px-4 py-3">{label}</th>)}</tr></thead>
          <tbody>{visibleTransactions.map((record) => displayedRecordType === "Credit Note" ? <tr key={record.id} className="border-b border-slate-100 hover:bg-blue-50/60"><td className="px-4 py-3 font-semibold text-slate-900">{record.number}</td><td className="px-4 py-3 text-slate-600">{dateLabel(record.date)}</td><td className="px-4 py-3 text-slate-700">{record.party || "—"}</td><td className="px-4 py-3 text-slate-700">{record.invoiceNumber || "—"}</td><td className="px-4 py-3 text-right font-semibold">{money(record.total)}</td><td className="px-4 py-3 text-right">{money(record.received)}</td><td className="px-4 py-3 text-right">{money(Number(record.adjustedAmount || 0) + Number(record.customerCreditAmount || 0))}</td><td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${record.cancelled ? "bg-slate-100 text-slate-500" : record.status === "Refunded" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>{record.cancelled ? "Cancelled" : record.status || "Customer Credit"}</span></td><td className="relative px-4 py-3"><button type="button" aria-label={`Actions for Credit Note ${record.number}`} onClick={() => setMenuId(menuId === record.id ? "" : record.id)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100"><FiMoreHorizontal/></button>{menuId === record.id && <div className="absolute right-4 top-12 z-30 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl">{["View", ...(!record.cancelled ? [...(!record.sourceChallanId || (Number(record.received || 0) <= 0 && Number(record.adjustedAmount || 0) <= 0) ? ["Edit"] : []), ...(record.status !== "Refunded" && Number(record.total || 0) > Number(record.received || 0) ? ["Mark Refunded"] : []), "Print", "Cancel"] : ["Print"])].map((action) => <button key={action} type="button" onClick={() => runAction(action, record)} className="block w-full rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">{action}</button>)}</div>}</td></tr> : <tr key={record.id} className="border-b border-slate-100 hover:bg-blue-50/60"><td className="px-4 py-3 text-slate-600">{dateLabel(record.date)}</td><td className="px-4 py-3 font-medium">{record.type}</td><td className="px-4 py-3">{record.number}</td><td className="px-4 py-3">{record.party}</td><td className="px-4 py-3 text-right">{money(record.total)}</td><td className="px-4 py-3 text-right">{money(record.received)}</td><td className="px-4 py-3 text-right">{money(record.balance)}</td><td className="px-4 py-3"><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${record.status === "Paid" || record.status === "Settled" || record.status === "Completed" ? "bg-emerald-50 text-emerald-700" : record.status === "Cancelled" ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-700"}`}>{record.status}</span></td><td className="px-4 py-3"><button type="button" onClick={() => handleOpenRow(record)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">{record.type === "Purchase (Job Work)" ? "Edit / Update" : "Open"}</button></td></tr>)}</tbody>
        </table>
        {!visibleTransactions.length && <div className="flex min-h-64 flex-col items-center justify-center px-5 py-12 text-center"><div className="grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-blue-700"><FiCalendar size={22}/></div><h2 className="mt-4 font-semibold text-slate-900">No data is available for {displayedRecordType}.</h2><p className="mt-1 max-w-md text-sm text-slate-500">Saved records from the matching USV modules will appear here.</p>{displayedRecordType === "Credit Note" && <Button onClick={openNew} className="mt-4 h-10 rounded-lg bg-blue-700 px-4 text-white"><FiPlus/> Add Credit Note</Button>}</div>}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm sm:px-5"><span className="text-slate-600">{visibleTransactions.length} record{visibleTransactions.length === 1 ? "" : "s"}</span><div className="flex gap-6"><span className="text-slate-600">Total amount <b className="ml-1 text-slate-900">{money(totalSum)}</b></span><span className="text-slate-600">Balance <b className="ml-1 text-slate-900">{money(balanceSum)}</b></span></div></footer>
    </Card>

    {editor && <CreditNoteEditor value={editor.value} mode={editor.mode} records={records} parties={allParties} invoices={allInvoices} onChange={(value) => setEditor((current) => ({ ...current, value }))} onClose={() => setEditor(null)} onSave={save}/>}
    {linkedReturnEditor && <ChallanReturnEditModal value={linkedReturnEditor} onChange={setLinkedReturnEditor} onClose={() => setLinkedReturnEditor(null)} onSave={saveLinkedReturnEdit} saving={linkedReturnSaving}/>}
    {jobWorkEditor && <PurchaseJobWorkEditor initial={jobWorkEditor.id ? jobWorkEditor : null} parties={parties} items={inventoryItems} onClose={() => setJobWorkEditor(null)} onSave={() => setJobWorkEditor(null)}/>}
    {viewDetailModal && <ViewTransactionModal record={viewDetailModal} onClose={() => setViewDetailModal(null)}/>}
    <ReportPrintPreviewModal
      isOpen={printModalOpen}
      onClose={() => setPrintModalOpen(false)}
      title={`${displayedRecordType} Transactions Report`}
      dateFrom={fromDate}
      dateTo={toDate}
      user="All Users"
      records={visibleTransactions.map((record) => ({
        ...record,
        date: record.date,
        invoiceNumber: record.number,
        customer: record.party,
        paymentType: record.type || displayedRecordType,
        totalAmount: record.total,
        receivedAmount: record.received,
        balanceAmount: record.balance,
        status: record.status,
        form: {
          invoiceNumber: record.number,
          customer: record.party,
          invoiceDate: record.date,
          paymentType: record.type || displayedRecordType,
        },
        rows: record.rows || [],
      }))}
      totalLabel="Total Amount:"
      totalAmount={totalSum}
    />
    <ConfirmModal
      isOpen={confirmModal.isOpen}
      title={confirmModal.title}
      message={confirmModal.message}
      confirmText={confirmModal.confirmText}
      confirmColor={confirmModal.confirmColor}
      onConfirm={confirmModal.onConfirm}
      onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
    />
  </main>;
}
