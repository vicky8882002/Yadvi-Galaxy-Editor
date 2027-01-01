import React from 'react';
import type { InvoiceData } from '../types/invoice';
import {
  INVOICE_TEMPLATES,
  calculateInvoiceTotals,
  formatMoney,
  formatTermPrefix,
  lineNetAmount,
  numberToWords,
} from '../data/invoiceCatalog';

interface InvoiceCanvasProps {
  data: InvoiceData;
}

export const InvoiceCanvas: React.FC<InvoiceCanvasProps> = ({ data }) => {
  const tpl = INVOICE_TEMPLATES.find((t) => t.id === data.templateId) || INVOICE_TEMPLATES[0];
  const totals = calculateInvoiceTotals(data);
  const cur = data.currencySymbol || '$';

  const primary = data.primaryColor || tpl.primaryColor;
  const accent = data.accentColor || tpl.accentColor;
  const headerBg = data.headerBg || tpl.headerBg;
  const headerText = data.headerText || tpl.headerText;
  const isBannerStyle =
    tpl.variant === 'banner' ||
    tpl.variant === 'split' ||
    tpl.variant === 'executive' ||
    tpl.variant === 'creative' ||
    tpl.variant === 'modern_dark' ||
    tpl.variant === 'stripe';

  const isLightHeaderBg = [
    '#ffffff',
    '#f8fafc',
    '#f0fdf4',
    '#eff6ff',
    '#ecfeff',
    '#fff7ed',
  ].includes(headerBg.toLowerCase());

  const effectiveHeaderText = isBannerStyle || !isLightHeaderBg ? headerText : '#0f172a';
  const roundedClass = tpl.rounded ? 'rounded-xl' : 'rounded-none';
  const statusTone =
    data.status === 'PAID'
      ? 'bg-emerald-500/20 text-emerald-700 border-emerald-400/50'
      : data.status === 'OVERDUE'
        ? 'bg-rose-500/20 text-rose-700 border-rose-400/50'
        : data.status === 'PARTIAL'
          ? 'bg-amber-500/20 text-amber-800 border-amber-400/50'
          : 'bg-white/20 text-current border-current/30';

  const logoJustify =
    data.logo.align === 'center'
      ? 'justify-center'
      : data.logo.align === 'right'
        ? 'justify-end'
        : 'justify-start';

  const renderLogo = () => {
    if (!data.logo.dataUrl) return null;
    return (
      <div className={`flex ${logoJustify} mb-2`}>
        <img
          src={data.logo.dataUrl}
          alt="Business logo"
          style={{
            width: `${data.logo.width}px`,
            maxHeight: `${data.logo.height}px`,
            borderRadius: `${data.logo.borderRadius}px`,
          }}
          className={`object-contain ${data.logo.showBorder ? 'border border-current/25 p-1 bg-white/80' : ''}`}
        />
      </div>
    );
  };

  return (
    <div
      id="invoice-live-preview"
      className={`relative bg-white text-slate-900 shadow-xl overflow-hidden border border-slate-200 ${
        tpl.rounded ? 'rounded-2xl' : 'rounded-sm'
      } ${tpl.variant === 'boxed' ? 'ring-2 ring-slate-300' : ''}`}
      style={{ fontFamily: data.fontFamily || tpl.fontFamily }}
    >
      {/* Left accent stripe for sidebar template */}
      {tpl.variant === 'sidebar' && (
        <div
          className="absolute left-0 top-0 bottom-0 w-2.5 z-10"
          style={{ backgroundColor: primary }}
        />
      )}

      {/* Optional watermark */}
      {data.showWatermark && data.watermarkText.trim() && (
        <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden">
          <span className="-rotate-30 text-6xl sm:text-8xl font-black tracking-[0.2em] uppercase text-slate-900/[0.045]">
            {data.watermarkText}
          </span>
        </div>
      )}

      {/* Header */}
      <div
        className={`relative z-10 px-6 sm:px-8 py-6 ${
          tpl.variant === 'sidebar' ? 'pl-9' : ''
        } ${tpl.variant === 'compact' ? 'py-4' : ''}`}
        style={{
          backgroundColor: isBannerStyle ? headerBg : isLightHeaderBg ? '#ffffff' : headerBg,
          color: effectiveHeaderText,
          borderTop: !isBannerStyle ? `5px solid ${primary}` : undefined,
          borderBottom: isBannerStyle
            ? tpl.variant === 'stripe' || tpl.variant === 'executive'
              ? `4px solid ${accent}`
              : undefined
            : '1px solid #e2e8f0',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1 max-w-md">
            {data.logo.align === 'left' && renderLogo()}
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight">
              {data.from.name || 'Your Business Name'}
            </h2>
            {data.from.tagline && (
              <p className="text-xs opacity-85 font-medium">{data.from.tagline}</p>
            )}
            <div className="text-[11px] opacity-80 space-y-0.5 pt-1 leading-snug">
              {data.from.taxId && <div className="font-semibold">{data.from.taxId}</div>}
              {(data.from.address || data.from.cityStateZip) && (
                <div>
                  {[data.from.address, data.from.cityStateZip, data.from.country]
                    .filter(Boolean)
                    .join(', ')}
                </div>
              )}
              {(data.from.phone || data.from.email || data.from.website) && (
                <div>
                  {[data.from.phone, data.from.email, data.from.website]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {data.from.customFields.map((cf) =>
                cf.label || cf.value ? (
                  <div key={cf.id}>
                    <span className="font-semibold">{cf.label}:</span> {cf.value}
                  </div>
                ) : null
              )}
            </div>
          </div>

          <div className="sm:text-right shrink-0 space-y-1.5">
            {data.logo.align !== 'left' && renderLogo()}
            <div className="text-2xl sm:text-3xl font-black tracking-tight uppercase leading-none">
              {data.docTitle || 'INVOICE'}
            </div>
            <div className="text-xs font-mono font-bold opacity-90"># {data.invoiceNumber}</div>
            {data.status && data.status !== 'NONE' && (
              <span
                className={`inline-block px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase border rounded ${
                  isBannerStyle ? 'bg-white/15 border-white/30 text-white' : statusTone
                }`}
              >
                {data.status}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Body */}
      <div
        className={`relative z-10 px-6 sm:px-8 py-6 space-y-6 ${
          tpl.variant === 'sidebar' ? 'pl-9' : ''
        } ${tpl.variant === 'compact' ? 'py-4 space-y-4 text-[11px]' : 'text-xs'}`}
      >
        {/* Parties & Meta */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
          <div className="sm:col-span-6 space-y-1">
            <div
              className="text-[10px] font-bold uppercase tracking-widest"
              style={{ color: primary }}
            >
              Bill To
            </div>
            <div className="text-sm font-bold text-slate-900">
              {data.billTo.name || 'Client Name'}
            </div>
            {data.billTo.tagline && (
              <div className="text-[11px] font-medium text-slate-600">{data.billTo.tagline}</div>
            )}
            <div className="text-[11px] text-slate-600 space-y-0.5 leading-snug">
              {data.billTo.taxId && <div className="font-semibold text-slate-800">{data.billTo.taxId}</div>}
              {data.billTo.address && <div>{data.billTo.address}</div>}
              {(data.billTo.cityStateZip || data.billTo.country) && (
                <div>{[data.billTo.cityStateZip, data.billTo.country].filter(Boolean).join(', ')}</div>
              )}
              {(data.billTo.phone || data.billTo.email) && (
                <div>{[data.billTo.phone, data.billTo.email].filter(Boolean).join(' · ')}</div>
              )}
              {data.billTo.customFields.map((cf) =>
                cf.label || cf.value ? (
                  <div key={cf.id}>
                    <span className="font-semibold text-slate-800">{cf.label}:</span> {cf.value}
                  </div>
                ) : null
              )}
            </div>
            {data.shipToEnabled && data.shipTo.trim() && (
              <div className="pt-2">
                <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: primary }}>
                  Ship To
                </div>
                <div className="text-[11px] text-slate-600 whitespace-pre-line">{data.shipTo}</div>
              </div>
            )}
          </div>

          <div
            className={`sm:col-span-6 p-3.5 border ${roundedClass} space-y-1.5`}
            style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }}
          >
            {[
              ['Invoice #', data.invoiceNumber],
              ['Issue Date', data.issueDate],
              ['Due Date', data.dueDate],
              ['PO / Ref #', data.poNumber || '—'],
              ['Place of Supply', data.placeOfSupply || '—'],
              ['Currency', `${data.currencyCode} (${data.currencySymbol.trim()})`],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500">{label}</span>
                <span className="font-bold text-slate-900 font-mono text-right">{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Invoice Items Table */}
        <div className={`overflow-x-auto border border-slate-200 ${roundedClass}`}>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                style={{
                  backgroundColor: data.tableHeaderBg || accent,
                  color: data.tableHeaderText || '#ffffff',
                }}
              >
                {data.columns.showIndex && (
                  <th className="py-2.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-center w-9">
                    #
                  </th>
                )}
                <th className="py-2.5 px-3 text-[10px] font-bold uppercase tracking-wider">
                  Description
                </th>
                {data.columns.showHsnSac && (
                  <th className="py-2.5 px-2 text-[10px] font-bold uppercase tracking-wider text-center">
                    HSN/SAC
                  </th>
                )}
                <th className="py-2.5 px-2 text-[10px] font-bold uppercase tracking-wider text-right">
                  Qty
                </th>
                {data.columns.showUnit && (
                  <th className="py-2.5 px-2 text-[10px] font-bold uppercase tracking-wider text-center">
                    Unit
                  </th>
                )}
                <th className="py-2.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-right">
                  Rate
                </th>
                {data.columns.showDiscount && (
                  <th className="py-2.5 px-2 text-[10px] font-bold uppercase tracking-wider text-right">
                    Disc%
                  </th>
                )}
                {data.columns.showTax && data.taxMode !== 'none' && (
                  <th className="py-2.5 px-2 text-[10px] font-bold uppercase tracking-wider text-right">
                    Tax%
                  </th>
                )}
                <th className="py-2.5 px-3 text-[10px] font-bold uppercase tracking-wider text-right">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.items.map((item, idx) => (
                <tr
                  key={item.id}
                  className={tpl.tableStriped && idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}
                >
                  {data.columns.showIndex && (
                    <td className="py-2.5 px-2.5 text-center text-slate-400 font-mono text-[11px] align-top">
                      {idx + 1}
                    </td>
                  )}
                  <td className="py-2.5 px-3 align-top">
                    <div className="font-semibold text-slate-900">{item.description || 'Item'}</div>
                    {item.detail && (
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {item.detail}
                      </div>
                    )}
                  </td>
                  {data.columns.showHsnSac && (
                    <td className="py-2.5 px-2 text-center font-mono text-[11px] text-slate-600 align-top">
                      {item.hsnSac || '—'}
                    </td>
                  )}
                  <td className="py-2.5 px-2 text-right font-mono text-[11px] text-slate-800 align-top">
                    {item.quantity}
                  </td>
                  {data.columns.showUnit && (
                    <td className="py-2.5 px-2 text-center text-[11px] text-slate-600 align-top">
                      {item.unit}
                    </td>
                  )}
                  <td className="py-2.5 px-2.5 text-right font-mono text-[11px] text-slate-800 align-top whitespace-nowrap">
                    {formatMoney(item.rate, cur)}
                  </td>
                  {data.columns.showDiscount && (
                    <td className="py-2.5 px-2 text-right font-mono text-[11px] text-slate-600 align-top">
                      {item.discountPct || 0}%
                    </td>
                  )}
                  {data.columns.showTax && data.taxMode !== 'none' && (
                    <td className="py-2.5 px-2 text-right font-mono text-[11px] text-slate-600 align-top">
                      {item.taxPct || 0}%
                    </td>
                  )}
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-[11px] text-slate-900 align-top whitespace-nowrap">
                    {formatMoney(lineNetAmount(item, data), cur)}
                  </td>
                </tr>
              ))}
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-400">
                    No line items yet — add items in the editor.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Payment Details + Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
          <div className="sm:col-span-6 space-y-3">
            {(data.paymentInfo.bankName ||
              data.paymentInfo.accountNumber ||
              data.paymentInfo.upiId) && (
              <div className={`p-3 border border-slate-200 bg-slate-50/70 ${roundedClass} space-y-0.5 text-[11px]`}>
                <div
                  className="text-[10px] font-bold uppercase tracking-widest mb-1"
                  style={{ color: primary }}
                >
                  Payment Details
                </div>
                {data.paymentInfo.bankName && (
                  <div>
                    <span className="text-slate-500">Bank:</span>{' '}
                    <span className="font-semibold text-slate-800">{data.paymentInfo.bankName}</span>
                  </div>
                )}
                {data.paymentInfo.accountName && (
                  <div>
                    <span className="text-slate-500">A/C Name:</span>{' '}
                    <span className="font-semibold text-slate-800">{data.paymentInfo.accountName}</span>
                  </div>
                )}
                {data.paymentInfo.accountNumber && (
                  <div>
                    <span className="text-slate-500">A/C No:</span>{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {data.paymentInfo.accountNumber}
                    </span>
                  </div>
                )}
                {data.paymentInfo.ifscSwift && (
                  <div>
                    <span className="text-slate-500">IFSC / SWIFT:</span>{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {data.paymentInfo.ifscSwift}
                    </span>
                  </div>
                )}
                {data.paymentInfo.upiId && (
                  <div>
                    <span className="text-slate-500">UPI ID:</span>{' '}
                    <span className="font-mono font-semibold text-slate-800">
                      {data.paymentInfo.upiId}
                    </span>
                  </div>
                )}
                {data.paymentInfo.paymentNote && (
                  <div className="text-[10px] text-slate-500 pt-1">{data.paymentInfo.paymentNote}</div>
                )}
              </div>
            )}

            {data.showAmountInWords && (
              <div className="text-[11px]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Amount in Words
                </span>
                <span className="italic font-medium text-slate-800">
                  {numberToWords(totals.grandTotal, data.currencyCode)}
                </span>
              </div>
            )}
          </div>

          <div className="sm:col-span-6 space-y-1.5 text-[11px]">
            <div className="flex justify-between py-0.5">
              <span className="text-slate-500">Subtotal</span>
              <span className="font-mono font-semibold">{formatMoney(totals.subtotal, cur)}</span>
            </div>
            {totals.lineDiscountTotal > 0 && (
              <div className="flex justify-between py-0.5 text-emerald-700">
                <span>Line Discount</span>
                <span className="font-mono">-{formatMoney(totals.lineDiscountTotal, cur)}</span>
              </div>
            )}
            {totals.globalDiscountAmount > 0 && (
              <div className="flex justify-between py-0.5 text-emerald-700">
                <span>Global Discount ({data.globalDiscountPct}%)</span>
                <span className="font-mono">-{formatMoney(totals.globalDiscountAmount, cur)}</span>
              </div>
            )}
            {data.taxMode === 'gst_split' && (
              <>
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-500">CGST</span>
                  <span className="font-mono font-semibold">{formatMoney(totals.cgst, cur)}</span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-slate-500">SGST</span>
                  <span className="font-mono font-semibold">{formatMoney(totals.sgst, cur)}</span>
                </div>
              </>
            )}
            {data.taxMode === 'igst' && (
              <div className="flex justify-between py-0.5">
                <span className="text-slate-500">IGST</span>
                <span className="font-mono font-semibold">{formatMoney(totals.igst, cur)}</span>
              </div>
            )}
            {data.taxMode === 'single' && (
              <div className="flex justify-between py-0.5">
                <span className="text-slate-500">{data.taxLabel || 'Tax'}</span>
                <span className="font-mono font-semibold">{formatMoney(totals.taxTotal, cur)}</span>
              </div>
            )}
            {totals.shippingFee > 0 && (
              <div className="flex justify-between py-0.5">
                <span className="text-slate-500">Shipping &amp; Handling</span>
                <span className="font-mono font-semibold">{formatMoney(totals.shippingFee, cur)}</span>
              </div>
            )}
            {data.roundOff && totals.roundOffAmount !== 0 && (
              <div className="flex justify-between py-0.5 text-slate-500">
                <span>Round Off</span>
                <span className="font-mono">{formatMoney(totals.roundOffAmount, cur)}</span>
              </div>
            )}

            <div
              className={`flex items-center justify-between px-3 py-2.5 mt-2 text-white ${roundedClass}`}
              style={{ backgroundColor: primary }}
            >
              <span className="font-bold tracking-wide uppercase text-xs">Grand Total</span>
              <span className="font-mono font-black text-base">
                {formatMoney(totals.grandTotal, cur)}
              </span>
            </div>

            {totals.amountPaid > 0 && (
              <div className="pt-1.5 space-y-1">
                <div className="flex justify-between text-emerald-700">
                  <span>Amount Paid</span>
                  <span className="font-mono font-semibold">
                    -{formatMoney(totals.amountPaid, cur)}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1">
                  <span>Balance Due</span>
                  <span className="font-mono" style={{ color: primary }}>
                    {formatMoney(totals.balanceDue, cur)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Notes */}
        {data.notes.trim() && (
          <div className="pt-2 border-t border-slate-100">
            <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">
              Notes
            </div>
            <p className="text-[11px] text-slate-600 whitespace-pre-line leading-relaxed">
              {data.notes}
            </p>
          </div>
        )}

        {/* Terms & Conditions */}
        {data.terms.length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div
              className="text-[10px] font-bold uppercase tracking-widest"
              style={{ color: primary }}
            >
              {data.termsHeading || 'Terms & Conditions'}
            </div>
            <div
              className={
                data.termsLayout === 'column'
                  ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-[11px] text-slate-600 leading-snug'
                  : 'space-y-1.5 text-[11px] text-slate-600 leading-snug'
              }
            >
              {data.terms.map((term, idx) => {
                const prefix = formatTermPrefix(idx, data.termsBulletStyle, data.termsCustomPrefix);
                return (
                  <div key={`${term.id}-${idx}`} className="flex items-start gap-2">
                    {prefix && (
                      <span
                        className="font-bold shrink-0 min-w-[16px]"
                        style={{ color: primary }}
                      >
                        {prefix}
                      </span>
                    )}
                    <span>{term.text}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Signature & Footer */}
        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <p className="text-[10px] text-slate-400 max-w-sm leading-relaxed">
            {data.footerTagline || 'Thank you for your business!'}
          </p>

          <div className="text-center sm:min-w-[200px] shrink-0">
            <div className="h-16 flex items-end justify-center pb-1">
              {data.signature.dataUrl && data.signature.mode !== 'text' ? (
                <img
                  src={data.signature.dataUrl}
                  alt="Authorized signature"
                  style={{
                    width: `${data.signature.width}px`,
                    maxHeight: `${data.signature.height}px`,
                  }}
                  className="object-contain"
                />
              ) : (
                <span
                  className="text-2xl italic font-serif leading-none pb-1"
                  style={{ color: primary }}
                >
                  {data.signature.signerName || 'Authorized Signatory'}
                </span>
              )}
            </div>
            <div className="border-t border-slate-700 pt-1">
              <div className="text-[11px] font-bold text-slate-900">
                {data.signature.label || 'Authorized Signature'}
              </div>
              {(data.signature.signerName || data.signature.designation) && (
                <div className="text-[10px] text-slate-500">
                  {[data.signature.signerName, data.signature.designation]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {data.signature.dateLabel && (
                <div className="text-[10px] text-slate-400">Date: {data.signature.dateLabel}</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
