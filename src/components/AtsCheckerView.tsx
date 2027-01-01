import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  FileEdit,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  buildDefaultLayoutForType,
  buildStyleFromFormat,
  getResumeFormatById,
} from '../data/resumeFormats';
import {
  JOB_PLATFORMS,
  JOB_PLATFORM_REGIONS,
  evaluatePlatformCompatibility,
  type JobPlatformRegion,
} from '../data/jobPlatforms';
import { calculateAtsReport } from '../lib/resumeExport';
import { importResumeFromFile } from '../lib/resumeImporter';
import {
  applyWorkdayFixes,
  buildWorkdayAutofillPreview,
  calculateWorkdayReport,
  exportWorkdayDocx,
  exportWorkdayPdf,
  exportWorkdayPlainText,
  matchWorkdayJobDescription,
} from '../lib/workdayCompat';
import {
  getAtsTierLabel,
  loadAtsSnapshot,
  loadResumeDraftAsSnapshot,
  saveAtsSnapshot,
  savePdfForHandoff,
  saveResumeDraftSnapshot,
} from '../lib/atsSnapshot';
import type { ResumeData, ResumeLayoutState, ResumeStyleOptions } from '../types/resume';

interface AtsCheckerViewProps {
  onOpenResumeEditor: () => void;
  onEditPdf: (pdf: { bytes: Uint8Array; name: string }) => void;
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void> | void;
}

type ResultTab = 'checks' | 'sites' | 'match' | 'autofill';

interface LoadedResumeState {
  data: ResumeData;
  layout: ResumeLayoutState;
  formatId: string;
  style: ResumeStyleOptions;
  label: string;
  source: 'export' | 'editor' | 'pdf-editor' | 'upload';
  uploadedPdf?: { bytes: Uint8Array; name: string } | null;
}

function computeCombinedRank(
  atsScore: number,
  parserPassed: number,
  parserTotal: number
): number {
  const parserPct = parserTotal > 0 ? (parserPassed / parserTotal) * 100 : 100;
  return Math.round(atsScore * 0.55 + parserPct * 0.45);
}

export const AtsCheckerView: React.FC<AtsCheckerViewProps> = ({
  onOpenResumeEditor,
  onEditPdf,
  onProtectedExport,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<LoadedResumeState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportingKind, setExportingKind] = useState<string | null>(null);
  const [resultTab, setResultTab] = useState<ResultTab>('checks');
  const [siteRegion, setSiteRegion] = useState<'all' | JobPlatformRegion>('all');
  const [jobDescription, setJobDescription] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [boostInfo, setBoostInfo] = useState<{
    before: number;
    after: number;
    changes: string[];
  } | null>(null);
  const [hasEditorDraft, setHasEditorDraft] = useState(false);

  // Auto-load snapshot if opened from export/editor new tab, or check if a draft exists
  useEffect(() => {
    const draft = loadResumeDraftAsSnapshot();
    setHasEditorDraft(Boolean(draft));

    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const source = params.get('source');
    if (source === 'export' || source === 'editor' || source === 'pdf-editor') {
      const snap = loadAtsSnapshot() || draft;
      if (snap) {
        setLoaded({
          data: snap.data,
          layout: snap.layout,
          formatId: snap.formatId,
          style: snap.style,
          label:
            snap.fileName ||
            (snap.data.basics.fullName
              ? `${snap.data.basics.fullName} Resume`
              : 'Saved Resume'),
          source: snap.source,
          uploadedPdf: null,
        });
      }
    }
  }, []);

  const atsReport = useMemo(
    () => (loaded ? calculateAtsReport(loaded.data, loaded.layout, loaded.style) : null),
    [loaded]
  );

  const parserReport = useMemo(
    () => (loaded ? calculateWorkdayReport(loaded.data, loaded.layout, loaded.style) : null),
    [loaded]
  );

  const combinedRank = useMemo(() => {
    if (!atsReport || !parserReport) return 0;
    return computeCombinedRank(atsReport.score, parserReport.passedCount, parserReport.totalCount);
  }, [atsReport, parserReport]);

  const tier = useMemo(() => getAtsTierLabel(combinedRank), [combinedRank]);

  const readySitesCount = useMemo(() => {
    if (!parserReport) return 0;
    return JOB_PLATFORMS.filter((p) => evaluatePlatformCompatibility(p, parserReport.checks).ready)
      .length;
  }, [parserReport]);

  const platformResults = useMemo(() => {
    if (!parserReport) return [];
    const list =
      siteRegion === 'all' ? JOB_PLATFORMS : JOB_PLATFORMS.filter((p) => p.region === siteRegion);
    return list.map((platform) => ({
      platform,
      status: evaluatePlatformCompatibility(platform, parserReport.checks),
    }));
  }, [siteRegion, parserReport]);

  const autofill = useMemo(
    () => (loaded ? buildWorkdayAutofillPreview(loaded.data, loaded.layout, loaded.style) : null),
    [loaded]
  );

  const keywordMatch = useMemo(
    () =>
      loaded ? matchWorkdayJobDescription(jobDescription, loaded.data, loaded.layout) : null,
    [jobDescription, loaded]
  );

  const handleAnalyzeFile = async (file: File) => {
    setErrorMsg(null);
    setBoostInfo(null);
    setParsing(true);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const pdfBytes = isPdf ? new Uint8Array(await file.arrayBuffer()) : null;
      const imported = await importResumeFromFile(file);
      const fmt = getResumeFormatById('universal-ats-classic');
      // If user uploaded a PDF or multi-section file, preserve standard single-column baseline so parser audit accurately evaluates content
      const nextLayout = buildDefaultLayoutForType(fmt.layoutType);
      const nextStyle = buildStyleFromFormat(fmt, { showPhoto: false, showIcons: false });

      if (pdfBytes) {
        await savePdfForHandoff(pdfBytes, file.name);
      }

      saveAtsSnapshot({
        data: imported.data,
        layout: nextLayout,
        formatId: fmt.id,
        style: nextStyle,
        source: 'upload',
        fileName: file.name,
      });

      setLoaded({
        data: imported.data,
        layout: nextLayout,
        formatId: fmt.id,
        style: nextStyle,
        label: file.name,
        source: 'upload',
        uploadedPdf: pdfBytes ? { bytes: pdfBytes, name: file.name } : null,
      });
      setResultTab('checks');
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Could not read that file. Upload a text-based PDF, DOCX, TXT, Markdown, HTML, or JSON resume.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleLoadFromDraft = () => {
    setErrorMsg(null);
    setBoostInfo(null);
    const snap = loadAtsSnapshot() || loadResumeDraftAsSnapshot();
    if (!snap) {
      setErrorMsg('No saved resume found in the editor yet. Upload a PDF or DOCX file above.');
      return;
    }
    setLoaded({
      data: snap.data,
      layout: snap.layout,
      formatId: snap.formatId,
      style: snap.style,
      label:
        snap.fileName ||
        (snap.data.basics.fullName ? `${snap.data.basics.fullName} Resume` : 'Editor Resume'),
      source: 'editor',
      uploadedPdf: null,
    });
    setResultTab('checks');
  };

  const handleIncreaseScore = () => {
    if (!loaded || !atsReport || !parserReport) return;
    const beforeScore = computeCombinedRank(
      atsReport.score,
      parserReport.passedCount,
      parserReport.totalCount
    );
    const fixed = applyWorkdayFixes(loaded.data, loaded.layout, loaded.style, loaded.formatId);
    const nextAts = calculateAtsReport(fixed.data, fixed.layout, fixed.style);
    const nextParser = calculateWorkdayReport(fixed.data, fixed.layout, fixed.style);
    const afterScore = computeCombinedRank(
      nextAts.score,
      nextParser.passedCount,
      nextParser.totalCount
    );

    saveResumeDraftSnapshot(fixed.data, fixed.layout, fixed.formatId, fixed.style, false);
    saveAtsSnapshot({
      data: fixed.data,
      layout: fixed.layout,
      formatId: fixed.formatId,
      style: fixed.style,
      source: 'editor',
      fileName: loaded.label,
    });

    setLoaded({
      ...loaded,
      data: fixed.data,
      layout: fixed.layout,
      formatId: fixed.formatId,
      style: fixed.style,
    });
    setBoostInfo({
      before: beforeScore,
      after: afterScore,
      changes: fixed.changes,
    });
  };

  const handleAddSkillKeyword = (keyword: string) => {
    if (!loaded) return;
    const clean = keyword.trim();
    if (!clean) return;
    const exists = loaded.data.skills.some((g) =>
      g.items.some((item) => item.trim().toLowerCase() === clean.toLowerCase())
    );
    if (exists) return;

    const nextSkills =
      loaded.data.skills.length === 0
        ? [{ id: `sk-${Date.now()}`, category: 'Core Skills', items: [clean], level: 4 }]
        : loaded.data.skills.map((g, idx) =>
            idx === 0 ? { ...g, items: [...g.items, clean] } : g
          );
    const nextData: ResumeData = { ...loaded.data, skills: nextSkills };

    saveResumeDraftSnapshot(nextData, loaded.layout, loaded.formatId, loaded.style, !loaded.style.showPhoto);
    saveAtsSnapshot({
      data: nextData,
      layout: loaded.layout,
      formatId: loaded.formatId,
      style: loaded.style,
      source: loaded.source,
      fileName: loaded.label,
    });
    setLoaded({ ...loaded, data: nextData });
  };

  const handleOpenInResumeEditor = () => {
    if (loaded) {
      saveResumeDraftSnapshot(
        loaded.data,
        loaded.layout,
        loaded.formatId,
        loaded.style,
        !loaded.style.showPhoto
      );
    }
    onOpenResumeEditor();
  };

  const handleOpenInPdfEditor = async () => {
    if (loaded?.uploadedPdf) {
      await savePdfForHandoff(loaded.uploadedPdf.bytes, loaded.uploadedPdf.name);
      onEditPdf(loaded.uploadedPdf);
      return;
    }
    if (loaded) {
      setExportingKind('open-pdf');
      try {
        const bytes = await exportWorkdayPdf(loaded.data, loaded.layout, loaded.style);
        const name = `${
          (loaded.data.basics.fullName || 'resume')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'resume'
        }-ats.pdf`;
        await savePdfForHandoff(bytes, name);
        onEditPdf({ bytes, name });
      } catch (err: any) {
        setErrorMsg(err?.message || 'Could not generate PDF for the PDF Editor.');
      } finally {
        setExportingKind(null);
      }
      return;
    }
    onEditPdf({ bytes: new Uint8Array(), name: 'resume.pdf' });
  };

  const handleExportImproved = async (kind: 'pdf' | 'docx' | 'txt') => {
    if (!loaded) return;
    const baseName =
      (loaded.data.basics.fullName || 'resume')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'resume';
    setExportingKind(kind);
    try {
      if (kind === 'pdf') {
        const bytes = await exportWorkdayPdf(loaded.data, loaded.layout, loaded.style);
        const blob = new Blob(
          [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
          { type: 'application/pdf' }
        );
        await onProtectedExport(
          blob,
          `${baseName}-ats-resume.pdf`,
          'application/pdf',
          'ats-checker',
          'download'
        );
      } else if (kind === 'docx') {
        const blob = await exportWorkdayDocx(loaded.data, loaded.layout, loaded.style);
        await onProtectedExport(
          blob,
          `${baseName}-ats-resume.docx`,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'ats-checker',
          'download'
        );
      } else {
        const text = exportWorkdayPlainText(loaded.data, loaded.layout);
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        await onProtectedExport(
          blob,
          `${baseName}-ats-resume.txt`,
          'text/plain',
          'ats-checker',
          'download'
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Export failed. Please try again.');
    } finally {
      setExportingKind(null);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } finally {
        ta.remove();
      }
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const renderCopyRow = (key: string, label: string, value: string, multiline = false) => {
    const isCopied = copiedKey === key;
    return (
      <div className="flex items-start justify-between gap-3 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
          <div
            className={`text-xs text-slate-900 dark:text-slate-100 mt-0.5 ${
              multiline ? 'whitespace-pre-line leading-relaxed' : 'truncate'
            }`}
          >
            {value || <span className="text-slate-400 italic">Not detected</span>}
          </div>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => handleCopy(key, value)}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {isCopied ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                Copy
              </>
            )}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md,.html,.htm,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleAnalyzeFile(f);
          e.target.value = '';
        }}
      />

      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="max-w-2xl">
          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Free ATS Resume Rank Checker · {JOB_PLATFORMS.length} Job Portals &amp; ATS Supported
          </div>
          <h1
            className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Upload your resume and check your ATS rank instantly.
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Test compatibility for Naukri.com, Foundit, Shine.com, Workday, LinkedIn, Indeed, Greenhouse, Lever, Taleo, and global portals. Fix formatting issues in one click or open directly in the editor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {loaded && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-rose-600" />
              Check another file
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenInResumeEditor}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Open Resume Editor
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Upload Dropzone (full view when nothing loaded yet) */}
      {!loaded && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleAnalyzeFile(f);
              }}
              onClick={() => !parsing && fileInputRef.current?.click()}
              className={`h-full min-h-[290px] rounded-2xl border-2 border-dashed p-8 sm:p-10 flex flex-col items-center justify-center text-center transition-colors cursor-pointer ${
                dragging
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-400 dark:hover:border-rose-500'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-rose-600 dark:text-rose-400">
                {parsing ? (
                  <Loader2 className="w-7 h-7 animate-spin" />
                ) : (
                  <Upload className="w-7 h-7" />
                )}
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-slate-100">
                {parsing ? 'Parsing your resume and checking ATS rank...' : 'Drop your resume PDF or Word file here'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md">
                Supports PDF, Word (.docx), TXT, Markdown, HTML, and JSON Resume files. Runs right in your browser with zero wait time.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold whitespace-nowrap">
                  <Upload className="w-4 h-4" />
                  Select Resume File
                </span>
                {hasEditorDraft && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLoadFromDraft();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Check Current Editor Resume
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                What this checker audits
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <li>1. Overall ATS rank score combining parser structure and impact metrics.</li>
                <li>2. Compatibility across {JOB_PLATFORMS.length} job sites including Naukri, Foundit, Shine, Workday, LinkedIn, Indeed, Greenhouse, and Taleo.</li>
                <li>3. One-click non-destructive corrections for headings, MM/YYYY dates, emojis, and clean bullets — without changing your design.</li>
                <li>4. Direct options to edit your PDF or open the improved resume inside Resume Maker.</li>
              </ul>
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              Your file stays private in your browser while checking.
            </div>
          </div>
        </div>
      )}

      {/* Results Dashboard */}
      {loaded && atsReport && parserReport && (
        <div className="space-y-5">
          {/* Boost Result Banner */}
          {boostInfo && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" />
                  <span className="tabular-nums">
                    ATS Rank updated: {boostInfo.before} → {boostInfo.after}{' '}
                    {boostInfo.after > boostInfo.before
                      ? `(+${boostInfo.after - boostInfo.before} points)`
                      : '(already optimized)'}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  {boostInfo.changes.length > 0
                    ? `Corrected (design & layout preserved): ${boostInfo.changes.join(' · ')}`
                    : 'No text, date, or heading issues needed fixing. Your resume design, layout, and photo are untouched — add missing keywords in Job Match to score higher.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenInResumeEditor()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Open Updated Resume
              </button>
            </div>
          )}

          {/* Main Score Card + Action Buttons */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex items-start sm:items-center gap-5 min-w-0">
                <div
                  className={`shrink-0 w-24 h-24 rounded-2xl border flex flex-col items-center justify-center ${
                    tier.tone === 'emerald'
                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                      : tier.tone === 'rose'
                        ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                        : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <span className="text-3xl font-bold font-mono tabular-nums leading-none">
                    {combinedRank}
                  </span>
                  <span className="text-[11px] font-medium opacity-75 mt-1">/ 100</span>
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {loaded.label}
                    {loaded.source === 'export' ? ' · Loaded from export' : ''}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
                    {tier.label}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    <span>{parserReport.passedCount}/{parserReport.totalCount} parser checks passed</span>
                    <span aria-hidden="true">·</span>
                    <span>{readySitesCount}/{JOB_PLATFORMS.length} job sites ready</span>
                    <span aria-hidden="true">·</span>
                    <span>{atsReport.wordCount} words</span>
                    <span aria-hidden="true">·</span>
                    <span>{atsReport.quantifiedBulletCount} metrics</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleIncreaseScore}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="w-4 h-4" />
                  Click to Increase Score
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportingKind)}
                  onClick={() => void handleOpenInPdfEditor()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {exportingKind === 'open-pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileEdit className="w-3.5 h-3.5 text-rose-600" />
                  )}
                  Edit PDF
                </button>
                <button
                  type="button"
                  onClick={handleOpenInResumeEditor}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5 text-emerald-600" />
                  Edit Resume
                </button>
              </div>
            </div>

            {/* Direct ATS-safe exports */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Download clean single-column, table-free exports for all job portals
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(exportingKind)}
                  onClick={() => void handleExportImproved('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {exportingKind === 'pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-rose-600" />
                  )}
                  ATS PDF
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportingKind)}
                  onClick={() => void handleExportImproved('docx')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {exportingKind === 'docx' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                  )}
                  ATS DOCX
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportingKind)}
                  onClick={() => void handleExportImproved('txt')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {exportingKind === 'txt' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  TXT
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoaded(null);
                    setBoostInfo(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* Segmented Results Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/80 dark:bg-slate-800">
            {(
              [
                { id: 'checks', label: `Checks (${parserReport.passedCount}/${parserReport.totalCount})` },
                { id: 'sites', label: `Job Sites (${readySitesCount}/${JOB_PLATFORMS.length})` },
                { id: 'match', label: 'Job Match' },
                { id: 'autofill', label: 'Autofill Preview' },
              ] as const
            ).map((t) => {
              const active = resultTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setResultTab(t.id)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Tab: Checks */}
          {resultTab === 'checks' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Parser compatibility checks ({parserReport.passedCount}/{parserReport.totalCount})
                </div>
                {parserReport.checks.map((ck) => (
                  <div key={ck.id} className="p-3.5 flex items-start gap-2.5">
                    {ck.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          ck.severity === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-500 dark:text-amber-400'
                        }`}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {ck.label}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {ck.passed ? 'Pass' : ck.severity === 'critical' ? 'Required' : 'Tip'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {ck.detail}
                      </p>
                      {!ck.passed && ck.fixable && (
                        <button
                          type="button"
                          onClick={handleIncreaseScore}
                          className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Auto-fix to increase score
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Content &amp; impact checks ({atsReport.score}/100)
                </div>
                {atsReport.checks.map((ck) => (
                  <div key={ck.id} className="p-3.5 flex items-start gap-2.5">
                    {ck.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {ck.label}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {ck.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab: Job Sites */}
          {resultTab === 'sites' && (
            <div className="space-y-4">
              <div className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-slate-200/80 dark:bg-slate-800">
                {JOB_PLATFORM_REGIONS.map((reg) => {
                  const active = siteRegion === reg.id;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => setSiteRegion(reg.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {reg.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {platformResults.map(({ platform, status }) => (
                  <div
                    key={platform.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{platform.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {platform.domain} · {platform.regionLabel}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-semibold tabular-nums ${
                          status.ready
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {status.ready ? 'Ready' : `${status.passed}/${status.total}`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {platform.tip}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab: Job Match */}
          {resultTab === 'match' && keywordMatch && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <label
                  htmlFor="ats-checker-jd"
                  className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  Paste target job description
                </label>
                <textarea
                  id="ats-checker-jd"
                  rows={8}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste requirements from Naukri, Foundit, Shine, Workday, LinkedIn, Indeed, or any job posting..."
                  className="w-full px-3 py-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/35"
                />
                {jobDescription.trim() && (
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="tabular-nums">
                      {keywordMatch.matched.length} of {keywordMatch.totalKeywords} keywords matched ({keywordMatch.matchPercent}%)
                    </span>
                    <button
                      type="button"
                      onClick={() => setJobDescription('')}
                      className="font-semibold hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="p-4 space-y-2.5">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Missing keywords ({keywordMatch.missing.length})
                  </div>
                  {!jobDescription.trim() ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Paste a job description on the left to identify missing skills you can add visibly to your resume.
                    </p>
                  ) : keywordMatch.missing.length === 0 ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      Every detected keyword appears in your resume.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
                      {keywordMatch.missing.map((kw) => (
                        <div
                          key={kw}
                          className="flex items-center justify-between gap-2 py-1 text-xs"
                        >
                          <span className="text-slate-800 dark:text-slate-200">{kw}</span>
                          <button
                            type="button"
                            onClick={() => handleAddSkillKeyword(kw)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            Add skill
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {jobDescription.trim() && (
                  <div className="p-4 space-y-1.5">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Matched keywords ({keywordMatch.matched.length})
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {keywordMatch.matched.length > 0
                        ? keywordMatch.matched.join(' · ')
                        : 'No matches yet.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab: Autofill Preview */}
          {resultTab === 'autofill' && autofill && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-2 border-b border-slate-100 dark:border-slate-800">
                  Candidate Profile Fields
                </div>
                {renderCopyRow('fn', 'First Name', autofill.firstName)}
                {renderCopyRow('ln', 'Last Name', autofill.lastName)}
                {renderCopyRow('email', 'Email Address', autofill.email)}
                {renderCopyRow('phone', 'Phone Number', autofill.phone)}
                {renderCopyRow('city', 'City', autofill.city)}
                {renderCopyRow('state', 'State / Province', autofill.stateOrRegion)}
                {autofill.country && renderCopyRow('country', 'Country', autofill.country)}
                {renderCopyRow('skills', 'Skills', autofill.skills.join(', '), true)}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-2 border-b border-slate-100 dark:border-slate-800">
                  Work Experience ({autofill.experience.length})
                </div>
                {autofill.experience.length === 0 ? (
                  <p className="text-xs text-slate-500">No work experience entries detected.</p>
                ) : (
                  autofill.experience.map((exp, idx) => (
                    <div
                      key={idx}
                      className={idx > 0 ? 'pt-3 border-t border-slate-100 dark:border-slate-800' : ''}
                    >
                      <div className="text-[11px] font-semibold text-slate-500 tabular-nums mb-1">
                        Position {idx + 1} · {exp.from || '?'} – {exp.to || '?'}
                      </div>
                      {renderCopyRow(`et-${idx}`, 'Job Title', exp.jobTitle)}
                      {renderCopyRow(`ec-${idx}`, 'Company', exp.company)}
                      {renderCopyRow(`el-${idx}`, 'Location', exp.location)}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
