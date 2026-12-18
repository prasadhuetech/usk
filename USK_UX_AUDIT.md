# USK — User Experience (UX) Audit

## Observed UX Strengths
- Consistent sidebar + top action bar (`+ Add Sale`, `+ Add Purchase`) across all accounting modules.
- Lazy-loaded routes with fallback indicator (`Loading...`) and toast feedback (`ToastContainer`).
- Inline validation in `AddPartyModal` (`Party name is required.`) and `AddSale` (`Received amount cannot exceed the invoice total.`).
- Print/PDF preview and Excel (`XLS`) export support across reports and invoices.

## UX Findings & Notes
- `AddPartyModal` displays validation errors inline rather than via toast; E2E selectors must scope to the modal (`last()` or dialog container) rather than page search inputs.
- `/reports` (`Reports-DB8NtpN7.js`, 546 kB) contains 25+ report views in one chunk; splitting rarely used reports into sub-chunks would improve initial `/reports` load time.
