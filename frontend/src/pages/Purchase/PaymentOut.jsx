import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FiCalendar, FiCamera, FiChevronDown, FiFilter, FiMoreVertical, FiPlus, FiPrinter, FiSearch, FiTrash2, FiX } from "react-icons/fi";
import Button from "../../components/Common/Button";
import Card from "../../components/Common/Card";
import ImageAttachmentPreview from "../../components/Common/ImageAttachmentPreview.jsx";
import { getParties } from "../../services/partiesStorage";
import { getPaymentOuts, savePaymentOuts } from "../../services/transactionRepository.js";
import { notifyBusinessDataChanged } from "../../services/businessDataChanged.js";
import { transactionsDb } from "../../services/databaseRepository.js";
import { transactionsApi } from "../../services/apiClient.js";
import {
  buildUnifiedDocumentHtml,
  getEffectiveCompanyInfo,
  openPrintWindow,
} from "../../services/unifiedPrintService.js";
import { getAppSettings } from "../../services/appSettingsStorage.js";
import {
  buildTransactionMessage,
  sendMetaWhatsAppMessage,
} from "../../services/transactionMessageService.js";
import { toast, ConfirmModal } from "../../components/Common/Toast.jsx";
import ReportPrintPreviewModal from "../../components/Common/ReportPrintPreviewModal";
import { calculateInvoiceSettlement } from "../../services/partyBalances.js";
import { formatYMD } from "../../utils/dateUtils.js";
import { shareDocumentDetails } from "../../utils/shareDocument.js";
import { normalizePaymentType, paymentTypes } from "../../constants/salesData.js";
import PaymentMethodDetails from "../../components/Common/PaymentMethodDetails.jsx";
import { listBankAccounts } from "../../services/bankAccounts.js";

const money = (value) => value == null ? "Unavailable" : `₹ ${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const today = () => formatYMD(new Date());
const monthStart = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
const monthEnd = (date) => formatYMD(new Date(date.getFullYear(), date.getMonth() + 1, 0));
const formatDate = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-GB") : "—";
const blankPayment = () => ({ id: crypto.randomUUID(), type: "Cash", amount: "", reference: "", chequeDate: "" });

function PaymentOutLinkModal({ isOpen, onClose, partyName, partyId, paymentAmount, currentLinkedId, currentPaymentId, currentAdvancePaymentId, onLink }) {
  const [selectedId, setSelectedId] = useState(currentLinkedId || "");
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setSelectedId(String(currentLinkedId || ""));
    setLoading(true);
    const pName = String(partyName || "").trim().toLowerCase();
    const pId = String(partyId || "").trim();
    const otherPayments = getPaymentOuts().filter((payment) => ![currentPaymentId, currentAdvancePaymentId].filter(Boolean).some((id) => String(payment.id) === String(id)));
    transactionsDb.listByType("purchase", { throwOnError: true }).then((all) => {
      const filtered = all
      .filter((b) => {
        const bParty = String(b.partyName || b.supplier || b.form?.supplier || "").trim().toLowerCase();
        const bPartyId = String(b.partyId || b.form?.partyId || "").trim();
        const sameParty = pId && bPartyId ? pId === bPartyId : Boolean(pName && bParty === pName);
        return sameParty && !["cancelled", "void", "deleted"].includes(String(b.status || b.paymentStatus || "").toLowerCase());
      })
      .map((b) => {
        const total = Number(b.totals?.finalTotal ?? b.totalAmount ?? b.total ?? 0);
        const settlement = calculateInvoiceSettlement(b, { kind: "purchase", payments: otherPayments });
        return {
          id: String(b.id),
          number: b.billNumber || b.invoiceNumber || b.form?.billNumber || b.number || "BILL-—",
          date: b.billDate || b.date || b.createdAt,
          total,
          paid: settlement.paid,
          due: settlement.outstanding,
        };
      })
      .filter((bill) => bill.due > 0.009);
      if (active) {
        setBills(filtered);
        setSelectedId(filtered.some((bill) => bill.id === String(currentLinkedId || "")) ? String(currentLinkedId) : "");
      }
    }).catch((error) => {
      if (active) { setBills([]); toast.error(`Could not load unpaid purchase bills: ${error.message}`); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isOpen, partyName, partyId, currentLinkedId, currentPaymentId, currentAdvancePaymentId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Link Payment to Purchase Bill</h3>
            <p className="text-xs text-slate-500">Party: <span className="font-semibold text-slate-700">{partyName || "No party selected"}</span> · Paid Amount: <span className="font-semibold text-rose-600">{money(paymentAmount)}</span></p>
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"><FiX className="h-5 w-5" /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {!partyName ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800">
              Please select a supplier in the payment form first.
            </div>
          ) : loading ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">Loading unpaid purchase bills…</div>
          ) : !bills.length ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              <p className="font-medium">No unpaid purchase bills found for {partyName}.</p>
              <p className="mt-1 text-xs text-slate-400">Only this supplier’s bills with a balance due can be linked.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Select an unpaid purchase bill. The payment applies up to its remaining balance:</span>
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
                      <th className="p-3">Bill No.</th>
                      <th className="p-3">Date</th>
                      <th className="p-3 text-right">Total</th>
                      <th className="p-3 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bills.map((b) => {
                      const isSelected = selectedId === b.id;
                      return (
                        <tr
                          key={b.id}
                          onClick={() => setSelectedId(b.id)}
                          className={`cursor-pointer transition hover:bg-blue-50/60 ${isSelected ? "bg-blue-50 font-medium text-blue-900" : ""}`}
                        >
                          <td className="p-3 text-center">
                            <input
                              type="radio"
                              name="linkedBill"
                              checked={isSelected}
                              onChange={() => setSelectedId(b.id)}
                              className="h-4 w-4 text-blue-600"
                            />
                          </td>
                          <td className="p-3 font-semibold">{b.number}</td>
                          <td className="p-3 text-slate-500">{formatDate(b.date)}</td>
                          <td className="p-3 text-right">{money(b.total)}</td>
                          <td className="p-3 text-right font-bold text-rose-600">{money(b.due)}</td>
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
              disabled={!bills.some((bill) => bill.id === selectedId) || loading}
              onClick={() => {
                const found = bills.find((b) => b.id === selectedId);
                onLink(selectedId, found?.number || "", found || null);
                onClose();
              }}
              className="bg-blue-600 text-white hover:bg-blue-700"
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
    partyName: entry.partyName || entry.party || entry.supplierName || entry.supplier || "",
    partyId: entry.partyId || "",
    date: entry.date || entry.transactionDate || today(),
    amount: Number(entry.amount ?? entry.totalAmount ?? 0),
    received: Number(entry.received ?? entry.paidAmount ?? entry.amount ?? 0),
    description: entry.description || entry.notes || "",
    imageUrl: entry.imageUrl || entry.image_url || entry.image || "",
    imageName: entry.imageName || entry.image_name || "",
    linkedInvoiceId: entry.linkedInvoiceId || entry.linkedBillId || additionalFields.linkedInvoiceId || additionalFields.linkedBillId || "",
    linkedInvoiceNumber: entry.linkedInvoiceNumber || entry.linkedBillNumber || additionalFields.linkedInvoiceNumber || additionalFields.linkedBillNumber || "",
    allocations: entry.allocations || additionalFields.allocations || [],
    appliedAmount: Number(entry.appliedAmount ?? additionalFields.appliedAmount ?? 0),
    unallocatedAmount: Number(entry.unallocatedAmount ?? additionalFields.unallocatedAmount ?? 0),
    invoiceDueBefore: entry.invoiceDueBefore ?? additionalFields.invoiceDueBefore ?? null,
    invoiceBalanceAfter: Number(entry.invoiceBalanceAfter ?? additionalFields.invoiceBalanceAfter ?? 0),
    advancePaymentId: entry.advancePaymentId || additionalFields.advancePaymentId || "",
    advancePaymentNumber: entry.advancePaymentNumber || additionalFields.advancePaymentNumber || "",
    splitFromPaymentId: entry.splitFromPaymentId || additionalFields.splitFromPaymentId || "",
    splitGrossAmount: entry.splitGrossAmount ?? additionalFields.splitGrossAmount ?? null,
    splitGrossPayments: entry.splitGrossPayments || additionalFields.splitGrossPayments || null,
    payments,
  };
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

function toPaymentOutTransaction(record) {
  const amount = Number(record.amount || 0);
  return {
    ...record,
    transactionType: "payment_out",
    type: "payment_out",
    documentNumber: String(record.number || "").trim(),
    number: String(record.number || "").trim(),
    transactionDate: record.date || today(),
    date: record.date || today(),
    partyId: record.partyId || null,
    partyName: record.partyName,
    supplierName: record.partyName,
    totalAmount: amount,
    subtotal: amount,
    paidAmount: amount,
    receivedAmount: amount,
    balanceAmount: 0,
    paymentMode: record.paymentType || "Cash",
    paymentType: record.paymentType || "Cash",
    status: record.status || "Completed",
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
      advancePaymentId: record.advancePaymentId || null,
      advancePaymentNumber: record.advancePaymentNumber || null,
      splitFromPaymentId: record.splitFromPaymentId || null,
      splitGrossAmount: record.splitGrossAmount ?? null,
      splitGrossPayments: record.splitGrossPayments || null,
      linkedBillNumber: record.linkedInvoiceNumber || null,
    },
    linkedInvoiceId: record.linkedInvoiceId || null,
    payments: record.payments || [],
  };
}

function readPayments() {
  try {
    const list = getPaymentOuts();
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
        item: p.type || entry.paymentType || "Payment Out",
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
    title: "Payment-Out Voucher",
    documentNumber: entry.number || entry.documentNumber || entry.refNo || "",
    date: formatDate(entry.date || entry.transactionDate),
    status: entry.status || "Paid",
    partyName: entry.partyName || entry.supplier || "",
    columns: [
      { key: "index", label: "#", align: "center", width: "40px" },
      { key: "item", label: "Payment Mode", align: "left" },
      { key: "description", label: "Reference / Details", align: "left" },
      { key: "amount", label: "Amount Paid", align: "right", width: "160px", formatMoney: true },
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

function openPayment(entry, printNow = false) {
  const html = documentHtml(entry, printNow);
  openPrintWindow(html, printNow);
}

export default function PaymentOut() {
  const navigate = useNavigate();
  const location = useLocation();
  const [records, setRecords] = useState(readPayments);
  const [bankAccounts, setBankAccounts] = useState([]);
  const imageInputRef = useRef(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState(null);

  useEffect(() => {
    if (location.state?.editPayment || location.state?.editPurchase) {
      setEditor({ mode: "edit", entry: normalizePayment(location.state.editPayment || location.state.editPurchase) });
    }
  }, [location.state]);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [preset, setPreset] = useState("This Month");
  const [dateFrom, setDateFrom] = useState(() => monthStart(new Date()));
  const [dateTo, setDateTo] = useState(() => monthEnd(new Date()));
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
        const remote = await transactionsDb.listByType("payment_out", { throwOnError: true });
        if (active && Array.isArray(remote)) {
          const normalized = remote.map(normalizePayment);
          setRecords(normalized);
          savePaymentOuts(normalized);
          setLoadError("");
        }
      } catch (err) {
        if (active) {
          setRecords([]);
          setLoadError(`Payment-Out records could not be verified from MySQL: ${err?.message || "Database unavailable."}`);
        }
      }
    };
    fetchRemote();

    const handleSync = () => {
      setRecords(readPayments());
    };
    window.addEventListener("ledgerly:business-data-changed", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      active = false;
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
  const paidTotal = loadError ? null : visible.reduce((total, entry) => total + Number(entry.received ?? entry.amount ?? 0), 0);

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

  const persist = (next) => { setRecords(next); savePaymentOuts(next); notifyBusinessDataChanged(); };
  const newPayment = () => setEditor({ mode: "new", entry: { id: crypto.randomUUID(), number: String(records.length + 1), date: today(), payments: [blankPayment()], description: "", imageUrl: "", imageName: "", partyId: "", partyName: "", received: "" } });
  const editPayment = (record) => {
    const entry = normalizePayment(record);
    const advance = entry.advancePaymentId ? records.find((payment) => String(payment.id) === String(entry.advancePaymentId)) : null;
    if (advance && !advance.linkedInvoiceId) entry.payments = [...entry.payments, ...normalizePayment(advance).payments];
    setEditor({ mode: "edit", entry });
  };
  const savePayment = async () => {
    const entry = editor.entry;
    if (!entry.partyName.trim()) { toast.error("Select or enter a party."); return; }
    const amount = (entry.payments || []).reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    if (amount <= 0) { toast.error("Enter an amount greater than zero."); return; }
    for (const payment of entry.payments || []) {
      if (payment.type === "Bank" && !payment.bankAccountId) { toast.error(`Select a bank account for ${payment.type}.`); return; }
      if (["Cheque", "Bank"].includes(payment.type) && !String(payment.reference || "").trim()) { toast.error(`Enter the reference for ${payment.type} payment.`); return; }
    }
    const now = new Date().toISOString();
    const defaultFirm = getEffectiveCompanyInfo().name || "Company";
    const paymentId = entry.id || crypto.randomUUID();
    const paymentType = [...new Set(entry.payments.map((payment) => payment.type))].join(", ");
    const previousAdvance = entry.advancePaymentId ? records.find((record) => String(record.id) === String(entry.advancePaymentId)) : null;
    const splitParent = entry.splitFromPaymentId ? records.find((record) => String(record.id) === String(entry.splitFromPaymentId)) : null;
    const detachedParent = entry.linkedInvoiceId && splitParent?.advancePaymentId === paymentId
      ? { ...splitParent, advancePaymentId: "", advancePaymentNumber: "", splitGrossAmount: null, splitGrossPayments: null, updatedAt: now }
      : null;
    let settlement = { allocations: [], appliedAmount: 0, unallocatedAmount: amount, invoiceDueBefore: null, invoiceBalanceAfter: 0 };
    let bill = null;
    if (entry.linkedInvoiceId) {
      try {
        const allBills = await transactionsDb.listByType("purchase", { throwOnError: true });
        bill = allBills.find((purchase) => String(purchase.id) === String(entry.linkedInvoiceId));
      } catch (error) {
        toast.error(`Could not verify the linked purchase bill from MySQL: ${error.message}`);
        return;
      }
      if (!bill) { toast.error("The linked purchase bill could not be found in MySQL. Unlink it or select an unpaid bill."); return; }
      const billPartyId = String(bill.partyId || "");
      const paymentPartyId = String(entry.partyId || "");
      const billParty = String(bill.partyName || bill.supplier || "").trim().toLowerCase();
      const paymentParty = String(entry.partyName || "").trim().toLowerCase();
      const sameParty = billPartyId && paymentPartyId ? billPartyId === paymentPartyId : billParty === paymentParty;
      if (!sameParty) { toast.error("The linked purchase bill belongs to a different supplier. Choose this supplier’s bill."); return; }
      const otherPayments = getPaymentOuts().filter((payment) => ![paymentId, entry.advancePaymentId].filter(Boolean).some((id) => String(payment.id) === String(id)));
      const due = calculateInvoiceSettlement(bill, { kind: "purchase", payments: otherPayments }).outstanding;
      if (due <= 0.009) { toast.error("This purchase bill is already paid. Choose another bill with a balance due."); return; }
      const appliedAmount = Math.min(amount, due);
      settlement = {
        allocations: [{ invoiceId: String(bill.id), amount: appliedAmount }],
        appliedAmount,
        unallocatedAmount: Math.max(0, amount - appliedAmount),
        invoiceDueBefore: due,
        invoiceBalanceAfter: Math.max(0, due - appliedAmount),
      };
    }
    const linkedOverflow = entry.linkedInvoiceId ? Math.max(0, settlement.unallocatedAmount) : 0;
    const linkedApplied = entry.linkedInvoiceId ? Math.min(amount, settlement.appliedAmount) : amount;
    const splitMethods = entry.linkedInvoiceId && linkedOverflow > 0.009 ? splitPaymentMethods(entry.payments || [], linkedApplied) : { applied: entry.payments || [], advance: [] };
    const advancePaymentId = linkedOverflow > 0.009 ? (entry.advancePaymentId || `${paymentId}-advance`) : "";
    const saved = {
      ...entry,
      ...settlement,
      id: paymentId,
      amount: linkedApplied,
      received: linkedApplied,
      payments: splitMethods.applied,
      paymentType,
      status: entry.linkedInvoiceId ? "Used" : "Unused",
      unallocatedAmount: entry.linkedInvoiceId ? 0 : amount,
      advancePaymentId,
      advancePaymentNumber: advancePaymentId ? (entry.advancePaymentNumber || `${entry.number || "Payment"}-ADV`) : "",
      splitGrossAmount: linkedOverflow > 0.009 ? amount : null,
      splitGrossPayments: linkedOverflow > 0.009 ? entry.payments : null,
      splitFromPaymentId: entry.linkedInvoiceId ? "" : (entry.splitFromPaymentId || ""),
      linkedInvoiceNumber: entry.linkedInvoiceId ? (bill?.billNumber || bill?.invoiceNumber || bill?.documentNumber || bill?.number || entry.linkedInvoiceNumber || "") : "",
      firm: entry.firm || defaultFirm,
      user: entry.user || "You",
      createdAt: entry.createdAt || now,
      updatedAt: now,
      history: [...(entry.history || []), { action: editor.mode === "edit" ? "Updated payment" : "Created payment", at: now }],
    };
    const advancePayment = linkedOverflow > 0.009 ? {
      id: advancePaymentId,
      number: saved.advancePaymentNumber,
      date: entry.date || today(),
      partyId: entry.partyId || "",
      partyName: entry.partyName,
      amount: linkedOverflow,
      received: linkedOverflow,
      payments: splitMethods.advance,
      paymentType,
      status: "Unused",
      description: `Supplier advance remaining from Payment-Out ${entry.number || ""}`.trim(),
      linkedInvoiceId: "",
      allocations: [],
      appliedAmount: 0,
      unallocatedAmount: linkedOverflow,
      invoiceDueBefore: null,
      invoiceBalanceAfter: 0,
      splitFromPaymentId: paymentId,
      firm: entry.firm || defaultFirm,
      user: entry.user || "You",
      createdAt: entry.createdAt || now,
      updatedAt: now,
      history: [{ action: "Created as supplier advance", at: now }],
    } : null;

    try {
      if (detachedParent) await transactionsDb.save(toPaymentOutTransaction(detachedParent));
      await transactionsDb.save(toPaymentOutTransaction(saved));
      if (advancePayment) await transactionsDb.save(toPaymentOutTransaction(advancePayment));
      else if (previousAdvance) await transactionsDb.remove(previousAdvance.id);
      toast.success(editor.mode === "edit" ? "Payment updated successfully." : "Payment-Out recorded.");

    } catch (err) {
      console.error("[PaymentOut MySQL Save Error]", err?.message);
      toast.error(err.message || "Failed to save Payment-Out voucher to MySQL database.");
      return;
    }

    const remaining = records
      .filter((record) => String(record.id) !== String(saved.id) && String(record.id) !== String(entry.advancePaymentId || ""))
      .map((record) => String(record.id) === String(detachedParent?.id) ? detachedParent : record);
    persist(advancePayment ? [saved, advancePayment, ...remaining] : [saved, ...remaining]);

    // Auto-dispatch Meta WhatsApp transaction message if enabled in settings
    try {
      const currentSettings = getAppSettings();
      if ((currentSettings.txnMsgSendToParty ?? true) && currentSettings.txnMsgAutoPaymentOut) {
        const party = parties.find((p) => String(p.id) === String(saved.partyId) || (p.partyName || p.name) === saved.partyName);
        const phone = party?.phone || "";
        if (phone) {
          const msg = buildTransactionMessage({
            type: "paymentOut",
            number: saved.number,
            amount,
            balance: 0,
            settings: currentSettings,
          });
          sendMetaWhatsAppMessage({ phone, message: msg }).catch(() => {});
        }
      }
    } catch {}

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
      title: "Delete Payment-Out",
      message: `Delete Payment-Out payment ${entry.number}?`,
      confirmText: "Delete",
      confirmColor: "red",
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        const pairedAdvance = entry.advancePaymentId
          ? records.find((record) => String(record.id) === String(entry.advancePaymentId))
          : null;
        const splitParent = entry.splitFromPaymentId
          ? records.find((record) => String(record.id) === String(entry.splitFromPaymentId))
          : null;
        try {
          await transactionsDb.remove(entry.id);
          if (pairedAdvance) await transactionsDb.remove(pairedAdvance.id);
          if (splitParent?.advancePaymentId === entry.id) {
            await transactionsDb.save(toPaymentOutTransaction({ ...splitParent, advancePaymentId: "", advancePaymentNumber: "", splitGrossAmount: null, splitGrossPayments: null, updatedAt: new Date().toISOString() }));
          }
          persist(records
            .filter((record) => String(record.id) !== String(entry.id) && String(record.id) !== String(pairedAdvance?.id))
            .map((record) => String(record.id) === String(splitParent?.id) ? { ...splitParent, advancePaymentId: "", advancePaymentNumber: "", splitGrossAmount: null, splitGrossPayments: null } : record));
          toast.success(pairedAdvance ? `Payment ${entry.number} and its supplier advance deleted.` : `Payment ${entry.number} deleted.`);
        } catch (err) {
          console.error("[PaymentOut MySQL Delete Error]", err?.message);
          toast.error(err.message || `Failed to delete Payment-Out voucher from database.`);
        }
      },
    });
    setOpenMenu("");
  };
  const exportRows = () => {
    const rows = [["Date", "Payment No", "Party Name", "Total Amount", "Paid", "Payment Type", "Status"], ...visible.map((entry) => [entry.date, entry.number, entry.partyName, entry.amount, entry.received, entry.paymentType, entry.status])];
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "application/vnd.ms-excel;charset=utf-8" })); link.download = "payment-out-transactions.xls"; link.click(); URL.revokeObjectURL(link.href);
  };
  const datePreset = (value) => {
    setPreset(value); const date = new Date();
    if (value === "This Month") { setDateFrom(monthStart(date)); setDateTo(monthEnd(date)); }
    else if (value === "This Quarter") { const month = Math.floor(date.getMonth() / 3) * 3; setDateFrom(formatYMD(new Date(date.getFullYear(), month, 1))); setDateTo(formatYMD(new Date(date.getFullYear(), month + 3, 0))); }
    else if (value === "This Year") { setDateFrom(`${date.getFullYear()}-01-01`); setDateTo(`${date.getFullYear()}-12-31`); }
    else if (value === "All Time") { setDateFrom(""); setDateTo(""); }
  };

  const updateEntry = (key, value) => setEditor((current) => ({ ...current, entry: { ...current.entry, [key]: value } }));
  const updatePayment = (id, key, value) => updateEntry("payments", editor.entry.payments.map((payment) => payment.id === id ? { ...payment, [key]: value } : payment));
  const uploadPaymentImage = async (file) => {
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
      toast.success("Payment image added.");
    } catch (error) {
      toast.error(error.message || "Could not upload the payment image.");
    } finally {
      setImageUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };
  const paymentTotal = (editor?.entry.payments || []).reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  const billDueBefore = editor?.entry.linkedInvoiceId && editor.entry.invoiceDueBefore != null ? Number(editor.entry.invoiceDueBefore) : null;
  const appliedToBill = billDueBefore == null ? null : Math.min(paymentTotal, billDueBefore);
  const billBalanceAfter = appliedToBill == null ? null : Math.max(0, billDueBefore - appliedToBill);
  const supplierAdvance = appliedToBill == null ? null : Math.max(0, paymentTotal - appliedToBill);

  return <main className="flex h-full min-h-0 flex-col gap-1 bg-slate-100 p-1.5 text-slate-700">
    <header className="flex min-h-[68px] items-center justify-between bg-white px-5"><h1 className="text-2xl font-bold">Payment-Out <FiChevronDown className="ml-2 inline h-5 w-5" /></h1><Button onClick={newPayment} className="rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2 text-sm font-semibold text-white shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"><FiPlus className="h-4 w-4" /> Add Payment-Out</Button></header>
    {loadError && <Card role="alert" className="border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{loadError} Displayed totals are unavailable until the database can be reached.</Card>}
    <Card className="flex min-h-[88px] flex-wrap items-center gap-3 px-5 py-4"><span className="font-semibold">Filter by:</span><label className="flex h-11 items-center gap-2 rounded-full bg-blue-50 px-4"><select value={preset} onChange={(event) => datePreset(event.target.value)} className="bg-transparent font-medium outline-none">{["This Month", "This Quarter", "This Year", "All Time", "Custom"].map((value) => <option key={value}>{value}</option>)}</select></label><label className="flex h-11 items-center gap-2 rounded-full bg-blue-50 px-4"><FiCalendar /><input aria-label="Date from" type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPreset("Custom"); }} className="w-36 bg-transparent outline-none" /><span>To</span><input aria-label="Date to" type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPreset("Custom"); }} className="w-36 bg-transparent outline-none" /></label></Card>
    <Card className="min-h-[150px] p-5"><div className="w-full max-w-md rounded-lg border border-violet-200 bg-violet-50/50 p-4"><div className="flex items-start justify-between"><div><p className="text-base text-slate-500">Total Amount</p><p className="text-2xl font-bold">{money(amountTotal)}</p></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-sm text-emerald-600">{visible.length} payments ↗</span></div><p className="mt-5 text-slate-500">Paid: <b className="text-slate-800">{money(paidTotal)}</b></p></div></Card>
    <Card className="flex min-h-0 flex-1 flex-col"><div className="flex min-h-[68px] items-center justify-between px-5"><h2 className="text-lg font-semibold">Transactions</h2><div className="flex items-center gap-4 text-slate-500">{searchOpen && <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search payments" className="h-9 w-48 rounded-md border border-slate-300 px-3 outline-none focus:border-blue-500" />}<button aria-label="Search" onClick={() => { setSearchOpen((value) => !value); if (searchOpen) setSearch(""); }} className="text-xl hover:text-blue-600"><FiSearch /></button><button aria-label="Export Excel" onClick={exportRows} title="Download Excel" className="font-bold text-emerald-600">xls</button><button aria-label="Print" onClick={() => setPrintModalOpen(true)} title="Print" className="text-xl hover:text-blue-600"><FiPrinter /></button></div></div>
      {visible.length ? <div className="min-h-0 flex-1 overflow-auto"><table className="w-full min-w-[1000px] border-collapse text-left text-sm"><thead className="sticky top-0 z-10 bg-slate-50 text-xs font-bold text-slate-500"><tr>{["Date", "Ref. no.", "Party Name", "Total Amount", "Paid", "Payment Type", "Status", "Actions"].map((label) => <th key={label} className="border-y border-slate-200 px-3 py-4">{label} {label !== "Actions" && <FiFilter className="ml-2 inline" />}</th>)}</tr></thead><tbody>{visible.map((entry) => <tr key={entry.id} className="border-b border-slate-100 odd:bg-sky-50 even:bg-white hover:bg-sky-100"><td className="px-3 py-4">{formatDate(entry.date)}</td><td className="px-3 py-4 text-right">{entry.number}</td><td className="px-3 py-4 font-medium">{entry.partyName}</td><td className="px-3 py-4 text-right">{money(entry.amount)}</td><td className="px-3 py-4 text-right">{money(entry.received ?? entry.amount)}</td><td className="px-3 py-4">{entry.paymentType}</td><td className={`px-3 py-4 font-medium ${entry.status === "Unused" ? "text-rose-500" : "text-emerald-600"}`}><span>{entry.status}</span>{entry.splitFromPaymentId && <small className="block whitespace-nowrap font-normal text-slate-500">Supplier advance from payment {entry.number?.replace(/-ADV$/, "")}</small>}{entry.linkedInvoiceId && <small className="block whitespace-nowrap font-normal text-slate-500">{money(entry.appliedAmount || entry.amount)} applied</small>}</td><td className="relative px-3 py-3"><div className="flex items-center gap-3"><button title="Print" onClick={() => openPayment(entry, true)}><FiPrinter className="h-5 w-5" /></button><button title="Link payment" onClick={() => { editPayment(entry); setLinkOpen(true); }} className="text-lg">↗</button><button aria-label="Payment actions" aria-expanded={openMenu === entry.id} onClick={(event) => toggleMenu(entry, event)} className="p-1"><FiMoreVertical /></button></div>{openMenu === entry.id && <><div className="fixed inset-0 z-[90] cursor-default bg-transparent" onClick={() => setOpenMenu("")} /><div style={{ ...(menuPosition.bottom != null ? { bottom: menuPosition.bottom } : { top: menuPosition.top }), right: menuPosition.right, maxHeight: menuPosition.maxHeight }} className="fixed z-[100] w-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl">{["View/Edit", "Open PDF", "Print", "Delete", "View History"].map((action) => <button key={action} onClick={() => { setOpenMenu(""); if (action === "View/Edit") editPayment(entry); else if (action === "Open PDF") openPayment(entry); else if (action === "Print") openPayment(entry, true); else if (action === "Delete") remove(entry); else setHistory(entry); }} className={`block w-full rounded px-3 py-2.5 text-left hover:bg-blue-50 ${action === "Delete" ? "text-rose-600" : ""}`}>{action}</button>)}</div></>}</td></tr>)}</tbody></table></div> : <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 py-8 text-center"><div className="grid h-32 w-32 place-items-center rounded-full bg-blue-100 text-blue-400"><FiCalendar className="h-14 w-14" /></div><h2 className="mt-6 text-lg font-semibold">No Transactions to show</h2><p className="mt-2 text-sm text-slate-400">You haven't added any transactions yet.</p><Button onClick={newPayment} className="mt-6 rounded-lg bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition inline-flex items-center gap-1.5"><FiPlus className="h-4 w-4" /> Add Payment-Out</Button></div>}</Card>

    {editor && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3" onMouseDown={(event) => { if (event.target === event.currentTarget) { setEditor(null); setLinkOpen(false); } }}><section className="flex max-h-[92vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-lg bg-white shadow-2xl"><header className="flex items-center justify-between border-b px-8 py-5"><h2 className="text-2xl font-bold text-slate-800">Payment-Out</h2><div className="flex items-center gap-8"><button type="button" title="Settings" onClick={() => navigate("/settings?tab=transaction")} className="text-2xl text-slate-400 hover:text-slate-600">⚙</button><button type="button" onClick={() => { setEditor(null); setLinkOpen(false); }} aria-label="Close" className="text-3xl text-slate-400"><FiX /></button></div></header><div className="min-h-0 flex-1 overflow-auto px-8 py-7"><div className="grid min-h-[620px] grid-cols-1 gap-8 lg:grid-cols-[minmax(500px,1fr)_minmax(400px,1fr)]"><div><div className="grid gap-5 sm:grid-cols-[minmax(280px,1fr)_minmax(260px,1fr)]"><div><label className="mb-1 block text-slate-500">Party <span className="text-rose-500">*</span></label><input list="payment-out-parties" value={editor.entry.partyName} onChange={(event) => { const party = parties.find((value) => (value.partyName || value.name) === event.target.value); updateEntry("partyName", event.target.value); updateEntry("partyId", party?.id || ""); }} placeholder="Select or enter party" className="h-14 w-full rounded-md border border-slate-300 px-4 text-lg outline-none focus:border-blue-500" /><datalist id="payment-out-parties">{parties.map((party) => <option key={party.id} value={party.partyName || party.name}>{party.phone}</option>)}</datalist>{editor.entry.partyId && <p className="px-4 pt-1 text-sm font-semibold text-teal-500">BAL: {money(parties.find((party) => String(party.id) === String(editor.entry.partyId))?.openingBalance || 0)}</p>}</div><div className="space-y-5"><label className="flex items-center justify-between gap-5 text-slate-500">Payment No<input value={editor.entry.number} onChange={(event) => updateEntry("number", event.target.value)} className="w-36 border-b border-slate-300 px-2 py-2 text-lg text-slate-800 outline-none" /></label><label className="flex items-center justify-between gap-5 text-slate-500">Date<input type="date" value={editor.entry.date} onChange={(event) => updateEntry("date", event.target.value)} className="w-44 border-b border-slate-300 px-2 py-2 text-lg text-slate-800 outline-none" /></label></div></div>
      <div className="mt-8 max-w-[760px] space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:p-5">{(editor.entry.payments || []).map((payment) => <section key={payment.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"><div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><label className="block min-w-0 text-sm font-medium text-slate-600">Payment type<select value={payment.type} onChange={(event) => updatePayment(payment.id, "type", event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">{paymentTypes.map((type) => <option key={type}>{type}</option>)}</select></label><label className="block min-w-0 text-sm font-medium text-slate-600">Amount<input type="number" min="0" step="0.01" value={payment.amount} onChange={(event) => updatePayment(payment.id, "amount", event.target.value)} placeholder="0.00" className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label><button type="button" aria-label="Remove payment type" disabled={(editor.entry.payments || []).length === 1} onClick={() => updateEntry("payments", editor.entry.payments.filter((value) => value.id !== payment.id))} className="h-11 rounded-lg border border-rose-200 px-3 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"><FiTrash2 /></button></div><PaymentMethodDetails type={payment.type} bankAccounts={bankAccounts} bankAccountId={payment.bankAccountId} reference={payment.reference} chequeDate={payment.chequeDate} onChange={(key, value) => updatePayment(payment.id, key, value)} onAddBank={() => navigate("/cash-bank/bank-accounts")} className="mt-3" /></section>)}<div className="flex flex-wrap items-center justify-end border-t border-slate-200 pt-3"><b className="text-sm text-slate-700">Total payment: {money(paymentTotal)}</b></div></div>{editor.entry.linkedInvoiceId && <div className="mt-3 grid gap-1 border-t border-slate-200 pt-3 text-sm sm:grid-cols-2"><span className="text-slate-600">Applied to purchase bill: <b className="text-slate-800">{appliedToBill == null ? "Recalculating on save" : money(appliedToBill)}</b></span><span className="text-slate-600">Bill balance after payment: <b className="text-rose-600">{billBalanceAfter == null ? "—" : money(billBalanceAfter)}</b></span><span className="text-slate-600">Remaining supplier advance: <b className="text-emerald-700">{supplierAdvance == null ? "—" : money(supplierAdvance)}</b></span></div>}
      <label className="mt-6 block max-w-[400px] text-slate-500"><textarea value={editor.entry.description} onChange={(event) => updateEntry("description", event.target.value)} placeholder="Description" className="mt-1 h-40 w-full resize-none rounded-md border border-slate-300 p-4 outline-none focus:border-blue-500" /></label><div className="mt-5 max-w-[400px] rounded-lg border border-slate-200 bg-white p-4"><div className="mb-3"><h3 className="font-semibold text-slate-700">Payment image</h3><p className="mt-1 text-xs text-slate-500">Attach a photo or scan of the payment proof. Image files up to 10 MB.</p></div><input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => uploadPaymentImage(event.target.files?.[0])} />{editor.entry.imageUrl ? <div className="flex items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2"><span className="flex min-w-0 items-center gap-2 truncate text-sm font-medium text-emerald-800"><FiCamera className="shrink-0"/><span className="truncate">{editor.entry.imageName || "Payment image attached"}</span></span><div className="flex shrink-0 items-center gap-3"><ImageAttachmentPreview src={editor.entry.imageUrl} name={editor.entry.imageName || "Payment proof image"}/><button type="button" onClick={() => imageInputRef.current?.click()} className="text-sm font-medium text-blue-700 hover:underline">Change</button><button type="button" onClick={() => { updateEntry("imageUrl", ""); updateEntry("imageName", ""); }} className="text-sm text-rose-600 hover:underline">Remove</button></div></div> : <button type="button" disabled={imageUploading} onClick={() => imageInputRef.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-blue-300 bg-blue-50 px-4 py-3 font-semibold text-blue-700 transition hover:border-blue-500 hover:bg-blue-100 disabled:cursor-wait disabled:opacity-60"><FiCamera className="h-5 w-5"/>{imageUploading ? "Uploading image…" : "Add payment image"}</button>}</div></div><div className="flex flex-col justify-center"><label className="flex items-center justify-between gap-5 text-slate-500">Paid<input value={money(paymentTotal)} readOnly className="h-12 w-64 rounded-md border border-slate-300 bg-slate-50 px-4 text-right text-lg text-slate-800" /></label><p className="mt-2 text-sm text-slate-400">The payment amount is calculated from its payment methods.</p></div></div></div><footer className="flex flex-wrap items-center justify-between gap-3 border-t px-8 py-4"><Button onClick={() => setLinkOpen(true)} className="bg-emerald-500 text-white hover:bg-emerald-600">{editor.entry.linkedInvoiceId ? "CHANGE LINKED BILL" : "LINK PAYMENT"}</Button><div className="ml-auto flex gap-3"><Button onClick={async () => { const shared = await shareDocumentDetails({ title: "Payment Out Voucher", number: editor.entry.number, party: editor.entry.partyName, date: editor.entry.date, amount: paymentTotal, description: editor.entry.description }); if (!shared) toast.error("Could not open sharing. Allow pop-ups and try again."); }} className="border border-blue-300 text-blue-600">Share <FiChevronDown /></Button><Button onClick={() => openPayment({ ...editor.entry, amount: paymentTotal }, true)} className="border border-slate-300 text-slate-600">Print</Button><Button onClick={savePayment} className="bg-blue-600 px-10 text-white hover:bg-blue-700">Save</Button></div></footer></section></div>}
    <PaymentOutLinkModal
      isOpen={linkOpen && Boolean(editor)}
      onClose={() => setLinkOpen(false)}
      partyName={editor?.entry?.partyName || ""}
      partyId={editor?.entry?.partyId || ""}
      paymentAmount={paymentTotal}
      currentLinkedId={editor?.entry?.linkedInvoiceId || ""}
      currentPaymentId={editor?.entry?.id || ""}
      currentAdvancePaymentId={editor?.entry?.advancePaymentId || ""}
      onLink={(id, number, bill) => {
        updateEntry("linkedInvoiceId", id);
        updateEntry("linkedInvoiceNumber", number);
        updateEntry("invoiceDueBefore", bill?.due ?? null);
        updateEntry("invoiceBalanceAfter", bill ? Math.max(0, bill.due - paymentTotal) : 0);
      }}
    />
    {history && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistory(null); }}><section className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl"><div className="mb-4 flex justify-between"><h3 className="text-lg font-bold">Payment History · Payment {history.number}</h3><button onClick={() => setHistory(null)}><FiX /></button></div><div className="space-y-3">{(history.history || []).length ? history.history.map((event, index) => <p key={index} className="rounded bg-slate-50 p-3">{event.action}<span className="block text-xs text-slate-500">{new Date(event.at).toLocaleString()}</span></p>) : <p className="text-slate-500">No history recorded yet.</p>}</div><div className="mt-5 flex justify-end"><Button onClick={() => setHistory(null)} className="bg-blue-600 text-white">Close</Button></div></section></div>}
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
      title="Payment-Out Report"
      dateFrom={dateFrom}
      dateTo={dateTo}
      user={user}
      records={printRecords}
      totalLabel="Total Paid:"
      totalAmount={paidTotal}
      onClose={() => setPrintModalOpen(false)}
    />
  </main>;
}
