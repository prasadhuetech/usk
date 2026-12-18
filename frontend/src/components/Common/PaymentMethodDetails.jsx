import React from "react";

export default function PaymentMethodDetails({
  type,
  bankAccounts = [],
  bankAccountId = "",
  reference = "",
  chequeDate = "",
  onChange,
  onAddBank,
  className = "",
}) {
  const showDetails = type === "Bank" || type === "Cheque";
  if (!showDetails) return null;

  return (
    <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${className}`}>
      {type === "Bank" && (
        <label className="block min-w-0 text-sm font-medium text-slate-600">
          Bank account <span className="text-rose-500">*</span>
          <select
            required
            value={bankAccountId || ""}
            onChange={(event) => onChange("bankAccountId", event.target.value)}
            className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            <option value="">Select bank account</option>
            {bankAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.accountName || account.bankName}
                {account.accountNumber ? ` (•••• ${String(account.accountNumber).slice(-4)})` : ""}
              </option>
            ))}
          </select>
          {bankAccounts.length === 0 && onAddBank && (
            <button type="button" onClick={onAddBank} className="mt-1 text-xs font-semibold text-blue-700 hover:underline">
              Add Bank A/C
            </button>
          )}
        </label>
      )}
      <label className="block min-w-0 text-sm font-medium text-slate-600">
        {type === "Cheque" ? "Cheque number" : "Transaction reference"}
        <input
          value={reference || ""}
          onChange={(event) => onChange("reference", event.target.value)}
          placeholder={type === "Cheque" ? "Enter cheque number" : "Enter transaction reference"}
          className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />
      </label>
      {type === "Cheque" && (
        <label className="block min-w-0 text-sm font-medium text-slate-600">
          Cheque date
          <input
            type="date"
            value={chequeDate || ""}
            onChange={(event) => onChange("chequeDate", event.target.value)}
            className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </label>
      )}
    </div>
  );
}
