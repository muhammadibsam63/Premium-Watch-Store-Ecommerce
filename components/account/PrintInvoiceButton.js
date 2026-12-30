'use client';
export default function PrintInvoiceButton() {
  return (
    <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
      <i className="fa-solid fa-print" aria-hidden="true" /> Print Invoice
    </button>
  );
}
