import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FiCalendar, FiCamera, FiChevronDown, FiFilter, FiMoreVertical, FiPlus, FiPrinter, FiSearch, FiTrash2, FiX } from "react-icons/fi";
import Button from "../../components/Common/Button";
import Card from "../../components/Common/Card";
import ImageAttachmentPreview from "../../components/Common/ImageAttachmentPreview.jsx";
import { transactionsApi } from "../../services/apiClient.js";
import { getParties } from "../../services/partiesStorage";
import { getSaleInvoices } from "../../services/salesStorage";
import { getPaymentIns, savePaymentIns } from "../../services/transactionRepository.js";
import { transactionsDb } from "../../services/databaseRepository.js";
import { getAppSettings } from "../../services/appSettingsStorage.js";
import {
  buildTransactionMessage,
  sendMetaWhatsAppMessage,
} from "../../services/transactionMessageService.js";
import {
  buildUnifiedDocumentHtml,
  openPrintWindow,
} from "../../services/unifiedPrintService.js";
import { toast, ConfirmModal } from "../../components/Common/Toast.jsx";
import ReportPrintPreviewModal from "../../components/Common/ReportPrintPreviewModal";
import { notifyBusinessDataChanged } from "../../services/businessDataChanged.js";
import { calculateInvoiceSettlement } from "../../services/partyBalances.js";
import { shareDocumentDetails } from "../../utils/shareDocument.js";
import { normalizePaymentType, paymentTypes } from "../../constants/salesData.js";
import PaymentMethodDetails from "../../components/Common/PaymentMethodDetails.jsx";
import { listBankAccounts } from "../../services/bankAccounts.js";

const money = (value) => value == null ? "Unavailable" : `₹ ${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const toIsoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => toIsoDate(new Date());
const formatDate = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB") : "—";
const blankPayment = () => ({ id: crypto.randomUUID(), type: "Cash", amount: "", reference: "", chequeDate: "" });

function PaymentLinkModal({ isOpen, onClose, partyName, partyId, paymentAmount, currentLinkedId, currentPaymentId, onLink }) {
  const [selectedId, setSelectedId] = useState(currentLinkedId || "");
  const [invoices, setInvoices] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedId(String(currentLinkedId || ""));
    const all = getSaleInvoices();
    const pName = String(partyName || "").trim().toLowerCase();
    const pId = String(partyId || "").trim();
    const otherPayments = getPaymentIns().filter((payment) => String(payment.id) !== String(currentPaymentId || ""));
    const filtered = all
      .filter((inv) => {
        const invParty = String(inv.partyName || inv.customer || inv.form?.customer || "").trim().toLowerCase();
        const invPartyId = String(inv.partyId || inv.form?.partyId || "").trim();
        return (pName && invParty === pName) || (pId && invPartyId === pId);
      })
      .map((inv) => {
        const total = Number(inv.totals?.finalTotal ?? inv.totalAmount ?? inv.total ?? 0);
        const settlement = calculateInvoiceSettlement(inv, { kind: "sale", payments: otherPayments });
        const paid = settlement.paid;
        const due = settlement.outstanding;
        return {
          id: String(inv.id),
          number: inv.invoiceNumber || inv.form?.invoiceNumber || inv.number || "INV-—",
          date: inv.invoiceDate || inv.date || inv.createdAt,
          total,
          paid,
          due,
        };
      })
      .filter((invoice) => invoice.due > 0.009);
    setInvoices(filtered);
    setSelectedId(filtered.some((invoice) => invoice.id === String(currentLinkedId || "")) ? String(currentLinkedId) : "");
  }, [isOpen, partyName, partyId, currentLinkedId, currentPaymentId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Link Payment to Sale Invoice</h3>
            <p className="text-xs text-slate-500">Party: <span className="font-semibold text-slate-700">{partyName || "No party selected"}</span> · Receipt Amount: <span className="font-semibold text-emerald-600">{money(paymentAmount)}</span></p>
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><FiX className="h-5 w-5" /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {!partyName ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800">
              Please select a party in the payment form first.
            </div>
          ) : !invoices.length ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              <p className="font-medium">No unpaid sale invoices found for {partyName}.</p>
              <p className="mt-1 text-xs text-slate-400">Only invoices with a balance due can be linked to this receipt.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Select an unpaid invoice. The receipt applies up to its remaining balance:</span>
                {selectedId && (
                  <button type="button" onClick={() => setSelectedId("")} className="font-semibold text-rose-600 hover:underline">
                    Clear Selection
                  </button>
                )}
              </div>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-10 text-center"></th>
                      <th className="p-3">Invoice No.</th>
                      <th className="p-3">Date</th>
                      <th className="p-3 text-right">Total</th>
                      <th className="p-3 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.map((inv) => {
                      const isSelected = selectedId === inv.id;
                      return (
                        <tr
                          key={inv.id}
                          onClick={() => setSelectedId(inv.id)}
                          className={`cursor-pointer transition hover:bg-blue-50/60 ${isSelected ? "bg-blue-50 font-medium text-blue-900" : ""}`}
                        >
                          <td className="p-3 text-center">
                            <input
                              type="radio"
                              name="linkedInvoice"
                              checked={isSelected}
                              onChange={() => setSelectedId(inv.id)}
                              className="h-4 w-4 text-blue-600"
                            />
                          </td>
                          <td className="p-3 font-semibold">{inv.number}</td>
                          <td className="p-3 text-slate-500">{formatDate(inv.date)}</td>
                          <td className="p-3 text-right">{money(inv.total)}</td>
                          <td className="p-3 text-right font-bold text-rose-600">{money(inv.due)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
          <Button onClick={onClose} className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-100">
            Cancel
          </Button>
          <div className="flex gap-2">
            {currentLinkedId && (
              <Button
                onClick={() => {
                  onLink("", "");
                  onClose();
                }}
                className="bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100"
              >
                Unlink Current
              </Button>
            )}
            <Button
                onClick={() => {
                const found = invoices.find((inv) => inv.id === selectedId);
                  onLink(selectedId, found?.number || "", found?.due || 0);
                onClose();
              }}
                disabled={!selectedId}
                className="bg-blue-600 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Apply Link
            </Button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function normalizePayment(entry) {
  if (!entry) return entry;
  const additionalFields = typeof entry.additionalFields === "string"
    ? (() => { try { return JSON.parse(entry.additionalFields); } catch { return {}; } })()
    : (entry.additionalFields || {});
  const rawPayments = Array.isArray(entry.payments) && entry.payments.length > 0
    ? entry.payments
    : null;

  const payments = rawPayments
    ? rawPayments.map((p) => ({
        ...p,
        id: p.id || crypto.randomUUID(),
        type: normalizePaymentType(p.type),
        amount: String(p.amount || ""),
        reference: p.reference || "",
        chequeDate: p.chequeDate || "",
      }))
    : [
        {
          id: crypto.randomUUID(),
          type: normalizePaymentType(entry.paymentType || entry.paymentMode || "Cash"),
          amount: String(entry.amount || entry.totalAmount || entry.paidAmount || ""),
          reference: entry.reference || "",
          chequeDate: entry.chequeDate || "",
        },
      ];

  return {
    ...entry,
    id: entry.id,
    number: entry.number || entry.documentNumber || entry.refNo || "",
    partyName: entry.partyName || entry.party || entry.customer || entry.customerName || "",
    partyId: entry.partyId || "",
    date: entry.date || entry.transactionDate || today(),
    amount: Number(entry.amount ?? entry.totalAmount ?? 0),
    received: Number(entry.received ?? entry.paidAmount ?? entry.amount ?? 0),
    description: entry.description || entry.notes || "",
    imageUrl: entry.imageUrl || entry.image_url || entry.image || "",
    imageName: entry.imageName || entry.image_name || "",
    ...((entry.allocations || additionalFields.allocations) ? { allocations: entry.allocations || additionalFields.allocations } : {}),
    ...((entry.appliedAmount != null || additionalFields.appliedAmount != null) ? { appliedAmount: Number(entry.appliedAmount ?? additionalFields.appliedAmount) } : {}),
    ...((entry.unallocatedAmount != null || additionalFields.unallocatedAmount != null) ? { unallocatedAmount: Number(entry.unallocatedAmount ?? additionalFields.unallocatedAmount) } : {}),
    ...((entry.invoiceDueBefore != null || additionalFields.invoiceDueBefore != null) ? { invoiceDueBefore: Number(entry.invoiceDueBefore ?? additionalFields.invoiceDueBefore) } : {}),
    ...((entry.advanceReceiptId || additionalFields.advanceReceiptId) ? { advanceReceiptId: entry.advanceReceiptId || additionalFields.advanceReceiptId } : {}),
    ...((entry.splitFromReceiptId || additionalFields.splitFromReceiptId) ? { splitFromReceiptId: entry.splitFromReceiptId || additionalFields.splitFromReceiptId } : {}),
    ...(entry.advanceReceiptNumber || additionalFields.advanceReceiptNumber ? { advanceReceiptNumber: entry.advanceReceiptNumber || additionalFields.advanceReceiptNumber } : {}),
    payments,
  };
}

function paymentApplication(entry, allReceipts) {
  const total = Math.max(0, Number(entry?.received ?? entry?.amount ?? 0) || 0);
  const fields = typeof entry?.additionalFields === "string"
    ? (() => { try { return JSON.parse(entry.additionalFields); } catch { return {}; } })()
    : (entry?.additionalFields || {});
  const explicitApplied = entry?.appliedAmount ?? fields.appliedAmount;
  const linkedId = entry?.linkedInvoiceId || entry?.invoiceId || "";
  if (!linkedId) return { applied: 0, advance: total };

  const invoice = getSaleInvoices().find((sale) => String(sale.id) === String(linkedId));
  if (!invoice) {
    const applied = Math.min(total, Math.max(0, Number(explicitApplied) || 0));
    return { applied, advance: Math.max(0, total - applied) };
  }

  const otherReceipts = allReceipts.filter((receipt) => String(receipt.id) !== String(entry.id));
  const due = calculateInvoiceSettlement(invoice, { kind: "sale", payments: otherReceipts }).outstanding;
  const applied = Math.min(total, due, explicitApplied == null ? due : Math.max(0, Number(explicitApplied) || 0));
  return { applied, advance: Math.max(0, total - applied) };
}

function splitPaymentMethods(payments = [], appliedTotal = 0) {
  let remainingApplied = Math.max(0, Number(appliedTotal) || 0);
  const applied = [];
  const advance = [];
  payments.forEach((payment) => {
    const amount = Math.max(0, Number(payment.amount) || 0);
    const appliedAmount = Math.min(amount, remainingApplied);
    const advanceAmount = Math.max(0, amount - appliedAmount);
    remainingApplied = Math.max(0, remainingApplied - appliedAmount);
    if (appliedAmount > 0) applied.push({ ...payment, id: crypto.randomUUID(), amount: String(appliedAmount) });
    if (advanceAmount > 0) advance.push({ ...payment, id: crypto.randomUUID(), amount: String(advanceAmount) });
  });
  return { applied, advance };
}

function toPaymentTransaction(record) {
  const amount = Number(record.amount || 0);
  return {
    ...record,
    transactionType: "payment_in",
    type: "payment_in",
    documentNumber: String(record.number || "").trim(),
    number: String(record.number || "").trim(),
    transactionDate: record.date || today(),
    date: record.date || today(),
    partyId: record.partyId || null,
    partyName: record.partyName,
    totalAmount: amount,
    subtotal: amount,
    paidAmount: amount,
    receivedAmount: amount,
    balanceAmount: 0,
    paymentMode: record.paymentType || "Cash",
    paymentType: record.paymentType || "Cash",
    notes: record.description || "",
    description: record.description || "",
    image: record.imageUrl || "",
    imageUrl: record.imageUrl || "",
    imageName: record.imageName || "",
    files: { image: record.imageUrl || "", imageName: record.imageName || "" },
    additionalFields: {
      ...(record.additionalFields && typeof record.additionalFields === "object" ? record.additionalFields : {}),
      allocations: record.allocations || [],
      appliedAmount: Number(record.appliedAmount || 0),
      unallocatedAmount: Number(record.unallocatedAmount || 0),
      invoiceDueBefore: record.invoiceDueBefore ?? null,
      invoiceBalanceAfter: Number(record.invoiceBalanceAfter || 0),
      splitFromReceiptId: record.splitFromReceiptId || null,
      advanceReceiptId: record.advanceReceiptId || null,
      advanceReceiptNumber: record.advanceReceiptNumber || null,
      splitGrossAmount: record.splitGrossAmount ?? null,
      splitGrossPayments: record.splitGrossPayments || null,
    },
    linkedInvoiceId: record.linkedInvoiceId || null,
    payments: record.payments || [],
  };
}

async function splitExistingLinkedOverpayments(receipts) {
  let rows = [...receipts];
  for (const entry of receipts) {
    const linkedId = entry?.linkedInvoiceId || entry?.invoiceId;
    if (!linkedId) continue;
    const existingAdvance = entry.advanceReceiptId
      ? rows.find((receipt) => String(receipt.id) === String(entry.advanceReceiptId))
      : null;
    if (existingAdvance) continue;

    const invoice = getSaleInvoices().find((sale) => String(sale.id) === String(linkedId));
    const grossAmount = Math.max(0, Number(entry.received ?? entry.amount ?? 0) || 0);
    if (!invoice || grossAmount <= 0) continue;
    const otherReceipts = rows.filter((receipt) => String(receipt.id) !== String(entry.id));
    const due = calculateInvoiceSettlement(invoice, { kind: "sale", payments: otherReceipts }).outstanding;
    const appliedAmount = Math.min(grossAmount, due);
    const advanceAmount = Math.max(0, grossAmount - appliedAmount);
    if (advanceAmount <= 0.009) continue;

    const now = new Date().toISOString();
    const paymentMethods = splitPaymentMethods(entry.payments || [], appliedAmount);
    const advanceId = entry.advanceReceiptId || `${entry.id}-advance`;
    const advanceNumber = entry.advanceReceiptNumber || `${entry.number || "Receipt"}-ADV`;
    const linkedReceipt = {
      ...entry,
      amount: appliedAmount,
      received: appliedAmount,
      payments: paymentMethods.applied,
      allocations: [{ invoiceId: String(invoice.id), amount: appliedAmount }],
      appliedAmount,
      unallocatedAmount: 0,
      invoiceDueBefore: due,
      invoiceBalanceAfter: Math.max(0, due - appliedAmount),
      advanceReceiptId: advanceId,
      advanceReceiptNumber: advanceNumber,
      status: "Used",
      updatedAt: now,
    };
    const advanceReceipt = {
      id: advanceId,
      number: advanceNumber,
      date: entry.date || today(),
      partyId: entry.partyId || "",
      partyName: entry.partyName,
      amount: advanceAmount,
      received: advanceAmount,
      payments: paymentMethods.advance,
      paymentType: entry.paymentType || "Cash",
      status: "Unused",
      description: `Customer advance remaining from Payment-In ${entry.number || ""}`.trim(),
      linkedInvoiceId: "",
      allocations: [],
      appliedAmount: 0,
      unallocatedAmount: advanceAmount,
      invoiceDueBefore: null,
      invoiceBalanceAfter: 0,
      splitFromReceiptId: entry.id,
      imageUrl: "",
      imageName: "",
      firm: entry.firm || "My Company",
      user: entry.user || "You",
      createdAt: entry.createdAt || now,
      updatedAt: now,
      history: [{ action: "Created as customer advance", at: now }],
    };

    try {
      await transactionsDb.save(toPaymentTransaction(linkedReceipt));
      await transactionsDb.save(toPaymentTransaction(advanceReceipt));
      rows = rows.filter((receipt) => String(receipt.id) !== String(entry.id));
      rows.unshift(advanceReceipt, linkedReceipt);
    } catch (error) {
      console.error("[PaymentIn Split Migration Error]", error?.message);
    }
  }
  return rows;
}

function readPayments() {
  try {
    const list = getPaymentIns();
    return Array.isArray(list) ? list.map(normalizePayment) : [];
  } catch {
    return [];
  }
}

function documentHtml(entry, printNow = false) {
  const totalAmt = Number(entry.amount ?? entry.totalAmount ?? entry.received ?? 0);
  const rawPayments = Array.isArray(entry.payments) && entry.payments.length > 0
    ? entry.payments
    : null;

  const rows = rawPayments
    ? rawPayments.map((p) => ({
        item: p.type || entry.paymentType || "Payment",
        description: p.reference ? `Ref: ${p.reference}` : "Direct Payment",
        qty: "1",
        unit: "TXN",
        price: Number(p.amount || totalAmt),
        amount: Number(p.amount || totalAmt),
      }))
    : [
        {
          item: entry.paymentType || entry.paymentMode || "Cash",
          description: entry.reference ? `Ref: ${entry.reference}` : "Direct Payment",
          qty: "1",
          unit: "TXN",
          price: totalAmt,
          amount: totalAmt,
        },
      ];

  return buildUnifiedDocumentHtml({
    title: "Payment-In Receipt",
    documentNumber: entry.number || entry.documentNumber || entry.refNo || "",
    date: formatDate(entry.date || entry.transactionDate),
    status: entry.status || "Received",
    partyName: entry.partyName || entry.customer || "",
    columns: [
      { key: "index", label: "#", align: "center", width: "40px" },
      { key: "item", label: "Payment Mode", align: "left" },
      { key: "description", label: "Reference / Details", align: "left" },
      { key: "amount", label: "Amount Received", align: "right", width: "160px", formatMoney: true },
    ],
    rows,
    totalAmount: totalAmt,
    totals: {
      subtotal: totalAmt,
      total: totalAmt,
      received: Number(entry.received ?? totalAmt),
      balance: 0,
    },
    notes: entry.description || entry.notes || "",
    autoPrint: printNow,
  });
}

function openReceipt(entry, printNow = false) {
  const html = documentHtml(entry, printNow);
  openPrintWindow(html, printNow);
}

export default function PaymentIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const [records, setRecords] = useState(readPayments);
  const [bankAccounts, setBankAccounts] = useState([]);
  const imageInputRef = useRef(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState(null);

  useEffect(() => {
    if (location.state?.editPayment || location.state?.editInvoice) {
      const entry = normalizePayment(location.state.editPayment || location.state.editInvoice);
      const advance = entry.advanceReceiptId ? records.find((receipt) => String(receipt.id) === String(entry.advanceReceiptId)) : null;
      if (advance && !advance.linkedInvoiceId) entry.payments = [...entry.payments, ...normalizePayment(advance).payments];
      setEditor({ mode: "edit", entry });
    }
  }, [location.state]);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [preset, setPreset] = useState("This Month");
  const [dateFrom, setDateFrom] = useState(() => { const date = new Date(); return toIsoDate(new Date(date.getFullYear(), date.getMonth(), 1)); });
  const [dateTo, setDateTo] = useState(() => { const date = new Date(); return toIsoDate(new Date(date.getFullYear(), date.getMonth() + 1, 0)); });
  const [firm, setFirm] = useState("All Firms");
  const [user, setUser] = useState("All Users");
  const [openMenu, setOpenMenu] = useState("");
  const [menuPosition, setMenuPosition] = useState({ top: 0, right: 8 });
  const [history, setHistory] = useState(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    confirmColor: "red",
    onConfirm: null,
  });

  useEffect(() => {
    let active = true;
    listBankAccounts()
      .then((accounts) => { if (active) setBankAccounts(accounts.filter((account) => account.isActive !== false)); })
      .catch(() => { if (active) setBankAccounts([]); });
    return () => { active = false; };
  }, []);

  const parties = useMemo(() => getParties(), [editor]);

  // Synchronize with MySQL backend
  useEffect(() => {
    let active = true;
    const fetchRemote = async () => {
      try {
        const remote = await transactionsDb.listByType("payment_in", { throwOnError: true });
        if (active && Array.isArray(remote)) {
          const normalized = remote.map(normalizePayment);
          const reconciled = await splitExistingLinkedOverpayments(normalized);
          if (!active) return;
          setRecords(reconciled);
          savePaymentIns(reconciled);
          setLoadError("");
        }
      } catch (err) {
        if (active) {
          setRecords([]);
          setLoadError(`Payment-In records could not be verified from MySQL: ${err?.message || "Database unavailable."}`);
        }
      }
    };
    fetchRemote();

    const handleSync = () => {
      setRecords(readPayments());
    };
    window.addEventListener("focus", fetchRemote);
    window.addEventListener("ledgerly:business-data-changed", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      active = false;
      window.removeEventListener("focus", fetchRemote);
      window.removeEventListener("ledgerly:business-data-changed", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  const visible = useMemo(() => records.filter((entry) => {
    const text = `${entry.partyName || ""} ${entry.number || ""} ${entry.paymentType || ""}`.toLowerCase();
    return (!dateFrom || entry.date >= dateFrom) && (!dateTo || entry.date <= dateTo)
      && (firm === "All Firms" || entry.firm === firm) && (user === "All Users" || entry.user === user)
      && text.includes(search.trim().toLowerCase());
  }).sort((a, b) => (b.date || "").localeCompare(a.date || "")), [records, dateFrom, dateTo, firm, user, search]);
  const amountTotal = loadError ? null : visible.reduce((total, entry) => total + Number(entry.amount || 0), 0);
  const receivedTotal = loadError ? null : visible.reduce((total, entry) => total + Number(entry.received ?? entry.amount ?? 0), 0);
  const applicationTotals = useMemo(() => visible.reduce((totals, entry) => {
    const application = paymentApplication(entry, records);
    return { applied: totals.applied + application.applied, advance: totals.advance + application.advance };
  }, { applied: 0, advance: 0 }), [visible, records]);

  const printRecords = useMemo(
    () =>
      visible.map((r) => ({
        ...r,
        id: r.id,
        date: r.date,
        invoiceDate: r.date,
        invoiceNumber: r.number,
        refNo: r.number,
        number: r.number,
        customer: r.partyName,
        partyName: r.partyName,
        supplier: r.partyName,
        paymentType: r.paymentType || "Cash",
        status: r.status || "Paid",
        totalAmount: Number(r.amount || 0),
        total: Number(r.amount || 0),
        amount: Number(r.amount || 0),
        paidAmount: Number(r.received ?? r.amount ?? 0),
        receivedAmount: Number(r.received ?? r.amount ?? 0),
        balanceAmount: 0,
        totals: {
          subtotal: Number(r.amount || 0),
          finalTotal: Number(r.amount || 0),
          grandTotal: Number(r.amount || 0),
          paid: Number(r.received ?? r.amount ?? 0),
          received: Number(r.received ?? r.amount ?? 0),
          balance: 0,
        },
      })),
    [visible]
  );

  const persist = (next) => { setRecords(next); savePaymentIns(next); };
  const newReceipt = () => setEditor({ mode: "new", entry: { id: crypto.randomUUID(), number: String(records.length + 1), date: today(), payments: [blankPayment()], description: "", imageUrl: "", imageName: "", partyId: "", partyName: "", received: "" } });
  const editReceipt = (record) => {
    const entry = normalizePayment(record);
    const advance = entry.advanceReceiptId
      ? records.find((receipt) => String(receipt.id) === String(entry.advanceReceiptId))
      : null;
    if (advance && !advance.linkedInvoiceId) {
      entry.payments = [...entry.payments, ...normalizePayment(advance).payments];
    }
    setEditor({ mode: "edit", entry });
  };
  const saveReceipt = async () => {
    const entry = editor.entry;
    if (!entry.partyName.trim()) { toast.error("Select or enter a party."); return; }
    const amount = (entry.payments || []).reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    if (amount <= 0) { toast.error("Enter an amount greater than zero."); return; }
    for (const payment of entry.payments || []) {
      if (payment.type === "Bank" && !payment.bankAccountId) { toast.error(`Select a bank account for ${payment.type}.`); return; }
      if (["Cheque", "Bank"].includes(payment.type) && !String(payment.reference || "").trim()) { toast.error(`Enter the reference for ${payment.type} payment.`); return; }
    }
    const now = new Date().toISOString();
    const paymentId = entry.id || crypto.randomUUID();
    const paymentType = [...new Set(entry.payments.map((payment) => payment.type))].join(", ");
    let settlementFields = { allocations: [], appliedAmount: 0, unallocatedAmount: amount, invoiceDueBefore: null, invoiceBalanceAfter: 0 };
    if (entry.linkedInvoiceId) {
      const invoice = getSaleInvoices().find((sale) => String(sale.id) === String(entry.linkedInvoiceId));
      if (!invoice) { toast.error("The linked sale invoice could not be found. Unlink it or refresh the page."); return; }
      const invoicePartyId = String(invoice.partyId || invoice.form?.partyId || "");
      const receiptPartyId = String(entry.partyId || "");
      const invoicePartyName = String(invoice.partyName || invoice.customer || invoice.form?.customer || "").trim().toLowerCase();
      const receiptPartyName = String(entry.partyName || "").trim().toLowerCase();
      const sameParty = invoicePartyId && receiptPartyId ? invoicePartyId === receiptPartyId : invoicePartyName === receiptPartyName;
      if (!sameParty) { toast.error("The linked invoice belongs to a different customer. Unlink it and choose this customer's invoice."); return; }
      const otherReceipts = getPaymentIns().filter((receipt) => String(receipt.id) !== String(paymentId));
      const due = calculateInvoiceSettlement(invoice, { kind: "sale", payments: otherReceipts }).outstanding;
      if (due <= 0.009) { toast.error("This invoice is already paid. Unlink it or choose another unpaid invoice."); return; }
      const appliedAmount = Math.min(amount, due);
      settlementFields = {
        allocations: [{ invoiceId: String(invoice.id), amount: appliedAmount }],
        appliedAmount,
        unallocatedAmount: Math.max(0, amount - appliedAmount),
        invoiceDueBefore: due,
        invoiceBalanceAfter: Math.max(0, due - appliedAmount),
      };
    }
    const linkedOverflow = entry.linkedInvoiceId ? Math.max(0, settlementFields.unallocatedAmount) : 0;
    const linkedApplied = entry.linkedInvoiceId ? Math.min(amount, settlementFields.appliedAmount) : amount;
    const splitMethods = entry.linkedInvoiceId && linkedOverflow > 0.009
      ? splitPaymentMethods(entry.payments || [], linkedApplied)
      : { applied: entry.payments || [], advance: [] };
    const advanceReceiptId = linkedOverflow > 0.009
      ? (entry.advanceReceiptId || `${paymentId}-advance`)
      : "";
    const saved = {
      ...entry,
      ...settlementFields,
      id: paymentId,
      amount: linkedApplied,
      received: linkedApplied,
      payments: splitMethods.applied,
      unallocatedAmount: entry.linkedInvoiceId ? 0 : amount,
      advanceReceiptId,
      advanceReceiptNumber: advanceReceiptId ? (entry.advanceReceiptNumber || `${entry.number || "Receipt"}-ADV`) : "",
      splitGrossAmount: linkedOverflow > 0.009 ? amount : null,
      splitGrossPayments: linkedOverflow > 0.009 ? entry.payments : null,
      splitFromReceiptId: entry.linkedInvoiceId ? "" : (entry.splitFromReceiptId || ""),
      paymentType,
      status: entry.linkedInvoiceId ? "Used" : "Unused",
      firm: entry.firm || "My Company",
      user: entry.user || "You",
      createdAt: entry.createdAt || now,
      updatedAt: now,
      history: [...(entry.history || []), { action: editor.mode === "edit" ? "Updated receipt" : "Created receipt", at: now }],
    };
    const advanceReceipt = linkedOverflow > 0.009 ? {
      id: advanceReceiptId,
      number: entry.advanceReceiptNumber || `${entry.number || "Receipt"}-ADV`,
      date: entry.date || today(),
      partyId: entry.partyId || "",
      partyName: entry.partyName,
      amount: linkedOverflow,
      received: linkedOverflow,
      payments: splitMethods.advance,
      paymentType,
      status: "Unused",
      description: `Customer advance remaining from Payment-In ${entry.number || ""}`.trim(),
      linkedInvoiceId: "",
      allocations: [],
      appliedAmount: 0,
      unallocatedAmount: linkedOverflow,
      invoiceDueBefore: null,
      invoiceBalanceAfter: 0,
      splitFromReceiptId: paymentId,
      imageUrl: "",
      imageName: "",
      firm: entry.firm || "My Company",
      user: entry.user || "You",
      createdAt: entry.createdAt || now,
      updatedAt: now,
      history: [{ action: "Created as customer advance", at: now }],
    } : null;
    const previousAdvance = entry.advanceReceiptId
      ? records.find((record) => String(record.id) === String(entry.advanceReceiptId))
      : null;

    const splitParentToDetach = entry.linkedInvoiceId && entry.splitFromReceiptId
      ? records.find((record) => String(record.id) === String(entry.splitFromReceiptId))
      : null;
    const detachedParent = splitParentToDetach?.advanceReceiptId === paymentId
      ? { ...splitParentToDetach, advanceReceiptId: "", advanceReceiptNumber: "", splitGrossAmount: null, splitGrossPayments: null, updatedAt: now }
      : null;

    try {
      if (detachedParent) await transactionsDb.save(toPaymentTransaction(detachedParent));
      await transactionsDb.save(toPaymentTransaction(saved));
      if (advanceReceipt) {
        await transactionsDb.save(toPaymentTransaction(advanceReceipt));
      } else if (previousAdvance) {
        await transactionsDb.remove(previousAdvance.id);
      }
      toast.success(editor.mode === "edit" ? "Receipt updated successfully." : "Payment-In receipt created.");

    } catch (err) {
      console.error("[PaymentIn MySQL Save Error]", err?.message);
      toast.error(err.message || "Failed to save Payment-In receipt to database.");
      return;
    }

    const withoutOldSplit = records
      .filter((record) => String(record.id) !== String(saved.id) && String(record.id) !== String(entry.advanceReceiptId || ""))
      .map((record) => record.id === detachedParent?.id ? detachedParent : record);
    persist(advanceReceipt ? [saved, advanceReceipt, ...withoutOldSplit] : [saved, ...withoutOldSplit]);

    // Auto-dispatch Meta WhatsApp transaction message if enabled in settings
    try {
      const currentSettings = getAppSettings();
      if (currentSettings.txnMsgSendToParty && currentSettings.txnMsgAutoPaymentIn) {
        const matching = parties.find(
          (p) => p.id === entry.partyId || (p.partyName || p.name) === entry.partyName
        );
        const targetPhone = matching?.phone || entry.phone;
        if (targetPhone) {
          const msg = buildTransactionMessage({
            type: "paymentIn",
            number: saved.number,
            amount,
            settings: currentSettings,
          });
          sendMetaWhatsAppMessage({ phone: targetPhone, message: msg }).catch(() => {});
        }
      }
    } catch {
      // Non-blocking
    }

    notifyBusinessDataChanged();
    setEditor(null);
  };
  const toggleMenu = (entry, event) => {
    if (openMenu === entry.id) { setOpenMenu(""); return; }
    const rect = event.currentTarget.getBoundingClientRect();
    const menuHeight = 260;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const shouldFlipUp = spaceBelow < menuHeight + 16 && spaceAbove > spaceBelow;
    if (shouldFlipUp) {
      setMenuPosition({
        bottom: Math.max(8, window.innerHeight - rect.top + 4),
        right: Math.max(8, window.innerWidth - rect.right),
        maxHeight: Math.min(560, Math.max(100, spaceAbove - 16)),
      });
    } else {
      setMenuPosition({
        top: Math.max(8, rect.bottom + 4),
        right: Math.max(8, window.innerWidth - rect.right),
        maxHeight: Math.min(560, Math.max(100, spaceBelow - 16)),
      });
    }
    setOpenMenu(entry.id);
  };
  const remove = (entry) => {
    setConfirmModal({
      isOpen: true,
      title: "Delete Payment-In",
      message: `Delete Payment-In receipt ${entry.number}?`,
      confirmText: "Delete",
      confirmColor: "red",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        const pairedAdvance = entry.advanceReceiptId
          ? records.find((record) => String(record.id) === String(entry.advanceReceiptId))
          : null;
        const splitParent = entry.splitFromReceiptId
          ? records.find((record) => String(record.id) === String(entry.splitFromReceiptId))
          : null;
        try {
          await transactionsDb.remove(entry.id);
          if (pairedAdvance) await transactionsDb.remove(pairedAdvance.id);
          if (splitParent?.advanceReceiptId === entry.id) {
            await transactionsDb.save(toPaymentTransaction({
              ...splitParent,
              advanceReceiptId: "",
              advanceReceiptNumber: "",
              splitGrossAmount: null,
              splitGrossPayments: null,
              updatedAt: new Date().toISOString(),
            }));
          }
          persist(records
            .filter((record) => record.id !== entry.id && record.id !== pairedAdvance?.id)
            .map((record) => record.id === splitParent?.id ? {
              ...splitParent,
              advanceReceiptId: "",
              advanceReceiptNumber: "",
              splitGrossAmount: null,
              splitGrossPayments: null,
            } : record));
          notifyBusinessDataChanged();
          toast.success(pairedAdvance ? `Receipt ${entry.number} and its customer advance deleted.` : `Receipt ${entry.number} deleted.`);
        } catch (err) {
          console.error("[PaymentIn MySQL Delete Error]", err?.message);
          notifyBusinessDataChanged();
          toast.error(err.message || `Failed to delete Payment-In receipt from database.`);
        }
      },
    });
    setOpenMenu("");
  };
  const exportRows = () => {
    const rows = [["Date", "Receipt No", "Party Name", "Total Amount", "Received", "Payment Type", "Status"], ...visible.map((entry) => [entry.date, entry.number, entry.partyName, entry.amount, entry.received, entry.paymentType, entry.status])];
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "application/vnd.ms-excel;charset=utf-8" })); link.download = "payment-in-transactions.xls"; link.click(); URL.revokeObjectURL(link.href);
  };
  const datePreset = (value) => {
    setPreset(value); const date = new Date();
    if (value === "This Month") { setDateFrom(toIsoDate(new Date(date.getFullYear(), date.getMonth(), 1))); setDateTo(toIsoDate(new Date(date.getFullYear(), date.getMonth() + 1, 0))); }
    else if (value === "This Quarter") { const month = Math.floor(date.getMonth() / 3) * 3; setDateFrom(toIsoDate(new Date(date.getFullYear(), month, 1))); setDateTo(toIsoDate(new Date(date.getFullYear(), month + 3, 0))); }
    else if (value === "This Year") { setDateFrom(`${date.getFullYear()}-01-01`); setDateTo(`${date.getFullYear()}-12-31`); }
    else if (value === "All Time") { setDateFrom(""); setDateTo(""); }
  };

  const updateEntry = (key, value) => setEditor((current) => ({ ...current, entry: { ...current.entry, [key]: value } }));
  const updatePayment = (id, key, value) => updateEntry("payments", editor.entry.payments.map((payment) => payment.id === id ? { ...payment, [key]: value } : payment));
  const applyInvoiceLink = (id, number, due = 0) => {
    const appliedAmount = id ? Math.min(paymentTotal, Number(due) || 0) : 0;
    updateEntry("linkedInvoiceId", id || "");
    updateEntry("linkedInvoiceNumber", number || "");
    updateEntry("allocations", id && appliedAmount > 0 ? [{ invoiceId: String(id), amount: appliedAmount }] : []);
    updateEntry("appliedAmount", appliedAmount);
    updateEntry("unallocatedAmount", Math.max(0, paymentTotal - appliedAmount));
    updateEntry("invoiceDueBefore", id ? Number(due) || 0 : null);
    updateEntry("invoiceBalanceAfter", id ? Math.max(0, (Number(due) || 0) - appliedAmount) : 0);
  };
  const uploadReceiptImage = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Choose an image file such as JPG or PNG."); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error("Image must be 10 MB or smaller."); return; }
    setImageUploading(true);
    try {
      const attachment = await transactionsApi.uploadAttachment(file);
      const url = attachment.url || attachment.imageUrl;
      if (!url) throw new Error("The uploaded image did not return a view link.");
      updateEntry("imageUrl", url);
      updateEntry("imageName", attachment.name || attachment.fileName || file.name);
      toast.success("Receipt image added.");
    } catch (error) {
      toast.error(error.message || "Could not upload the receipt image.");
    } finally {
      setImageUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };
  const paymentTotal = (editor?.entry.payments || []).reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  const invoiceForEditor = editor?.entry?.linkedInvoiceId
    ? getSaleInvoices().find((sale) => String(sale.id) === String(editor.entry.linkedInvoiceId))
    : null;
  const otherReceiptsForEditor = editor?.entry?.linkedInvoiceId
    ? getPaymentIns().filter((receipt) => String(receipt.id) !== String(editor.entry.id || ""))
    : [];
  const invoiceDueForEditor = invoiceForEditor
    ? calculateInvoiceSettlement(invoiceForEditor, { kind: "sale", payments: otherReceiptsForEditor }).outstanding
    : null;
  const invoiceDueBefore = Number(invoiceDueForEditor ?? editor?.entry?.invoiceDueBefore ?? editor?.entry?.appliedAmount ?? paymentTotal);
  const amountAppliedToInvoice = editor?.entry?.linkedInvoiceId ? Math.min(paymentTotal, invoiceDueBefore) : 0;
  const invoiceBalanceAfterPayment = editor?.entry?.linkedInvoiceId ? Math.max(0, invoiceDueBefore - amountAppliedToInvoice) : 0;
  const unallocatedAdvance = Math.max(0, paymentTotal - amountAppliedToInvoice);

  return <main className="flex h-full min-h-0 flex-col gap-1 bg-slate-100 p-1.5 text-slate-700">
    <header className="flex min-h-[68px] items-center justify-between bg-white px-5"><h1 className="text-2xl font-bold">Payment-In <FiChevronDown className="ml-2 inline h-5 w-5" /></h1><Button onClick={newReceipt} className="rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"><FiPlus className="h-4 w-4" /> Add Payment-In</Button></header>
    {loadError && <Card role="alert" className="border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{loadError} Displayed totals are unavailable until the database can be reached.</Card>}
    <Card className="flex min-h-[88px] flex-wrap items-center gap-3 px-5 py-4"><span className="font-semibold">Filter by:</span><label className="flex h-11 items-center gap-2 rounded-full bg-blue-50 px-4"><select value={preset} onChange={(event) => datePreset(event.target.value)} className="bg-transparent font-medium outline-none">{["This Month", "This Quarter", "This Year", "All Time", "Custom"].map((value) => <option key={value}>{value}</option>)}</select></label><label className="flex h-11 items-center gap-2 rounded-full bg-blue-50 px-4"><FiCalendar /><input aria-label="Date from" type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPreset("Custom"); }} className="w-36 bg-transparent outline-none" /><span>To</span><input aria-label="Date to" type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPreset("Custom"); }} className="w-36 bg-transparent outline-none" /></label></Card>
    <Card className="min-h-[150px] p-5"><div className="w-full max-w-md rounded-lg border border-violet-200 bg-violet-50/50 p-4"><div className="flex items-start justify-between"><div><p className="text-base text-slate-500">Total Amount</p><p className="text-2xl font-bold">{loadError ? "Unavailable" : money(amountTotal)}</p></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-sm text-emerald-600">{loadError ? "—" : visible.length} receipts ↗</span></div><p className="mt-3 text-slate-500">Received: <b className="text-slate-800">{loadError ? "Unavailable" : money(receivedTotal)}</b></p><p className="mt-1 text-sm text-slate-500">Applied to invoices: <b className="text-slate-800">{loadError ? "Unavailable" : money(applicationTotals.applied)}</b><span className="mx-2">·</span>Customer advance: <b className="text-emerald-700">{loadError ? "Unavailable" : money(applicationTotals.advance)}</b></p></div></Card>
    <Card className="flex min-h-0 flex-1 flex-col"><div className="flex min-h-[68px] items-center justify-between px-5"><h2 className="text-lg font-semibold">Transactions</h2><div className="flex items-center gap-4 text-slate-500">{searchOpen && <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search payments" className="h-9 w-48 rounded-md border border-slate-300 px-3 outline-none focus:border-blue-500" />}<button aria-label="Search" onClick={() => { setSearchOpen((value) => !value); if (searchOpen) setSearch(""); }} className="text-xl hover:text-blue-600"><FiSearch /></button><button aria-label="Export Excel" onClick={exportRows} title="Download Excel" className="font-bold text-emerald-600">xls</button><button aria-label="Print" onClick={() => setPrintModalOpen(true)} title="Print" className="text-xl hover:text-blue-600"><FiPrinter /></button></div></div>
      {visible.length ? <div className="min-h-0 flex-1 overflow-auto"><table className="w-full min-w-[1000px] border-collapse text-left text-sm"><thead className="sticky top-0 z-10 bg-slate-50 text-xs font-bold text-slate-500"><tr>{["Date", "Ref. no.", "Party Name", "Total Amount", "Received", "Payment Type", "Status", "Actions"].map((label) => <th key={label} className="border-y border-slate-200 px-3 py-4">{label} {label !== "Actions" && <FiFilter className="ml-2 inline" />}</th>)}</tr></thead><tbody>{visible.map((entry) => { const application = paymentApplication(entry, records); return <tr key={entry.id} className="border-b border-slate-100 odd:bg-sky-50 even:bg-white hover:bg-sky-100"><td className="px-3 py-4">{formatDate(entry.date)}</td><td className="px-3 py-4 text-right">{entry.number}</td><td className="px-3 py-4 font-medium">{entry.partyName}</td><td className="px-3 py-4 text-right">{money(entry.amount)}</td><td className="px-3 py-4 text-right">{money(entry.received ?? entry.amount)}</td><td className="px-3 py-4">{entry.paymentType}</td><td className={`px-3 py-4 font-medium ${entry.status === "Unused" ? "text-rose-500" : "text-emerald-600"}`}><span>{entry.status}</span>{entry.splitFromReceiptId && <small className="block whitespace-nowrap font-normal text-slate-500">Customer advance from receipt {entry.number?.replace(/-ADV$/, "")}</small>}{entry.linkedInvoiceId && <small className="block whitespace-nowrap font-normal text-slate-500">{money(application.applied)} applied · {money(application.advance)} advance</small>}</td><td className="relative px-3 py-3"><div className="flex items-center gap-3"><button title="Print" onClick={() => openReceipt(entry, true)}><FiPrinter className="h-5 w-5" /></button><button title="Link payment" onClick={() => { editReceipt(entry); setLinkOpen(true); }} className="text-lg">↗</button><button aria-label="Payment actions" aria-expanded={openMenu === entry.id} onClick={(event) => toggleMenu(entry, event)} className="p-1"><FiMoreVertical /></button></div>{openMenu === entry.id && <><div className="fixed inset-0 z-[90] cursor-default bg-transparent" onClick={() => setOpenMenu("")} /><div style={{ ...(menuPosition.bottom != null ? { bottom: menuPosition.bottom } : { top: menuPosition.top }), right: menuPosition.right, maxHeight: menuPosition.maxHeight }} className="fixed z-[100] w-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl">{["View/Edit", "Open PDF", "Print", "Delete", "View History"].map((action) => <button key={action} onClick={() => { setOpenMenu(""); if (action === "View/Edit") editReceipt(entry); else if (action === "Open PDF") openReceipt(entry); else if (action === "Print") openReceipt(entry, true); else if (action === "Delete") remove(entry); else setHistory(entry); }} className={`block w-full rounded px-3 py-2.5 text-left hover:bg-blue-50 ${action === "Delete" ? "text-rose-600" : ""}`}>{action}</button>)}</div></>}</td></tr>; })}</tbody></table></div> : <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 py-8 text-center"><div className="grid h-32 w-32 place-items-center rounded-full bg-blue-100 text-blue-400"><FiCalendar className="h-14 w-14" /></div><h2 className="mt-6 text-lg font-semibold">No Transactions to show</h2><p className="mt-2 text-sm text-slate-400">You haven't added any transactions yet.</p><Button onClick={newReceipt} className="mt-6 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition inline-flex items-center gap-1.5"><FiPlus className="h-4 w-4" /> Add Payment-In</Button></div>}</Card>

    {editor && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3" onMouseDown={(event) => { if (event.target === event.currentTarget) { setEditor(null); setLinkOpen(false); } }}><section className="flex max-h-[92vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-lg bg-white shadow-2xl"><header className="flex items-center justify-between border-b px-8 py-5"><h2 className="text-2xl font-bold text-slate-800">Payment-In</h2><div className="flex items-center gap-8"><button type="button" title="Settings" onClick={() => navigate("/settings?tab=transaction")} className="text-2xl text-slate-400 hover:text-slate-600">⚙</button><button type="button" onClick={() => { setEditor(null); setLinkOpen(false); }} aria-label="Close" className="text-3xl text-slate-400"><FiX /></button></div></header><div className="min-h-0 flex-1 overflow-auto px-8 py-7"><div className="grid min-h-[620px] grid-cols-1 gap-8 lg:grid-cols-[minmax(500px,1fr)_minmax(400px,1fr)]"><div><div className="grid gap-5 sm:grid-cols-[minmax(280px,1fr)_minmax(260px,1fr)]"><div><label className="mb-1 block text-slate-500">Party <span className="text-rose-500">*</span></label><input list="payment-in-parties" value={editor.entry.partyName} onChange={(event) => { const party = parties.find((value) => (value.partyName || value.name) === event.target.value); updateEntry("partyName", event.target.value); updateEntry("partyId", party?.id || ""); }} placeholder="Select or enter party" className="h-14 w-full rounded-md border border-slate-300 px-4 text-lg outline-none focus:border-blue-500" /><datalist id="payment-in-parties">{parties.map((party) => <option key={party.id} value={party.partyName || party.name}>{party.phone}</option>)}</datalist>{editor.entry.partyId && <p className="px-4 pt-1 text-sm font-semibold text-teal-500">BAL: {money(parties.find((party) => String(party.id) === String(editor.entry.partyId))?.openingBalance || 0)}</p>}</div><div className="space-y-5"><label className="flex items-center justify-between gap-5 text-slate-500">Receipt No<input value={editor.entry.number} onChange={(event) => updateEntry("number", event.target.value)} className="w-36 border-b border-slate-300 px-2 py-2 text-lg text-slate-800 outline-none" /></label><label className="flex items-center justify-between gap-5 text-slate-500">Date<input type="date" value={editor.entry.date} onChange={(event) => updateEntry("date", event.target.value)} className="w-44 border-b border-slate-300 px-2 py-2 text-lg text-slate-800 outline-none" /></label></div></div>
      <div className="mt-8 max-w-[760px] space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:p-5">{(editor.entry.payments || []).map((payment) => <section key={payment.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"><div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><label className="block min-w-0 text-sm font-medium text-slate-600">Payment type<select value={payment.type} onChange={(event) => updatePayment(payment.id, "type", event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">{paymentTypes.map((type) => <option key={type}>{type}</option>)}</select></label><label className="block min-w-0 text-sm font-medium text-slate-600">Amount<input type="number" min="0" step="0.01" value={payment.amount} onChange={(event) => updatePayment(payment.id, "amount", event.target.value)} placeholder="0.00" className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label><button type="button" aria-label="Remove payment type" disabled={(editor.entry.payments || []).length === 1} onClick={() => updateEntry("payments", editor.entry.payments.filter((value) => value.id !== payment.id))} className="h-11 rounded-lg border border-rose-200 px-3 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"><FiTrash2 /></button></div><PaymentMethodDetails type={payment.type} bankAccounts={bankAccounts} bankAccountId={payment.bankAccountId} reference={payment.reference} chequeDate={payment.chequeDate} onChange={(key, value) => updatePayment(payment.id, key, value)} onAddBank={() => navigate("/cash-bank/bank-accounts")} className="mt-3" /></section>)}<div className="flex flex-wrap items-center justify-end border-t border-slate-200 pt-3"><b className="text-sm text-slate-700">Total payment: {money(paymentTotal)}</b></div></div>{editor.entry.linkedInvoiceId && <div className="mt-3 grid gap-1 border-t border-slate-200 pt-3 text-sm sm:grid-cols-2"><span className="text-slate-600">Applied to invoice: <b className="text-slate-800">{money(amountAppliedToInvoice)}</b></span><span className="text-slate-600">Invoice balance after receipt: <b className="text-rose-600">{money(invoiceBalanceAfterPayment)}</b></span><span className="text-slate-600">Remaining customer advance: <b className="text-emerald-700">{money(unallocatedAdvance)}</b></span></div>}
      <label className="mt-6 block max-w-[400px] text-slate-500"><textarea value={editor.entry.description} onChange={(event) => updateEntry("description", event.target.value)} placeholder="Description" className="mt-1 h-40 w-full resize-none rounded-md border border-slate-300 p-4 outline-none focus:border-blue-500" /></label>
      <div className="mt-5 max-w-[400px] rounded-lg border border-slate-200 bg-white p-4"><div className="mb-3"><h3 className="font-semibold text-slate-700">Receipt image</h3><p className="mt-1 text-xs text-slate-500">Attach a photo or scan of the payment receipt. Image files up to 10 MB.</p></div><input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => uploadReceiptImage(event.target.files?.[0])} />{editor.entry.imageUrl ? <div className="flex items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2"><span className="flex min-w-0 items-center gap-2 truncate text-sm font-medium text-emerald-800"><FiCamera className="shrink-0"/><span className="truncate">{editor.entry.imageName || "Receipt image attached"}</span></span><div className="flex shrink-0 items-center gap-3"><ImageAttachmentPreview src={editor.entry.imageUrl} name={editor.entry.imageName || "Payment receipt image"}/><button type="button" onClick={() => imageInputRef.current?.click()} className="text-sm font-medium text-blue-700 hover:underline">Change</button><button type="button" onClick={() => { updateEntry("imageUrl", ""); updateEntry("imageName", ""); }} className="text-sm text-rose-600 hover:underline">Remove</button></div></div> : <button type="button" disabled={imageUploading} onClick={() => imageInputRef.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-blue-300 bg-blue-50 px-4 py-3 font-semibold text-blue-700 transition hover:border-blue-500 hover:bg-blue-100 disabled:cursor-wait disabled:opacity-60"><FiCamera className="h-5 w-5"/>{imageUploading ? "Uploading image…" : "Add receipt image"}</button>}</div></div><div className="flex flex-col justify-center"><label className="flex items-center justify-between gap-5 text-slate-500">Received<input value={money(paymentTotal)} readOnly className="h-12 w-64 rounded-md border border-slate-300 bg-slate-50 px-4 text-right text-lg text-slate-800" /></label><p className="mt-2 text-sm text-slate-400">The receipt amount is calculated from its payment methods.</p></div></div></div><footer className="flex flex-wrap items-center justify-between gap-3 border-t px-8 py-4"><Button onClick={() => setLinkOpen(true)} className="bg-emerald-500 text-white hover:bg-emerald-600">{editor.entry.linkedInvoiceId ? "CHANGE LINKED INVOICE" : "LINK PAYMENT"}</Button><div className="ml-auto flex gap-3"><Button onClick={async () => { const shared = await shareDocumentDetails({ title: "Payment In Receipt", number: editor.entry.number, party: editor.entry.partyName, date: editor.entry.date, amount: paymentTotal, description: editor.entry.description }); if (!shared) toast.error("Could not open sharing. Allow pop-ups and try again."); }} className="border border-blue-300 text-blue-600">Share <FiChevronDown /></Button><Button onClick={() => openReceipt({ ...editor.entry, amount: paymentTotal }, true)} className="border border-slate-300 text-slate-600">Print</Button><Button onClick={saveReceipt} className="bg-blue-600 px-10 text-white hover:bg-blue-700">Save</Button></div></footer></section></div>}
    <PaymentLinkModal
      isOpen={linkOpen && Boolean(editor)}
      onClose={() => setLinkOpen(false)}
      partyName={editor?.entry?.partyName || ""}
      partyId={editor?.entry?.partyId || ""}
      paymentAmount={paymentTotal}
      currentLinkedId={editor?.entry?.linkedInvoiceId || ""}
      currentPaymentId={editor?.entry?.id || ""}
      onLink={applyInvoiceLink}
    />
    {history && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistory(null); }}><section className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl"><div className="mb-4 flex justify-between"><h3 className="text-lg font-bold">Payment History · Receipt {history.number}</h3><button onClick={() => setHistory(null)}><FiX /></button></div><div className="space-y-3">{(history.history || []).length ? history.history.map((event, index) => <p key={index} className="rounded bg-slate-50 p-3">{event.action}<span className="block text-xs text-slate-500">{new Date(event.at).toLocaleString()}</span></p>) : <p className="text-slate-500">No history recorded yet.</p>}</div><div className="mt-5 flex justify-end"><Button onClick={() => setHistory(null)} className="bg-blue-600 text-white">Close</Button></div></section></div>}
    <ConfirmModal
      isOpen={confirmModal.isOpen}
      title={confirmModal.title}
      message={confirmModal.message}
      confirmText={confirmModal.confirmText}
      confirmColor={confirmModal.confirmColor}
      onConfirm={confirmModal.onConfirm}
      onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
    />
    <ReportPrintPreviewModal
      isOpen={printModalOpen}
      title="Payment-In Report"
      dateFrom={dateFrom}
      dateTo={dateTo}
      user={user}
      records={printRecords}
      totalLabel="Total Received:"
      totalAmount={receivedTotal}
      onClose={() => setPrintModalOpen(false)}
    />
  </main>;
}
