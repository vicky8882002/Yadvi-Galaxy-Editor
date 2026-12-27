import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Download,
  ExternalLink,
  Plus,
  Sparkles,
  FileText,
} from 'lucide-react';

interface AdminAdsTxtPanelProps {
  adsenseClientId: string;
  value: string;
  onChange: (next: string) => void;
  onSaveNow?: (patch: { adsenseClientId?: string; adsTxtContent?: string }) => Promise<void> | void;
  saving?: boolean;
  onNotify?: (msg: string, type?: 'ok' | 'err') => void;
}

interface NetworkPreset {
  id: string;
  label: string;
  domain: string;
  lineTemplate: string;
  hint: string;
}

const NETWORK_PRESETS: NetworkPreset[] = [
  {
    id: 'google-ad-manager',
    label: 'Google Ad Manager',
    domain: 'google.com',
    lineTemplate: 'google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0',
    hint: 'Replace pub-0000000000000000 with your Ad Manager Publisher ID.',
  },
  {
    id: 'medianet',
    label: 'Media.net',
    domain: 'media.net',
    lineTemplate: 'media.net, YOUR_MEDIA_NET_ID, DIRECT',
    hint: 'Replace YOUR_MEDIA_NET_ID with your Media.net customer ID.',
  },
  {
    id: 'ezoic',
    label: 'Ezoic',
    domain: 'ezoic.com',
    lineTemplate: 'ezoic.com, YOUR_EZOIC_ID, DIRECT',
    hint: 'Add your Ezoic publisher lines from the Ezoic Ads.txt Manager.',
  },
  {
    id: 'adsterra',
    label: 'Adsterra / Custom',
    domain: 'adsterra.com',
    lineTemplate: 'adsterra.com, YOUR_PUBLISHER_ID, DIRECT',
    hint: 'Replace with the exact authorized seller line given by your ad network.',
  },
  {
    id: 'taboola',
    label: 'Taboola',
    domain: 'taboola.com',
    lineTemplate: 'taboola.com, YOUR_TABOOLA_ID, DIRECT, c228e6794e811952',
    hint: 'Replace YOUR_TABOOLA_ID with your Taboola publisher account ID.',
  },
  {
    id: 'pubmatic',
    label: 'PubMatic',
    domain: 'pubmatic.com',
    lineTemplate: 'pubmatic.com, YOUR_PUBMATIC_ID, RESELLER, 5d62403b186f2ace',
    hint: 'Replace YOUR_PUBMATIC_ID with your PubMatic seller ID.',
  },
  {
    id: 'applovin',
    label: 'AppLovin',
    domain: 'applovin.com',
    lineTemplate: 'applovin.com, YOUR_APPLOVIN_ID, DIRECT',
    hint: 'Replace YOUR_APPLOVIN_ID with your AppLovin publisher ID.',
  },
];

function extractPubId(rawClientId: string): string {
  const cleaned = String(rawClientId || '').trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.startsWith('ca-pub-') && /^ca-pub-\d{10,20}$/.test(cleaned)) {
    return cleaned.slice(3);
  }
  if (/^pub-\d{10,20}$/.test(cleaned)) return cleaned;
  return '';
}

interface ValidationIssue {
  lineNumber: number;
  severity: 'error' | 'warn';
  message: string;
}

function validateAdsTxt(content: string, configuredPubId: string) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const issues: ValidationIssue[] = [];
  const seen = new Map<string, number>();
  let sellerLines = 0;
  let hasConfiguredAdsense = false;

  lines.forEach((rawLine, idx) => {
    const lineNumber = idx + 1;
    const uncommented = rawLine.split('#')[0].trim();
    if (!uncommented) return;

    // Allow variable directives like CONTACT=... or SUBDOMAIN=... or OWNERDOMAIN=...
    if (/^(CONTACT|SUBDOMAIN|OWNERDOMAIN|MANAGERDOMAIN|INVENTORYPARTNERDOMAIN)=/i.test(uncommented)) {
      return;
    }

    const parts = uncommented.split(',').map((p) => p.trim());
    if (parts.length < 3 || parts.length > 4) {
      issues.push({
        lineNumber,
        severity: 'error',
        message: 'Expected 3 or 4 comma-separated fields: domain, publisher-id, DIRECT|RESELLER, [cert-id].',
      });
      return;
    }

    const [domain, pubId, relationship, certId] = parts;
    sellerLines += 1;

    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
      issues.push({
        lineNumber,
        severity: 'error',
        message: `Invalid ad system domain "${domain}".`,
      });
    }

    if (!pubId) {
      issues.push({
        lineNumber,
        severity: 'error',
        message: 'Publisher account ID is empty.',
      });
    } else if (/^ca-pub-/i.test(pubId)) {
      issues.push({
        lineNumber,
        severity: 'error',
        message: 'Use "pub-..." instead of "ca-pub-..." inside ads.txt.',
      });
    } else if (/YOUR_/i.test(pubId) || pubId === 'pub-0000000000000000') {
      issues.push({
        lineNumber,
        severity: 'warn',
        message: `Placeholder publisher ID "${pubId}" should be replaced with your real account ID.`,
      });
    }

    const relUpper = relationship.toUpperCase();
    if (relUpper !== 'DIRECT' && relUpper !== 'RESELLER') {
      issues.push({
        lineNumber,
        severity: 'error',
        message: `Relationship must be DIRECT or RESELLER (found "${relationship}").`,
      });
    }

    if (certId && !/^[a-z0-9]+$/i.test(certId)) {
      issues.push({
        lineNumber,
        severity: 'warn',
        message: `Certification authority ID "${certId}" contains unusual characters.`,
      });
    }

    const normKey = `${domain.toLowerCase()}|${pubId.toLowerCase()}|${relUpper}`;
    if (seen.has(normKey)) {
      issues.push({
        lineNumber,
        severity: 'warn',
        message: `Duplicate seller entry (first seen on line ${seen.get(normKey)}).`,
      });
    } else {
      seen.set(normKey, lineNumber);
    }

    if (
      configuredPubId &&
      domain.toLowerCase() === 'google.com' &&
      pubId.toLowerCase() === configuredPubId.toLowerCase() &&
      relUpper === 'DIRECT'
    ) {
      hasConfiguredAdsense = true;
    }
  });

  if (configuredPubId && !hasConfiguredAdsense) {
    issues.push({
      lineNumber: 0,
      severity: content.trim() ? 'warn' : 'error',
      message: `Your configured AdSense ID (${configuredPubId}) is not listed yet as a google.com DIRECT line.`,
    });
  }

  return { sellerLines, issues, hasConfiguredAdsense };
}

export const AdminAdsTxtPanel: React.FC<AdminAdsTxtPanelProps> = ({
  adsenseClientId,
  value,
  onChange,
  onSaveNow,
  saving = false,
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);
  const configuredPubId = useMemo(() => extractPubId(adsenseClientId), [adsenseClientId]);

  const effectivePreview = useMemo(() => {
    if (value.trim()) return value;
    if (configuredPubId) {
      return `google.com, ${configuredPubId}, DIRECT, f08c47fec0942fa0`;
    }
    return '';
  }, [value, configuredPubId]);

  const validation = useMemo(
    () => validateAdsTxt(effectivePreview, configuredPubId),
    [effectivePreview, configuredPubId]
  );

  const errorCount = validation.issues.filter((i) => i.severity === 'error').length;
  const warnCount = validation.issues.filter((i) => i.severity === 'warn').length;

  const appendLine = (line: string) => {
    const trimmed = value.trim();
    if (trimmed.toLowerCase().includes(line.toLowerCase())) {
      onNotify?.('That line is already in your ads.txt.', 'ok');
      return;
    }
    onChange(trimmed ? `${trimmed}\n${line}` : line);
  };

  const handleGenerateAdsense = async () => {
    if (!configuredPubId) {
      onNotify?.('Enter a valid Google AdSense Publisher ID (ca-pub-... or pub-...) above first.', 'err');
      return;
    }
    const adsenseLine = `google.com, ${configuredPubId}, DIRECT, f08c47fec0942fa0`;
    const existingLines = value
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((l) => l.trim().length > 0);
    const hasLine = existingLines.some((l) => l.toLowerCase().includes(configuredPubId.toLowerCase()));
    const nextContent = hasLine ? value : [adsenseLine, ...existingLines].join('\n');
    onChange(nextContent);
    if (onSaveNow) {
      await onSaveNow({
        adsenseClientId: `ca-${configuredPubId}`,
        adsTxtContent: nextContent,
      });
    } else {
      onNotify?.('Google AdSense verification line added. Click Save Changes to publish /ads.txt.', 'ok');
    }
  };

  const handleSaveAdsTxtNow = async () => {
    if (!onSaveNow) return;
    const normalizedClient = configuredPubId ? `ca-${configuredPubId}` : adsenseClientId.trim();
    const contentToSave = value.trim()
      ? value
      : configuredPubId
        ? `google.com, ${configuredPubId}, DIRECT, f08c47fec0942fa0`
        : '';
    if (contentToSave && contentToSave !== value) {
      onChange(contentToSave);
    }
    await onSaveNow({
      adsenseClientId: normalizedClient,
      adsTxtContent: contentToSave,
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(effectivePreview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
      onNotify?.('Copied ads.txt content.', 'ok');
    } catch {
      onNotify?.('Could not copy to clipboard.', 'err');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([effectivePreview ? `${effectivePreview}\n` : ''], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ads.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <FileText className="w-4 h-4 text-rose-600" />
            Authorized Sellers File (ads.txt)
          </h2>
          <p className="text-slate-500 mt-0.5 max-w-2xl">
            Fixes Google AdSense <em>&ldquo;Earnings at risk — You need to fix some ads.txt file issues&rdquo;</em> and verifies Google Ad Manager, Media.net, Ezoic, Adsterra, Taboola, and other ad networks directly at{' '}
            <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">/ads.txt</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/ads.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open /ads.txt
          </a>
          <button
            type="button"
            onClick={handleCopy}
            disabled={!effectivePreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!effectivePreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download ads.txt
          </button>
        </div>
      </div>

      {/* Status bar */}
      <div
        className={`rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
          !effectivePreview
            ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
            : errorCount > 0
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
              : warnCount > 0
                ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
        }`}
      >
        <div className="flex items-center gap-2 font-medium">
          {!effectivePreview || errorCount > 0 || warnCount > 0 ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>
            {!effectivePreview
              ? 'No ads.txt entries yet. Add your Google AdSense Publisher ID above or paste your seller lines below.'
              : errorCount > 0
                ? `${errorCount} error${errorCount === 1 ? '' : 's'} and ${warnCount} warning${warnCount === 1 ? '' : 's'} found (${validation.sellerLines} seller line${validation.sellerLines === 1 ? '' : 's'}).`
                : warnCount > 0
                  ? `${validation.sellerLines} seller line${validation.sellerLines === 1 ? '' : 's'} valid with ${warnCount} warning${warnCount === 1 ? '' : 's'}.`
                  : `Valid ads.txt (${validation.sellerLines} seller line${validation.sellerLines === 1 ? '' : 's'}). Remember to click Save Changes.`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleGenerateAdsense()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto-Generate &amp; Save AdSense Line
          </button>
          {onSaveNow && (
            <button
              type="button"
              onClick={() => void handleSaveAdsTxtNow()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save ads.txt Now'}
            </button>
          )}
        </div>
      </div>

      {/* Quick-add ad network presets */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Quick-Add Other Ad Networks
        </div>
        <div className="flex flex-wrap gap-2">
          {NETWORK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => appendLine(preset.lineTemplate)}
              title={preset.hint}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Editor */}
      <label className="block space-y-1.5">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          ads.txt File Contents (served at root as <code className="font-mono text-[11px]">text/plain</code>)
        </span>
        <textarea
          rows={8}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          placeholder={
            configuredPubId
              ? `google.com, ${configuredPubId}, DIRECT, f08c47fec0942fa0`
              : 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n# Add other ad networks below, one entry per line'
          }
          className="w-full px-3.5 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30"
        />
        {!value.trim() && configuredPubId && (
          <p className="text-[11px] text-slate-500">
            Because this field is blank, <code className="font-mono">/ads.txt</code> automatically falls back to:{' '}
            <code className="font-mono text-slate-700 dark:text-slate-300">
              google.com, {configuredPubId}, DIRECT, f08c47fec0942fa0
            </code>
          </p>
        )}
      </label>

      {/* Validation issue list */}
      {validation.issues.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
            Validation Checks
          </div>
          {validation.issues.map((issue, idx) => (
            <div
              key={`${issue.lineNumber}-${idx}`}
              className={`flex items-start gap-2 text-[11px] ${
                issue.severity === 'error'
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              <span className="font-mono font-semibold shrink-0">
                {issue.lineNumber > 0 ? `Line ${issue.lineNumber}:` : 'Notice:'}
              </span>
              <span>{issue.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Checklist to clear Google AdSense warning */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
        <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
          Steps to clear Google AdSense &ldquo;Earnings at risk&rdquo;
        </div>
        <ol className="list-decimal list-inside space-y-1">
          <li>Paste the exact seller line from your AdSense dashboard (starts with <code className="font-mono">google.com, pub-...</code>, not <code className="font-mono">ca-pub-...</code>).</li>
          <li>Click <strong>Save Changes</strong> at the top of this page so the server updates <code className="font-mono">/ads.txt</code> immediately.</li>
          <li>Click <strong>Open /ads.txt</strong> above to confirm your public domain returns plain text with HTTP 200.</li>
          <li>Make sure your bare domain and <code className="font-mono">www</code> domain both reach this app; Google typically refreshes verification within 24–72 hours.</li>
        </ol>
      </div>
    </div>
  );
};
