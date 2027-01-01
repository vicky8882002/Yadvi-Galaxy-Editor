import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  Palette,
  FileText,
  ListChecks,
  PenTool,
  Download,
  Eye,
  Search,
  Check,
  ArrowUp,
  ArrowDown,
  Copy,
  Mail,
  Archive,
  Printer,
  RotateCcw,
  Sparkles,
  Image as ImageIcon,
  Layers,
  X,
  Loader2,
  Columns2,
  FileUp,
  AlertCircle,
} from 'lucide-react';
import type {
  InvoiceData,
  InvoiceItem,
  InvoiceStatusBadge,
  InvoiceTaxMode,
  InvoiceTermItem,
  InvoiceTermsBulletStyle,
  InvoiceTermsLayout,
} from '../types/invoice';
import {
  INVOICE_COLOR_PALETTES,
  INVOICE_CURRENCIES,
  INVOICE_TEMPLATES,
  TERMS_CATEGORIES,
  WORLDWIDE_TERMS_LIBRARY,
  calculateInvoiceTotals,
  createDefaultInvoice,
  formatMoney,
} from '../data/invoiceCatalog';
import {
  exportInvoiceCsvBlob,
  exportInvoiceDocxBlob,
  exportInvoiceImageBlob,
  exportInvoiceJsonBlob,
  exportInvoicePdfBlob,
  exportInvoicePsdBlob,
  exportInvoiceZipBlob,
  safeInvoiceFilename,
} from '../lib/invoiceExport';
import { importInvoiceFromFile } from '../lib/invoiceImporter';
import { InvoiceCanvas } from './InvoiceCanvas';

interface InvoiceMakerViewProps {
  onProtectedExport?: (blob: Blob, filename: string, mimeType: string, tool: string) => void;
}

type StudioSection = 'edit' | 'design' | 'terms' | 'signature' | 'export' | 'preview';

const STORAGE_KEY = 'yadvi-galaxy-invoice-draft-v1';

const BULLET_OPTIONS: Array<{ id: InvoiceTermsBulletStyle; label: string; sample: string }> = [
  { id: 'numbered', label: 'Numbered', sample: '1. 2. 3.' },
  { id: 'bullet', label: 'Bullet', sample: '•' },
  { id: 'square', label: 'Square', sample: '▪' },
  { id: 'check', label: 'Check', sample: '✓' },
  { id: 'arrow', label: 'Arrow', sample: '→' },
  { id: 'dash', label: 'Dash', sample: '—' },
  { id: 'none', label: 'Plain / None', sample: 'abc' },
];

export const InvoiceMakerView: React.FC<InvoiceMakerViewProps> = ({ onProtectedExport }) => {
  const [data, setData] = useState<InvoiceData>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...createDefaultInvoice(), ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return createDefaultInvoice();
  });
  const [section, setSection] = useState<StudioSection>('edit');
  const [busyFormat, setBusyFormat] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Terms browser state
  const [termQuery, setTermQuery] = useState('');
  const [termCategory, setTermCategory] = useState<string>('All Categories');
  const [customTermTitle, setCustomTermTitle] = useState('');
  const [customTermText, setCustomTermText] = useState('');

  // Signature draw canvas
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  // Invoice PDF / Image AI import state
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState<string | null>(null);
  const [compareOriginal, setCompareOriginal] = useState(false);

  const totals = useMemo(() => calculateInvoiceTotals(data), [data]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota errors
    }
  }, [data]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  const updateField = <K extends keyof InvoiceData>(key: K, value: InvoiceData[K]) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const applyTemplate = (tplId: string) => {
    const tpl = INVOICE_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setData((prev) => ({
      ...prev,
      templateId: tpl.id,
      primaryColor: tpl.primaryColor,
      accentColor: tpl.accentColor,
      headerBg: tpl.headerBg,
      headerText: tpl.headerText,
      tableHeaderBg: tpl.primaryColor,
      tableHeaderText: '#ffffff',
      fontFamily: tpl.fontFamily,
    }));
    showToast(`Template "${tpl.name}" applied`);
  };

  const applyPalette = (paletteId: string) => {
    const pal = INVOICE_COLOR_PALETTES.find((p) => p.id === paletteId);
    if (!pal) return;
    setData((prev) => ({
      ...prev,
      primaryColor: pal.primary,
      accentColor: pal.accent,
      headerBg: pal.headerBg,
      headerText: pal.headerText,
      tableHeaderBg: pal.accent,
      tableHeaderText: '#ffffff',
    }));
  };

  // Logo Upload
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setData((prev) => ({ ...prev, logo: { ...prev.logo, dataUrl: reader.result as string } }));
        showToast('Logo uploaded');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Signature Upload
  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setData((prev) => ({
          ...prev,
          signature: { ...prev.signature, mode: 'upload', dataUrl: reader.result as string },
        }));
        showToast('Signature image uploaded');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Draw signature handlers
  const getCanvasPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handleSigDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getCanvasPt(e);
    ctx.strokeStyle = data.primaryColor || '#0f172a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handleSigMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = sigCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPt(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleSigUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = sigCanvasRef.current;
    if (canvas) {
      setData((prev) => ({
        ...prev,
        signature: { ...prev.signature, mode: 'draw', dataUrl: canvas.toDataURL('image/png') },
      }));
    }
  };

  const clearSigCanvas = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setData((prev) => ({
      ...prev,
      signature: { ...prev.signature, dataUrl: '' },
    }));
  };

  // Line Item Helpers
  const addItem = () => {
    const newItem: InvoiceItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: 'New Service / Product',
      detail: '',
      hsnSac: '',
      quantity: 1,
      unit: 'Nos',
      rate: 0,
      discountPct: 0,
      taxPct: data.taxMode === 'none' ? 0 : 18,
    };
    setData((prev) => ({ ...prev, items: [...prev.items, newItem] }));
  };

  const updateItem = (id: string, patch: Partial<InvoiceItem>) => {
    setData((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  };

  const removeItem = (id: string) => {
    setData((prev) => ({ ...prev, items: prev.items.filter((it) => it.id !== id) }));
  };

  const duplicateItem = (item: InvoiceItem) => {
    const copy: InvoiceItem = { ...item, id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
    setData((prev) => ({ ...prev, items: [...prev.items, copy] }));
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    setData((prev) => {
      const next = [...prev.items];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, items: next };
    });
  };

  // Terms library filtering
  const filteredTerms = useMemo(() => {
    const q = termQuery.trim().toLowerCase();
    return WORLDWIDE_TERMS_LIBRARY.filter((t) => {
      const catOk = termCategory === 'All Categories' || t.category === termCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.text.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.region || '').toLowerCase().includes(q)
      );
    });
  }, [termQuery, termCategory]);

  const toggleTerm = (term: InvoiceTermItem) => {
    setData((prev) => {
      const exists = prev.terms.some((t) => t.id === term.id);
      if (exists) {
        return { ...prev, terms: prev.terms.filter((t) => t.id !== term.id) };
      }
      return { ...prev, terms: [...prev.terms, term] };
    });
  };

  const addCustomTerm = () => {
    if (!customTermText.trim()) return;
    const item: InvoiceTermItem = {
      id: `custom-${Date.now()}`,
      category: 'Custom',
      title: customTermTitle.trim() || 'Custom Term',
      text: customTermText.trim(),
      region: 'Custom',
    };
    setData((prev) => ({ ...prev, terms: [...prev.terms, item] }));
    setCustomTermTitle('');
    setCustomTermText('');
    showToast('Custom term added');
  };

  const moveTerm = (idx: number, dir: -1 | 1) => {
    setData((prev) => {
      const next = [...prev.terms];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, terms: next };
    });
  };

  // Dispatch export through global DownloadGateModal (enforces 3 guest downloads, login, quota & email/ZIP!)
  const dispatchExport = (blob: Blob, filename: string, mimeType: string) => {
    if (onProtectedExport) {
      onProtectedExport(blob, filename, mimeType, 'invoice-generator');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExport = async (
    format: 'pdf' | 'docx' | 'png' | 'jpg' | 'webp' | 'psd' | 'csv' | 'json' | 'zip'
  ) => {
    setBusyFormat(format);
    try {
      if (format === 'pdf') {
        const blob = await exportInvoicePdfBlob(data);
        dispatchExport(blob, safeInvoiceFilename(data, 'pdf'), 'application/pdf');
      } else if (format === 'docx') {
        const blob = await exportInvoiceDocxBlob(data);
        dispatchExport(
          blob,
          safeInvoiceFilename(data, 'docx'),
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
      } else if (format === 'png' || format === 'jpg' || format === 'webp') {
        const blob = await exportInvoiceImageBlob(data, format);
        const mime = format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
        dispatchExport(blob, safeInvoiceFilename(data, format), mime);
      } else if (format === 'psd') {
        const blob = await exportInvoicePsdBlob(data);
        dispatchExport(blob, safeInvoiceFilename(data, 'psd'), 'image/vnd.adobe.photoshop');
      } else if (format === 'csv') {
        const blob = exportInvoiceCsvBlob(data);
        dispatchExport(blob, safeInvoiceFilename(data, 'csv'), 'text/csv');
      } else if (format === 'json') {
        const blob = exportInvoiceJsonBlob(data);
        dispatchExport(blob, safeInvoiceFilename(data, 'json'), 'application/json');
      } else if (format === 'zip') {
        const blob = await exportInvoiceZipBlob(data);
        dispatchExport(blob, safeInvoiceFilename(data, 'zip'), 'application/zip');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusyFormat(null);
    }
  };

  const handleReset = () => {
    setData(createDefaultInvoice());
    setOriginalPreviewUrl(null);
    setCompareOriginal(false);
    setImportSummary(null);
    setImportError(null);
    showToast('Invoice reset to default sample');
  };

  const handleImportInvoiceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    setImportError(null);
    setImportSummary(null);
    try {
      const result = await importInvoiceFromFile(file, data);
      setData(result.invoice);
      setOriginalPreviewUrl(result.originalPreviewUrl);
      setCompareOriginal(true);
      const extras = [
        result.logoExtracted ? 'logo cropped' : null,
        result.signatureExtracted ? 'signature cropped' : null,
      ]
        .filter(Boolean)
        .join(' & ');
      const msg = extras ? `${result.summary} (${extras})` : result.summary;
      setImportSummary(msg);
      setSection('edit');
      showToast('Invoice recreated with matched style & colors!');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to analyze invoice file.');
    } finally {
      setImporting(false);
    }
  };

  const inputCls =
    'w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40';
  const labelCls = 'block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1';

  const navTabs: Array<{ id: StudioSection; label: string; icon: React.ComponentType<{ className?: string }>; mobileOnly?: boolean }> = [
    { id: 'edit', label: 'Details', icon: FileText },
    { id: 'design', label: 'Design', icon: Palette },
    { id: 'terms', label: 'Terms', icon: ListChecks },
    { id: 'signature', label: 'Sign', icon: PenTool },
    { id: 'export', label: 'Export', icon: Download },
    { id: 'preview', label: 'Preview', icon: Eye, mobileOnly: true },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Top Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-rose-600" />
            Invoice Generator Studio
          </h1>
          <p className="text-xs text-slate-500">
            Live preview · 12 templates · Worldwide Terms library · Export PDF, Word, PNG, JPG, WEBP, PSD &amp; ZIP or Email
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            onChange={(e) => void handleImportInvoiceFile(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing || busyFormat !== null}
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {importing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileUp className="w-3.5 h-3.5" />
            )}
            {importing ? 'Analyzing Invoice…' : 'Import PDF / Image'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => void handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {busyFormat === 'pdf' ? 'Exporting…' : 'Export / Email PDF'}
          </button>
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={() => void handleExport('zip')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Archive className="w-3.5 h-3.5" />
            {busyFormat === 'zip' ? 'Packing…' : 'All Formats ZIP'}
          </button>
        </div>
      </div>

      {importing && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/30 px-4 py-3 text-xs text-indigo-800 dark:text-indigo-200 flex items-center gap-2.5">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Reading invoice layout, colors, line items, terms, logo, and signature to build an editable copy…</span>
        </div>
      )}

      {importError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{importError}</span>
          </div>
          <button type="button" onClick={() => setImportError(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {importSummary && !importing && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{importSummary}</span>
          </div>
          <div className="flex items-center gap-2">
            {originalPreviewUrl && (
              <button
                type="button"
                onClick={() => setCompareOriginal((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
              >
                <Columns2 className="w-3.5 h-3.5" />
                {compareOriginal ? 'Hide Original' : 'Compare Original'}
              </button>
            )}
            <button type="button" onClick={() => setImportSummary(null)} className="cursor-pointer opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-semibold shadow-xl flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Section Switcher Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {navTabs.map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                t.mobileOnly ? 'lg:hidden' : ''
              } ${
                active
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace: Editor Left + Live Preview Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT EDITOR PANEL */}
        <div
          className={`lg:col-span-5 xl:col-span-5 space-y-4 ${
            section === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* EDIT TAB */}
          {section === 'edit' && (
            <div className="space-y-4">
              {/* Quick Clone Existing Invoice Card */}
              <div className="rounded-2xl border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/20 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <FileUp className="w-3.5 h-3.5" />
                    Have an existing invoice PDF or photo?
                  </div>
                  <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80 mt-0.5">
                    Upload it to auto-recreate its text, colors, logo, signature, and layout for editing.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => importInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {importing ? 'Analyzing…' : 'Upload & Recreate'}
                </button>
              </div>

              {/* Header Logo & Meta */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Header, Logo &amp; Invoice Info
                  </h2>
                </div>

                {/* Logo upload + sizing */}
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <ImageIcon className="w-4 h-4 text-rose-600" />
                      Business Logo / Header Image
                    </div>
                    <div className="flex items-center gap-1.5">
                      <label className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        Upload
                        <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                      </label>
                      {data.logo.dataUrl && (
                        <button
                          type="button"
                          onClick={() => updateField('logo', { ...data.logo, dataUrl: '' })}
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <label>
                      <span className="text-slate-500">Width: {data.logo.width}px</span>
                      <input
                        type="range"
                        min={40}
                        max={260}
                        value={data.logo.width}
                        onChange={(e) => updateField('logo', { ...data.logo, width: Number(e.target.value) })}
                        className="w-full accent-rose-600"
                      />
                    </label>
                    <label>
                      <span className="text-slate-500">Height: {data.logo.height}px</span>
                      <input
                        type="range"
                        min={24}
                        max={140}
                        value={data.logo.height}
                        onChange={(e) => updateField('logo', { ...data.logo, height: Number(e.target.value) })}
                        className="w-full accent-rose-600"
                      />
                    </label>
                    <label>
                      <span className="text-slate-500">Radius: {data.logo.borderRadius}px</span>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        value={data.logo.borderRadius}
                        onChange={(e) => updateField('logo', { ...data.logo, borderRadius: Number(e.target.value) })}
                        className="w-full accent-rose-600"
                      />
                    </label>
                    <label>
                      <span className="text-slate-500 block">Align</span>
                      <select
                        value={data.logo.align}
                        onChange={(e) =>
                          updateField('logo', {
                            ...data.logo,
                            align: e.target.value as InvoiceData['logo']['align'],
                          })
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label>
                    <span className={labelCls}>Document Title</span>
                    <input
                      className={inputCls}
                      value={data.docTitle}
                      onChange={(e) => updateField('docTitle', e.target.value)}
                      placeholder="TAX INVOICE"
                    />
                  </label>
                  <label>
                    <span className={labelCls}>Invoice #</span>
                    <input
                      className={inputCls}
                      value={data.invoiceNumber}
                      onChange={(e) => updateField('invoiceNumber', e.target.value)}
                    />
                  </label>
                  <label>
                    <span className={labelCls}>Issue Date</span>
                    <input
                      type="date"
                      className={inputCls}
                      value={data.issueDate}
                      onChange={(e) => updateField('issueDate', e.target.value)}
                    />
                  </label>
                  <label>
                    <span className={labelCls}>Due Date</span>
                    <input
                      type="date"
                      className={inputCls}
                      value={data.dueDate}
                      onChange={(e) => updateField('dueDate', e.target.value)}
                    />
                  </label>
                  <label>
                    <span className={labelCls}>PO / Reference #</span>
                    <input
                      className={inputCls}
                      value={data.poNumber}
                      onChange={(e) => updateField('poNumber', e.target.value)}
                    />
                  </label>
                  <label>
                    <span className={labelCls}>Place of Supply</span>
                    <input
                      className={inputCls}
                      value={data.placeOfSupply}
                      onChange={(e) => updateField('placeOfSupply', e.target.value)}
                    />
                  </label>
                  <label>
                    <span className={labelCls}>Currency</span>
                    <select
                      className={inputCls}
                      value={data.currencyCode}
                      onChange={(e) => {
                        const c = INVOICE_CURRENCIES.find((x) => x.code === e.target.value);
                        if (c) setData((p) => ({ ...p, currencyCode: c.code, currencySymbol: c.symbol }));
                      }}
                    >
                      {INVOICE_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol.trim()}) — {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className={labelCls}>Status Badge</span>
                    <select
                      className={inputCls}
                      value={data.status}
                      onChange={(e) => updateField('status', e.target.value as InvoiceStatusBadge)}
                    >
                      {(['NONE', 'DRAFT', 'SENT', 'PAID', 'PARTIAL', 'OVERDUE', 'CANCELLED'] as const).map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* From (Seller) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">From (Your Business)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input className={inputCls} placeholder="Business / Company Name" value={data.from.name} onChange={(e) => updateField('from', { ...data.from, name: e.target.value })} />
                  <input className={inputCls} placeholder="Tagline / Subtitle" value={data.from.tagline} onChange={(e) => updateField('from', { ...data.from, tagline: e.target.value })} />
                  <input className={inputCls} placeholder="GSTIN / VAT / Tax ID" value={data.from.taxId} onChange={(e) => updateField('from', { ...data.from, taxId: e.target.value })} />
                  <input className={inputCls} placeholder="Phone Number" value={data.from.phone} onChange={(e) => updateField('from', { ...data.from, phone: e.target.value })} />
                  <input className={inputCls} placeholder="Email" value={data.from.email} onChange={(e) => updateField('from', { ...data.from, email: e.target.value })} />
                  <input className={inputCls} placeholder="Website" value={data.from.website} onChange={(e) => updateField('from', { ...data.from, website: e.target.value })} />
                  <input className={`${inputCls} sm:col-span-2`} placeholder="Street Address" value={data.from.address} onChange={(e) => updateField('from', { ...data.from, address: e.target.value })} />
                  <input className={inputCls} placeholder="City, State, ZIP" value={data.from.cityStateZip} onChange={(e) => updateField('from', { ...data.from, cityStateZip: e.target.value })} />
                  <input className={inputCls} placeholder="Country" value={data.from.country} onChange={(e) => updateField('from', { ...data.from, country: e.target.value })} />
                </div>
              </div>

              {/* Bill To (Client) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Bill To (Client)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input className={inputCls} placeholder="Client Name / Company" value={data.billTo.name} onChange={(e) => updateField('billTo', { ...data.billTo, name: e.target.value })} />
                  <input className={inputCls} placeholder="Attention / Department" value={data.billTo.tagline} onChange={(e) => updateField('billTo', { ...data.billTo, tagline: e.target.value })} />
                  <input className={inputCls} placeholder="Client GSTIN / VAT / Tax ID" value={data.billTo.taxId} onChange={(e) => updateField('billTo', { ...data.billTo, taxId: e.target.value })} />
                  <input className={inputCls} placeholder="Phone" value={data.billTo.phone} onChange={(e) => updateField('billTo', { ...data.billTo, phone: e.target.value })} />
                  <input className={inputCls} placeholder="Email" value={data.billTo.email} onChange={(e) => updateField('billTo', { ...data.billTo, email: e.target.value })} />
                  <input className={inputCls} placeholder="Country" value={data.billTo.country} onChange={(e) => updateField('billTo', { ...data.billTo, country: e.target.value })} />
                  <input className={`${inputCls} sm:col-span-2`} placeholder="Address" value={data.billTo.address} onChange={(e) => updateField('billTo', { ...data.billTo, address: e.target.value })} />
                  <input className={`${inputCls} sm:col-span-2`} placeholder="City, State, ZIP" value={data.billTo.cityStateZip} onChange={(e) => updateField('billTo', { ...data.billTo, cityStateZip: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={data.shipToEnabled}
                    onChange={(e) => updateField('shipToEnabled', e.target.checked)}
                    className="accent-rose-600"
                  />
                  Include separate Shipping Address
                </label>
                {data.shipToEnabled && (
                  <textarea
                    rows={2}
                    className={inputCls}
                    placeholder="Shipping address..."
                    value={data.shipTo}
                    onChange={(e) => updateField('shipTo', e.target.value)}
                  />
                )}
              </div>

              {/* Invoice Table Items */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Invoice Table ({data.items.length} items)
                  </h2>
                  <button
                    type="button"
                    onClick={addItem}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Row
                  </button>
                </div>

                {/* Column toggles */}
                <div className="flex flex-wrap gap-2 text-[11px] bg-slate-50 dark:bg-slate-950 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      ['showIndex', '#'],
                      ['showHsnSac', 'HSN/SAC'],
                      ['showUnit', 'Unit'],
                      ['showDiscount', 'Discount %'],
                      ['showTax', 'Tax %'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={data.columns[key]}
                        onChange={(e) =>
                          updateField('columns', { ...data.columns, [key]: e.target.checked })
                        }
                        className="accent-rose-600"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div className="space-y-3">
                  {data.items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50/50 dark:bg-slate-950/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-bold text-slate-500">
                          Row #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => moveItem(idx, -1)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer" title="Move up">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => moveItem(idx, 1)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer" title="Move down">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => duplicateItem(item)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer" title="Duplicate">
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => removeItem(item.id)} className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer" title="Delete">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        className={inputCls}
                        placeholder="Item / Service Title"
                        value={item.description}
                        onChange={(e) => updateItem(item.id, { description: e.target.value })}
                      />
                      <input
                        className={inputCls}
                        placeholder="Description / specifications (optional)"
                        value={item.detail}
                        onChange={(e) => updateItem(item.id, { detail: e.target.value })}
                      />
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {data.columns.showHsnSac && (
                          <input className={inputCls} placeholder="HSN/SAC" value={item.hsnSac} onChange={(e) => updateItem(item.id, { hsnSac: e.target.value })} />
                        )}
                        <input type="number" step="any" className={inputCls} placeholder="Qty" value={item.quantity} onChange={(e) => updateItem(item.id, { quantity: Number(e.target.value) })} />
                        {data.columns.showUnit && (
                          <input className={inputCls} placeholder="Unit" value={item.unit} onChange={(e) => updateItem(item.id, { unit: e.target.value })} />
                        )}
                        <input type="number" step="any" className={inputCls} placeholder="Rate" value={item.rate} onChange={(e) => updateItem(item.id, { rate: Number(e.target.value) })} />
                        {data.columns.showDiscount && (
                          <input type="number" step="any" className={inputCls} placeholder="Disc%" value={item.discountPct} onChange={(e) => updateItem(item.id, { discountPct: Number(e.target.value) })} />
                        )}
                        {data.columns.showTax && (
                          <input type="number" step="any" className={inputCls} placeholder="Tax%" value={item.taxPct} onChange={(e) => updateItem(item.id, { taxPct: Number(e.target.value) })} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tax, Totals & Payment Info */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Taxes, Discounts &amp; Payment Details
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <label>
                    <span className={labelCls}>Tax Mode</span>
                    <select
                      className={inputCls}
                      value={data.taxMode}
                      onChange={(e) => updateField('taxMode', e.target.value as InvoiceTaxMode)}
                    >
                      <option value="gst_split">GST (CGST + SGST)</option>
                      <option value="igst">IGST (Interstate)</option>
                      <option value="single">Single Tax / VAT</option>
                      <option value="none">No Tax</option>
                    </select>
                  </label>
                  <label>
                    <span className={labelCls}>Tax Label</span>
                    <input className={inputCls} value={data.taxLabel} onChange={(e) => updateField('taxLabel', e.target.value)} />
                  </label>
                  <label>
                    <span className={labelCls}>Global Disc %</span>
                    <input type="number" step="any" className={inputCls} value={data.globalDiscountPct} onChange={(e) => updateField('globalDiscountPct', Number(e.target.value))} />
                  </label>
                  <label>
                    <span className={labelCls}>Shipping Fee</span>
                    <input type="number" step="any" className={inputCls} value={data.shippingFee} onChange={(e) => updateField('shippingFee', Number(e.target.value))} />
                  </label>
                  <label>
                    <span className={labelCls}>Amount Paid</span>
                    <input type="number" step="any" className={inputCls} value={data.amountPaid} onChange={(e) => updateField('amountPaid', Number(e.target.value))} />
                  </label>
                  <div className="flex flex-col justify-end gap-1.5 text-[11px]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={data.roundOff} onChange={(e) => updateField('roundOff', e.target.checked)} className="accent-rose-600" />
                      Round Off
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={data.showAmountInWords} onChange={(e) => updateField('showAmountInWords', e.target.checked)} className="accent-rose-600" />
                      In Words
                    </label>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <input className={inputCls} placeholder="Bank Name" value={data.paymentInfo.bankName} onChange={(e) => updateField('paymentInfo', { ...data.paymentInfo, bankName: e.target.value })} />
                  <input className={inputCls} placeholder="Account Holder Name" value={data.paymentInfo.accountName} onChange={(e) => updateField('paymentInfo', { ...data.paymentInfo, accountName: e.target.value })} />
                  <input className={inputCls} placeholder="Account Number / IBAN" value={data.paymentInfo.accountNumber} onChange={(e) => updateField('paymentInfo', { ...data.paymentInfo, accountNumber: e.target.value })} />
                  <input className={inputCls} placeholder="IFSC / SWIFT / Routing" value={data.paymentInfo.ifscSwift} onChange={(e) => updateField('paymentInfo', { ...data.paymentInfo, ifscSwift: e.target.value })} />
                  <input className={inputCls} placeholder="UPI ID (e.g. biz@okaxis)" value={data.paymentInfo.upiId} onChange={(e) => updateField('paymentInfo', { ...data.paymentInfo, upiId: e.target.value })} />
                  <input className={inputCls} placeholder="Payment Note" value={data.paymentInfo.paymentNote} onChange={(e) => updateField('paymentInfo', { ...data.paymentInfo, paymentNote: e.target.value })} />
                </div>
                <textarea rows={2} className={inputCls} placeholder="Additional notes for client..." value={data.notes} onChange={(e) => updateField('notes', e.target.value)} />
                <div className="flex justify-between items-center text-xs font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span>Live Grand Total</span>
                  <span className="text-rose-600 font-mono text-base">
                    {formatMoney(totals.grandTotal, data.currencySymbol)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* DESIGN TAB */}
          {section === 'design' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-rose-600" />
                  Invoice Templates (12 Styles)
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  {INVOICE_TEMPLATES.map((tpl) => {
                    const active = data.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                          active
                            ? 'border-rose-600 ring-2 ring-rose-500/20 bg-rose-50/30 dark:bg-rose-950/20'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <div
                          className="h-6 rounded-md mb-2 flex items-center px-2 justify-between"
                          style={{ backgroundColor: tpl.headerBg, border: '1px solid rgba(0,0,0,0.08)' }}
                        >
                          <span className="w-8 h-1.5 rounded bg-current opacity-60" style={{ color: tpl.headerText }} />
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: tpl.accentColor }} />
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{tpl.name}</div>
                        <div className="text-[10px] text-slate-500 line-clamp-2 mt-0.5">{tpl.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Color Palettes</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {INVOICE_COLOR_PALETTES.map((pal) => (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => applyPalette(pal.id)}
                      className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-500 text-left cursor-pointer"
                    >
                      <span className="flex shrink-0">
                        <span className="w-4 h-4 rounded-l" style={{ backgroundColor: pal.primary }} />
                        <span className="w-4 h-4 rounded-r" style={{ backgroundColor: pal.accent }} />
                      </span>
                      <span className="text-[11px] font-semibold truncate">{pal.name}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                  {(
                    [
                      ['primaryColor', 'Primary'],
                      ['accentColor', 'Accent'],
                      ['headerBg', 'Header BG'],
                      ['headerText', 'Header Text'],
                      ['tableHeaderBg', 'Table BG'],
                      ['tableHeaderText', 'Table Text'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 text-xs">
                      <input
                        type="color"
                        value={data[key]}
                        onChange={(e) => updateField(key, e.target.value)}
                        className="w-8 h-8 rounded border border-slate-300 cursor-pointer"
                      />
                      <span className="text-[11px] font-medium">{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Font &amp; Watermark</h2>
                <select className={inputCls} value={data.fontFamily} onChange={(e) => updateField('fontFamily', e.target.value)}>
                  <option value="Inter, system-ui, sans-serif">Modern Sans (Inter)</option>
                  <option value="Georgia, serif">Classic Editorial Serif (Georgia)</option>
                  <option value="'Courier New', monospace">Precision Monospace (Courier)</option>
                </select>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={data.showWatermark} onChange={(e) => updateField('showWatermark', e.target.checked)} className="accent-rose-600" />
                    Watermark
                  </label>
                  <input className={inputCls} placeholder="PAID / DRAFT / COPY" value={data.watermarkText} onChange={(e) => updateField('watermarkText', e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {/* TERMS & CONDITIONS TAB */}
          {section === 'terms' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Terms Layout &amp; Numbering Style
                </h2>
                <input className={inputCls} placeholder="Section Heading" value={data.termsHeading} onChange={(e) => updateField('termsHeading', e.target.value)} />
                <div className="grid grid-cols-2 gap-2">
                  {(['row', 'column'] as InvoiceTermsLayout[]).map((layout) => (
                    <button
                      key={layout}
                      type="button"
                      onClick={() => updateField('termsLayout', layout)}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        data.termsLayout === layout
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {layout === 'row' ? 'Row (Stacked List)' : 'Column (2-Col Grid)'}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {BULLET_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateField('termsBulletStyle', opt.id)}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        data.termsBulletStyle === opt.id
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="mr-1 opacity-80">{opt.sample}</span>
                      {opt.label}
                    </button>
                  ))}
                </div>
                {data.termsBulletStyle === 'none' && (
                  <input
                    className={inputCls}
                    placeholder="Optional custom symbol/prefix (leave empty for no numbering or bullet)"
                    value={data.termsCustomPrefix}
                    onChange={(e) => updateField('termsCustomPrefix', e.target.value)}
                  />
                )}
              </div>

              {/* Selected Terms */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Active Footer Terms ({data.terms.length})
                  </h2>
                  {data.terms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateField('terms', [])}
                      className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {data.terms.map((t, idx) => (
                  <div key={`${t.id}-${idx}`} className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 bg-slate-50 dark:bg-slate-950 text-[11px]">
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100">{t.title}</div>
                      <div className="text-slate-600 dark:text-slate-400">{t.text}</div>
                    </div>
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button type="button" onClick={() => moveTerm(idx, -1)} className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                      <button type="button" onClick={() => moveTerm(idx, 1)} className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                      <button type="button" onClick={() => updateField('terms', data.terms.filter((_, i) => i !== idx))} className="p-0.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}
                {/* Add custom term */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <input className={inputCls} placeholder="Custom term title" value={customTermTitle} onChange={(e) => setCustomTermTitle(e.target.value)} />
                  <textarea rows={2} className={inputCls} placeholder="Write your own custom term & condition..." value={customTermText} onChange={(e) => setCustomTermText(e.target.value)} />
                  <button type="button" onClick={addCustomTerm} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer">
                    + Add Custom Term
                  </button>
                </div>
              </div>

              {/* Worldwide Terms Library Browser */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Browse Worldwide Terms Library ({WORLDWIDE_TERMS_LIBRARY.length})
                </h2>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    className={`${inputCls} pl-8`}
                    placeholder="Search GST, VAT, Net 30, EU, Export, Warranty, MSME..."
                    value={termQuery}
                    onChange={(e) => setTermQuery(e.target.value)}
                  />
                </div>
                <select className={inputCls} value={termCategory} onChange={(e) => setTermCategory(e.target.value)}>
                  {TERMS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                  {filteredTerms.map((term) => {
                    const selected = data.terms.some((t) => t.id === term.id);
                    return (
                      <button
                        key={term.id}
                        type="button"
                        onClick={() => toggleTerm(term)}
                        className={`w-full text-left p-2.5 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                          selected
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/25'
                            : 'border-slate-200 dark:border-slate-700 hover:border-rose-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{term.title}</span>
                          <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                            {selected ? '✓ Added' : term.region || term.category}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">{term.text}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SIGNATURE TAB */}
          {section === 'signature' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Signature &amp; Footer</h2>
              <div className="grid grid-cols-3 gap-2">
                {(['upload', 'draw', 'text'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateField('signature', { ...data.signature, mode: m })}
                    className={`py-2 rounded-lg border text-xs font-semibold capitalize cursor-pointer ${
                      data.signature.mode === m
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m === 'upload' ? 'Upload Image' : m === 'draw' ? 'Draw Signature' : 'Typed Name'}
                  </button>
                ))}
              </div>

              {data.signature.mode === 'upload' && (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Choose Signature PNG / JPG
                    <input type="file" accept="image/*" onChange={handleSignatureUpload} className="hidden" />
                  </label>
                  <p className="text-[11px] text-slate-500">Transparent PNG works best for signatures &amp; company stamps.</p>
                </div>
              )}

              {data.signature.mode === 'draw' && (
                <div className="space-y-2">
                  <canvas
                    ref={sigCanvasRef}
                    width={520}
                    height={160}
                    onPointerDown={handleSigDown}
                    onPointerMove={handleSigMove}
                    onPointerUp={handleSigUp}
                    onPointerLeave={handleSigUp}
                    className="w-full h-36 rounded-xl border border-slate-300 dark:border-slate-700 bg-white touch-none cursor-crosshair"
                  />
                  <button
                    type="button"
                    onClick={clearSigCanvas}
                    className="text-xs text-rose-600 font-semibold hover:underline cursor-pointer"
                  >
                    Clear Signature Pad
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <label>
                  <span className="text-slate-500">Width: {data.signature.width}px</span>
                  <input type="range" min={80} max={240} value={data.signature.width} onChange={(e) => updateField('signature', { ...data.signature, width: Number(e.target.value) })} className="w-full accent-rose-600" />
                </label>
                <label>
                  <span className="text-slate-500">Height: {data.signature.height}px</span>
                  <input type="range" min={30} max={110} value={data.signature.height} onChange={(e) => updateField('signature', { ...data.signature, height: Number(e.target.value) })} className="w-full accent-rose-600" />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input className={inputCls} placeholder="Signer Name" value={data.signature.signerName} onChange={(e) => updateField('signature', { ...data.signature, signerName: e.target.value })} />
                <input className={inputCls} placeholder="Designation / Title" value={data.signature.designation} onChange={(e) => updateField('signature', { ...data.signature, designation: e.target.value })} />
                <input className={inputCls} placeholder="Label (e.g. Authorized Signature)" value={data.signature.label} onChange={(e) => updateField('signature', { ...data.signature, label: e.target.value })} />
                <input className={inputCls} type="date" value={data.signature.dateLabel} onChange={(e) => updateField('signature', { ...data.signature, dateLabel: e.target.value })} />
              </div>

              <label className="block">
                <span className={labelCls}>Footer Tagline</span>
                <input className={inputCls} value={data.footerTagline} onChange={(e) => updateField('footerTagline', e.target.value)} />
              </label>
            </div>
          )}

          {/* EXPORT TAB */}
          {section === 'export' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Export or Email Invoice in Any Format
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Every export button opens the download modal where you can download directly OR send to any email (with or without ZIP compression).
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['pdf', 'PDF Document', '.pdf vector crisp', 'bg-rose-600 text-white'],
                    ['docx', 'Word Document', '.docx editable', 'bg-blue-600 text-white'],
                    ['psd', 'Photoshop PSD', '.psd RGB binary', 'bg-indigo-700 text-white'],
                    ['png', 'PNG Image', '.png high-DPI', 'bg-emerald-600 text-white'],
                    ['jpg', 'JPG Image', '.jpg compact', 'bg-amber-600 text-white'],
                    ['webp', 'WEBP Image', '.webp modern web', 'bg-teal-600 text-white'],
                    ['csv', 'Spreadsheet CSV', '.csv Excel/Sheets', 'bg-slate-700 text-white'],
                    ['json', 'JSON Backup', '.json re-importable', 'bg-slate-800 text-white'],
                  ] as const
                ).map(([fmt, title, sub, tone]) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={busyFormat !== null}
                    onClick={() => void handleExport(fmt)}
                    className={`rounded-xl p-3 text-left transition-opacity cursor-pointer disabled:opacity-50 ${tone}`}
                  >
                    <div className="text-xs font-bold flex items-center justify-between">
                      <span>{busyFormat === fmt ? 'Building…' : title}</span>
                      <Download className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-[10px] opacity-85 mt-0.5">{sub}</div>
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={busyFormat !== null}
                onClick={() => void handleExport('zip')}
                className="w-full py-3 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Archive className="w-4 h-4" />
                {busyFormat === 'zip' ? 'Generating All-Formats ZIP…' : 'Download / Email All Formats ZIP (PDF + DOCX + PNG + PSD + CSV + JSON)'}
              </button>
              <button
                type="button"
                disabled={busyFormat !== null}
                onClick={() => void handleExport('pdf')}
                className="w-full py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                Send Invoice via Email (Direct or ZIP)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Invoice
              </button>
            </div>
          )}
        </div>

        {/* RIGHT LIVE PREVIEW */}
        <div
          className={`lg:col-span-7 xl:col-span-7 lg:sticky lg:top-20 space-y-3 ${
            section === 'preview' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {compareOriginal && originalPreviewUrl ? 'Original vs. Editable Recreation' : 'Live Preview'}
            </span>
            <div className="flex items-center gap-2">
              {originalPreviewUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => setCompareOriginal((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      compareOriginal
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" />
                    {compareOriginal ? 'Full Preview' : 'Compare Original'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOriginalPreviewUrl(null);
                      setCompareOriginal(false);
                    }}
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Dismiss original reference"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <span className="font-mono">
                {INVOICE_TEMPLATES.find((t) => t.id === data.templateId)?.name} · {data.currencyCode}
              </span>
            </div>
          </div>

          {compareOriginal && originalPreviewUrl ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                  Uploaded Original
                </div>
                <img
                  src={originalPreviewUrl}
                  alt="Uploaded original invoice reference"
                  className="w-full rounded-xl border border-slate-100 dark:border-slate-800 object-contain"
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 px-1">
                  Recreated (Live Editable)
                </div>
                <InvoiceCanvas data={data} />
              </div>
            </div>
          ) : (
            <InvoiceCanvas data={data} />
          )}
        </div>
      </div>
    </div>
  );
};
