import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileEdit,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  RotateCcw,
  Share2,
  ShieldCheck,
  Unlock,
  Upload,
} from 'lucide-react';
import { formatBytes, triggerBlobDownload } from '../lib/api';

interface UnlockPdfViewProps {
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void>;
  onOpenInPdfEditor?: (pdf: { name: string; bytes: Uint8Array }) => void;
}

type UnlockStep = 'upload' | 'password' | 'done';

interface InspectResult {
  sessionId: string;
  filename: string;
  unlockedFilename: string;
  size: number;
  pageCount: number | null;
  isEncrypted: boolean;
  requiresPassword: boolean;
  message: string;
}

interface UnlockedResult {
  blob: Blob;
  filename: string;
  size: number;
}

export const UnlockPdfView: React.FC<UnlockPdfViewProps> = ({
  onProtectedExport,
  onOpenInPdfEditor,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<UnlockStep>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [inspectData, setInspectData] = useState<InspectResult | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unlocked, setUnlocked] = useState<UnlockedResult | null>(null);

  const handlePickedFile = (file: File | null | undefined) => {
    setError('');
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError('Please select a valid .pdf file.');
      return;
    }
    if (file.size > 40 * 1024 * 1024) {
      setError('PDF file exceeds the 40 MB upload limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleNextInspect = async () => {
    if (!selectedFile || busy) return;
    setError('');
    setBusy(true);
    try {
      const buf = await selectedFile.arrayBuffer();
      const res = await fetch('/api/pdf/unlock/inspect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/pdf',
          'x-file-name': encodeURIComponent(selectedFile.name || 'document.pdf'),
        },
        body: buf,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Could not upload or inspect this PDF file.');
      }
      setInspectData(json as InspectResult);
      setPassword('');
      setStep('password');
      window.setTimeout(() => {
        passwordInputRef.current?.focus();
      }, 60);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload PDF to server.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockAndDownload = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inspectData || busy) return;

    if (inspectData.requiresPassword && !password) {
      setError('Please enter the PDF password to unlock this file.');
      passwordInputRef.current?.focus();
      return;
    }

    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/pdf/unlock/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: inspectData.sessionId,
          password,
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        if (res.status === 404) {
          // Session expired -> return cleanly to upload step with clear message
          setInspectData(null);
          setStep('upload');
        }
        throw new Error(json?.error || 'Unable to unlock this PDF.');
      }

      const blob = await res.blob();
      const headerName = res.headers.get('x-unlocked-filename');
      const outFilename = headerName
        ? decodeURIComponent(headerName)
        : inspectData.unlockedFilename || 'unlocked.pdf';

      const resultObj: UnlockedResult = {
        blob,
        filename: outFilename,
        size: blob.size,
      };
      setUnlocked(resultObj);
      setPassword('');
      setStep('done');

      // Download immediately without password
      triggerBlobDownload(blob, outFilename);
    } catch (err: any) {
      setError(err?.message || 'Failed to unlock PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleBackToUpload = () => {
    if (inspectData?.sessionId) {
      void fetch(`/api/pdf/unlock/session/${encodeURIComponent(inspectData.sessionId)}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    }
    setInspectData(null);
    setPassword('');
    setError('');
    setStep('upload');
  };

  const handleResetAll = () => {
    if (inspectData?.sessionId) {
      void fetch(`/api/pdf/unlock/session/${encodeURIComponent(inspectData.sessionId)}`, {
        method: 'DELETE',
      }).catch(() => undefined);
    }
    setSelectedFile(null);
    setInspectData(null);
    setUnlocked(null);
    setPassword('');
    setError('');
    setStep('upload');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleOpenInEditor = async () => {
    if (!unlocked || !onOpenInPdfEditor) return;
    const ab = await unlocked.blob.arrayBuffer();
    onOpenInPdfEditor({
      name: unlocked.filename,
      bytes: new Uint8Array(ab),
    });
  };

  const stepIndex = step === 'upload' ? 1 : step === 'password' ? 2 : 3;

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-[calc(100vh-140px)] py-8 sm:py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            <Unlock className="w-4 h-4" />
            <span>Server PDF Decryption</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Unlock Password-Protected PDF
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
            Upload your locked PDF, enter its password when asked by the server, and immediately download a clean copy that opens without any password.
          </p>
        </div>

        {/* 3-Step Progress Stepper */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          {[
            { num: 1, title: 'Upload PDF' },
            { num: 2, title: 'Enter Password' },
            { num: 3, title: 'Download Unlocked' },
          ].map((s) => {
            const active = stepIndex === s.num;
            const completed = stepIndex > s.num;
            return (
              <div
                key={s.num}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium transition-colors ${
                  active
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                    : completed
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60'
                      : 'text-slate-500 dark:text-slate-400 border border-transparent'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    completed
                      ? 'bg-emerald-600 text-white'
                      : active
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {completed ? <CheckCircle2 className="w-3.5 h-3.5" /> : s.num}
                </span>
                <span className="truncate">{s.title}</span>
              </div>
            );
          })}
        </div>

        {/* Main Card */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-6 sm:p-8 space-y-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: Upload PDF + Next */}
          {step === 'upload' && (
            <div className="space-y-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handlePickedFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-colors cursor-pointer ${
                  dragActive
                    ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/20'
                    : 'border-slate-300 dark:border-slate-700 hover:border-rose-400 dark:hover:border-rose-600 bg-slate-50/60 dark:bg-slate-950/50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={(e) => handlePickedFile(e.target.files?.[0])}
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-3">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {selectedFile ? 'Replace uploaded PDF' : 'Drop your protected PDF here or click to browse'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Supports encrypted &amp; permission-locked PDF files up to 40 MB
                </p>
              </div>

              {selectedFile && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {formatBytes(selectedFile.size)} · Ready to send to server
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Temporary file is auto-deleted right after unlocking
                </span>
                <button
                  type="button"
                  disabled={!selectedFile || busy}
                  onClick={handleNextInspect}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Checking PDF...
                    </>
                  ) : (
                    <>
                      Next
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Server Prompts for Password */}
          {step === 'password' && inspectData && (
            <form onSubmit={handleUnlockAndDownload} className="space-y-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    {inspectData.requiresPassword ? (
                      <Lock className="w-5 h-5" />
                    ) : (
                      <Unlock className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {inspectData.filename}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {formatBytes(inspectData.size)}
                      {inspectData.pageCount ? ` · ${inspectData.pageCount} page${inspectData.pageCount === 1 ? '' : 's'}` : ''}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    inspectData.requiresPassword
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {inspectData.requiresPassword
                    ? 'Password Required'
                    : inspectData.isEncrypted
                      ? 'Restrictions Detected'
                      : 'No Open Password'}
                </span>
              </div>

              <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-3 text-sm text-indigo-900 dark:text-indigo-200 flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                <span>{inspectData.message}</span>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="unlock-pdf-password"
                  className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  {inspectData.requiresPassword ? 'Enter PDF Password' : 'Owner Password (Optional)'}
                </label>
                <div className="relative">
                  <input
                    id="unlock-pdf-password"
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={
                      inspectData.requiresPassword
                        ? 'Type the PDF password...'
                        : 'Optional — leave blank if only restricted'
                    }
                    autoComplete="off"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 pr-11 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleBackToUpload}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy || (inspectData.requiresPassword && !password)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Unlocking PDF...
                    </>
                  ) : (
                    <>
                      <Unlock className="w-4 h-4" />
                      Unlock &amp; Download PDF
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: Unlocked & Downloaded Without Password */}
          {step === 'done' && unlocked && (
            <div className="space-y-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                  PDF Unlocked &amp; Downloaded!
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Password protection has been completely removed.{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {unlocked.filename}
                  </span>{' '}
                  ({formatBytes(unlocked.size)}) opens freely without a password.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(unlocked.blob, unlocked.filename)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download PDF Again
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void onProtectedExport(
                      unlocked.blob,
                      unlocked.filename,
                      'application/pdf',
                      'unlock-pdf',
                      'share'
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  Save to Wallet &amp; Share
                </button>

                {onOpenInPdfEditor && (
                  <button
                    type="button"
                    onClick={() => void handleOpenInEditor()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <FileEdit className="w-4 h-4" />
                    Open in PDF Editor
                  </button>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Unlock Another PDF
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
