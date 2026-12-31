import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  Plus,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import {
  buildWorkdayAutofillPreview,
  calculateWorkdayReport,
  matchWorkdayJobDescription,
} from '../lib/workdayCompat';
import {
  JOB_PLATFORMS,
  JOB_PLATFORM_REGIONS,
  evaluatePlatformCompatibility,
  type JobPlatformRegion,
} from '../data/jobPlatforms';
import type { AtsReport, ResumeData, ResumeLayoutState, ResumeStyleOptions } from '../types/resume';

interface UniversalAtsPanelProps {
  data: ResumeData;
  layout: ResumeLayoutState;
  style: ResumeStyleOptions;
  atsReport: AtsReport;
  exportingKind: string | null;
  onOptimizeUniversalAts: () => void;
  onExportUniversalAts: (kind: 'pdf' | 'docx' | 'txt') => void;
  onAddSkillKeyword: (keyword: string) => void;
  onJumpToSection: (section: string) => void;
}

type AtsSubTab = 'checklist' | 'sites' | 'autofill' | 'keywords';

export const UniversalAtsPanel: React.FC<UniversalAtsPanelProps> = ({
  data,
  layout,
  style,
  atsReport,
  exportingKind,
  onOptimizeUniversalAts,
  onExportUniversalAts,
  onAddSkillKeyword,
  onJumpToSection,
}) => {
  const [subTab, setSubTab] = useState<AtsSubTab>('checklist');
  const [siteRegion, setSiteRegion] = useState<'all' | JobPlatformRegion>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [jobDescription, setJobDescription] = useState('');

  const report = useMemo(() => calculateWorkdayReport(data, layout, style), [data, layout, style]);
  const autofill = useMemo(
    () => buildWorkdayAutofillPreview(data, layout, style),
    [data, layout, style]
  );
  const keywordMatch = useMemo(
    () => matchWorkdayJobDescription(jobDescription, data, layout),
    [jobDescription, data, layout]
  );

  const platformResults = useMemo(() => {
    const filtered =
      siteRegion === 'all' ? JOB_PLATFORMS : JOB_PLATFORMS.filter((p) => p.region === siteRegion);
    return filtered.map((platform) => ({
      platform,
      status: evaluatePlatformCompatibility(platform, report.checks),
    }));
  }, [siteRegion, report.checks]);

  const readySitesCount = useMemo(
    () =>
      JOB_PLATFORMS.filter((p) => evaluatePlatformCompatibility(p, report.checks).ready).length,
    [report.checks]
  );

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 1800);
      } finally {
        ta.remove();
      }
    }
  };

  const renderCopyRow = (key: string, label: string, value: string, multiline = false) => {
    const isCopied = copiedKey === key;
    return (
      <div className="flex items-start justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
          <div
            className={`text-xs text-slate-900 dark:text-slate-100 mt-0.5 ${
              multiline ? 'whitespace-pre-line leading-relaxed' : 'truncate'
            }`}
          >
            {value || <span className="text-slate-400 italic">Not set</span>}
          </div>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => handleCopy(key, value)}
            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            aria-label={`Copy ${label}`}
          >
            {isCopied ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3 pb-6">
      {/* Unified ATS & Global Job Sites Readiness Summary */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Universal ATS &amp; job-site readiness
            </div>
            <div className="mt-0.5 flex items-baseline gap-2.5 flex-wrap">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {atsReport.score}/100
              </span>
              <span
                className={`text-xs font-semibold ${
                  report.isReady
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {report.isReady ? 'Parser ready' : `${report.passedCount}/${report.totalCount} parser checks`}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {readySitesCount}/{JOB_PLATFORMS.length} job sites ready · {atsReport.wordCount} words ·{' '}
              {atsReport.actionVerbCount} action verbs · {atsReport.quantifiedBulletCount} metrics
            </div>
          </div>
          <ShieldCheck
            className={`w-8 h-8 shrink-0 ${
              report.isReady
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-500 dark:text-amber-400'
            }`}
          />
        </div>

        <button
          type="button"
          onClick={onOptimizeUniversalAts}
          className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            report.fixableCount > 0
              ? 'bg-rose-600 hover:bg-rose-700 text-white'
              : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {report.fixableCount > 0
              ? `Fix ${report.fixableCount} issue${report.fixableCount === 1 ? '' : 's'} for all job sites`
              : 'Re-apply Universal ATS layout'}
          </span>
        </button>

        {/* Direct Universal ATS-safe exports */}
        <div className="space-y-1">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Single-column, table-free exports for Workday, Naukri, Foundit, Shine, LinkedIn &amp; Indeed
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={Boolean(exportingKind)}
              onClick={() => onExportUniversalAts('pdf')}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap disabled:opacity-50"
              title="Download single-column text-layer ATS PDF"
            >
              {exportingKind === 'ats-pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              )}
              <span>ATS PDF</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingKind)}
              onClick={() => onExportUniversalAts('docx')}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap disabled:opacity-50"
              title="Download table-free linear Word (.docx) for all ATS parsers"
            >
              {exportingKind === 'ats-docx' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              )}
              <span>ATS DOCX</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingKind)}
              onClick={() => onExportUniversalAts('txt')}
              className="inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap disabled:opacity-50"
              title="Download clean plain text (.txt)"
            >
              {exportingKind === 'ats-txt' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              )}
              <span>TXT</span>
            </button>
          </div>
        </div>
      </div>

      {/* Segmented Sub-Tab Control */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-200/80 dark:bg-slate-800">
        {(
          [
            { id: 'checklist', label: 'Checks' },
            { id: 'sites', label: 'Sites' },
            { id: 'autofill', label: 'Autofill' },
            { id: 'keywords', label: 'Match' },
          ] as const
        ).map((item) => {
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Sub-Tab 1: Unified Parser & Writing Checklist */}
      {subTab === 'checklist' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-3 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Job portal parser checks ({report.passedCount}/{report.totalCount})
            </div>
            {report.checks.map((ck) => {
              const targetSec =
                ck.id === 'contact-header'
                  ? 'basics'
                  : ck.id === 'company-location' || ck.id === 'workday-dates'
                    ? 'experience'
                    : ck.id === 'skills-density'
                      ? 'skills'
                      : null;
              return (
                <div key={ck.id} className="p-3 flex items-start gap-2.5">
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
                    {!ck.passed && (ck.fixable || targetSec) && (
                      <div className="mt-1.5 flex items-center gap-3">
                        {ck.fixable && (
                          <button
                            type="button"
                            onClick={onOptimizeUniversalAts}
                            className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                          >
                            Auto-fix
                          </button>
                        )}
                        {targetSec && (
                          <button
                            type="button"
                            onClick={() => onJumpToSection(targetSec)}
                            className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                          >
                            Edit section
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-3 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Content &amp; impact checks
            </div>
            {atsReport.checks.map((ck) => (
              <div key={ck.id} className="p-3 flex items-start gap-2.5">
                {ck.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {ck.label}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {ck.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Compatible Global Job Sites Matrix */}
      {subTab === 'sites' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-200/80 dark:bg-slate-800">
            {JOB_PLATFORM_REGIONS.map((reg) => {
              const active = siteRegion === reg.id;
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => setSiteRegion(reg.id)}
                  className={`py-1 px-2 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {reg.id === 'regional' ? 'UK/EU/APAC' : reg.id === 'ats' ? 'ATS' : reg.label.replace(' Portals', '').replace(' Job Boards', '')}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {platformResults.map(({ platform, status }) => (
              <div key={platform.id} className="p-3 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{platform.name}</span>
                      {platform.formerly && (
                        <span className="text-[11px] font-normal text-slate-400 truncate">
                          ({platform.formerly})
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {platform.domain} · {platform.regionLabel} · {platform.parserType}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold tabular-nums ${
                      status.ready
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {status.ready ? 'Ready' : `${status.passed}/${status.total}`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {platform.tip}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Universal Portal Autofill Preview */}
      {subTab === 'autofill' && (
        <div className="space-y-3">
          {autofill.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-1">
              {autofill.warnings.map((w, i) => (
                <div
                  key={i}
                  className="text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed"
                >
                  {w}
                </div>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 pb-1.5 border-b border-slate-100 dark:border-slate-800">
              Candidate Profile Fields
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 py-1.5 border-b border-slate-100 dark:border-slate-800">
              Copy clean fields into Naukri, Foundit, Shine, Workday, LinkedIn, Taleo, or any application form.
            </p>
            {renderCopyRow('fn', 'First Name', autofill.firstName)}
            {renderCopyRow('ln', 'Last Name', autofill.lastName)}
            {renderCopyRow('email', 'Email Address', autofill.email)}
            {renderCopyRow('phone', 'Phone Number', autofill.phone)}
            {renderCopyRow('city', 'City', autofill.city)}
            {renderCopyRow('state', 'State / Province', autofill.stateOrRegion)}
            {autofill.country && renderCopyRow('country', 'Country', autofill.country)}
          </div>

          {autofill.websites.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                Websites ({autofill.websites.length})
              </div>
              {autofill.websites.map((w, i) => renderCopyRow(`web-${i}`, w.label, w.url))}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 pb-1.5 border-b border-slate-100 dark:border-slate-800">
              Work Experience ({autofill.experience.length})
            </div>
            {autofill.experience.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Add work history in the Edit tab to preview parsed fields.
              </p>
            ) : (
              autofill.experience.map((exp, idx) => (
                <div
                  key={idx}
                  className={idx > 0 ? 'pt-3 border-t border-slate-200 dark:border-slate-800' : ''}
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                    Position {idx + 1} · {exp.from || '?'} – {exp.to || '?'}
                  </div>
                  {renderCopyRow(`exp-title-${idx}`, 'Job Title', exp.jobTitle)}
                  {renderCopyRow(`exp-comp-${idx}`, 'Company', exp.company)}
                  {renderCopyRow(`exp-loc-${idx}`, 'Location', exp.location)}
                  {renderCopyRow(
                    `exp-dates-${idx}`,
                    'Dates (From – To)',
                    [exp.from, exp.currentlyWorkHere ? 'Present' : exp.to].filter(Boolean).join(' - ')
                  )}
                  {renderCopyRow(`exp-desc-${idx}`, 'Role Description', exp.description, true)}
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 pb-1.5 border-b border-slate-100 dark:border-slate-800">
              Education ({autofill.education.length})
            </div>
            {autofill.education.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Add education in the Edit tab to preview parsed fields.
              </p>
            ) : (
              autofill.education.map((edu, idx) => (
                <div
                  key={idx}
                  className={idx > 0 ? 'pt-3 border-t border-slate-200 dark:border-slate-800' : ''}
                >
                  {renderCopyRow(`edu-sch-${idx}`, 'School or University', edu.school)}
                  {renderCopyRow(`edu-deg-${idx}`, 'Degree', edu.degree)}
                  {edu.fieldOfStudy && renderCopyRow(`edu-fos-${idx}`, 'Field of Study', edu.fieldOfStudy)}
                  {edu.gpa && renderCopyRow(`edu-gpa-${idx}`, 'Overall Result (GPA)', edu.gpa)}
                  {renderCopyRow(
                    `edu-dates-${idx}`,
                    'Dates (From – To)',
                    [edu.from, edu.to].filter(Boolean).join(' - ')
                  )}
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 pb-1.5 border-b border-slate-100 dark:border-slate-800">
              Skills ({autofill.skills.length})
            </div>
            {renderCopyRow('skills-all', 'Comma-separated list', autofill.skills.join(', '), true)}
          </div>
        </div>
      )}

      {/* Sub-Tab 4: Job Description Keyword Match */}
      {subTab === 'keywords' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
            <label
              htmlFor="universal-jd-input"
              className="block text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              Paste job description from any site
            </label>
            <textarea
              id="universal-jd-input"
              rows={6}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste requirements from Naukri, Foundit, Shine, LinkedIn, Indeed, Workday, or any job portal to check missing keywords..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/35"
            />
            {jobDescription.trim() && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="tabular-nums">
                  {keywordMatch.matched.length} of {keywordMatch.totalKeywords} keywords matched (
                  {keywordMatch.matchPercent}%)
                </span>
                <button
                  type="button"
                  onClick={() => setJobDescription('')}
                  className="font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {jobDescription.trim() && keywordMatch.totalKeywords > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              <div className="p-3.5 space-y-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Missing keywords ({keywordMatch.missing.length})
                </div>
                {keywordMatch.missing.length === 0 ? (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    Every detected keyword appears in your resume.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {keywordMatch.missing.map((kw) => (
                      <div
                        key={kw}
                        className="flex items-center justify-between gap-2 py-1 text-xs"
                      >
                        <span className="text-slate-800 dark:text-slate-200">{kw}</span>
                        <button
                          type="button"
                          onClick={() => onAddSkillKeyword(kw)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add skill</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 space-y-1.5">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Matched keywords ({keywordMatch.matched.length})
                </div>
                {keywordMatch.matched.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No matching keywords found yet.</p>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {keywordMatch.matched.join(' · ')}
                  </p>
                )}
              </div>
            </div>
          )}

          {jobDescription.trim() && keywordMatch.totalKeywords === 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 text-xs text-slate-500 dark:text-slate-400">
              Paste more detail (tools, skills, or qualifications) to extract keywords.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
