import { parseYMD } from "../utils/billWiseProfit.js";
import { getSaleInvoices } from "./salesStorage.js";
import { getPurchaseBills } from "./purchaseBillsStorage.js";
import { getParties } from "./partiesStorage.js";
import { getCompanyProfile } from "./companyProfileStorage.js";
import { readTransactionCollection, readTransactionValue, transactionStorageKeys } from "./transactionRepository.js";

/**
 * Normalizes month/year string (e.g. "11/2026", "2026-11", "11-2026") to { year, month } numbers.
 */
export function parseMonthYear(val) {
  if (!val) {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  }
  if (typeof val === "string") {
    const s = val.trim();
    // MM/YYYY or MM-YYYY
    const m1 = s.match(/^(\d{1,2})[-/](\d{4})$/);
    if (m1) {
      return { year: Number(m1[2]), month: Number(m1[1]) };
    }
    // YYYY-MM or YYYY/MM
    const m2 = s.match(/^(\d{4})[-/](\d{1,2})$/);
    if (m2) {
      return { year: Number(m2[1]), month: Number(m2[2]) };
    }
  }
  const d = new Date(val);
  if (!isNaN(d.getTime())) {
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/**
 * Returns formatted start and end dates (YYYY-MM-DD) for a month range.
 */
export function getPeriodDateRange(fromMonthYear, toMonthYear) {
  const from = parseMonthYear(fromMonthYear);
  const to = parseMonthYear(toMonthYear);

  const fromMonthStr = String(from.month).padStart(2, "0");
  const toMonthStr = String(to.month).padStart(2, "0");

  const fromDate = `${from.year}-${fromMonthStr}-01`;
  const lastDay = new Date(to.year, to.month, 0).getDate();
  const toDate = `${to.year}-${toMonthStr}-${String(lastDay).padStart(2, "0")}`;

  return { fromDate, toDate };
}

/**
 * Safely extracts a YYYY-MM-DD date from a transaction record.
 */
export function getRecordDate(rec) {
  if (!rec) return "";
  const raw = rec.form?.invoiceDate || rec.form?.billDate || rec.invoiceDate || rec.billDate || rec.date || rec.createdAt || "";
  return parseYMD(raw);
}

/**
 * Checks if a transaction is voided or cancelled.
 */
export function isRecordCancelled(rec, uiActions = {}) {
  if (!rec) return true;
  if (rec.cancelled || rec.isCancelled || rec.deleted || rec.isDeleted) return true;
  const status = String(rec.status || "").trim().toLowerCase();
  if (status === "cancelled" || status === "canceled" || status === "void" || status === "deleted") {
    return true;
  }
  const idStr = String(rec.id || rec.invoiceId || "");
  if (uiActions.cancelled && typeof uiActions.cancelled === "object" && uiActions.cancelled[idStr]) {
    return true;
  }
  if (uiActions.deleted && Array.isArray(uiActions.deleted) && uiActions.deleted.map(String).includes(idStr)) {
    return true;
  }
  return false;
}

/**
 * Safely parses numbers.
 */
function num(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Extracts percentage number from a tax rate string (e.g. "GST 18%", "IGST 12%", "5", "NONE" -> 18, 12, 5, 0).
 */
export function extractTaxRateNumber(rateStr) {
  if (!rateStr) return 0;
  const s = String(rateStr).trim().toUpperCase();
  if (s === "NONE" || s === "EXEMPT" || s === "NIL") return 0;
  const match = s.match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

/**
 * Reads local storage safely.
 */
function readLocal(key) {
  try {
    return readTransactionValue(key, []);
  } catch {
    return [];
  }
}

/**
 * Resolves GST breakdown for an item line in an invoice or bill.
 */
export function resolveLineGst(row = {}, isInterstate = false) {
  const calculated = row.calculated || {};
  const qty = Math.max(0, num(row.qty ?? calculated.qty));
  const price = Math.max(0, num(row.price));
  const taxRate = extractTaxRateNumber(row.taxRate);
  const taxable = num(calculated.taxable ?? (row.priceMode === "With Tax" ? (qty * price) / (1 + taxRate / 100) : qty * price));
  const explicitTax = calculated.tax ?? row.taxAmount ?? row.tax_amount;
  const tax = num(explicitTax ?? (taxable * taxRate) / 100);

  // If explicit tax breakdown is provided on row or calculated
  const rawCgst = row.cgstAmount ?? calculated.cgst ?? (calculated.cgstAmount);
  const rawSgst = row.sgstAmount ?? calculated.sgst ?? (calculated.sgstAmount);
  const rawIgst = row.igstAmount ?? calculated.igst ?? (calculated.igstAmount);
  const rawCess = row.cessAmount ?? calculated.cess ?? (calculated.cessAmount) ?? 0;

  const hasExplicitTaxSplit = rawCgst != null || rawSgst != null || rawIgst != null;
  const explicitTaxSplitTotal = num(rawCgst) + num(rawSgst) + num(rawIgst) + num(rawCess);
  if (hasExplicitTaxSplit && (explicitTaxSplitTotal > 0 || tax === 0)) {
    return {
      taxable,
      tax: num(tax || (num(rawCgst) + num(rawSgst) + num(rawIgst) + num(rawCess))),
      taxRate,
      cgst: num(rawCgst),
      sgst: num(rawSgst),
      igst: num(rawIgst),
      cess: num(rawCess),
      isInterstate: num(rawIgst) > 0,
    };
  }

  // Derive tax split based on interstate flag or taxRate prefix
  const isIgstRate = String(row.taxRate || "").toUpperCase().includes("IGST");
  const forceInterstate = isInterstate || isIgstRate;

  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  const cess = num(rawCess);

  if (tax > 0) {
    if (forceInterstate) {
      igst = tax;
    } else {
      cgst = Number((tax / 2).toFixed(2));
      sgst = Number((tax - cgst).toFixed(2));
    }
  }

  return {
    taxable,
    tax,
    taxRate,
    cgst,
    sgst,
    igst,
    cess,
    isInterstate: forceInterstate,
  };
}

/**
 * Main GSTR-3B Calculation Engine
 */
export function calculateGSTR3BData({
  sales = [],
  purchases = [],
  saleReturns = [],
  purchaseReturns = [],
  parties = [],
  companyProfile = null,
  fromMonthYear = "11/2026",
  toMonthYear = "11/2026",
  considerNonTaxAsExempted = false,
  saleUiActions = {},
}) {
  const { fromDate, toDate } = getPeriodDateRange(fromMonthYear, toMonthYear);

  // Home state resolution (defaults to Maharashtra)
  const homeState = (companyProfile?.state || "Maharashtra").trim().toLowerCase();
  const homeGstin = String(companyProfile?.gstin || "").trim();
  const homeGstinPrefix = homeGstin.length >= 2 ? homeGstin.slice(0, 2) : "";

  const checkInterstate = (stateOfSupply, partyState, gstin) => {
    const supply = String(stateOfSupply || partyState || "").trim();
    const isExplicit = supply && supply.toLowerCase() !== "none" && supply.toLowerCase() !== homeState;
    const cleanGst = String(gstin || "").trim();
    const prefix = cleanGst.length >= 2 ? cleanGst.slice(0, 2) : "";
    let isGst = false;
    if (prefix && /^\d{2}$/.test(prefix)) {
      if (homeGstinPrefix && /^\d{2}$/.test(homeGstinPrefix)) {
        isGst = prefix !== homeGstinPrefix;
      } else if (homeState === "maharashtra") {
        isGst = prefix !== "27";
      }
    }
    return Boolean(isExplicit || isGst);
  };

  // Create party lookup map
  const partyMap = new Map();
  (parties || []).forEach((p) => {
    if (!p) return;
    const nameKey = String(p.partyName || p.name || "").trim().toLowerCase();
    const idKey = String(p.id || "").trim();
    if (nameKey) partyMap.set(nameKey, p);
    if (idKey) partyMap.set(idKey, p);
  });

  // Filter valid transactions by date range
  const salesInPeriod = (sales || []).filter((s) => {
    if (isRecordCancelled(s, saleUiActions)) return false;
    const dt = getRecordDate(s);
    return dt && dt >= fromDate && dt <= toDate;
  });

  const purchasesInPeriod = (purchases || []).filter((p) => {
    if (isRecordCancelled(p)) return false;
    const dt = getRecordDate(p);
    return dt && dt >= fromDate && dt <= toDate;
  });

  const returnsInPeriod = (saleReturns || []).filter((r) => {
    if (isRecordCancelled(r)) return false;
    const dt = getRecordDate(r);
    return dt && dt >= fromDate && dt <= toDate;
  });

  const purchaseReturnsInPeriod = (purchaseReturns || []).filter((r) => {
    if (isRecordCancelled(r)) return false;
    const dt = getRecordDate(r);
    return dt && dt >= fromDate && dt <= toDate;
  });

  // Diagnostics list for records requiring user review
  const diagnostics = [];

  // ----------------------------------------------------
  // SECTION 1 & 2: OUTWARD SUPPLIES & INTER-STATE DETAILS
  // ----------------------------------------------------
  let s1_otherThanZero_taxable = 0;
  let s1_otherThanZero_igst = 0;
  let s1_otherThanZero_cgst = 0;
  let s1_otherThanZero_sgst = 0;
  let s1_otherThanZero_cess = 0;
  let s1_outwardRcm_taxable = 0;
  let s1_outwardRcm_tax = 0;

  let s1_zeroRated_taxable = 0;
  let s1_zeroRated_igst = 0;
  let s1_zeroRated_cess = 0;

  let s1_nilExempt_taxable = 0;
  let s1_nonGst_taxable = 0;

  // State-wise map for Table 2: Place of Supply -> { unregistered: { taxable, igst }, composition: { taxable, igst }, uin: { taxable, igst } }
  const table2StateMap = new Map();
  const outwardRcmTransactions = [];

  salesInPeriod.forEach((sale) => {
    const custName = String(sale.form?.customer || sale.customer || sale.party || sale.partyName || "").trim();
    const party = partyMap.get(custName.toLowerCase()) || {};

    const stateOfSupply = String(
      sale.form?.stateOfSupply || party.state || ""
    ).trim();

    const gstin = String(party.gstin || sale.form?.gstin || "").trim();
    const isInterstate = checkInterstate(sale.form?.stateOfSupply, party.state, gstin);

    const partyGstType = String(party.gstType || "").toLowerCase();
    const isUnregistered = partyGstType.includes("unregistered") || partyGstType.includes("consumer") || !gstin;
    const isComposition = partyGstType.includes("composition");
    const isUin = partyGstType.includes("uin");

    const rows = sale.rows || sale.items || [];
    const isOutwardRcm = Boolean(sale.reverseCharge || sale.reverse_charge || sale.isReverseCharge || sale.isRcm || sale.form?.reverseCharge || sale.form?.isReverseCharge || sale.form?.isRcm);
    let outwardRcmTaxable = 0;
    let outwardRcmTax = 0;
    rows.forEach((row) => {
      if (!row || !row.item) return;
      const gst = resolveLineGst(row, isInterstate);

      const rateLabel = String(row.taxRate || "").trim().toLowerCase();
      const supplyClass = String(row.supplyType || row.gstSupplyType || sale.supplyType || sale.gstSupplyType || sale.form?.supplyType || "").trim().toLowerCase();
      const isZeroRated = gst.taxRate === 0 && Boolean(
        row.isZeroRated || row.zeroRated || row.isExport || row.isSez ||
        sale.isZeroRated || sale.zeroRated || sale.isExport || sale.isSez ||
        sale.form?.isZeroRated || sale.form?.zeroRated || sale.form?.isExport || sale.form?.isSez ||
        /zero.?rated|export|sez/.test(supplyClass)
      );
      const isNilOrExempt = gst.taxRate === 0 && !isZeroRated && (considerNonTaxAsExempted || /nil|exempt|^none$/.test(rateLabel));

      if (isOutwardRcm) {
        // Supplier-side RCM sales are tracked separately and are not counted as this business's output tax liability.
        outwardRcmTaxable += gst.taxable;
        outwardRcmTax += gst.tax;
      } else if (isZeroRated) {
        s1_zeroRated_taxable += gst.taxable;
        s1_zeroRated_igst += gst.igst;
        s1_zeroRated_cess += gst.cess;
      } else if (isNilOrExempt) {
        s1_nilExempt_taxable += gst.taxable;
      } else if (gst.tax > 0) {
        s1_otherThanZero_taxable += gst.taxable;
        s1_otherThanZero_cgst += gst.cgst;
        s1_otherThanZero_sgst += gst.sgst;
        s1_otherThanZero_igst += gst.igst;
        s1_otherThanZero_cess += gst.cess;

        // Populate Table 2 if Interstate and made to Unregistered, Composition, or UIN
        if (gst.isInterstate) {
          const stateKey = stateOfSupply && stateOfSupply.toLowerCase() !== "none" ? stateOfSupply : "Other State";
          if (!table2StateMap.has(stateKey)) {
            table2StateMap.set(stateKey, {
              unregisteredTaxable: 0,
              unregisteredIgst: 0,
              compositionTaxable: 0,
              compositionIgst: 0,
              uinTaxable: 0,
              uinIgst: 0,
            });
          }
          const stateData = table2StateMap.get(stateKey);
          if (isComposition) {
            stateData.compositionTaxable += gst.taxable;
            stateData.compositionIgst += gst.igst;
          } else if (isUin) {
            stateData.uinTaxable += gst.taxable;
            stateData.uinIgst += gst.igst;
          } else if (isUnregistered) {
            stateData.unregisteredTaxable += gst.taxable;
            stateData.unregisteredIgst += gst.igst;
          }
        }
      } else {
        if (considerNonTaxAsExempted) {
          s1_nilExempt_taxable += gst.taxable;
        } else {
          s1_nonGst_taxable += gst.taxable;
        }
      }
    });
    if (isOutwardRcm && outwardRcmTaxable > 0) {
      s1_outwardRcm_taxable += outwardRcmTaxable;
      s1_outwardRcm_tax += outwardRcmTax;
      outwardRcmTransactions.push({
        id: sale.id || sale.invoiceId || sale.documentNumber || "",
        number: sale.invoiceNumber || sale.documentNumber || sale.form?.invoiceNumber || "",
        party: custName,
        date: getRecordDate(sale),
        taxable: outwardRcmTaxable,
        tax: outwardRcmTax,
      });
    }
  });

  // Adjust for Credit Notes (Sale Returns)
  returnsInPeriod.forEach((cn) => {
    const custName = String(cn.party || "").trim();
    const party = partyMap.get(custName.toLowerCase()) || {};
    const stateOfSupply = String(party.state || "").trim();
    const isInterstate = stateOfSupply && stateOfSupply.toLowerCase() !== homeState;
    const linkedInvoice = String(cn.linkedInvoiceId || cn.invoiceId || cn.originalInvoiceId || "");
    const linkedNumber = String(cn.originalInvoiceNumber || cn.invoiceNumber || cn.billNumber || "").toLowerCase();
    const originalSale = (sales || []).find((sale) =>
      (linkedInvoice && [sale.id, sale.invoiceId].some((id) => String(id || "") === linkedInvoice)) ||
      (linkedNumber && [sale.invoiceNumber, sale.documentNumber, sale.form?.invoiceNumber].some((number) => String(number || "").toLowerCase() === linkedNumber))
    );
    const rcmReturn = Boolean(cn.reverseCharge || cn.reverse_charge || cn.isReverseCharge || cn.isRcm || originalSale?.reverseCharge || originalSale?.reverse_charge || originalSale?.isReverseCharge || originalSale?.isRcm || originalSale?.form?.reverseCharge || originalSale?.form?.isReverseCharge || originalSale?.form?.isRcm);

    const rows = cn.rows || [];
    rows.forEach((row) => {
      const gst = resolveLineGst(row, isInterstate);
      const zeroRatedNote = gst.taxRate === 0 && Boolean(
        row.isZeroRated || row.zeroRated || row.isExport || row.isSez ||
        cn.isZeroRated || cn.zeroRated || cn.isExport || cn.isSez ||
        /zero.?rated|export|sez/i.test(String(row.supplyType || row.gstSupplyType || cn.supplyType || cn.gstSupplyType || ""))
      );
      if (zeroRatedNote) {
        s1_zeroRated_taxable -= gst.taxable;
        s1_zeroRated_igst -= gst.igst;
        s1_zeroRated_cess -= gst.cess;
      }
      if (gst.tax > 0) {
        if (rcmReturn) {
          s1_outwardRcm_taxable -= gst.taxable;
          s1_outwardRcm_tax -= gst.tax;
          outwardRcmTransactions.push({ id: cn.id || "", number: cn.returnNo || cn.invoiceNumber || "Credit note", party: custName, date: getRecordDate(cn), taxable: -gst.taxable, tax: -gst.tax });
        } else {
          s1_otherThanZero_taxable -= gst.taxable;
          s1_otherThanZero_cgst -= gst.cgst;
          s1_otherThanZero_sgst -= gst.sgst;
          s1_otherThanZero_igst -= gst.igst;
          s1_otherThanZero_cess -= gst.cess;
        }
      }
    });
  });

  // ----------------------------------------------------
  // SECTION 1(d) & 3: INWARD SUPPLIES & ELIGIBLE ITC
  // ----------------------------------------------------
  let s1_rcm_taxable = 0;
  let s1_rcm_igst = 0;
  let s1_rcm_cgst = 0;
  let s1_rcm_sgst = 0;
  let s1_rcm_cess = 0;
  let s1_rcm_tax_paid = 0;

  // Table 3 ITC breakdown
  let itc_importGoods_igst = 0;
  let itc_importGoods_cess = 0;

  let itc_importServices_igst = 0;
  let itc_importServices_cess = 0;

  let itc_rcm_igst = 0;
  let itc_rcm_cgst = 0;
  let itc_rcm_sgst = 0;
  let itc_rcm_cess = 0;
  const inwardRcmTransactions = [];

  let itc_isd_igst = 0;
  let itc_isd_cgst = 0;
  let itc_isd_sgst = 0;
  let itc_isd_cess = 0;

  let itc_allOther_igst = 0;
  let itc_allOther_cgst = 0;
  let itc_allOther_sgst = 0;
  let itc_allOther_cess = 0;

  let itc_ineligible_17_5_igst = 0;
  let itc_ineligible_17_5_cgst = 0;
  let itc_ineligible_17_5_sgst = 0;
  let itc_ineligible_17_5_cess = 0;

  let itc_ineligible_other_igst = 0;
  let itc_ineligible_other_cgst = 0;
  let itc_ineligible_other_sgst = 0;
  let itc_ineligible_other_cess = 0;

  // Table 4: Exempt, Nil-rated & Non-GST inward supplies
  let s4_exempt_interstate = 0;
  let s4_exempt_intrastate = 0;
  let s4_nongst_interstate = 0;
  let s4_nongst_intrastate = 0;

  purchasesInPeriod.forEach((bill) => {
    const suppName = String(bill.form?.customer || bill.partyName || bill.supplier || bill.party || "").trim();
    const party = partyMap.get(suppName.toLowerCase()) || {};

    const gstin = String(party.gstin || bill.form?.gstin || "").trim();
    const isInterstate = checkInterstate(bill.form?.stateOfSupply, party.state, gstin);

    const isRcm = Boolean(bill.isReverseCharge || bill.reverseCharge || bill.reverse_charge || bill.isRcm || bill.form?.isReverseCharge || bill.form?.reverseCharge || bill.form?.isRcm);
    const isCompositionSupplier = String(party.gstType || "").toLowerCase().includes("composition");

    const rows = bill.rows || bill.items || [];
    let billRcmTaxable = 0;
    let billRcmTax = 0;
    let billRcmCgst = 0;
    let billRcmSgst = 0;
    let billRcmIgst = 0;
    let billRcmCess = 0;
    rows.forEach((row) => {
      if (!row || !row.item) return;
      const gst = resolveLineGst(row, isInterstate);

      if (isRcm) {
        // Table 1(d) Inward supplies liable to reverse charge
        s1_rcm_taxable += gst.taxable;
        s1_rcm_cgst += gst.cgst;
        s1_rcm_sgst += gst.sgst;
        s1_rcm_igst += gst.igst;
        s1_rcm_cess += gst.cess;
        billRcmTaxable += gst.taxable;
        billRcmTax += gst.tax;
        billRcmCgst += gst.cgst;
        billRcmSgst += gst.sgst;
        billRcmIgst += gst.igst;
        billRcmCess += gst.cess;

        // RCM ITC is claimable only for the portion reported as paid and explicitly marked eligible.
      } else if (gst.tax > 0) {
        // Normal eligible purchase -> Table 3(A)(5) All other ITC
        itc_allOther_cgst += gst.cgst;
        itc_allOther_sgst += gst.sgst;
        itc_allOther_igst += gst.igst;
        itc_allOther_cess += gst.cess;
      } else {
        // 0% or exempt purchase -> Table 4
        if (isCompositionSupplier || considerNonTaxAsExempted || String(row.taxRate || "").includes("0%")) {
          if (isInterstate) s4_exempt_interstate += gst.taxable;
          else s4_exempt_intrastate += gst.taxable;
        } else {
          if (isInterstate) s4_nongst_interstate += gst.taxable;
          else s4_nongst_intrastate += gst.taxable;
        }
      }
    });
    if (isRcm && billRcmTaxable > 0) {
      const additionalFields = bill.additionalFields || bill.additional_fields || {};
      const paidAmount = Math.max(0, num(
        bill.reverseChargeTaxPaidAmount ?? additionalFields.reverseChargeTaxPaidAmount ?? bill.form?.reverseChargeTaxPaidAmount
      ));
      const isItcEligible = Boolean(
        bill.reverseChargeItcEligible ?? additionalFields.reverseChargeItcEligible ?? bill.form?.reverseChargeItcEligible
      );
      const paidRatio = billRcmTax > 0 ? Math.min(1, paidAmount / billRcmTax) : 0;
      s1_rcm_tax_paid += Math.min(paidAmount, billRcmTax);
      if (isItcEligible && paidRatio > 0) {
        itc_rcm_cgst += billRcmCgst * paidRatio;
        itc_rcm_sgst += billRcmSgst * paidRatio;
        itc_rcm_igst += billRcmIgst * paidRatio;
        itc_rcm_cess += billRcmCess * paidRatio;
      }
      inwardRcmTransactions.push({
        id: bill.id || bill.invoiceId || bill.documentNumber || "",
        number: bill.invoiceNumber || bill.documentNumber || bill.form?.invoiceNumber || "",
        party: suppName,
        date: getRecordDate(bill),
        taxable: billRcmTaxable,
        tax: billRcmTax,
        taxPaid: Math.min(paidAmount, billRcmTax),
        taxUnpaid: Math.max(0, billRcmTax - paidAmount),
        itcEligible: isItcEligible,
      });
    }
  });

  // Process business expenses with GST for Input Tax Credit (ITC)
  let expenses = [];
  try {
    expenses = readTransactionCollection(transactionStorageKeys.expenses) || [];
  } catch {}

  const expensesInPeriod = (expenses || []).filter((exp) => {
    if (isRecordCancelled(exp)) return false;
    const dt = getRecordDate(exp);
    return dt && dt >= fromDate && dt <= toDate;
  });

  expensesInPeriod.forEach((exp) => {
    const suppName = String(exp.party || exp.vendor || exp.category || "").trim();
    const party = partyMap.get(suppName.toLowerCase()) || {};
    const gstin = String(exp.gstin || party.gstin || "").trim();
    const isInterstate = checkInterstate(exp.stateOfSupply, party.state, gstin);

    (exp.rows || []).forEach((row) => {
      const taxRateNum = Number(row.tax || exp.tax || 0);
      if (taxRateNum > 0 && (exp.gst || Number(row.tax || 0) > 0)) {
        const base = (Number(row.qty) || 1) * (Number(row.price) || 0);
        const netBase = Math.max(0, base - (base * (Number(row.discount) || 0)) / 100);
        const taxAmt = (netBase * taxRateNum) / 100;
        if (isInterstate) {
          itc_allOther_igst += taxAmt;
        } else {
          itc_allOther_cgst += taxAmt / 2;
          itc_allOther_sgst += taxAmt / 2;
        }
      }
    });
  });

  // Deduct purchase returns (debit notes) from ITC All Other
  purchaseReturnsInPeriod.forEach((pr) => {
    const suppName = String(pr.party || pr.supplier || "").trim();
    const party = partyMap.get(suppName.toLowerCase()) || {};
    const gstin = String(party.gstin || pr.gstin || "").trim();
    const isInterstate = checkInterstate(pr.stateOfSupply, party.state, gstin);

    const rows = pr.rows || pr.items || [];
    rows.forEach((row) => {
      if (!row || !row.item) return;
      const gst = resolveLineGst(row, isInterstate);
      itc_allOther_cgst -= gst.cgst;
      itc_allOther_sgst -= gst.sgst;
      itc_allOther_igst -= gst.igst;
      itc_allOther_cess -= gst.cess;
    });
  });

  // Calculate Net Tax Payable
  const totalOutwardTax = s1_otherThanZero_igst + s1_otherThanZero_cgst + s1_otherThanZero_sgst + s1_otherThanZero_cess;
  const totalRcmTax = s1_rcm_igst + s1_rcm_cgst + s1_rcm_sgst + s1_rcm_cess;
  const totalRcmTaxPaid = Math.min(s1_rcm_tax_paid, totalRcmTax);
  const unpaidRcmTax = Math.max(0, totalRcmTax - totalRcmTaxPaid);
  const totalEligibleItc =
    itc_allOther_igst + itc_allOther_cgst + itc_allOther_sgst + itc_allOther_cess +
    itc_rcm_igst + itc_rcm_cgst + itc_rcm_sgst + itc_rcm_cess;
  const nonRcmEligibleItc = itc_allOther_igst + itc_allOther_cgst + itc_allOther_sgst + itc_allOther_cess;
  // Already-paid RCM tax is not payable again; unpaid RCM is an additional liability.
  const netTaxPayable = Math.max(0, totalOutwardTax - nonRcmEligibleItc - (itc_rcm_igst + itc_rcm_cgst + itc_rcm_sgst + itc_rcm_cess) + unpaidRcmTax);

  // Prepare Table 2 rows
  const table2Rows = Array.from(table2StateMap.entries()).map(([state, values]) => ({
    state,
    ...values,
  }));

  return {
    period: { fromDate, toDate, fromMonthYear, toMonthYear },
    summary: {
      totalOutwardTax,
      totalRcmTax,
      totalRcmTaxPaid,
      unpaidRcmTax,
      outwardRcmTaxable: s1_outwardRcm_taxable,
      outwardRcmTax: s1_outwardRcm_tax,
      totalEligibleItc,
      netTaxPayable,
    },
    table1: {
      outwardRcm: {
        nature: "Outward supplies where recipient pays tax under RCM (informational)",
        taxable: s1_outwardRcm_taxable,
        tax: s1_outwardRcm_tax,
        transactions: outwardRcmTransactions,
      },
      outwardTaxable: {
        nature: "Outward taxable supplies (other than zero rated, nil rated and exempted)",
        taxable: s1_otherThanZero_taxable,
        igst: s1_otherThanZero_igst,
        cgst: s1_otherThanZero_cgst,
        sgst: s1_otherThanZero_sgst,
        cess: s1_otherThanZero_cess,
      },
      zeroRated: {
        nature: "Outward taxable supplies (zero rated)",
        taxable: s1_zeroRated_taxable,
        igst: s1_zeroRated_igst,
        cgst: 0,
        sgst: 0,
        cess: s1_zeroRated_cess,
      },
      nilExempt: {
        nature: "Other outward supplies (nil rated, exempted)",
        taxable: s1_nilExempt_taxable,
        igst: 0,
        cgst: 0,
        sgst: 0,
        cess: 0,
      },
      inwardRcm: {
        nature: "Inward supplies (liable to reverse charge)",
        taxable: s1_rcm_taxable,
        igst: s1_rcm_igst,
        cgst: s1_rcm_cgst,
        sgst: s1_rcm_sgst,
        cess: s1_rcm_cess,
        taxPaid: totalRcmTaxPaid,
        taxUnpaid: unpaidRcmTax,
        transactions: inwardRcmTransactions,
      },
      nonGst: {
        nature: "Non-GST outward supplies",
        taxable: s1_nonGst_taxable,
        igst: 0,
        cgst: 0,
        sgst: 0,
        cess: 0,
      },
    },
    table2: table2Rows,
    table3: {
      available: {
        importGoods: { igst: itc_importGoods_igst, cgst: 0, sgst: 0, cess: itc_importGoods_cess },
        importServices: { igst: itc_importServices_igst, cgst: 0, sgst: 0, cess: itc_importServices_cess },
        rcm: { igst: itc_rcm_igst, cgst: itc_rcm_cgst, sgst: itc_rcm_sgst, cess: itc_rcm_cess },
        isd: { igst: itc_isd_igst, cgst: itc_isd_cgst, sgst: itc_isd_sgst, cess: itc_isd_cess },
        allOther: { igst: itc_allOther_igst, cgst: itc_allOther_cgst, sgst: itc_allOther_sgst, cess: itc_allOther_cess },
      },
      ineligible: {
        section17_5: { igst: itc_ineligible_17_5_igst, cgst: itc_ineligible_17_5_cgst, sgst: itc_ineligible_17_5_sgst, cess: itc_ineligible_17_5_cess },
        others: { igst: itc_ineligible_other_igst, cgst: itc_ineligible_other_cgst, sgst: itc_ineligible_other_sgst, cess: itc_ineligible_other_cess },
      },
    },
    table4: {
      compositionExempt: {
        nature: "From a supplier under composition scheme, Exempt and Nil rated supply",
        interstate: s4_exempt_interstate,
        intrastate: s4_exempt_intrastate,
      },
      nonGst: {
        nature: "Non GST supply",
        interstate: s4_nongst_interstate,
        intrastate: s4_nongst_intrastate,
      },
    },
    diagnostics,
  };
}

/**
 * Backward compatibility wrapper for existing simple signature
 */
export function calculateGSTR3B({ sales, purchases, periodFrom, periodTo }) {
  const d1 = parseYMD(periodFrom);
  const m1 = d1 ? `${d1.slice(5, 7)}/${d1.slice(0, 4)}` : "11/2026";
  const parties = readLocal("ledgerly:parties.v1");
  const companyProfile = readLocal("ledgerly:companyProfile.v1")?.[0] || {};
  const saleReturns = readLocal("ledgerly:saleReturns.v1");
  const purchaseReturns = readLocal("ledgerly:purchaseReturns.v1");

  const full = calculateGSTR3BData({
    sales,
    purchases,
    saleReturns,
    purchaseReturns,
    parties,
    companyProfile,
    fromMonthYear: m1,
    toMonthYear: m1,
  });

  return {
    summary: [
      { section: "Outward Taxable Supplies", description: "Total tax on outward supplies", amount: full.summary.totalOutwardTax },
      { section: "Reverse Charge", description: "Tax on reverse‑charge purchases", amount: full.summary.totalRcmTax },
      { section: "Eligible ITC", description: "Input tax credit claimed", amount: full.summary.totalEligibleItc },
      { section: "Net Tax Payable", description: "Tax liability after ITC", amount: full.summary.netTaxPayable },
    ],
    full,
  };
}
