import React, { useState } from 'react';
import { X, Copy, Check, Server } from 'lucide-react';

interface SelfHostedStackModalProps {
  open: boolean;
  onClose: () => void;
}

const ENGINES = [
  { name: 'Stirling-PDF', role: 'PDF workflows, OCR, PDF/A, compression, merge/split, signatures' },
  { name: 'LibreOffice (headless)', role: 'High-fidelity Office (.doc/.docx/.xls/.xlsx/.ppt/.pptx) ↔ PDF' },
  { name: 'Pandoc', role: 'Markdown, HTML, DOCX, ODT, RTF, and LaTeX (.tex) document conversion' },
  { name: 'FFmpeg', role: 'Audio & video codecs (MP4, MKV, AVI, MOV, WMV, FLV, MP3, AAC, FLAC, OPUS)' },
  { name: 'ImageMagick', role: 'HEIC, HEIF, AVIF, TIFF, PSD, and camera RAW (CR2, NEF, ARW, DNG)' },
  { name: 'Calibre', role: 'EPUB, MOBI, AZW3, and FB2 eBook conversion pipelines' },
];

const DOCKER_COMPOSE_SNIPPET = `services:
  stirling-pdf:
    image: frooodle/s-pdf:latest
    ports: ["8080:8080"]
    environment:
      - SECURITY_ENABLELOGIN=false
    volumes:
      - ./tessdata:/usr/share/tessdata

  gotenberg:
    image: gotenberg/gotenberg:8
    ports: ["3001:3000"]
    # Bundles headless LibreOffice + Chromium HTML-to-PDF

  ffmpeg-worker:
    image: linuxserver/ffmpeg:latest
    volumes: ["./tmp_vault:/data"]

  pandoc:
    image: pandoc/latex:latest
    volumes: ["./tmp_vault:/data"]

  imagemagick:
    image: dpokidov/imagemagick:latest
    volumes: ["./tmp_vault:/data"]

  calibre:
    image: lscr.io/linuxserver/calibre-web:latest
    ports: ["8083:8083"]
    volumes: ["./calibre:/config"]`;

export const SelfHostedStackModal: React.FC<SelfHostedStackModalProps> = ({ open, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const copyCompose = async () => {
    try {
      await navigator.clipboard.writeText(DOCKER_COMPOSE_SNIPPET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="self-hosted-title"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <h2 id="self-hosted-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Self-hosted privacy-first stack
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Optional Docker engines for native binary codecs beyond browser WebAssembly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ENGINES.map((eng) => (
              <div
                key={eng.name}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-950/50"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {eng.name}
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {eng.role}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                docker-compose.yml starter
              </span>
              <button
                type="button"
                onClick={copyCompose}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy YAML'}
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {DOCKER_COMPOSE_SNIPPET}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
