import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { DEFAULT_CONTACT_CONFIG, formatWhatsappHref } from '../data/defaultSiteExtras';
import type { SiteConfig } from '../types';

interface ContactPageViewProps {
  siteConfig: SiteConfig;
  onOpenForum: () => void;
}

export const ContactPageView: React.FC<ContactPageViewProps> = ({ siteConfig, onOpenForum }) => {
  const cfg = siteConfig.contactConfig || DEFAULT_CONTACT_CONFIG;
  const activeFields = cfg.fields.filter((f) => f.enabled !== false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const displayEmail =
    (cfg.recipientEmails || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)[0] ||
    siteConfig.contactEmail ||
    '';
  const waHref = formatWhatsappHref(cfg.whatsappNumber || '', cfg.whatsappDefaultMessage);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: values }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not send your message. Please try again.');
      } else {
        setSuccessMsg(json.message || cfg.successMessage);
        setValues({});
      }
    } catch {
      setError('Network error while sending your message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="text-center max-w-2xl mx-auto space-y-2.5">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold border border-rose-200 dark:border-rose-800/50">
          <Mail className="w-3.5 h-3.5" /> Direct Support &amp; Inquiries
        </span>
        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          {cfg.heading}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
          {cfg.subheading}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Direct Contact Channels */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Reach Us Directly
            </h2>

            {displayEmail && (
              <a
                href={`mailto:${displayEmail}`}
                className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
              >
                <Mail className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Email
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-all">
                    {displayEmail}
                  </div>
                </div>
              </a>
            )}

            {cfg.phoneNumber && (
              <a
                href={`tel:${cfg.phoneNumber.replace(/\s+/g, '')}`}
                className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
              >
                <Phone className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Phone
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {cfg.phoneNumber}
                  </div>
                </div>
              </a>
            )}

            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors shadow-sm"
              >
                <MessageCircle className="w-4 h-4" /> Chat on WhatsApp
              </a>
            )}

            {cfg.address && (
              <div className="flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400 pt-1">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span>{cfg.address}</span>
              </div>
            )}

            {cfg.officeHours && (
              <div className="flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
                <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span>{cfg.officeHours}</span>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/25 p-5 space-y-3">
            <div className="flex items-center gap-2 text-indigo-800 dark:text-indigo-300 font-bold text-sm">
              <LifeBuoy className="w-4 h-4" /> Need a feature or found a bug?
            </div>
            <p className="text-xs text-indigo-700/90 dark:text-indigo-200/80 leading-relaxed">
              Post in our public Community Forum &amp; Tickets board to attach screenshots, track progress, and share suggestions with everyone.
            </p>
            <button
              type="button"
              onClick={onOpenForum}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Open Forum &amp; Raise Ticket
            </button>
          </div>
        </aside>

        {/* Contact Form */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm">
          {!cfg.enabled ? (
            <div className="text-center py-10 text-sm text-slate-500">
              The contact form is temporarily paused. Please reach out via email or our Community Forum.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {activeFields.map((field) => {
                const val = values[field.id] || '';
                const commonCls =
                  'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500';
                return (
                  <div key={field.id} className="space-y-1.5">
                    {field.type !== 'checkbox' && (
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {field.label}
                        {field.required && <span className="text-rose-600 ml-0.5">*</span>}
                      </label>
                    )}

                    {field.type === 'textarea' ? (
                      <textarea
                        rows={4}
                        required={field.required}
                        placeholder={field.placeholder}
                        value={val}
                        onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                        className={commonCls}
                      />
                    ) : field.type === 'dropdown' ? (
                      <select
                        required={field.required}
                        value={val}
                        onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                        className={commonCls}
                      >
                        <option value="">{field.placeholder || `Select ${field.label}`}</option>
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'checkbox' ? (
                      <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          required={field.required}
                          checked={val === 'Yes'}
                          onChange={(e) =>
                            setValues((v) => ({ ...v, [field.id]: e.target.checked ? 'Yes' : '' }))
                          }
                          className="w-4 h-4 accent-rose-600 rounded"
                        />
                        <span>
                          {field.label}
                          {field.required && <span className="text-rose-600 ml-0.5">*</span>}
                        </span>
                      </label>
                    ) : (
                      <input
                        type={
                          field.type === 'email'
                            ? 'email'
                            : field.type === 'phone'
                              ? 'tel'
                              : 'text'
                        }
                        required={field.required}
                        placeholder={field.placeholder}
                        value={val}
                        onChange={(e) => setValues((v) => ({ ...v, [field.id]: e.target.value }))}
                        className={commonCls}
                      />
                    )}
                  </div>
                );
              })}

              {error && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm cursor-pointer transition-colors"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {submitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
};
