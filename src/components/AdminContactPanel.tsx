import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Inbox,
  LifeBuoy,
  Mail,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { DEFAULT_CONTACT_CONFIG } from '../data/defaultSiteExtras';
import type {
  ContactFieldType,
  ContactFormConfig,
  ContactFormField,
  ContactSubmissionRecord,
  SiteConfig,
} from '../types';

interface AdminContactPanelProps {
  config: SiteConfig;
  token: string;
  onChangeConfig: (next: Partial<SiteConfig>) => void;
  onSaveConfig: () => Promise<void> | void;
  saving: boolean;
}

export const AdminContactPanel: React.FC<AdminContactPanelProps> = ({
  config,
  token,
  onChangeConfig,
  onSaveConfig,
  saving,
}) => {
  const cfg: ContactFormConfig = config.contactConfig || DEFAULT_CONTACT_CONFIG;
  const [recipientDraft, setRecipientDraft] = useState(cfg.recipientEmails || '');
  const [submissions, setSubmissions] = useState<ContactSubmissionRecord[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(false);

  const updateCfg = (patch: Partial<ContactFormConfig>) => {
    onChangeConfig({ contactConfig: { ...cfg, ...patch } });
  };

  useEffect(() => {
    setRecipientDraft(cfg.recipientEmails || '');
  }, [cfg.recipientEmails]);

  useEffect(() => {
    const loadInbox = async () => {
      setLoadingInbox(true);
      try {
        const res = await fetch('/api/admin/contact-submissions', {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (res.ok) {
          const json = await res.json();
          setSubmissions(Array.isArray(json.submissions) ? json.submissions : []);
        }
      } catch {
        // ignore
      } finally {
        setLoadingInbox(false);
      }
    };
    void loadInbox();
  }, [token]);

  const handleAddField = () => {
    const id = `field-${Date.now().toString(36)}`;
    const nextField: ContactFormField = {
      id,
      label: 'New Field',
      type: 'text',
      placeholder: '',
      required: false,
      enabled: true,
    };
    updateCfg({ fields: [...cfg.fields, nextField] });
  };

  const handleUpdateField = (idx: number, patch: Partial<ContactFormField>) => {
    const next = [...cfg.fields];
    next[idx] = { ...next[idx], ...patch };
    updateCfg({ fields: next });
  };

  const handleMoveField = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= cfg.fields.length) return;
    const next = [...cfg.fields];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    updateCfg({ fields: next });
  };

  const handleDeleteField = (idx: number) => {
    updateCfg({ fields: cfg.fields.filter((_, i) => i !== idx) });
  };

  const inputCls =
    'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
            Contact Form &amp; Support Settings
          </h2>
          <p className="text-xs text-slate-500">
            Customize form fields (dropdowns, phone, WhatsApp, emails), linked recipients, and the every-page Forum button.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onSaveConfig()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Contact Settings'}
        </button>
      </div>

      {/* General & Contact Channels */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Page Heading
            </label>
            <input
              className={inputCls}
              value={cfg.heading}
              onChange={(e) => updateCfg({ heading: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Primary Site Contact Email (Synced)
            </label>
            <input
              className={inputCls}
              type="email"
              value={config.contactEmail || ''}
              onChange={(e) => onChangeConfig({ contactEmail: e.target.value })}
              placeholder="support@yourdomain.com"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Recipient Email(s) — who receives Contact &amp; Ticket alerts (comma-separated)
            </label>
            <input
              className={inputCls}
              value={recipientDraft}
              onChange={(e) => {
                setRecipientDraft(e.target.value);
                updateCfg({ recipientEmails: e.target.value });
              }}
              placeholder="admin@yourdomain.com, support@yourdomain.com"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Subheading
            </label>
            <input
              className={inputCls}
              value={cfg.subheading}
              onChange={(e) => updateCfg({ subheading: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Phone Number
            </label>
            <input
              className={inputCls}
              value={cfg.phoneNumber || ''}
              onChange={(e) => updateCfg({ phoneNumber: e.target.value })}
              placeholder="+91 98765 43210"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              WhatsApp Number (with country code)
            </label>
            <input
              className={inputCls}
              value={cfg.whatsappNumber || ''}
              onChange={(e) => updateCfg({ whatsappNumber: e.target.value })}
              placeholder="+91 98765 43210"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Office Address
            </label>
            <input
              className={inputCls}
              value={cfg.address || ''}
              onChange={(e) => updateCfg({ address: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Office Hours
            </label>
            <input
              className={inputCls}
              value={cfg.officeHours || ''}
              onChange={(e) => updateCfg({ officeHours: e.target.value })}
            />
          </div>
        </div>

        {/* Floating Forum Button toggle */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.showForumButtonEveryPage}
              onChange={(e) => updateCfg({ showForumButtonEveryPage: e.target.checked })}
              className="accent-indigo-600 w-4 h-4"
            />
            <LifeBuoy className="w-4 h-4 text-indigo-600" />
            Show floating &ldquo;Forum / Raise Ticket&rdquo; button on every page
          </label>
          <div className="w-full sm:w-56">
            <input
              className={inputCls}
              value={cfg.forumButtonLabel}
              onChange={(e) => updateCfg({ forumButtonLabel: e.target.value })}
              placeholder="Raise Ticket"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => updateCfg({ enabled: e.target.checked })}
            className="accent-rose-600 w-4 h-4"
          />
          Enable public /contact form
        </label>
      </div>

      {/* Dynamic Form Fields Builder */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Form Fields Builder
            </h3>
            <p className="text-[11px] text-slate-500">
              Add, reorder, or delete fields including custom dropdown options.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddField}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Field
          </button>
        </div>

        <div className="space-y-2.5">
          {cfg.fields.map((field, idx) => (
            <div
              key={field.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  className={`${inputCls} sm:col-span-4`}
                  value={field.label}
                  onChange={(e) => handleUpdateField(idx, { label: e.target.value })}
                  placeholder="Field label"
                />
                <select
                  className={`${inputCls} sm:col-span-3`}
                  value={field.type}
                  onChange={(e) =>
                    handleUpdateField(idx, {
                      type: e.target.value as ContactFieldType,
                      options: e.target.value === 'dropdown' ? field.options || ['Option 1', 'Option 2'] : undefined,
                    })
                  }
                >
                  <option value="text">Text</option>
                  <option value="email">Email</option>
                  <option value="phone">Phone</option>
                  <option value="dropdown">Dropdown</option>
                  <option value="textarea">Long Message</option>
                  <option value="checkbox">Checkbox</option>
                </select>
                <input
                  className={`${inputCls} sm:col-span-3`}
                  value={field.placeholder || ''}
                  onChange={(e) => handleUpdateField(idx, { placeholder: e.target.value })}
                  placeholder="Placeholder"
                />
                <div className="sm:col-span-2 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => handleMoveField(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                    aria-label="Move field up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveField(idx, 1)}
                    disabled={idx === cfg.fields.length - 1}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                    aria-label="Move field down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteField(idx)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    aria-label="Delete field"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={field.enabled !== false}
                    onChange={(e) => handleUpdateField(idx, { enabled: e.target.checked })}
                    className="accent-rose-600"
                  />
                  Visible
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={field.required}
                    onChange={(e) => handleUpdateField(idx, { required: e.target.checked })}
                    className="accent-rose-600"
                  />
                  Required
                </label>
                {field.type === 'dropdown' && (
                  <input
                    className={`${inputCls} flex-1 min-w-[200px]`}
                    value={(field.options || []).join(', ')}
                    onChange={(e) =>
                      handleUpdateField(idx, {
                        options: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Dropdown options (comma-separated)"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Submissions Inbox */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Inbox className="w-4 h-4 text-rose-600" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Recent Contact Submissions ({submissions.length})
          </h3>
        </div>
        {loadingInbox ? (
          <p className="text-xs text-slate-500">Loading inbox...</p>
        ) : submissions.length === 0 ? (
          <p className="text-xs text-slate-500">No contact inquiries submitted yet.</p>
        ) : (
          <div className="space-y-2.5 max-h-[360px] overflow-y-auto">
            {submissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3 h-3" /> {new Date(sub.createdAt).toLocaleString()}
                  </span>
                  <span className={sub.emailed ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold'}>
                    {sub.emailed ? 'Emailed' : 'Saved in Inbox'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {Object.entries(sub.fields).map(([k, v]) => (
                    <div key={k} className="truncate">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{k}:</span>{' '}
                      <span className="text-slate-600 dark:text-slate-400">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
