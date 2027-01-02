import React, { useId, useState } from 'react';
import {
  GripVertical,
  Mail,
  Phone,
  MapPin,
  Globe,
  Linkedin,
  Github,
  Link2,
  Pencil,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { RESUME_FONT_OPTIONS, isSingleColumnLayout } from '../data/resumeFormats';
import { getBulletGlyph } from '../lib/resumeExport';
import {
  formatLinkLabel,
  getPhotoClipStyle,
  getPhotoDimensions,
  normalizeSafeHref,
} from '../lib/resumeHelpers';
import type {
  ResumeCoreSectionId,
  ResumeData,
  ResumeLayoutState,
  ResumeSectionId,
  ResumeStyleOptions,
} from '../types/resume';

export type ResumeDropZone = 'main' | 'sidebar';

interface ResumeCanvasProps {
  data: ResumeData;
  layout: ResumeLayoutState;
  style: ResumeStyleOptions;
  zoom: number;
  selectedSection?: ResumeSectionId | null;
  onSelectSection?: (sectionId: ResumeSectionId) => void;
  onMoveSection?: (
    sectionId: ResumeSectionId,
    targetZone: ResumeDropZone,
    targetIndex: number
  ) => void;
  /** When true, renders a lightweight read-only preview sheet (used for gallery preview images & lightbox). */
  previewOnly?: boolean;
}

function getLuminance(hex: string): number {
  const clean = (hex || '').trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 255;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000;
}

function getSectionLabel(data: ResumeData, id: ResumeSectionId): string {
  if (id.startsWith('custom_')) {
    return data.customSections.find((s) => s.id === id)?.title || 'Additional Section';
  }
  return data.sectionTitles[id as ResumeCoreSectionId] || id;
}

function getInitials(name: string): string {
  const parts = (name || 'YN').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'YN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const ResumeCanvas: React.FC<ResumeCanvasProps> = ({
  data,
  layout,
  style,
  zoom,
  selectedSection = null,
  onSelectSection,
  onMoveSection,
  previewOnly = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const hatchPatternId = `hatch_${uid}`;
  const [draggingId, setDraggingId] = useState<ResumeSectionId | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    zone: ResumeDropZone;
    index: number;
  } | null>(null);

  const fontMeta =
    RESUME_FONT_OPTIONS.find((f) => f.key === style.fontKey) || RESUME_FONT_OPTIONS[0];

  const isHeaderDark = getLuminance(style.headerBg) < 145;
  const isSidebarDark = getLuminance(style.sidebarBg) < 145;
  const isBanner = style.headerStyle === 'banner' || style.headerStyle === 'dark-header';
  const isSingle = isSingleColumnLayout(style.layoutType);
  const isTwoCol = !isSingle;
  const bulletGlyph = getBulletGlyph(style.bulletStyle);

  const pageWidthPx = style.paperSize === 'letter' ? 816 : 794;
  const pageMinHeightPx = style.paperSize === 'letter' ? 1056 : 1123;
  const marginPx = Math.round(style.marginMm * 3.0);
  const fontSizePx = style.fontSizePt * 1.32;

  const isHidden = (id: ResumeSectionId) => layout.hiddenSections.includes(id);

  const allOrderedVisible = [
    ...layout.mainOrder,
    ...layout.sidebarOrder,
  ].filter((id, idx, arr) => arr.indexOf(id) === idx && !isHidden(id));

  const visibleMain = (isTwoCol ? layout.mainOrder : allOrderedVisible).filter((id) => !isHidden(id));
  const visibleSidebar = isTwoCol ? layout.sidebarOrder.filter((id) => !isHidden(id)) : [];

  const handleDragStart = (e: React.DragEvent, id: ResumeSectionId) => {
    if (previewOnly) return;
    setDraggingId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDropTarget(null);
  };

  const handleDragOverItem = (e: React.DragEvent, zone: ResumeDropZone, index: number) => {
    if (previewOnly) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    setDropTarget({ zone, index: e.clientY > midY ? index + 1 : index });
  };

  const handleDropOnZone = (e: React.DragEvent, zone: ResumeDropZone, fallbackIndex: number) => {
    if (previewOnly || !onMoveSection) return;
    e.preventDefault();
    e.stopPropagation();
    const rawId = (e.dataTransfer.getData('text/plain') || draggingId) as ResumeSectionId | null;
    if (!rawId) return;
    const targetIdx = dropTarget && dropTarget.zone === zone ? dropTarget.index : fallbackIndex;
    onMoveSection(rawId, zone, targetIdx);
    setDraggingId(null);
    setDropTarget(null);
  };

  const formatHeadline = (raw: string): string => {
    const mode = style.headlineCase || 'uppercase';
    if (mode === 'uppercase') return raw.toUpperCase();
    if (mode === 'title') {
      return raw.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    }
    return raw;
  };

  const resolveQrValue = (): string => {
    const qr = data.qrCode;
    if (!qr || qr.type === 'disabled') return '';
    if (qr.value && qr.value.trim()) return qr.value.trim();
    const b = data.basics;
    switch (qr.type) {
      case 'vcard': {
        const lines = [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:${b.fullName || ''}`,
          b.jobTitle ? `TITLE:${b.jobTitle}` : '',
          b.phone ? `TEL:${b.phone}` : '',
          b.email ? `EMAIL:${b.email}` : '',
          b.website ? `URL:${b.website}` : '',
          b.location ? `ADR:;;${b.location};;;;` : '',
          'END:VCARD',
        ].filter(Boolean);
        return lines.join('\n');
      }
      case 'website':
        return b.website || b.linkedin || b.github || '';
      case 'social':
        return b.linkedin || b.github || b.links?.[0]?.url || b.website || '';
      case 'phone':
        return b.phone ? `tel:${b.phone.replace(/\s+/g, '')}` : '';
      case 'whatsapp': {
        const digits = (b.phone || '').replace(/[^\d]/g, '');
        return digits ? `https://wa.me/${digits}` : '';
      }
      case 'email':
        return b.email ? `mailto:${b.email}` : '';
      case 'text':
        return `${b.fullName}${b.jobTitle ? ` — ${b.jobTitle}` : ''}${b.email ? ` | ${b.email}` : ''}`;
      default:
        return '';
    }
  };

  const qrPayload = resolveQrValue();
  const showQrOnPage = Boolean(qrPayload && data.qrCode && data.qrCode.type !== 'disabled');

  const renderQrBadge = () => {
    if (!showQrOnPage || !data.qrCode) return null;
    const size = Math.max(46, Math.min(82, data.qrCode.sizePx || 58));
    return (
      <div
        className="flex flex-col items-center gap-1 rounded-lg bg-white/95 p-1.5 border border-slate-200/80 shadow-xs"
        style={{ position: 'absolute', right: `${Math.max(14, Math.round(marginPx * 0.6))}px`, bottom: `${Math.max(14, Math.round(marginPx * 0.55))}px`, zIndex: 10 }}
      >
        <QRCodeSVG value={qrPayload} size={size} level="M" includeMargin={false} fgColor="#0f172a" bgColor="#ffffff" />
        {data.qrCode.label ? (
          <span className="text-[7px] font-bold uppercase tracking-wider text-slate-600 text-center max-w-[82px] leading-tight truncate">
            {data.qrCode.label}
          </span>
        ) : null}
      </div>
    );
  };

  const renderSectionHeading = (rawLabel: string, inSidebar: boolean, orderIdx = 0) => {
    const label = formatHeadline(rawLabel);
    const color = inSidebar && isSidebarDark ? '#FFFFFF' : style.primaryColor;
    const ruleColor = inSidebar && isSidebarDark ? 'rgba(255,255,255,0.28)' : style.borderColor;
    const size = Math.max(10.5, fontSizePx * 1.02);
    const caseClass = style.headlineCase === 'uppercase' || !style.headlineCase ? 'uppercase' : '';

    if (style.sectionStyle === 'filled-bar') {
      return (
        <div
          className={`px-2.5 py-1 mb-2 font-bold ${caseClass} tracking-wider rounded-[3px]`}
          style={{
            fontSize: `${size}px`,
            color,
            backgroundColor: inSidebar && isSidebarDark ? 'rgba(255,255,255,0.14)' : style.accentTint,
          }}
        >
          {label}
        </div>
      );
    }

    if (style.sectionStyle === 'pill-badge') {
      return (
        <div className="mb-2 flex items-center gap-2">
          <span
            className="inline-block px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider"
            style={{
              fontSize: `${size * 0.88}px`,
              color: inSidebar && isSidebarDark ? style.primaryColor : '#FFFFFF',
              backgroundColor: inSidebar && isSidebarDark ? '#FFFFFF' : style.primaryColor,
            }}
          >
            {label}
          </span>
          <span className="flex-1 h-[1px]" style={{ backgroundColor: ruleColor }} />
        </div>
      );
    }

    if (style.sectionStyle === 'ribbon') {
      return (
        <div className="mb-2.5 flex items-center">
          <div
            className="relative px-3.5 py-1 font-bold uppercase tracking-wider"
            style={{
              fontSize: `${size * 0.9}px`,
              color: '#FFFFFF',
              backgroundColor: style.primaryColor,
              clipPath: 'polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%, 6px 50%)',
            }}
          >
            {label}
          </div>
          <span className="flex-1 h-[1px] ml-2" style={{ backgroundColor: ruleColor }} />
        </div>
      );
    }

    if (style.sectionStyle === 'corner-brackets') {
      return (
        <div className="mb-2.5 flex justify-center">
          <span
            className="relative inline-block px-4 py-0.5 font-bold uppercase tracking-[0.14em]"
            style={{ fontSize: `${size * 0.94}px`, color }}
          >
            <span
              aria-hidden="true"
              className="absolute left-0 top-0 bottom-0 w-2"
              style={{ borderLeft: `1.5px solid ${color}`, borderTop: `1.5px solid ${color}`, borderBottom: `1.5px solid ${color}` }}
            />
            {label}
            <span
              aria-hidden="true"
              className="absolute right-0 top-0 bottom-0 w-2"
              style={{ borderRight: `1.5px solid ${color}`, borderTop: `1.5px solid ${color}`, borderBottom: `1.5px solid ${color}` }}
            />
          </span>
        </div>
      );
    }

    if (style.sectionStyle === 'numbered') {
      return (
        <div
          className="flex items-baseline gap-2 pb-1 mb-2"
          style={{ borderBottom: `1.5px solid ${ruleColor}` }}
        >
          <span
            className="font-mono tabular-nums font-bold"
            style={{ fontSize: `${size * 1.05}px`, color }}
          >
            {String(orderIdx + 1).padStart(2, '0')}
          </span>
          <h2
            className="font-bold uppercase tracking-wider"
            style={{ fontSize: `${size}px`, color: inSidebar && isSidebarDark ? '#FFFFFF' : style.textColor }}
          >
            {label}
          </h2>
        </div>
      );
    }

    if (style.sectionStyle === 'timeline-dot') {
      return (
        <div className="flex items-center gap-2 mb-2">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: color, boxShadow: `0 0 0 3px ${style.accentTint}` }}
          />
          <h2
            className="font-bold uppercase tracking-wider"
            style={{ fontSize: `${size}px`, color }}
          >
            {label}
          </h2>
          <span className="flex-1 h-[1px]" style={{ backgroundColor: ruleColor }} />
        </div>
      );
    }

    if (style.sectionStyle === 'boxed-label') {
      return (
        <div className="mb-2">
          <span
            className="inline-block px-2 py-0.5 font-bold uppercase tracking-wider"
            style={{
              fontSize: `${size * 0.94}px`,
              color,
              border: `1.2px solid ${color}`,
            }}
          >
            {label}
          </span>
        </div>
      );
    }

    if (style.sectionStyle === 'clean-space') {
      return (
        <h2
          className="font-bold uppercase tracking-wider mb-1.5"
          style={{ fontSize: `${size}px`, color }}
        >
          {label}
        </h2>
      );
    }

    if (style.sectionStyle === 'accent-title') {
      return (
        <h2
          className="font-bold pb-1 mb-2"
          style={{
            fontSize: `${size * 1.12}px`,
            color,
            borderBottom: style.showDividers ? `1.5px solid ${ruleColor}` : undefined,
          }}
        >
          {label}
        </h2>
      );
    }

    if (style.sectionStyle === 'double-rule') {
      return (
        <div className="mb-2">
          <h2
            className="font-bold uppercase tracking-wider pb-0.5"
            style={{
              fontSize: `${size}px`,
              color,
              borderBottom: `1.5px solid ${color}`,
            }}
          >
            {label}
          </h2>
          <div className="h-[2px] mt-[2px]" style={{ borderBottom: `1px solid ${ruleColor}` }} />
        </div>
      );
    }

    return (
      <h2
        className="font-bold uppercase tracking-wider pb-1 mb-2"
        style={{
          fontSize: `${size}px`,
          color,
          borderBottom: `1.5px solid ${style.sectionStyle === 'underline' ? ruleColor : color}`,
        }}
      >
        {label}
      </h2>
    );
  };

  const renderSectionBody = (
    secId: ResumeSectionId,
    inSidebar: boolean,
    timelineMode = false,
    dateLeft = false
  ) => {
    const bodyColor = inSidebar ? style.sidebarText : style.textColor;
    const mutedColor =
      inSidebar && isSidebarDark ? 'rgba(241,245,249,0.78)' : style.mutedColor;
    const accentColor = inSidebar && isSidebarDark ? '#FFFFFF' : style.primaryColor;
    const chipBg =
      inSidebar && isSidebarDark ? 'rgba(255,255,255,0.14)' : style.accentTint;
    const chipBorder =
      inSidebar && isSidebarDark ? 'rgba(255,255,255,0.28)' : style.borderColor;

    if (secId === 'summary') {
      const isPullQuote = style.layoutType === 'magazine';
      return (
        <p
          className={isPullQuote ? 'italic px-3.5 py-2.5 rounded-sm' : ''}
          style={{
            color: bodyColor,
            lineHeight: style.lineHeight,
            backgroundColor: isPullQuote ? style.accentTint : undefined,
          }}
        >
          {data.basics.summary || 'Add your professional summary in the editor panel.'}
        </p>
      );
    }

    if (secId === 'experience') {
      if (timelineMode) {
        return (
          <div className="space-y-3 relative pl-5">
            <div
              aria-hidden="true"
              className="absolute left-[5px] top-1.5 bottom-1.5 w-[2px]"
              style={{ backgroundColor: style.borderColor }}
            />
            {data.experience.map((exp) => (
              <div key={exp.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[20px] top-[5px] w-3 h-3 rounded-full bg-white"
                  style={{ border: `2.5px solid ${style.primaryColor}` }}
                />
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-bold" style={{ color: bodyColor }}>
                    {exp.role}
                  </span>
                  <span
                    className="text-[0.82em] font-semibold px-2 py-0.5 rounded-sm tabular-nums"
                    style={{ color: style.primaryColor, backgroundColor: style.accentTint }}
                  >
                    {exp.startDate} – {exp.current ? 'Present' : exp.endDate}
                  </span>
                </div>
                <div className="text-[0.9em] font-medium" style={{ color: mutedColor }}>
                  {exp.company}
                  {exp.company && exp.location ? ' · ' : ''}
                  {exp.location || ''}
                </div>
                {exp.bullets.filter((b) => b.trim()).length > 0 && (
                  <ul className="mt-1 space-y-0.5 list-none pl-0">
                    {exp.bullets
                      .filter((b) => b.trim())
                      .map((b, i) => (
                        <li key={i} className="flex items-start gap-1.5" style={{ color: bodyColor }}>
                          <span className="shrink-0 font-bold" style={{ color: accentColor }}>
                            {bulletGlyph}
                          </span>
                          <span>{b}</span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        );
      }

      if (dateLeft) {
        return (
          <div className="space-y-3">
            {data.experience.map((exp) => (
              <div
                key={exp.id}
                className="grid gap-3 items-baseline"
                style={{ gridTemplateColumns: '22% 78%' }}
              >
                <div
                  className="text-[0.82em] font-medium tabular-nums pr-2"
                  style={{ color: mutedColor }}
                >
                  <div>{exp.startDate} –</div>
                  <div>{exp.current ? 'Present' : exp.endDate}</div>
                  {exp.location && (
                    <div className="text-[0.92em] opacity-80 mt-0.5">{exp.location}</div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-bold leading-snug" style={{ color: bodyColor }}>
                    {exp.role}
                  </div>
                  <div className="text-[0.9em] font-medium" style={{ color: accentColor }}>
                    {exp.company && (() => {
                      const href = normalizeSafeHref(exp.companyUrl || '', 'url');
                      return href && !previewOnly ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className={style.underlineLinks !== false ? 'underline decoration-1 underline-offset-2' : 'hover:underline'}
                          style={{ color: accentColor }}
                        >
                          {exp.company}
                        </a>
                      ) : (
                        <span>{exp.company}</span>
                      );
                    })()}
                  </div>
                  {exp.bullets.filter((b) => b.trim()).length > 0 && (
                    <ul className="mt-1 space-y-0.5 pl-0 list-none">
                      {exp.bullets
                        .filter((b) => b.trim())
                        .map((b, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2"
                            style={{ color: bodyColor, lineHeight: style.lineHeight }}
                          >
                            <span
                              className="shrink-0 font-bold select-none"
                              style={{ color: accentColor }}
                              aria-hidden="true"
                            >
                              {bulletGlyph}
                            </span>
                            <span>{b}</span>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>
        );
      }

      return (
        <div className="space-y-2.5">
          {data.experience.map((exp) => (
            <div key={exp.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="font-bold" style={{ color: bodyColor }}>
                  {exp.role}
                </span>
                {style.layoutType === 'swiss-label-pills' ? (
                  <span
                    className="text-[0.76em] font-semibold px-2 py-0.5 rounded-sm tabular-nums"
                    style={{ backgroundColor: style.primaryColor, color: '#FFFFFF' }}
                  >
                    {exp.startDate} – {exp.current ? 'Present' : exp.endDate}
                  </span>
                ) : (
                  <span className="text-[0.86em] tabular-nums" style={{ color: mutedColor }}>
                    {exp.startDate} – {exp.current ? 'Present' : exp.endDate}
                  </span>
                )}
              </div>
              <div className="text-[0.92em] font-medium" style={{ color: mutedColor }}>
                {exp.company && (() => {
                  const href = normalizeSafeHref(exp.companyUrl || '', 'url');
                  return href && !previewOnly ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className={style.underlineLinks !== false ? 'underline decoration-1 underline-offset-2' : 'hover:underline'}
                      style={{ color: accentColor }}
                    >
                      {exp.company}
                    </a>
                  ) : (
                    <span>{exp.company}</span>
                  );
                })()}
                {exp.company && exp.location ? ' · ' : ''}
                {exp.location || ''}
              </div>
              {exp.bullets.length > 0 && (
                <ul className="mt-1 space-y-0.5 pl-0 list-none">
                  {exp.bullets
                    .filter((b) => b.trim())
                    .map((b, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2"
                        style={{ color: bodyColor, lineHeight: style.lineHeight }}
                      >
                        <span
                          className="shrink-0 font-bold select-none"
                          style={{ color: accentColor }}
                          aria-hidden="true"
                        >
                          {bulletGlyph}
                        </span>
                        <span>{b}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (secId === 'education') {
      if (dateLeft) {
        return (
          <div className="space-y-2.5">
            {data.education.map((edu) => (
              <div
                key={edu.id}
                className="grid gap-3 items-baseline"
                style={{ gridTemplateColumns: '22% 78%' }}
              >
                <div
                  className="text-[0.82em] font-medium tabular-nums pr-2"
                  style={{ color: mutedColor }}
                >
                  {edu.startDate} – {edu.endDate}
                  {edu.location && (
                    <div className="text-[0.92em] opacity-80 mt-0.5">{edu.location}</div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-bold leading-snug" style={{ color: bodyColor }}>
                    {edu.degree}
                  </div>
                  <div className="text-[0.9em]" style={{ color: mutedColor }}>
                    {edu.school}
                    {edu.gpa ? ` · GPA: ${edu.gpa}` : ''}
                  </div>
                  {edu.details && (
                    <div className="text-[0.88em] mt-0.5" style={{ color: bodyColor }}>
                      {edu.details}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        );
      }

      return (
        <div className="space-y-2">
          {data.education.map((edu) => (
            <div key={edu.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="font-bold" style={{ color: bodyColor }}>
                  {edu.degree}
                </span>
                <span className="text-[0.86em] tabular-nums" style={{ color: mutedColor }}>
                  {edu.startDate} – {edu.endDate}
                </span>
              </div>
              <div className="text-[0.92em]" style={{ color: mutedColor }}>
                {[edu.school, edu.location].filter(Boolean).join(' · ')}
                {edu.gpa ? ` · GPA: ${edu.gpa}` : ''}
              </div>
              {edu.details && (
                <div className="text-[0.9em] mt-0.5" style={{ color: bodyColor }}>
                  {edu.details}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (secId === 'skills') {
      if (style.layoutType === 'yellow-star-sidebar') {
        return (
          <div className="space-y-2">
            {data.skills.map((g) => (
              <div key={g.id}>
                <div className="font-semibold text-[0.9em]" style={{ color: bodyColor }}>
                  {g.category}
                </div>
                <div className="flex items-center gap-0.5 text-[0.95em] my-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      style={{
                        color: n <= g.level ? accentColor : 'rgba(15,23,42,0.2)',
                      }}
                    >
                      ★
                    </span>
                  ))}
                </div>
                {g.items.length > 0 && (
                  <div className="text-[0.8em]" style={{ color: mutedColor }}>
                    {g.items.join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      }

      if (style.layoutType === 'orange-radial-skills') {
        const radius = 13;
        const circ = 2 * Math.PI * radius;
        return (
          <div className="grid grid-cols-2 gap-3">
            {data.skills.map((g) => {
              const pct = Math.max(25, Math.min(100, g.level * 20));
              const dashOffset = circ - (pct / 100) * circ;
              return (
                <div key={g.id} className="flex items-start gap-2.5">
                  <svg width="34" height="34" viewBox="0 0 34 34" className="shrink-0 -mt-0.5" aria-hidden="true">
                    <circle
                      cx="17"
                      cy="17"
                      r={radius}
                      fill="none"
                      stroke={style.borderColor}
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="17"
                      cy="17"
                      r={radius}
                      fill="none"
                      stroke={style.primaryColor}
                      strokeWidth="3.5"
                      strokeDasharray={circ}
                      strokeDashoffset={dashOffset}
                      strokeLinecap="round"
                      transform="rotate(-90 17 17)"
                    />
                  </svg>
                  <div className="min-w-0">
                    <div className="font-bold text-[0.88em] leading-tight" style={{ color: bodyColor }}>
                      {g.category}
                    </div>
                    <div className="text-[0.79em] leading-snug mt-0.5" style={{ color: mutedColor }}>
                      {g.items.join(', ')}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      }

      if (style.layoutType === 'dark-pill-hero') {
        return (
          <div className="space-y-2">
            {data.skills.map((g) => (
              <div key={g.id}>
                <div className="font-semibold text-[0.9em]" style={{ color: bodyColor }}>
                  {g.category}
                </div>
                <div className="grid grid-cols-5 gap-1 my-1" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      className="h-1.5 rounded-[1px]"
                      style={{
                        backgroundColor:
                          n <= g.level
                            ? accentColor
                            : inSidebar && isSidebarDark
                              ? 'rgba(255,255,255,0.22)'
                              : style.borderColor,
                      }}
                    />
                  ))}
                </div>
                <div className="text-[0.8em]" style={{ color: mutedColor }}>
                  {g.items.join(', ')}
                </div>
              </div>
            ))}
          </div>
        );
      }

      if ((style.layoutType === 'top-photo-table' || style.layoutType === 'swiss-label-pills') && !inSidebar) {
        return (
          <div className="grid grid-cols-2 gap-x-6 gap-y-2.5">
            {data.skills.map((g) => (
              <div
                key={g.id}
                className="pb-1.5"
                style={{ borderBottom: `1.5px solid ${style.primaryColor}` }}
              >
                <div className="font-bold text-[0.9em]" style={{ color: style.primaryColor }}>
                  {g.category}
                </div>
                <div className="text-[0.82em] mt-0.5" style={{ color: bodyColor }}>
                  {g.items.filter(Boolean).join(', ')}
                </div>
              </div>
            ))}
          </div>
        );
      }

      if (style.skillStyle === 'tags') {
        return (
          <div className="space-y-2">
            {data.skills.map((g) => (
              <div key={g.id}>
                {g.category && (
                  <div className="text-[0.88em] font-semibold mb-1" style={{ color: accentColor }}>
                    {g.category}
                  </div>
                )}
                <div className="flex flex-wrap gap-1">
                  {g.items.filter(Boolean).map((item, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded text-[0.84em] font-medium"
                      style={{
                        color: bodyColor,
                        backgroundColor: chipBg,
                        border: `1px solid ${chipBorder}`,
                      }}
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        );
      }

      if (style.skillStyle === 'bars') {
        return (
          <div className="space-y-2">
            {data.skills.map((g) => (
              <div key={g.id}>
                <div className="flex items-center justify-between gap-2 text-[0.88em]">
                  <span className="font-semibold" style={{ color: bodyColor }}>
                    {g.category || g.items.slice(0, 2).join(', ')}
                  </span>
                  <span className="text-[0.8em] tabular-nums" style={{ color: mutedColor }}>
                    {g.level * 20}%
                  </span>
                </div>
                <div
                  className="h-1.5 rounded-full overflow-hidden mt-1"
                  style={{
                    backgroundColor:
                      inSidebar && isSidebarDark ? 'rgba(255,255,255,0.2)' : style.borderColor,
                  }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(20, Math.min(100, g.level * 20))}%`,
                      backgroundColor: accentColor,
                    }}
                  />
                </div>
                {g.items.length > 0 && (
                  <div className="text-[0.82em] mt-0.5" style={{ color: mutedColor }}>
                    {g.items.join(', ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      }

      if (style.skillStyle === 'dots') {
        return (
          <div className="space-y-1.5">
            {data.skills.map((g) => (
              <div key={g.id}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[0.9em]" style={{ color: bodyColor }}>
                    {g.category}
                  </span>
                  <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span
                        key={n}
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor:
                            n <= g.level
                              ? accentColor
                              : inSidebar && isSidebarDark
                                ? 'rgba(255,255,255,0.24)'
                                : style.borderColor,
                        }}
                      />
                    ))}
                  </span>
                </div>
                <div className="text-[0.82em]" style={{ color: mutedColor }}>
                  {g.items.join(', ')}
                </div>
              </div>
            ))}
          </div>
        );
      }

      if (style.skillStyle === 'columns' && !inSidebar) {
        return (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {data.skills.map((g) => (
              <div key={g.id} style={{ lineHeight: style.lineHeight }}>
                <span className="font-bold" style={{ color: bodyColor }}>
                  {g.category}:{' '}
                </span>
                <span style={{ color: mutedColor }}>{g.items.filter(Boolean).join(', ')}</span>
              </div>
            ))}
          </div>
        );
      }

      return (
        <div className="space-y-1">
          {data.skills.map((g) => (
            <div key={g.id} style={{ lineHeight: style.lineHeight }}>
              {g.category && (
                <span className="font-bold" style={{ color: bodyColor }}>
                  {g.category}:{' '}
                </span>
              )}
              <span style={{ color: inSidebar ? bodyColor : mutedColor }}>
                {g.items.filter(Boolean).join(', ')}
              </span>
            </div>
          ))}
        </div>
      );
    }

    if (secId === 'projects') {
      return (
        <div className="space-y-2">
          {data.projects.map((p) => (
            <div key={p.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="font-bold" style={{ color: bodyColor }}>
                  {p.name}
                  {p.role ? (
                    <span className="font-normal" style={{ color: mutedColor }}>
                      {' '}· {p.role}
                    </span>
                  ) : null}
                </span>
                <span className="text-[0.86em] tabular-nums" style={{ color: mutedColor }}>
                  {p.dates}
                </span>
              </div>
              {p.link && (() => {
                const href = normalizeSafeHref(p.link, 'url');
                return (
                  <div className="text-[0.84em]" style={{ color: accentColor }}>
                    {href && !previewOnly ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className={style.underlineLinks !== false ? 'underline decoration-1 underline-offset-2' : 'hover:underline'}
                        style={{ color: accentColor }}
                      >
                        {formatLinkLabel(p.link)}
                      </a>
                    ) : (
                      formatLinkLabel(p.link)
                    )}
                  </div>
                );
              })()}
              {p.description && (
                <p className="text-[0.92em] mt-0.5" style={{ color: bodyColor }}>
                  {p.description}
                </p>
              )}
              {p.bullets.filter((b) => b.trim()).length > 0 && (
                <ul className="mt-0.5 space-y-0.5 list-none pl-0">
                  {p.bullets
                    .filter((b) => b.trim())
                    .map((b, i) => (
                      <li key={i} className="flex items-start gap-2" style={{ color: bodyColor }}>
                        <span className="shrink-0 font-bold" style={{ color: accentColor }}>
                          {bulletGlyph}
                        </span>
                        <span>{b}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (secId === 'certifications') {
      return (
        <div className="space-y-1.5">
          {data.certifications.map((c) => {
            const credHref = normalizeSafeHref(c.credentialUrl || '', 'url');
            return (
              <div key={c.id}>
                <div className="font-semibold" style={{ color: bodyColor }}>
                  {credHref && !previewOnly ? (
                    <a
                      href={credHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className={style.underlineLinks !== false ? 'underline decoration-1 underline-offset-2' : 'hover:underline'}
                      style={{ color: accentColor }}
                    >
                      {c.name}
                    </a>
                  ) : (
                    c.name
                  )}
                </div>
                <div className="text-[0.84em]" style={{ color: mutedColor }}>
                  {[c.issuer, c.date, c.credentialId ? `ID: ${c.credentialId}` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (secId === 'languages') {
      const showDots = style.layoutType === 'infographic' || style.skillStyle === 'dots';
      return (
        <div className="space-y-1.5">
          {data.languages.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-2 text-[0.9em]">
              <span className="font-semibold" style={{ color: bodyColor }}>
                {l.name}
              </span>
              {showDots ? (
                <span className="flex items-center gap-1" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          n <= (l.level || 4)
                            ? accentColor
                            : inSidebar && isSidebarDark
                              ? 'rgba(255,255,255,0.22)'
                              : style.borderColor,
                      }}
                    />
                  ))}
                </span>
              ) : (
                <span className="text-[0.84em]" style={{ color: mutedColor }}>
                  {l.proficiency}
                </span>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (secId === 'awards') {
      return (
        <div className="space-y-1.5">
          {data.awards.map((a) => (
            <div key={a.id}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold" style={{ color: bodyColor }}>
                  {a.title}
                </span>
                <span className="text-[0.84em] tabular-nums" style={{ color: mutedColor }}>
                  {a.date}
                </span>
              </div>
              {a.issuer && (
                <div className="text-[0.84em]" style={{ color: mutedColor }}>
                  {a.issuer}
                </div>
              )}
              {a.description && (
                <div className="text-[0.86em]" style={{ color: bodyColor }}>
                  {a.description}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (secId.startsWith('custom_')) {
      const custom = data.customSections.find((s) => s.id === secId);
      if (!custom) return null;
      return (
        <div className="space-y-1.5">
          {custom.items.map((it) => (
            <div key={it.id}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold" style={{ color: bodyColor }}>
                  {it.title}
                </span>
                <span className="text-[0.84em] tabular-nums" style={{ color: mutedColor }}>
                  {it.date}
                </span>
              </div>
              {it.subtitle && (
                <div className="text-[0.84em]" style={{ color: mutedColor }}>
                  {it.subtitle}
                </div>
              )}
              {it.details && (
                <div className="text-[0.86em]" style={{ color: bodyColor }}>
                  {it.details}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  type SectionBlockOpts = {
    card?: boolean;
    timeline?: boolean;
    swiss?: boolean;
    dateLeft?: boolean;
    pillHeading?: boolean;
    greenIconPill?: boolean;
    hollowDotSpine?: boolean;
    circledNum?: boolean;
    diamondStar?: boolean;
    boxedIcon?: boolean;
    dottedHeading?: boolean;
  };

  const renderCustomLayoutHeading = (
    rawLabel: string,
    inSidebar: boolean,
    index: number,
    opts?: SectionBlockOpts
  ) => {
    const label = formatHeadline(rawLabel);
    const color = inSidebar && isSidebarDark ? '#FFFFFF' : style.primaryColor;
    const ruleColor = inSidebar && isSidebarDark ? 'rgba(255,255,255,0.28)' : style.borderColor;
    const size = Math.max(10.5, fontSizePx * 1.0);

    if (opts?.pillHeading) {
      return (
        <div className="mb-2">
          <span
            className="inline-block px-3 py-0.5 rounded-[4px] font-bold uppercase tracking-wider"
            style={{
              fontSize: `${size * 0.9}px`,
              backgroundColor: inSidebar && isSidebarDark ? '#FFFFFF' : style.primaryColor,
              color: inSidebar && isSidebarDark ? style.primaryColor : '#FFFFFF',
            }}
          >
            {label}
          </span>
        </div>
      );
    }

    if (opts?.greenIconPill) {
      return (
        <div
          className="flex items-center gap-2 px-2.5 py-1 rounded-[4px] mb-2"
          style={{
            backgroundColor: inSidebar && isSidebarDark ? 'rgba(255,255,255,0.14)' : style.accentTint,
          }}
        >
          <span
            className="w-4 h-4 rounded-[3px] flex items-center justify-center shrink-0 text-[9px] font-bold text-white"
            style={{ backgroundColor: style.primaryColor }}
            aria-hidden="true"
          >
            ■
          </span>
          <span className="font-bold uppercase tracking-wider" style={{ fontSize: `${size * 0.92}px`, color }}>
            {label}
          </span>
        </div>
      );
    }

    if (opts?.circledNum) {
      return (
        <div className="flex items-center gap-2 mb-2 pb-1" style={{ borderBottom: `1px solid ${ruleColor}` }}>
          <span
            className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 font-bold text-[9px] text-white tabular-nums"
            style={{ backgroundColor: color }}
          >
            {String(index + 1).padStart(2, '0')}
          </span>
          <h2 className="font-bold uppercase tracking-wider" style={{ fontSize: `${size}px`, color }}>
            {label}
          </h2>
        </div>
      );
    }

    if (opts?.diamondStar) {
      return (
        <div className="flex items-center gap-1.5 mb-2 pb-1" style={{ borderBottom: `1px solid ${ruleColor}` }}>
          <span className="text-[11px] leading-none" style={{ color }} aria-hidden="true">
            ✦
          </span>
          <h2 className="font-bold uppercase tracking-wider" style={{ fontSize: `${size}px`, color }}>
            {label}
          </h2>
        </div>
      );
    }

    if (opts?.boxedIcon) {
      return (
        <div className="flex items-center gap-2 mb-2 pb-1" style={{ borderBottom: `1.5px solid ${ruleColor}` }}>
          <span
            className="w-4 h-4 rounded-[2px] flex items-center justify-center text-[8px] font-bold shrink-0"
            style={{ border: `1.2px solid ${color}`, color }}
            aria-hidden="true"
          >
            ▤
          </span>
          <h2 className="font-bold uppercase tracking-wider" style={{ fontSize: `${size}px`, color }}>
            {label}
          </h2>
        </div>
      );
    }

    if (opts?.dottedHeading) {
      return (
        <h2
          className="font-bold uppercase tracking-wider pb-1 mb-2"
          style={{
            fontSize: `${size}px`,
            color,
            borderBottom: `1.5px dotted ${ruleColor}`,
          }}
        >
          {label}
        </h2>
      );
    }

    return renderSectionHeading(rawLabel, inSidebar, index);
  };

  const renderSectionBlock = (
    secId: ResumeSectionId,
    index: number,
    zone: ResumeDropZone,
    inSidebar: boolean,
    opts?: SectionBlockOpts
  ) => {
    const isBeingDragged = draggingId === secId;
    const showTopLine =
      !previewOnly && dropTarget?.zone === zone && dropTarget.index === index && draggingId !== secId;
    const isSelected = !previewOnly && selectedSection === secId;

    const cardStyle = opts?.card
      ? {
          backgroundColor: '#FFFFFF',
          border: `1px solid ${style.borderColor}`,
          borderRadius: style.layoutType === 'bento' ? '14px' : '10px',
          padding: '13px 15px',
          boxShadow: '0 1px 3px rgba(15,23,42,0.06)',
        }
      : undefined;

    return (
      <section
        key={secId}
        draggable={!previewOnly}
        onDragStart={(e) => handleDragStart(e, secId)}
        onDragEnd={handleDragEnd}
        onDragOver={(e) => handleDragOverItem(e, zone, index)}
        onDrop={(e) => handleDropOnZone(e, zone, index)}
        onClick={previewOnly || !onSelectSection ? undefined : () => onSelectSection(secId)}
        style={cardStyle}
        className={`group relative rounded-md transition-opacity ${
          previewOnly ? '' : 'cursor-pointer'
        } ${isBeingDragged ? 'opacity-40' : 'opacity-100'} ${
          isSelected
            ? 'ring-2 ring-rose-500/40 print:ring-0'
            : !previewOnly
              ? 'hover:ring-1 hover:ring-slate-400/40 print:hover:ring-0'
              : ''
        }`}
        title={previewOnly ? undefined : `Drag to reorder "${getSectionLabel(data, secId)}" or click to edit`}
      >
        {showTopLine && (
          <div
            className="print:hidden absolute -top-2 left-0 right-0 h-[3px] rounded-full z-20"
            style={{ backgroundColor: '#E11D48' }}
          />
        )}

        {!previewOnly && (
          <div className="print:hidden opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute -top-2.5 right-1 flex items-center gap-0.5 rounded-md border border-slate-300 bg-white text-slate-700 shadow-sm px-1 py-0.5 z-10">
            <span className="cursor-grab active:cursor-grabbing p-0.5" title="Drag section">
              <GripVertical className="w-3 h-3" />
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectSection?.(secId);
              }}
              className="p-0.5 hover:text-rose-600 cursor-pointer"
              title="Edit section"
            >
              <Pencil className="w-2.5 h-2.5" />
            </button>
          </div>
        )}

        {opts?.hollowDotSpine ? (
          <div className="relative pl-5">
            <span
              aria-hidden="true"
              className="absolute left-0 top-[5px] w-2.5 h-2.5 rounded-full bg-white"
              style={{ border: `2px solid ${style.primaryColor}` }}
            />
            {renderSectionHeading(getSectionLabel(data, secId), inSidebar, index)}
            {renderSectionBody(secId, inSidebar, opts?.timeline, opts?.dateLeft)}
          </div>
        ) : opts?.swiss ? (
          <div
            className="grid gap-4 pt-2.5"
            style={{
              gridTemplateColumns: '23% 77%',
              borderTop: `1px solid ${style.borderColor}`,
            }}
          >
            <div
              className="font-bold uppercase tracking-[0.08em]"
              style={{ fontSize: `${Math.max(9.5, fontSizePx * 0.86)}px`, color: style.primaryColor }}
            >
              {getSectionLabel(data, secId)}
            </div>
            <div>{renderSectionBody(secId, false)}</div>
          </div>
        ) : (
          <>
            {renderCustomLayoutHeading(getSectionLabel(data, secId), inSidebar, index, opts)}
            {renderSectionBody(secId, inSidebar, opts?.timeline, opts?.dateLeft)}
          </>
        )}
      </section>
    );
  };

  const renderDraggableZone = (
    items: ResumeSectionId[],
    zone: ResumeDropZone,
    inSidebar: boolean,
    opts?: SectionBlockOpts
  ) => {
    const isDropZoneEnd = !previewOnly && dropTarget?.zone === zone && dropTarget.index >= items.length;
    return (
      <div
        onDragOver={(e) => {
          if (previewOnly) return;
          e.preventDefault();
          if (items.length === 0) setDropTarget({ zone, index: 0 });
        }}
        onDrop={(e) => handleDropOnZone(e, zone, items.length)}
        className={`flex flex-col ${previewOnly ? '' : 'min-h-[80px]'} ${
          opts?.hollowDotSpine ? 'relative' : ''
        }`}
        style={{ gap: `${style.sectionGapPx}px` }}
      >
        {opts?.hollowDotSpine && (
          <div
            aria-hidden="true"
            className="absolute left-[4px] top-2 bottom-2 w-[1.5px]"
            style={{ backgroundColor: style.borderColor }}
          />
        )}
        {!previewOnly && items.length === 0 && (
          <div
            className="print:hidden rounded-lg border-2 border-dashed p-4 text-center text-xs"
            style={{
              borderColor:
                dropTarget?.zone === zone
                  ? style.primaryColor
                  : inSidebar && isSidebarDark
                    ? 'rgba(255,255,255,0.3)'
                    : '#CBD5E1',
              color: inSidebar && isSidebarDark ? 'rgba(255,255,255,0.78)' : '#64748B',
            }}
          >
            Drag any section here
          </div>
        )}

        {items.map((secId, index) => renderSectionBlock(secId, index, zone, inSidebar, opts))}

        {isDropZoneEnd && items.length > 0 && (
          <div
            className="print:hidden h-[3px] rounded-full -mt-1"
            style={{ backgroundColor: '#E11D48' }}
          />
        )}
      </div>
    );
  };

  const customLinks = Array.isArray(data.basics.links) ? data.basics.links : [];
  const contactItems: Array<{
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    href: string | null;
  }> = [
    { icon: Mail, label: data.basics.email, href: normalizeSafeHref(data.basics.email, 'email') },
    { icon: Phone, label: data.basics.phone, href: normalizeSafeHref(data.basics.phone, 'phone') },
    { icon: MapPin, label: data.basics.location, href: null },
    { icon: Linkedin, label: formatLinkLabel(data.basics.linkedin), href: normalizeSafeHref(data.basics.linkedin, 'url') },
    { icon: Github, label: formatLinkLabel(data.basics.github), href: normalizeSafeHref(data.basics.github, 'url') },
    { icon: Globe, label: formatLinkLabel(data.basics.website), href: normalizeSafeHref(data.basics.website, 'url') },
    ...customLinks
      .filter((l) => l && (l.url?.trim() || l.label?.trim()))
      .map((l) => ({
        icon: Link2,
        label: l.label?.trim() || formatLinkLabel(l.url),
        href: normalizeSafeHref(l.url, 'url'),
      })),
  ].filter((it) => it.label && it.label.trim());

  const photoShape = style.photoShape || 'circle';
  const rawPhotoPos = style.photoPosition || 'header-left';
  const effectivePhotoPos =
    !isTwoCol && rawPhotoPos === 'sidebar-top'
      ? style.headerStyle === 'center'
        ? 'center'
        : 'header-left'
      : rawPhotoPos;
  const hasPhoto = Boolean(style.showPhoto && data.basics.photoDataUrl);
  const photoDims = getPhotoDimensions(photoShape, style.photoSizePx || 78);
  const photoClip = getPhotoClipStyle(photoShape);
  const photoFocusY = Math.max(0, Math.min(100, style.photoFocusY ?? 22));

  const renderPhotoNode = (onDark: boolean, polaroid = false, overrideSize?: number) => {
    if (!hasPhoto) return null;
    const dims = overrideSize ? getPhotoDimensions(photoShape, overrideSize) : photoDims;
    const borderCol = onDark ? 'rgba(255,255,255,0.65)' : style.borderColor;
    if (polaroid) {
      return (
        <div
          className="shrink-0 bg-white p-2 pb-6 shadow-md"
          style={{
            width: `${dims.width + 24}px`,
            transform: 'rotate(-2deg)',
            border: `1px solid ${style.borderColor}`,
          }}
        >
          <img
            src={data.basics.photoDataUrl}
            alt={data.basics.fullName}
            className="w-full object-cover"
            style={{
              height: `${Math.round(dims.height * 1.1)}px`,
              objectPosition: `50% ${photoFocusY}%`,
            }}
          />
          <div className="mt-1.5 text-center text-[0.72em] font-medium text-slate-600 truncate">
            {data.basics.fullName}
          </div>
        </div>
      );
    }
    if (photoClip.isFramed) {
      return (
        <div
          className="shrink-0 bg-white p-1.5 shadow-sm"
          style={{
            width: `${dims.width + 12}px`,
            height: `${dims.height + 12}px`,
            border: `1.5px solid ${borderCol}`,
            borderRadius: '4px',
          }}
        >
          <img
            src={data.basics.photoDataUrl}
            alt={data.basics.fullName}
            className="w-full h-full object-cover"
            style={{ objectPosition: `50% ${photoFocusY}%` }}
          />
        </div>
      );
    }
    return (
      <img
        src={data.basics.photoDataUrl}
        alt={data.basics.fullName}
        className="shrink-0 object-cover"
        style={{
          width: `${dims.width}px`,
          height: `${dims.height}px`,
          borderRadius: photoClip.borderRadius,
          clipPath: photoClip.clipPath,
          objectPosition: `50% ${photoFocusY}%`,
          border: photoShape === 'hexagon' ? undefined : `2.5px solid ${borderCol}`,
        }}
      />
    );
  };

  const renderContactItem = (
    c: { icon: React.ComponentType<{ className?: string }>; label: string; href: string | null },
    idx: number,
    opts?: { onDark?: boolean; alignRight?: boolean }
  ) => {
    const Icon = c.icon;
    const onDark = opts?.onDark ?? isHeaderDark;
    const alignRight = opts?.alignRight ?? false;
    const linkClass =
      style.underlineLinks !== false ? 'underline decoration-1 underline-offset-2' : 'hover:underline';
    const content = (
      <>
        {alignRight && <span className="truncate">{c.label}</span>}
        {style.showIcons && <Icon className="w-3 h-3 shrink-0 opacity-85" />}
        {!alignRight && <span className="truncate">{c.label}</span>}
      </>
    );
    if (c.href && !previewOnly) {
      return (
        <a
          key={idx}
          href={c.href}
          target={c.href.startsWith('http') ? '_blank' : undefined}
          rel={c.href.startsWith('http') ? 'noopener noreferrer' : undefined}
          onClick={(e) => e.stopPropagation()}
          className={`inline-flex items-center gap-1 whitespace-nowrap max-w-full ${linkClass}`}
          style={{ color: onDark ? '#FFFFFF' : style.primaryColor }}
        >
          {content}
        </a>
      );
    }
    return (
      <span
        key={idx}
        className="inline-flex items-center gap-1 whitespace-nowrap max-w-full"
        style={{ color: onDark ? 'rgba(255,255,255,0.92)' : style.mutedColor }}
      >
        {content}
      </span>
    );
  };

  const headerPhotoInLeft = hasPhoto && effectivePhotoPos === 'header-left';
  const headerPhotoInRight = hasPhoto && effectivePhotoPos === 'header-right';
  const headerPhotoInCenter = hasPhoto && effectivePhotoPos === 'center';

  const standardHeaderNode = (
    <header
      className={style.headerStyle === 'framed' ? 'p-4' : ''}
      style={{
        backgroundColor: isBanner ? style.headerBg : 'transparent',
        color: isBanner ? style.headerText : style.textColor,
        padding: isBanner ? `${Math.max(22, marginPx * 0.68)}px ${marginPx}px` : undefined,
        borderTop:
          style.headerStyle === 'accent-top' ? `6px solid ${style.primaryColor}` : undefined,
        border: style.headerStyle === 'framed' ? `1.5px solid ${style.primaryColor}` : undefined,
        borderBottom:
          !isBanner && style.headerStyle !== 'framed' && style.showDividers
            ? `${style.headerStyle === 'minimal-rule' ? '1px' : '2px'} solid ${
                style.headerStyle === 'minimal-rule' ? style.borderColor : style.primaryColor
              }`
            : undefined,
        paddingBottom: !isBanner ? '14px' : undefined,
        paddingTop: style.headerStyle === 'accent-top' ? '14px' : undefined,
      }}
    >
      <div
        className={`flex gap-4 ${
          style.headerStyle === 'center' || headerPhotoInCenter
            ? 'flex-col items-center text-center'
            : style.headerStyle === 'split' || headerPhotoInRight
              ? 'flex-row items-center justify-between'
              : 'flex-row items-center'
        }`}
      >
        <div
          className={`flex items-center gap-4 min-w-0 ${
            style.headerStyle === 'center' || headerPhotoInCenter ? 'flex-col' : ''
          }`}
        >
          {(headerPhotoInLeft || headerPhotoInCenter) && renderPhotoNode(isHeaderDark)}
          <div className="min-w-0">
            <h1
              className="font-bold tracking-tight leading-tight"
              style={{
                fontSize: `${fontSizePx * 2.15}px`,
                color: isBanner ? style.headerText : style.primaryColor,
              }}
            >
              {data.basics.fullName || 'Your Name'}
            </h1>
            {data.basics.jobTitle && (
              <div
                className="font-medium mt-0.5"
                style={{
                  fontSize: `${fontSizePx * 1.12}px`,
                  color: isHeaderDark ? 'rgba(241,245,249,0.9)' : style.mutedColor,
                }}
              >
                {data.basics.jobTitle}
              </div>
            )}
          </div>
        </div>

        {headerPhotoInRight && style.headerStyle !== 'split' && renderPhotoNode(isHeaderDark)}

        {style.headerStyle === 'split' && (
          <div className="flex items-center gap-3 shrink-0">
            <div
              className="text-right space-y-0.5 shrink-0 flex flex-col items-end"
              style={{ fontSize: `${fontSizePx * 0.82}px` }}
            >
              {contactItems.map((c, idx) => renderContactItem(c, idx, { alignRight: true }))}
            </div>
            {headerPhotoInRight && renderPhotoNode(isHeaderDark)}
          </div>
        )}
      </div>

      {style.headerStyle !== 'split' && contactItems.length > 0 && (
        <div
          className={`mt-2.5 flex flex-wrap gap-x-4 gap-y-1 ${
            style.headerStyle === 'center' || headerPhotoInCenter ? 'justify-center' : 'justify-start'
          }`}
          style={{ fontSize: `${fontSizePx * 0.84}px` }}
        >
          {contactItems.map((c, idx) => renderContactItem(c, idx))}
        </div>
      )}
    </header>
  );

  const sidebarW = Math.max(24, Math.min(40, style.sidebarWidthPct));

  const renderPageContent = () => {
    // 1. BENTO MODULAR GRID
    if (style.layoutType === 'bento') {
      const darkHero = getLuminance(style.headerBg) < 145 || style.headerStyle === 'dark-header';
      return (
        <div className="p-5 space-y-3" style={{ backgroundColor: style.accentTint, minHeight: `${pageMinHeightPx}px` }}>
          <div className="grid grid-cols-12 gap-3">
            <div
              className="col-span-8 rounded-2xl p-5 flex items-center justify-between gap-4"
              style={{
                backgroundColor: darkHero ? style.primaryColor : '#FFFFFF',
                color: darkHero ? '#FFFFFF' : style.textColor,
                border: `1px solid ${darkHero ? style.primaryColor : style.borderColor}`,
              }}
            >
              <div className="min-w-0">
                <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 2.15}px` }}>
                  {data.basics.fullName || 'Your Name'}
                </h1>
                <div className="font-medium mt-1 opacity-90" style={{ fontSize: `${fontSizePx * 1.12}px` }}>
                  {data.basics.jobTitle}
                </div>
              </div>
              {hasPhoto && renderPhotoNode(darkHero, false, 84)}
            </div>
            <div
              className="col-span-4 rounded-2xl p-4 flex flex-col justify-center space-y-1.5"
              style={{
                backgroundColor: '#FFFFFF',
                border: `1px solid ${style.borderColor}`,
                fontSize: `${fontSizePx * 0.82}px`,
              }}
            >
              {contactItems.slice(0, 6).map((c, i) => renderContactItem(c, i, { onDark: false }))}
            </div>
          </div>
          <div className="grid gap-3 items-start" style={{ gridTemplateColumns: `${100 - sidebarW}% ${sidebarW}%` }}>
            {renderDraggableZone(visibleMain, 'main', false, { card: true })}
            {renderDraggableZone(visibleSidebar, 'sidebar', false, { card: true })}
          </div>
        </div>
      );
    }

    // 2. DIAGONAL LEFT WEDGE
    if (style.layoutType === 'diagonal-left') {
      return (
        <div className="relative grid items-stretch" style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}>
          <aside className="relative overflow-hidden" style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}>
            <svg viewBox="0 0 300 220" preserveAspectRatio="none" className="w-full h-44 block">
              <polygon points="0,0 300,0 300,150 0,210" fill={style.secondaryColor} opacity="0.5" />
              <polygon points="0,0 300,0 180,145 0,210" fill="#000000" opacity="0.16" />
            </svg>
            <div className={`relative px-5 pb-6 space-y-4 ${hasPhoto ? '-mt-36' : '-mt-16 pt-2'}`}>
              {hasPhoto && (
                <div className="flex justify-center">
                  {renderPhotoNode(isSidebarDark, false, 102)}
                </div>
              )}
              <div className="space-y-1.5 text-[0.82em]">
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
              </div>
              {renderDraggableZone(visibleSidebar, 'sidebar', true)}
            </div>
          </aside>
          <main className="relative" style={{ padding: `${marginPx}px` }}>
            <div className="pb-4 mb-5" style={{ borderBottom: `3px solid ${style.primaryColor}` }}>
              <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 2.25}px`, color: style.primaryColor }}>
                {data.basics.fullName || 'Your Name'}
              </h1>
              <div className="font-semibold mt-0.5" style={{ fontSize: `${fontSizePx * 1.15}px`, color: style.mutedColor }}>
                {data.basics.jobTitle}
              </div>
            </div>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
        </div>
      );
    }

    // 3. DIAGONAL FULL HEADER BANNER
    if (style.layoutType === 'diagonal-header') {
      return (
        <div className="relative" style={{ minHeight: `${pageMinHeightPx}px` }}>
          <header className="relative overflow-hidden" style={{ backgroundColor: style.primaryColor, color: '#FFFFFF', paddingBottom: '48px' }}>
            <div
              className="relative z-10 flex items-center justify-between gap-4"
              style={{ padding: `${Math.max(24, marginPx * 0.8)}px ${marginPx}px 18px` }}
            >
              <div className="min-w-0">
                <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 2.35}px` }}>
                  {data.basics.fullName || 'Your Name'}
                </h1>
                <div className="font-medium mt-1 opacity-90" style={{ fontSize: `${fontSizePx * 1.18}px` }}>
                  {data.basics.jobTitle}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1" style={{ fontSize: `${fontSizePx * 0.82}px` }}>
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: true }))}
                </div>
              </div>
              {hasPhoto && renderPhotoNode(true, false, 96)}
            </div>
            <svg viewBox="0 0 800 56" preserveAspectRatio="none" className="absolute bottom-0 left-0 right-0 w-full h-14 block">
              <polygon points="0,56 800,8 800,56" fill="#FFFFFF" />
            </svg>
          </header>
          <div className="grid items-stretch" style={{ gridTemplateColumns: `${100 - sidebarW}% ${sidebarW}%`, padding: `10px ${marginPx}px ${marginPx}px`, gap: '22px' }}>
            <main>{renderDraggableZone(visibleMain, 'main', false)}</main>
            <aside className="p-4 rounded-xl" style={{ backgroundColor: style.accentTint, color: style.textColor }}>
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
          </div>
        </div>
      );
    }

    // 4. SPLIT TWO-BLOCK HEADER
    if (style.layoutType === 'split-header') {
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          <header className="grid grid-cols-12">
            <div className="col-span-7 p-6 flex items-center gap-4" style={{ backgroundColor: style.primaryColor, color: '#FFFFFF' }}>
              {hasPhoto && renderPhotoNode(true, false, 82)}
              <div className="min-w-0">
                <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 2.1}px` }}>
                  {data.basics.fullName || 'Your Name'}
                </h1>
                <div className="mt-1 opacity-90 font-medium" style={{ fontSize: `${fontSizePx * 1.1}px` }}>
                  {data.basics.jobTitle}
                </div>
              </div>
            </div>
            <div
              className="col-span-5 p-5 flex flex-col justify-center gap-1"
              style={{
                backgroundColor: style.accentTint,
                borderBottom: `3px solid ${style.primaryColor}`,
                fontSize: `${fontSizePx * 0.82}px`,
              }}
            >
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
          </header>
          <div className="grid items-stretch" style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%` }}>
            <aside style={{ backgroundColor: style.sidebarBg, color: style.sidebarText, padding: `20px ${Math.round(marginPx * 0.65)}px` }}>
              {renderDraggableZone(visibleSidebar, 'sidebar', true)}
            </aside>
            <main style={{ padding: `20px ${marginPx}px` }}>
              {renderDraggableZone(visibleMain, 'main', false)}
            </main>
          </div>
        </div>
      );
    }

    // 5. TIMELINE MILESTONE RAIL
    if (style.layoutType === 'timeline') {
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          {isBanner ? standardHeaderNode : <div style={{ padding: `${marginPx}px ${marginPx}px 0` }}>{standardHeaderNode}</div>}
          <main style={{ padding: `${isBanner ? 22 : 18}px ${marginPx}px ${marginPx}px` }}>
            {renderDraggableZone(visibleMain, 'main', false, { timeline: true })}
          </main>
        </div>
      );
    }

    // 6. SWISS TYPOGRAPHIC GRID (left 23% section labels, right 77% content)
    if (style.layoutType === 'swiss-grid') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <div className="flex items-start justify-between gap-4 pb-5">
            <div>
              <h1 className="font-bold tracking-tight leading-none" style={{ fontSize: `${fontSizePx * 2.55}px`, color: style.textColor }}>
                {data.basics.fullName || 'Your Name'}
              </h1>
              <div className="mt-1.5 font-medium" style={{ fontSize: `${fontSizePx * 1.15}px`, color: style.primaryColor }}>
                {data.basics.jobTitle}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1" style={{ fontSize: `${fontSizePx * 0.82}px` }}>
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
            </div>
            {hasPhoto && renderPhotoNode(false, false, 84)}
          </div>
          {renderDraggableZone(visibleMain, 'main', false, { swiss: true })}
        </div>
      );
    }

    // 7. EDITORIAL MAGAZINE
    if (style.layoutType === 'magazine') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header className="text-center pb-4 mb-5" style={{ borderTop: `3px solid ${style.primaryColor}`, borderBottom: `1px solid ${style.primaryColor}`, paddingTop: '14px' }}>
            <div className="flex items-center justify-center gap-4">
              {hasPhoto && renderPhotoNode(false, false, 72)}
              <div className={hasPhoto ? 'text-left' : 'text-center'}>
                <h1 className="font-bold tracking-tight leading-none" style={{ fontSize: `${fontSizePx * 2.6}px`, color: style.primaryColor }}>
                  {data.basics.fullName || 'Your Name'}
                </h1>
                <div className="mt-1 uppercase tracking-[0.18em] font-medium" style={{ fontSize: `${fontSizePx * 0.88}px`, color: style.mutedColor }}>
                  {data.basics.jobTitle}
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1" style={{ fontSize: `${fontSizePx * 0.82}px` }}>
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
          </header>
          <div className="grid gap-6" style={{ gridTemplateColumns: `${100 - sidebarW}% ${sidebarW}%` }}>
            <main>{renderDraggableZone(visibleMain, 'main', false)}</main>
            <aside className="pl-5" style={{ borderLeft: `1px solid ${style.borderColor}` }}>
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
          </div>
        </div>
      );
    }

    // 8. FLOATING CARDS CANVAS
    if (style.layoutType === 'cards') {
      return (
        <div style={{ backgroundColor: style.accentTint, minHeight: `${pageMinHeightPx}px` }}>
          {isBanner ? standardHeaderNode : <div className="px-5 pt-5">{standardHeaderNode}</div>}
          <div className="p-5 grid gap-4 items-start" style={{ gridTemplateColumns: `${100 - sidebarW}% ${sidebarW}%` }}>
            {renderDraggableZone(visibleMain, 'main', false, { card: true })}
            {renderDraggableZone(visibleSidebar, 'sidebar', false, { card: true })}
          </div>
        </div>
      );
    }

    // 9. ARCHITECTURAL MONOGRAM
    if (style.layoutType === 'monogram') {
      const initials = getInitials(data.basics.fullName);
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header className="flex items-center justify-between gap-4 pb-5 mb-5" style={{ borderBottom: `2px solid ${style.primaryColor}` }}>
            <div className="flex items-center gap-4">
              <div
                className="w-16 h-16 shrink-0 flex items-center justify-center font-bold tracking-tight"
                style={{
                  border: `2.5px solid ${style.primaryColor}`,
                  color: style.primaryColor,
                  fontSize: `${fontSizePx * 1.8}px`,
                }}
              >
                {initials}
              </div>
              <div>
                <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 2.15}px`, color: style.textColor }}>
                  {data.basics.fullName || 'Your Name'}
                </h1>
                <div className="font-medium mt-0.5" style={{ fontSize: `${fontSizePx * 1.1}px`, color: style.primaryColor }}>
                  {data.basics.jobTitle}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
                </div>
              </div>
            </div>
            {hasPhoto && renderPhotoNode(false, false, 80)}
          </header>
          <div className="grid gap-6" style={{ gridTemplateColumns: `${100 - sidebarW}% ${sidebarW}%` }}>
            <main>{renderDraggableZone(visibleMain, 'main', false)}</main>
            <aside className="p-4 rounded-sm" style={{ backgroundColor: style.accentTint }}>
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
          </div>
        </div>
      );
    }

    // 10. VERTICAL NAME MARGIN
    if (style.layoutType === 'vertical-name') {
      return (
        <div className="grid items-stretch" style={{ gridTemplateColumns: '15% 85%', minHeight: `${pageMinHeightPx}px` }}>
          <div
            className="flex flex-col items-center justify-between py-6 px-2"
            style={{ backgroundColor: style.primaryColor, color: '#FFFFFF' }}
          >
            <div
              className="font-bold tracking-[0.22em] uppercase whitespace-nowrap"
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
                fontSize: `${fontSizePx * 1.95}px`,
              }}
            >
              {data.basics.fullName || 'Your Name'}
            </div>
            <div
              className="opacity-80 uppercase tracking-[0.18em] whitespace-nowrap"
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
                fontSize: `${fontSizePx * 0.8}px`,
              }}
            >
              {data.basics.jobTitle}
            </div>
          </div>
          <div style={{ padding: `${marginPx}px` }}>
            <div className="flex items-center justify-between gap-4 pb-4 mb-5" style={{ borderBottom: `1.5px solid ${style.borderColor}` }}>
              <div className="space-y-1 flex flex-wrap gap-x-4 gap-y-1" style={{ fontSize: `${fontSizePx * 0.84}px` }}>
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
              {hasPhoto && renderPhotoNode(false, false, 78)}
            </div>
            <div className="grid gap-5" style={{ gridTemplateColumns: '64% 36%' }}>
              <main>{renderDraggableZone(visibleMain, 'main', false)}</main>
              <aside className="p-3.5 rounded-lg" style={{ backgroundColor: style.accentTint }}>
                {renderDraggableZone(visibleSidebar, 'sidebar', false)}
              </aside>
            </div>
          </div>
        </div>
      );
    }

    // 11. RIBBON BANNER
    if (style.layoutType === 'ribbon-banner') {
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          <header style={{ backgroundColor: style.primaryColor, color: '#FFFFFF', padding: `24px ${marginPx}px` }}>
            <div className="flex items-center gap-4">
              {hasPhoto && renderPhotoNode(true, false, 84)}
              <div className="flex-1 min-w-0">
                <h1 className="font-bold tracking-tight" style={{ fontSize: `${fontSizePx * 2.25}px` }}>
                  {data.basics.fullName || 'Your Name'}
                </h1>
                <div className="opacity-90 font-medium mt-0.5" style={{ fontSize: `${fontSizePx * 1.15}px` }}>
                  {data.basics.jobTitle}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1" style={{ fontSize: `${fontSizePx * 0.82}px` }}>
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: true }))}
                </div>
              </div>
            </div>
          </header>
          <div className="h-2.5" style={{ backgroundColor: style.secondaryColor }} />
          <div className="grid gap-5" style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, padding: `20px ${marginPx}px` }}>
            <aside style={{ backgroundColor: style.accentTint, padding: '14px', borderRadius: '8px' }}>
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
            <main>{renderDraggableZone(visibleMain, 'main', false)}</main>
          </div>
        </div>
      );
    }

    // 12. INFOGRAPHIC METRICS & BARS
    if (style.layoutType === 'infographic') {
      const skillCount = data.skills.reduce((s, g) => s + g.items.filter(Boolean).length, 0);
      const metrics = [
        { label: 'Roles', value: String(data.experience.length) },
        { label: 'Core Skills', value: String(skillCount) },
        { label: 'Projects', value: String(data.projects.length) },
        { label: 'Languages', value: String(data.languages.length) },
      ];
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          {standardHeaderNode}
          <div className="grid grid-cols-4 gap-2 px-6 py-3" style={{ backgroundColor: style.accentTint, borderBottom: `1px solid ${style.borderColor}` }}>
            {metrics.map((m) => (
              <div key={m.label} className="text-center">
                <div className="font-mono font-bold tabular-nums" style={{ fontSize: `${fontSizePx * 1.45}px`, color: style.primaryColor }}>
                  {m.value}
                </div>
                <div className="uppercase tracking-wider font-medium" style={{ fontSize: `${fontSizePx * 0.7}px`, color: style.mutedColor }}>
                  {m.label}
                </div>
              </div>
            ))}
          </div>
          <div className="grid items-stretch" style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, padding: `18px ${marginPx}px`, gap: '20px' }}>
            <aside>{renderDraggableZone(visibleSidebar, 'sidebar', false)}</aside>
            <main>{renderDraggableZone(visibleMain, 'main', false)}</main>
          </div>
        </div>
      );
    }

    // 13. TOP & BOTTOM TWO-BAND FRAME
    if (style.layoutType === 'two-band') {
      return (
        <div className="flex flex-col" style={{ minHeight: `${pageMinHeightPx}px` }}>
          {standardHeaderNode}
          <main className="flex-1" style={{ padding: `20px ${marginPx}px` }}>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
          <footer
            className="grid grid-cols-2 gap-5"
            style={{
              backgroundColor: style.accentTint,
              borderTop: `3px solid ${style.primaryColor}`,
              padding: `18px ${marginPx}px`,
            }}
          >
            {visibleSidebar.map((secId, idx) => renderSectionBlock(secId, idx, 'sidebar', false))}
          </footer>
        </div>
      );
    }

    // 14. POLAROID STUDIO CARD
    if (style.layoutType === 'polaroid-frame') {
      return (
        <div className="grid items-stretch" style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}>
          <aside className="p-5 flex flex-col gap-5" style={{ backgroundColor: style.accentTint, borderRight: `1px dashed ${style.borderColor}` }}>
            {hasPhoto && (
              <div className="flex justify-center pt-1">
                {renderPhotoNode(false, true, 100)}
              </div>
            )}
            <div className="space-y-1.5 text-[0.82em]">
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', false)}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <div className="mb-5 pb-3" style={{ borderBottom: `1.5px solid ${style.borderColor}` }}>
              <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 2.2}px`, color: style.primaryColor }}>
                {data.basics.fullName || 'Your Name'}
              </h1>
              <div className="font-medium mt-0.5" style={{ fontSize: `${fontSizePx * 1.12}px`, color: style.mutedColor }}>
                {data.basics.jobTitle}
              </div>
            </div>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
        </div>
      );
    }

    // 15. TRIPLE-COLUMN EXECUTIVE (left contact/skills, center exp, right education/certs)
    if (style.layoutType === 'double-sidebar') {
      const leftSecs = visibleSidebar.slice(0, 1);
      const rightSecs = visibleSidebar.slice(1);
      return (
        <div className="grid items-stretch" style={{ gridTemplateColumns: '23% 53% 24%', minHeight: `${pageMinHeightPx}px` }}>
          <aside style={{ backgroundColor: style.sidebarBg, color: style.sidebarText, padding: '20px 14px' }}>
            {hasPhoto && (
              <div className="mb-4 flex justify-center">{renderPhotoNode(isSidebarDark, false, 78)}</div>
            )}
            <div className="space-y-1.5 mb-5" style={{ fontSize: `${fontSizePx * 0.78}px` }}>
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(leftSecs, 'sidebar', true)}
          </aside>
          <main style={{ padding: `20px 18px` }}>
            <div className="pb-3 mb-4" style={{ borderBottom: `2px solid ${style.primaryColor}` }}>
              <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 1.95}px`, color: style.primaryColor }}>
                {data.basics.fullName || 'Your Name'}
              </h1>
              <div className="font-medium" style={{ fontSize: `${fontSizePx * 1.05}px`, color: style.mutedColor }}>
                {data.basics.jobTitle}
              </div>
            </div>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
          <aside style={{ backgroundColor: style.accentTint, color: style.textColor, padding: '20px 14px', borderLeft: `1px solid ${style.borderColor}` }}>
            {rightSecs.map((secId, idx) => renderSectionBlock(secId, idx + 1, 'sidebar', false))}
          </aside>
        </div>
      );
    }

    // 16. CORNER BRACKET ARCHITECTURAL
    if (style.layoutType === 'bracket-header') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header className="relative text-center py-5 px-8 mb-6">
            <span aria-hidden="true" className="absolute top-0 left-0 w-7 h-7" style={{ borderTop: `2.5px solid ${style.primaryColor}`, borderLeft: `2.5px solid ${style.primaryColor}` }} />
            <span aria-hidden="true" className="absolute top-0 right-0 w-7 h-7" style={{ borderTop: `2.5px solid ${style.primaryColor}`, borderRight: `2.5px solid ${style.primaryColor}` }} />
            <span aria-hidden="true" className="absolute bottom-0 left-0 w-7 h-7" style={{ borderBottom: `2.5px solid ${style.primaryColor}`, borderLeft: `2.5px solid ${style.primaryColor}` }} />
            <span aria-hidden="true" className="absolute bottom-0 right-0 w-7 h-7" style={{ borderBottom: `2.5px solid ${style.primaryColor}`, borderRight: `2.5px solid ${style.primaryColor}` }} />
            <h1 className="font-bold uppercase tracking-[0.12em] leading-tight" style={{ fontSize: `${fontSizePx * 2.15}px`, color: style.primaryColor }}>
              {data.basics.fullName || 'Your Name'}
            </h1>
            <div className="mt-1 tracking-wide font-medium" style={{ fontSize: `${fontSizePx * 1.05}px`, color: style.mutedColor }}>
              {data.basics.jobTitle}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1" style={{ fontSize: `${fontSizePx * 0.82}px` }}>
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
          </header>
          {renderDraggableZone(visibleMain, 'main', false)}
        </div>
      );
    }

    // 17. STEPPED 01·02·03 MODERN
    if (style.layoutType === 'stepped-blocks') {
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          <div className="h-3 w-full" style={{ backgroundColor: style.primaryColor }} />
          <div style={{ padding: `${marginPx}px` }}>
            <div className="flex items-center justify-between gap-4 pb-5 mb-5" style={{ borderBottom: `2px solid ${style.borderColor}` }}>
              <div>
                <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 2.25}px`, color: style.textColor }}>
                  {data.basics.fullName || 'Your Name'}
                </h1>
                <div className="font-semibold mt-0.5" style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.primaryColor }}>
                  {data.basics.jobTitle}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1" style={{ fontSize: `${fontSizePx * 0.82}px` }}>
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
                </div>
              </div>
              {hasPhoto && renderPhotoNode(false, false, 84)}
            </div>
            {renderDraggableZone(visibleMain, 'main', false)}
          </div>
        </div>
      );
    }

    // 18. LEFT-GUTTER DATES (Consulting / Academic / Banking clean executive CV)
    if (style.layoutType === 'date-left-column') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="flex items-center justify-between gap-5 pb-4 mb-5"
            style={{ borderBottom: `2px solid ${style.primaryColor}` }}
          >
            <div className="min-w-0">
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.15}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-medium mt-0.5"
                  style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.mutedColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
              <div
                className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1"
                style={{ fontSize: `${fontSizePx * 0.82}px` }}
              >
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
            </div>
            {hasPhoto && renderPhotoNode(false, false, 82)}
          </header>
          {renderDraggableZone(visibleMain, 'main', false, { dateLeft: true })}
        </div>
      );
    }

    // 19. MINIMAL HAIRLINE TWO-COLUMN (White-on-white corporate & European CV)
    if (style.layoutType === 'minimal-two-col') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="flex items-center justify-between gap-5 pb-4 mb-5"
            style={{ borderBottom: `1px solid ${style.borderColor}` }}
          >
            <div className="min-w-0">
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.1}px`, color: style.textColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-medium mt-0.5"
                  style={{ fontSize: `${fontSizePx * 1.05}px`, color: style.primaryColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
            </div>
            {hasPhoto && renderPhotoNode(false, false, 78)}
          </header>
          <div
            className="grid items-start gap-6"
            style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%` }}
          >
            <aside
              className="space-y-4 pr-5"
              style={{ borderRight: `1px solid ${style.borderColor}`, color: style.textColor }}
            >
              {contactItems.length > 0 && (
                <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                  {renderSectionHeading('Contact', false, 0)}
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
                </div>
              )}
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
            <main className="min-w-0">{renderDraggableZone(visibleMain, 'main', false)}</main>
          </div>
        </div>
      );
    }

    // 20. FLOATING CARD SIDEBAR (Modern rounded card inside clean white sheet)
    if (style.layoutType === 'sidebar-card-left') {
      return (
        <div
          className="grid items-stretch gap-5"
          style={{
            padding: `${Math.max(18, Math.round(marginPx * 0.65))}px`,
            gridTemplateColumns: `${sidebarW}% 1fr`,
            minHeight: `${pageMinHeightPx}px`,
          }}
        >
          <aside
            className="rounded-xl p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && (
              <div className="flex justify-center">
                {renderPhotoNode(isSidebarDark, false, 88)}
              </div>
            )}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', true)}
          </aside>
          <main className="py-2 pr-2 min-w-0">
            <div className="pb-3.5 mb-5" style={{ borderBottom: `2px solid ${style.primaryColor}` }}>
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.18}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-medium mt-0.5"
                  style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.mutedColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
            </div>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
        </div>
      );
    }

    // 21. L-SHAPED CORNER BAR (Clean executive accent bar across top + short left edge)
    if (style.layoutType === 'color-block-top') {
      return (
        <div className="relative" style={{ minHeight: `${pageMinHeightPx}px` }}>
          <div className="h-3.5 w-full" style={{ backgroundColor: style.primaryColor }} />
          <div
            aria-hidden="true"
            className="absolute top-3.5 left-0 w-3 h-44"
            style={{ backgroundColor: style.primaryColor }}
          />
          <div style={{ padding: `${marginPx}px ${marginPx}px ${marginPx}px ${marginPx + 8}px` }}>
            <header className="flex items-center justify-between gap-5 pb-4 mb-5" style={{ borderBottom: `1px solid ${style.borderColor}` }}>
              <div className="min-w-0">
                <h1
                  className="font-bold tracking-tight leading-tight"
                  style={{ fontSize: `${fontSizePx * 2.25}px`, color: style.textColor }}
                >
                  {data.basics.fullName || 'Your Name'}
                </h1>
                {data.basics.jobTitle && (
                  <div
                    className="font-semibold mt-0.5"
                    style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.primaryColor }}
                  >
                    {data.basics.jobTitle}
                  </div>
                )}
                <div
                  className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1"
                  style={{ fontSize: `${fontSizePx * 0.82}px` }}
                >
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
                </div>
              </div>
              {hasPhoto && renderPhotoNode(false, false, 84)}
            </header>
            <div
              className="grid items-start gap-6"
              style={{ gridTemplateColumns: `${100 - sidebarW}% ${sidebarW}%` }}
            >
              <main className="min-w-0">{renderDraggableZone(visibleMain, 'main', false)}</main>
              <aside
                className="min-w-0 pl-4"
                style={{ borderLeft: `1px solid ${style.borderColor}` }}
              >
                {renderDraggableZone(visibleSidebar, 'sidebar', false)}
              </aside>
            </div>
          </div>
        </div>
      );
    }

    // 22. CENTERED NAMEPLATE + TINTED CONTACT RIBBON (Formal corporate / healthcare / finance)
    if (style.layoutType === 'centered-split-bar') {
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="text-center flex flex-col items-center gap-2"
            style={{ padding: `${Math.max(24, Math.round(marginPx * 0.85))}px ${marginPx}px 18px` }}
          >
            {hasPhoto && renderPhotoNode(false, false, 82)}
            <h1
              className="font-bold tracking-wide uppercase leading-tight"
              style={{ fontSize: `${fontSizePx * 2.1}px`, color: style.primaryColor }}
            >
              {data.basics.fullName || 'Your Name'}
            </h1>
            {data.basics.jobTitle && (
              <div
                className="font-medium tracking-wide"
                style={{ fontSize: `${fontSizePx * 1.05}px`, color: style.mutedColor }}
              >
                {data.basics.jobTitle}
              </div>
            )}
          </header>
          <div
            className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 px-6 py-2.5 mb-6"
            style={{
              backgroundColor: style.accentTint,
              borderTop: `1px solid ${style.borderColor}`,
              borderBottom: `1px solid ${style.borderColor}`,
              fontSize: `${fontSizePx * 0.82}px`,
            }}
          >
            {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
          </div>
          <main style={{ padding: `0 ${marginPx}px ${marginPx}px` }}>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
        </div>
      );
    }

    // 23. BOXED HAIRLINE DOSSIER GRID (Structured technical / engineering / finance)
    if (style.layoutType === 'boxed-grid') {
      const summaryInMain = visibleMain.includes('summary');
      const mainWithoutSummary = summaryInMain
        ? visibleMain.filter((id) => id !== 'summary')
        : visibleMain;
      return (
        <div style={{ padding: `${Math.max(20, Math.round(marginPx * 0.72))}px`, minHeight: `${pageMinHeightPx}px` }}>
          <div style={{ border: `1px solid ${style.borderColor}` }}>
            <header
              className="p-5 flex items-center justify-between gap-5"
              style={{
                backgroundColor: style.accentTint,
                borderBottom: `1px solid ${style.borderColor}`,
              }}
            >
              <div className="min-w-0">
                <h1
                  className="font-bold tracking-tight leading-tight"
                  style={{ fontSize: `${fontSizePx * 2.15}px`, color: style.primaryColor }}
                >
                  {data.basics.fullName || 'Your Name'}
                </h1>
                {data.basics.jobTitle && (
                  <div
                    className="font-medium mt-0.5"
                    style={{ fontSize: `${fontSizePx * 1.06}px`, color: style.textColor }}
                  >
                    {data.basics.jobTitle}
                  </div>
                )}
              </div>
              {hasPhoto && renderPhotoNode(false, false, 78)}
            </header>

            <div
              className="px-5 py-2.5 flex flex-wrap gap-x-4 gap-y-1"
              style={{
                borderBottom: `1px solid ${style.borderColor}`,
                fontSize: `${fontSizePx * 0.8}px`,
              }}
            >
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>

            {summaryInMain && (
              <div
                className="p-5"
                style={{ borderBottom: `1px solid ${style.borderColor}` }}
              >
                {renderSectionBlock('summary', 0, 'main', false)}
              </div>
            )}

            <div className="p-5">
              {renderDraggableZone(mainWithoutSummary, 'main', false)}
            </div>
          </div>
        </div>
      );
    }

    // 24. ARCH CURVED PORTRAIT BANNER
    if (style.layoutType === 'arch-header') {
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="relative overflow-hidden"
            style={{ backgroundColor: style.primaryColor, color: '#FFFFFF' }}
          >
            <div
              className="relative z-10 flex items-center justify-between gap-5"
              style={{ padding: `${Math.max(24, Math.round(marginPx * 0.8))}px ${marginPx}px 30px` }}
            >
              <div className="min-w-0">
                <h1
                  className="font-bold tracking-tight leading-tight"
                  style={{ fontSize: `${fontSizePx * 2.2}px`, color: '#FFFFFF' }}
                >
                  {data.basics.fullName || 'Your Name'}
                </h1>
                {data.basics.jobTitle && (
                  <div
                    className="font-medium mt-0.5 opacity-90"
                    style={{ fontSize: `${fontSizePx * 1.08}px` }}
                  >
                    {data.basics.jobTitle}
                  </div>
                )}
                <div
                  className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1"
                  style={{ fontSize: `${fontSizePx * 0.82}px` }}
                >
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: true }))}
                </div>
              </div>
              {hasPhoto && renderPhotoNode(true, false, 88)}
            </div>
            <svg viewBox="0 0 800 44" preserveAspectRatio="none" className="w-full h-7 block">
              <path d="M0,44 Q400,-18 800,44 L800,44 L0,44 Z" fill="#FFFFFF" />
            </svg>
          </header>
          <div
            className="grid items-start gap-6"
            style={{
              padding: `8px ${marginPx}px ${marginPx}px`,
              gridTemplateColumns: `${sidebarW}% 1fr`,
            }}
          >
            <aside
              className="min-w-0 pr-4 space-y-4"
              style={{ borderRight: `1px solid ${style.borderColor}` }}
            >
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
            <main className="min-w-0">{renderDraggableZone(visibleMain, 'main', false)}</main>
          </div>
        </div>
      );
    }

    // 25. FULL-HEIGHT VERTICAL ACCENT STRIPE EDGE
    if (style.layoutType === 'sidebar-stripe-edge') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: '12px 1fr', minHeight: `${pageMinHeightPx}px` }}
        >
          <div style={{ backgroundColor: style.primaryColor }} aria-hidden="true" />
          <div style={{ padding: `${marginPx}px` }}>
            <header
              className="flex items-center justify-between gap-5 pb-4 mb-5"
              style={{ borderBottom: `1.5px solid ${style.borderColor}` }}
            >
              <div className="min-w-0">
                <h1
                  className="font-bold tracking-tight leading-tight"
                  style={{ fontSize: `${fontSizePx * 2.25}px`, color: style.textColor }}
                >
                  {data.basics.fullName || 'Your Name'}
                </h1>
                {data.basics.jobTitle && (
                  <div
                    className="font-semibold mt-0.5"
                    style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.primaryColor }}
                  >
                    {data.basics.jobTitle}
                  </div>
                )}
              </div>
              {hasPhoto && renderPhotoNode(false, false, 80)}
            </header>
            <div
              className="grid items-start gap-6"
              style={{ gridTemplateColumns: `${sidebarW}% 1fr` }}
            >
              <aside className="min-w-0 space-y-4">
                {contactItems.length > 0 && (
                  <div
                    className="space-y-1.5 p-3 rounded-lg"
                    style={{ backgroundColor: style.accentTint, fontSize: `${fontSizePx * 0.8}px` }}
                  >
                    {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
                  </div>
                )}
                {renderDraggableZone(visibleSidebar, 'sidebar', false)}
              </aside>
              <main className="min-w-0">{renderDraggableZone(visibleMain, 'main', false)}</main>
            </div>
          </div>
        </div>
      );
    }

    // 26. FLOATING ELEVATED HERO CARD + TINTED CANVAS
    if (style.layoutType === 'floating-header-card') {
      const darkHero = getLuminance(style.headerBg) < 145 || style.headerStyle === 'dark-header';
      return (
        <div
          className="p-5 space-y-3.5"
          style={{ backgroundColor: style.accentTint, minHeight: `${pageMinHeightPx}px` }}
        >
          <header
            className="rounded-2xl p-5 flex items-center justify-between gap-5 shadow-xs"
            style={{
              backgroundColor: darkHero ? style.primaryColor : '#FFFFFF',
              color: darkHero ? '#FFFFFF' : style.textColor,
              border: `1px solid ${darkHero ? style.primaryColor : style.borderColor}`,
            }}
          >
            <div className="min-w-0">
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.2}px` }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-medium mt-0.5 opacity-90"
                  style={{ fontSize: `${fontSizePx * 1.1}px` }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
              <div
                className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1"
                style={{ fontSize: `${fontSizePx * 0.81}px` }}
              >
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: darkHero }))}
              </div>
            </div>
            {hasPhoto && renderPhotoNode(darkHero, false, 84)}
          </header>
          <div
            className="grid items-start gap-3.5"
            style={{ gridTemplateColumns: `${sidebarW}% 1fr` }}
          >
            <div
              className="rounded-2xl p-4 bg-white"
              style={{ border: `1px solid ${style.borderColor}` }}
            >
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </div>
            <div
              className="rounded-2xl p-5 bg-white"
              style={{ border: `1px solid ${style.borderColor}` }}
            >
              {renderDraggableZone(visibleMain, 'main', false)}
            </div>
          </div>
        </div>
      );
    }

    // 27. NUMBERED EDITORIAL MONOGRAPH (01, 02, 03 oversized left numerals)
    if (style.layoutType === 'numbered-editorial') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="flex items-center justify-between gap-5 pb-5 mb-6"
            style={{ borderBottom: `2px solid ${style.textColor}` }}
          >
            <div className="min-w-0">
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.35}px`, color: style.textColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-medium mt-1 tracking-wide"
                  style={{ fontSize: `${fontSizePx * 1.06}px`, color: style.primaryColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
              <div
                className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1"
                style={{ fontSize: `${fontSizePx * 0.82}px` }}
              >
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
            </div>
            {hasPhoto && renderPhotoNode(false, false, 82)}
          </header>
          <div className="space-y-5">
            {visibleMain.map((secId, idx) => (
              <div
                key={secId}
                className="grid gap-4 items-start pt-3"
                style={{
                  gridTemplateColumns: '52px 1fr',
                  borderTop: idx === 0 ? 'none' : `1px solid ${style.borderColor}`,
                }}
              >
                <div
                  className="font-bold font-mono tabular-nums leading-none pt-0.5 select-none"
                  style={{ fontSize: `${fontSizePx * 2.15}px`, color: style.primaryColor, opacity: 0.45 }}
                  aria-hidden="true"
                >
                  {String(idx + 1).padStart(2, '0')}
                </div>
                <div className="min-w-0">
                  {renderSectionBlock(secId, idx, 'main', false)}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 28. BROADSHEET DOUBLE-COLUMN NEWSPAPER
    if (style.layoutType === 'newspaper-two-col') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="text-center py-4 mb-5"
            style={{
              borderTop: `3px double ${style.primaryColor}`,
              borderBottom: `3px double ${style.primaryColor}`,
            }}
          >
            <div className="flex flex-col items-center gap-2">
              {hasPhoto && renderPhotoNode(false, false, 78)}
              <h1
                className="font-bold uppercase tracking-[0.1em] leading-tight"
                style={{ fontSize: `${fontSizePx * 2.2}px`, color: style.textColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-medium uppercase tracking-[0.14em]"
                  style={{ fontSize: `${fontSizePx * 0.88}px`, color: style.primaryColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
              <div
                className="mt-1.5 flex flex-wrap justify-center gap-x-4 gap-y-1"
                style={{ fontSize: `${fontSizePx * 0.8}px` }}
              >
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
            </div>
          </header>
          <div className="grid grid-cols-2 gap-6 items-start">
            <main
              className="min-w-0 pr-5"
              style={{ borderRight: `1px solid ${style.borderColor}` }}
            >
              {renderDraggableZone(visibleMain, 'main', false)}
            </main>
            <aside className="min-w-0">
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
          </div>
        </div>
      );
    }

    // 29. GEOMETRIC CORNER TRIANGLE ACCENT
    if (style.layoutType === 'corner-triangle') {
      return (
        <div className="relative overflow-hidden" style={{ minHeight: `${pageMinHeightPx}px` }}>
          <svg
            viewBox="0 0 180 180"
            className="absolute top-0 right-0 w-36 h-36 pointer-events-none"
            aria-hidden="true"
          >
            <polygon points="0,0 180,0 180,180" fill={style.primaryColor} />
            <polygon points="62,0 180,0 180,118" fill={style.secondaryColor} opacity="0.55" />
          </svg>
          <div className="relative z-10" style={{ padding: `${marginPx}px` }}>
            <header className="flex items-center gap-5 pb-4 mb-5 pr-24" style={{ borderBottom: `2px solid ${style.borderColor}` }}>
              {hasPhoto && renderPhotoNode(false, false, 84)}
              <div className="min-w-0">
                <h1
                  className="font-bold tracking-tight leading-tight"
                  style={{ fontSize: `${fontSizePx * 2.25}px`, color: style.primaryColor }}
                >
                  {data.basics.fullName || 'Your Name'}
                </h1>
                {data.basics.jobTitle && (
                  <div
                    className="font-medium mt-0.5"
                    style={{ fontSize: `${fontSizePx * 1.1}px`, color: style.mutedColor }}
                  >
                    {data.basics.jobTitle}
                  </div>
                )}
              </div>
            </header>
            <div
              className="grid items-start gap-6"
              style={{ gridTemplateColumns: `${sidebarW}% 1fr` }}
            >
              <aside
                className="min-w-0 pr-4 space-y-4"
                style={{ borderRight: `1px solid ${style.borderColor}` }}
              >
                <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
                </div>
                {renderDraggableZone(visibleSidebar, 'sidebar', false)}
              </aside>
              <main className="min-w-0">{renderDraggableZone(visibleMain, 'main', false)}</main>
            </div>
          </div>
        </div>
      );
    }

    // 30. SLIM TOP STRIP + OUTLINED CONTACT PILL BAR
    if (style.layoutType === 'pill-header-strip') {
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="flex items-center justify-between gap-4"
            style={{
              backgroundColor: style.primaryColor,
              color: '#FFFFFF',
              padding: `20px ${marginPx}px`,
            }}
          >
            <div className="min-w-0">
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.05}px`, color: '#FFFFFF' }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-medium mt-0.5 opacity-90"
                  style={{ fontSize: `${fontSizePx * 1.02}px` }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
            </div>
            {hasPhoto && renderPhotoNode(true, false, 68)}
          </header>
          <div
            className="flex flex-wrap items-center gap-2"
            style={{
              padding: `12px ${marginPx}px`,
              backgroundColor: style.accentTint,
              borderBottom: `1px solid ${style.borderColor}`,
              fontSize: `${fontSizePx * 0.79}px`,
            }}
          >
            {contactItems.map((c, idx) => (
              <span
                key={idx}
                className="inline-flex items-center px-2.5 py-1 rounded-full bg-white"
                style={{ border: `1px solid ${style.borderColor}` }}
              >
                {renderContactItem(c, idx, { onDark: false })}
              </span>
            ))}
          </div>
          <main style={{ padding: `20px ${marginPx}px ${marginPx}px` }}>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
        </div>
      );
    }

    // 31. DUAL-TONE SPLIT TOP RAIL
    if (style.layoutType === 'overlap-name-rail') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside className="flex flex-col">
            <div
              className="px-5 py-6 flex flex-col items-center gap-3"
              style={{ backgroundColor: style.primaryColor, color: '#FFFFFF' }}
            >
              {hasPhoto && renderPhotoNode(true, false, 92)}
              <div className="w-full space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: true }))}
              </div>
            </div>
            <div
              className="flex-1 p-5"
              style={{ backgroundColor: style.accentTint, color: style.textColor }}
            >
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </div>
          </aside>
          <main className="flex flex-col min-w-0">
            <div
              className="px-6 py-7"
              style={{
                backgroundColor: style.accentTint,
                borderBottom: `2px solid ${style.primaryColor}`,
              }}
            >
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.35}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-semibold mt-1 uppercase tracking-[0.06em]"
                  style={{ fontSize: `${fontSizePx * 0.96}px`, color: style.textColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
            </div>
            <div style={{ padding: `20px ${marginPx}px` }}>
              {renderDraggableZone(visibleMain, 'main', false)}
            </div>
          </main>
        </div>
      );
    }

    // 32. RIGHT INSET ROUNDED CARD SIDEBAR (Mirror executive card)
    if (style.layoutType === 'right-accent-card') {
      return (
        <div
          className="grid items-stretch gap-5"
          style={{
            padding: `${Math.max(18, Math.round(marginPx * 0.65))}px`,
            gridTemplateColumns: `1fr ${sidebarW}%`,
            minHeight: `${pageMinHeightPx}px`,
          }}
        >
          <main className="py-2 pl-2 min-w-0">
            <div className="pb-3.5 mb-5" style={{ borderBottom: `2px solid ${style.primaryColor}` }}>
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.18}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-medium mt-0.5"
                  style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.mutedColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
            </div>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
          <aside
            className="rounded-xl p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && (
              <div className="flex justify-center">
                {renderPhotoNode(isSidebarDark, false, 88)}
              </div>
            )}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', true)}
          </aside>
        </div>
      );
    }

    // 33. CLASSIC ACADEMIC / RESEARCH / MEDICAL CV
    if (style.layoutType === 'classic-academic') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header className="text-center pb-3 mb-5">
            {hasPhoto && (
              <div className="flex justify-center mb-3">{renderPhotoNode(false, false, 80)}</div>
            )}
            <h1
              className="font-bold tracking-wide leading-tight"
              style={{ fontSize: `${fontSizePx * 2.15}px`, color: style.textColor }}
            >
              {data.basics.fullName || 'Your Name'}
            </h1>
            {data.basics.jobTitle && (
              <div
                className="italic mt-0.5"
                style={{ fontSize: `${fontSizePx * 1.04}px`, color: style.primaryColor }}
              >
                {data.basics.jobTitle}
              </div>
            )}
            <div
              className="mt-2.5 pt-2 flex flex-wrap justify-center gap-x-4 gap-y-1"
              style={{
                borderTop: `1px solid ${style.borderColor}`,
                borderBottom: `2px solid ${style.primaryColor}`,
                paddingBottom: '8px',
                fontSize: `${fontSizePx * 0.81}px`,
              }}
            >
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
          </header>
          {renderDraggableZone(visibleMain, 'main', false, { dateLeft: true })}
        </div>
      );
    }

    // 34. TOP CENTERED PHOTO + 2-COL CONTACT TABLE + UNDERLINED SKILLS MATRIX (Pranav / Aman)
    if (style.layoutType === 'top-photo-table') {
      const half = Math.ceil(contactItems.length / 2);
      const leftContacts = contactItems.slice(0, half);
      const rightContacts = contactItems.slice(half);
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header className="text-center pb-4 mb-4">
            {hasPhoto && (
              <div className="flex justify-center mb-2.5">{renderPhotoNode(false, false, 80)}</div>
            )}
            <h1
              className="font-bold tracking-tight leading-tight"
              style={{ fontSize: `${fontSizePx * 2.15}px`, color: style.primaryColor }}
            >
              {data.basics.fullName || 'Your Name'}
            </h1>
            {data.basics.jobTitle && (
              <div className="font-semibold mt-0.5" style={{ fontSize: `${fontSizePx * 1.04}px`, color: style.textColor }}>
                {data.basics.jobTitle}
              </div>
            )}
            <div
              className="grid grid-cols-2 gap-4 mt-3 pt-2.5 pb-2.5 text-left"
              style={{
                borderTop: `1px solid ${style.borderColor}`,
                borderBottom: `1.5px solid ${style.primaryColor}`,
                fontSize: `${fontSizePx * 0.8}px`,
              }}
            >
              <div className="space-y-1">
                {leftContacts.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
              <div className="space-y-1 text-right flex flex-col items-end">
                {rightContacts.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
            </div>
          </header>
          {renderDraggableZone(visibleMain, 'main', false)}
        </div>
      );
    }

    // 35. RINGED PORTRAIT LEFT RAIL + OVERSIZED TOP NAMEPLATE RIGHT (Charu / Shreya)
    if (style.layoutType === 'hero-name-left-rail') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.accentTint, color: style.textColor, borderRight: `1px solid ${style.borderColor}` }}
          >
            {hasPhoto && (
              <div className="flex justify-center pt-1">
                <div
                  className="p-1.5 rounded-full"
                  style={{ border: `4px solid ${style.primaryColor}`, backgroundColor: '#FFFFFF' }}
                >
                  {renderPhotoNode(false, false, 102)}
                </div>
              </div>
            )}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {renderSectionHeading('Personal Details', false, 0)}
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', false)}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <header className="pb-4 mb-5" style={{ borderBottom: `2px solid ${style.primaryColor}` }}>
              <h1
                className="font-extrabold uppercase tracking-tight leading-[1.05]"
                style={{ fontSize: `${fontSizePx * 2.55}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-semibold uppercase tracking-[0.14em] mt-1.5"
                  style={{ fontSize: `${fontSizePx * 0.96}px`, color: style.mutedColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
        </div>
      );
    }

    // 36. INTERSECTING HORIZONTAL SUMMARY RIBBON + FULL DARK RIGHT RAIL (Heena Sheikh)
    if (style.layoutType === 'split-summary-ribbon') {
      const summaryVisible = !isHidden('summary');
      const mainWithoutSummary = visibleMain.filter((id) => id !== 'summary');
      return (
        <div className="relative" style={{ minHeight: `${pageMinHeightPx}px` }}>
          <div
            className="grid items-stretch"
            style={{ gridTemplateColumns: `${100 - sidebarW}% ${sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
          >
            <main className="flex flex-col min-w-0">
              <div style={{ padding: `${Math.max(24, Math.round(marginPx * 0.8))}px ${marginPx}px 16px` }}>
                <h1
                  className="font-bold tracking-tight leading-tight"
                  style={{ fontSize: `${fontSizePx * 2.35}px`, color: style.textColor }}
                >
                  {data.basics.fullName || 'Your Name'}
                </h1>
                {data.basics.jobTitle && (
                  <div
                    className="font-semibold mt-0.5"
                    style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.primaryColor }}
                  >
                    {data.basics.jobTitle}
                  </div>
                )}
              </div>
              {summaryVisible && (
                <div
                  className="px-6 py-4"
                  style={{
                    backgroundColor: style.primaryColor,
                    color: getLuminance(style.primaryColor) < 155 ? '#FFFFFF' : '#0F172A',
                  }}
                >
                  <div className="text-[0.82em] font-bold uppercase tracking-wider mb-1 opacity-85">
                    {getSectionLabel(data, 'summary')}
                  </div>
                  <p style={{ lineHeight: style.lineHeight }}>
                    {data.basics.summary || 'Add your professional summary in the editor panel.'}
                  </p>
                </div>
              )}
              <div style={{ padding: `20px ${marginPx}px` }}>
                {renderDraggableZone(mainWithoutSummary, 'main', false)}
              </div>
            </main>
            <aside
              className="p-5 flex flex-col gap-5"
              style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
            >
              {hasPhoto && (
                <div className="flex justify-center pt-1">{renderPhotoNode(isSidebarDark, false, 100)}</div>
              )}
              <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                {renderSectionHeading('Personal Details', true, 0)}
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
              </div>
              {renderDraggableZone(visibleSidebar, 'sidebar', true)}
            </aside>
          </div>
        </div>
      );
    }

    // 37. SOLID DARK LEFT RAIL + RIGHT FULL-BLEED TINTED NAME BAND (Varun Desai)
    if (style.layoutType === 'navy-rail-split-band') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && <div className="flex justify-center">{renderPhotoNode(isSidebarDark, false, 96)}</div>}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {renderSectionHeading('Personal Details', true, 0)}
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', true)}
          </aside>
          <main className="flex flex-col min-w-0">
            <header
              className="px-6 py-7"
              style={{ backgroundColor: style.accentTint, borderBottom: `2px solid ${style.borderColor}` }}
            >
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.35}px`, color: style.textColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-medium mt-1" style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.primaryColor }}>
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            <div style={{ padding: `20px ${marginPx}px` }}>
              {renderDraggableZone(visibleMain, 'main', false)}
            </div>
          </main>
        </div>
      );
    }

    // 38. DARK LEFT RAIL + CIRCLED NUMBERED BADGES RIGHT (Aditya Verma)
    if (style.layoutType === 'circled-badge-timeline') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && <div className="flex justify-center">{renderPhotoNode(isSidebarDark, false, 88)}</div>}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {renderSectionHeading('Personal Details', true, 0)}
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', true)}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <header className="pb-4 mb-5" style={{ borderBottom: `1.5px solid ${style.borderColor}` }}>
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.3}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-semibold uppercase tracking-[0.08em] mt-0.5"
                  style={{ fontSize: `${fontSizePx * 0.94}px`, color: style.mutedColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            {renderDraggableZone(visibleMain, 'main', false, { circledNum: true })}
          </main>
        </div>
      );
    }

    // 39. DEEP COLOR RAIL + CONTINUOUS HOLLOW RING TIMELINE SPINE RIGHT (Neha Choudhary)
    if (style.layoutType === 'timeline-dot-rail') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="p-5 flex flex-col gap-4"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && <div className="flex justify-center">{renderPhotoNode(isSidebarDark, false, 86)}</div>}
            <div className="text-center">
              <h1
                className="font-bold leading-tight"
                style={{ fontSize: `${fontSizePx * 1.6}px`, color: isSidebarDark ? '#FFFFFF' : style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="text-[0.86em] opacity-90 mt-0.5">{data.basics.jobTitle}</div>
              )}
            </div>
            <div className="space-y-1.5 pt-2" style={{ fontSize: `${fontSizePx * 0.79}px`, borderTop: `1px solid ${isSidebarDark ? 'rgba(255,255,255,0.22)' : style.borderColor}` }}>
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', true)}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            {renderDraggableZone(visibleMain, 'main', false, { hollowDotSpine: true })}
          </main>
        </div>
      );
    }

    // 40. SWISS ROW LABELS + SOLID DARK PILL DATE BADGES (Rahul Kapoor / Manish Yadav)
    if (style.layoutType === 'swiss-label-pills') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header className="pb-4 mb-5">
            <div className="flex items-start justify-between gap-5 pb-3" style={{ borderBottom: `2px solid ${style.primaryColor}` }}>
              <div className="min-w-0">
                <h1
                  className="font-black uppercase tracking-tight leading-tight"
                  style={{ fontSize: `${fontSizePx * 2.35}px`, color: style.primaryColor }}
                >
                  {data.basics.fullName || 'Your Name'}
                </h1>
                {data.basics.jobTitle && (
                  <div
                    className="font-semibold uppercase tracking-[0.08em] mt-1"
                    style={{ fontSize: `${fontSizePx * 0.94}px`, color: style.mutedColor }}
                  >
                    {data.basics.jobTitle}
                  </div>
                )}
              </div>
              {hasPhoto && renderPhotoNode(false, false, 78)}
            </div>
            <div
              className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1"
              style={{ fontSize: `${fontSizePx * 0.8}px` }}
            >
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
          </header>
          {renderDraggableZone(visibleMain, 'main', false, { swiss: true })}
        </div>
      );
    }

    // 41. DIAGONAL HATCHED DARK SIDEBAR + 2-LINE STACKED NAME IN RAIL (Arjun Mehta)
    if (style.layoutType === 'hatched-dark-sidebar') {
      const nameParts = (data.basics.fullName || 'Your Name').trim().split(/\s+/);
      const firstLine = nameParts.slice(0, Math.ceil(nameParts.length / 2)).join(' ');
      const secondLine = nameParts.slice(Math.ceil(nameParts.length / 2)).join(' ');
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="relative overflow-hidden p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            <svg
              aria-hidden="true"
              className="absolute inset-0 w-full h-full pointer-events-none opacity-15"
            >
              <defs>
                <pattern id={hatchPatternId} width="12" height="12" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                  <line x1="0" y1="0" x2="0" y2="12" stroke="#FFFFFF" strokeWidth="1.5" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill={`url(#${hatchPatternId})`} />
            </svg>
            <div className="relative z-10 flex flex-col gap-4">
              {hasPhoto && <div className="flex justify-center">{renderPhotoNode(true, false, 88)}</div>}
              <div>
                <h1
                  className="font-bold leading-[1.08]"
                  style={{ fontSize: `${fontSizePx * 2.15}px`, color: isSidebarDark ? '#FFFFFF' : style.primaryColor }}
                >
                  <div>{firstLine}</div>
                  {secondLine && <div>{secondLine}</div>}
                </h1>
                {data.basics.jobTitle && (
                  <div className="mt-1.5 text-[0.82em] uppercase tracking-[0.08em] opacity-85">
                    {data.basics.jobTitle}
                  </div>
                )}
              </div>
              {renderDraggableZone(visibleSidebar, 'sidebar', true)}
            </div>
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <div
              className="grid grid-cols-2 gap-x-4 gap-y-1.5 pb-4 mb-5"
              style={{ borderBottom: `1.5px solid ${style.borderColor}`, fontSize: `${fontSizePx * 0.8}px` }}
            >
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
        </div>
      );
    }

    // 42. NAVY CAREER MILESTONES TIMELINE SIDEBAR + CLEAN WHITE MAIN (Meera Krishnan)
    if (style.layoutType === 'navy-timeline-sidebar') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${Math.min(34, sidebarW)}% 1fr`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && <div className="flex justify-center">{renderPhotoNode(isSidebarDark, false, 92)}</div>}
            <div className="space-y-2.5 pt-2" style={{ borderTop: `1px solid ${isSidebarDark ? 'rgba(255,255,255,0.22)' : style.borderColor}` }}>
              <div className="text-[0.84em] font-bold uppercase tracking-wider opacity-90">
                Career Timeline
              </div>
              <div className="space-y-2.5 relative pl-3.5">
                <div
                  aria-hidden="true"
                  className="absolute left-[4px] top-1 bottom-1 w-[1.5px]"
                  style={{ backgroundColor: isSidebarDark ? 'rgba(255,255,255,0.35)' : style.borderColor }}
                />
                {data.experience.map((exp) => (
                  <div key={exp.id} className="relative text-[0.8em]">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[13px] top-1 w-2 h-2 rounded-full"
                      style={{ backgroundColor: isSidebarDark ? '#FFFFFF' : style.primaryColor }}
                    />
                    <div className="font-bold leading-tight">{exp.company || exp.role}</div>
                    <div className="opacity-80 text-[0.9em] tabular-nums">
                      {exp.startDate} – {exp.current ? 'Present' : exp.endDate}
                    </div>
                  </div>
                ))}
                {data.education.map((edu) => (
                  <div key={edu.id} className="relative text-[0.8em]">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[13px] top-1 w-2 h-2 rounded-full opacity-70"
                      style={{ backgroundColor: isSidebarDark ? '#FFFFFF' : style.primaryColor }}
                    />
                    <div className="font-semibold leading-tight">{edu.school || edu.degree}</div>
                    <div className="opacity-75 text-[0.9em] tabular-nums">
                      {edu.startDate} – {edu.endDate}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', true)}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <header className="pb-4 mb-5" style={{ borderBottom: `1.5px solid ${style.borderColor}` }}>
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.25}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-medium mt-0.5" style={{ fontSize: `${fontSizePx * 1.06}px`, color: style.mutedColor }}>
                  {data.basics.jobTitle}
                </div>
              )}
              <div
                className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1"
                style={{ fontSize: `${fontSizePx * 0.81}px` }}
              >
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
            </header>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
        </div>
      );
    }

    // 43. BRIGHT VIBRANT SIDEBAR CARD + 5-STAR SKILLS + VERTICAL RULE MAIN (Tanya Sethi)
    if (style.layoutType === 'yellow-star-sidebar') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="p-5 flex flex-col gap-4"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && (
              <div className="flex justify-center pt-1">{renderPhotoNode(isSidebarDark, false, 88)}</div>
            )}
            <div className="text-center pb-2" style={{ borderBottom: `1px solid ${style.borderColor}` }}>
              <h1
                className="font-bold leading-tight"
                style={{ fontSize: `${fontSizePx * 1.7}px`, color: style.sidebarText }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="text-[0.88em] font-medium mt-0.5 opacity-85">{data.basics.jobTitle}</div>
              )}
            </div>
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.79}px` }}>
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', false)}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            {renderDraggableZone(visibleMain, 'main', false, { greenIconPill: true })}
          </main>
        </div>
      );
    }

    // 44. CONCENTRIC PHOTO RING ARCS LEFT + SOFT ICE-TINTED RIGHT RAIL (Nikhil Bhat)
    if (style.layoutType === 'sky-ring-right-rail') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${100 - sidebarW}% ${sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <main style={{ padding: `${marginPx}px` }}>
            <header className="text-center flex flex-col items-center pb-4 mb-5" style={{ borderBottom: `1.5px solid ${style.borderColor}` }}>
              {hasPhoto && (
                <div className="relative p-2.5 mb-2">
                  <svg
                    viewBox="0 0 116 116"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    aria-hidden="true"
                  >
                    <circle cx="58" cy="58" r="54" fill="none" stroke={style.primaryColor} strokeWidth="1.5" strokeDasharray="80 35" />
                    <circle cx="58" cy="58" r="49" fill="none" stroke={style.borderColor} strokeWidth="1" />
                  </svg>
                  <div className="relative z-10">{renderPhotoNode(false, false, 86)}</div>
                </div>
              )}
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.1}px`, color: style.textColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-medium mt-0.5" style={{ fontSize: `${fontSizePx * 1.02}px`, color: style.primaryColor }}>
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            {renderDraggableZone(visibleMain, 'main', false)}
          </main>
          <aside
            className="p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.accentTint, color: style.textColor, borderLeft: `1px solid ${style.borderColor}` }}
          >
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {renderCustomLayoutHeading('Address', false, 0, { diamondStar: true })}
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', false, { diamondStar: true })}
          </aside>
        </div>
      );
    }

    // 45. DIAGONAL AMBER CORNER + CHARCOAL RAIL + BOLD RIGHT HEADERS (Mohit Khanna)
    if (style.layoutType === 'amber-corner-charcoal') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="relative overflow-hidden flex flex-col"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            <div className="relative h-40 overflow-hidden">
              <svg viewBox="0 0 260 160" preserveAspectRatio="none" className="w-full h-full block" aria-hidden="true">
                <polygon points="0,0 260,0 0,145" fill={style.secondaryColor || style.primaryColor} />
                <polygon points="0,0 195,0 0,115" fill={style.primaryColor} />
              </svg>
              {hasPhoto && (
                <div className="absolute inset-0 flex items-center justify-center pt-2">
                  <div className="p-1 rounded-full bg-white shadow-md">
                    {renderPhotoNode(false, false, 94)}
                  </div>
                </div>
              )}
            </div>
            <div className="p-5 flex-1 flex flex-col gap-5">
              <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                {renderSectionHeading('Personal Details', true, 0)}
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: true }))}
              </div>
              {renderDraggableZone(visibleSidebar, 'sidebar', true)}
            </div>
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <header className="pb-4 mb-5" style={{ borderBottom: `2px solid ${style.primaryColor}` }}>
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.35}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-semibold mt-0.5" style={{ fontSize: `${fontSizePx * 1.08}px`, color: style.mutedColor }}>
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            {renderDraggableZone(visibleMain, 'main', false, { pillHeading: true })}
          </main>
        </div>
      );
    }

    // 46. STACKED ACCENT NAME + SWISS LABELS + CIRCULAR SVG PROGRESS SKILL RINGS (Nandini Pillai)
    if (style.layoutType === 'orange-radial-skills') {
      const nameParts = (data.basics.fullName || 'Your Name').trim().split(/\s+/);
      const firstLine = nameParts.slice(0, Math.ceil(nameParts.length / 2)).join(' ');
      const secondLine = nameParts.slice(Math.ceil(nameParts.length / 2)).join(' ');
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header className="grid items-center gap-4 pb-5 mb-4" style={{ gridTemplateColumns: '1fr auto auto' }}>
            <h1
              className="font-extrabold uppercase leading-[1.02] tracking-tight"
              style={{ fontSize: `${fontSizePx * 2.4}px`, color: style.primaryColor }}
            >
              <div>{firstLine}</div>
              {secondLine && <div>{secondLine}</div>}
            </h1>
            <div className="space-y-1 text-[0.78em] pr-2" style={{ color: style.mutedColor }}>
              {data.basics.jobTitle && (
                <div className="font-bold" style={{ color: style.textColor }}>{data.basics.jobTitle}</div>
              )}
              {contactItems.slice(0, 4).map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
            {hasPhoto && renderPhotoNode(false, false, 84)}
          </header>
          {renderDraggableZone(visibleMain, 'main', false, { swiss: true })}
        </div>
      );
    }

    // 47. GEOMETRIC PIXEL CORNER SIDEBAR + DOTTED DIVIDERS (Priya Nair)
    if (style.layoutType === 'emerald-pixel-sidebar') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside
            className="relative p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && (
              <div className="relative pt-2 pl-2">
                <div
                  aria-hidden="true"
                  className="absolute top-0 left-0 w-14 h-14 opacity-35"
                  style={{
                    backgroundImage: 'radial-gradient(#FFFFFF 2px, transparent 2px)',
                    backgroundSize: '8px 8px',
                  }}
                />
                <div className="relative z-10">{renderPhotoNode(true, false, 96)}</div>
              </div>
            )}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {renderCustomLayoutHeading('Personal Details', true, 0, { dottedHeading: true })}
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', true, { dottedHeading: true })}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <header className="pb-4 mb-5" style={{ borderBottom: `2px dotted ${style.primaryColor}` }}>
              <h1
                className="font-extrabold uppercase tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.35}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-semibold mt-0.5" style={{ fontSize: `${fontSizePx * 1.06}px`, color: style.textColor }}>
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            {renderDraggableZone(visibleMain, 'main', false, { dottedHeading: true })}
          </main>
        </div>
      );
    }

    // 48. WAVE & GEOMETRIC STARBURST HEADER + BORDERED NAMEPLATE (Ananya Iyer)
    if (style.layoutType === 'wave-starburst-header') {
      return (
        <div style={{ minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="relative overflow-hidden"
            style={{
              padding: `${Math.max(20, Math.round(marginPx * 0.75))}px ${marginPx}px 18px`,
              borderBottom: `1.5px solid ${style.primaryColor}`,
            }}
          >
            <svg
              viewBox="0 0 794 76"
              className="absolute top-0 left-0 w-full h-20 pointer-events-none opacity-25"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M0,18 Q180,52 380,22 T794,30" fill="none" stroke={style.primaryColor} strokeWidth="2" />
              <path d="M0,34 Q210,64 410,32 T794,44" fill="none" stroke={style.secondaryColor} strokeWidth="1.5" />
            </svg>
            <svg
              viewBox="0 0 48 48"
              className="absolute top-4 right-5 w-11 h-11 pointer-events-none"
              aria-hidden="true"
            >
              {[0, 45, 90, 135].map((deg) => (
                <line
                  key={deg}
                  x1="24"
                  y1="4"
                  x2="24"
                  y2="44"
                  stroke={style.primaryColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  transform={`rotate(${deg} 24 24)`}
                />
              ))}
            </svg>
            <div className="relative z-10 flex items-center gap-5">
              {hasPhoto && (
                <div className="p-1 bg-white" style={{ border: `2px solid ${style.primaryColor}` }}>
                  {renderPhotoNode(false, false, 88)}
                </div>
              )}
              <div
                className="flex-1 bg-white/95 px-5 py-3.5"
                style={{ border: `1.5px solid ${style.primaryColor}` }}
              >
                <h1
                  className="font-bold tracking-tight leading-tight"
                  style={{ fontSize: `${fontSizePx * 2.2}px`, color: style.textColor }}
                >
                  {data.basics.fullName || 'Your Name'}
                </h1>
                {data.basics.jobTitle && (
                  <div
                    className="font-semibold uppercase tracking-[0.08em] mt-0.5"
                    style={{ fontSize: `${fontSizePx * 0.92}px`, color: style.primaryColor }}
                  >
                    {data.basics.jobTitle}
                  </div>
                )}
              </div>
            </div>
          </header>
          <div
            className="grid items-start gap-6"
            style={{
              padding: `20px ${marginPx}px ${marginPx}px`,
              gridTemplateColumns: `${sidebarW}% 1fr`,
            }}
          >
            <aside className="min-w-0 pr-4 space-y-4" style={{ borderRight: `1px solid ${style.borderColor}` }}>
              <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                {renderSectionHeading('Personal Details', false, 0)}
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
            <main className="min-w-0">{renderDraggableZone(visibleMain, 'main', false)}</main>
          </div>
        </div>
      );
    }

    // 49. ROUNDED DARK HERO BANNER + SOLID PILL SECTION TAGS + SEGMENTED METERS (Yash Thakur / Diya Arora)
    if (style.layoutType === 'dark-pill-hero') {
      const heroOnDark = getLuminance(style.primaryColor) < 165;
      const heroInk = heroOnDark ? '#FFFFFF' : '#0F172A';
      return (
        <div style={{ padding: `${Math.max(18, Math.round(marginPx * 0.65))}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header
            className="rounded-xl px-6 py-5 mb-5 flex items-center justify-between gap-5"
            style={{ backgroundColor: style.primaryColor, color: heroInk }}
          >
            <div className="min-w-0">
              <h1 className="font-bold tracking-tight leading-tight" style={{ fontSize: `${fontSizePx * 2.2}px`, color: heroInk }}>
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-medium mt-0.5 opacity-90" style={{ fontSize: `${fontSizePx * 1.06}px` }}>
                  {data.basics.jobTitle}
                </div>
              )}
            </div>
            {hasPhoto && renderPhotoNode(heroOnDark, false, 78)}
          </header>
          <div className="grid items-start gap-6" style={{ gridTemplateColumns: `${sidebarW}% 1fr` }}>
            <aside className="min-w-0 space-y-4">
              <div>
                <div className="mb-2">
                  <span
                    className="inline-block px-3 py-0.5 rounded-[4px] font-bold uppercase tracking-wider"
                    style={{ fontSize: `${fontSizePx * 0.86}px`, backgroundColor: style.primaryColor, color: heroInk }}
                  >
                    Personal Details
                  </span>
                </div>
                <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                  {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
                </div>
              </div>
              {renderDraggableZone(visibleSidebar, 'sidebar', false, { pillHeading: true })}
            </aside>
            <main className="min-w-0">
              {renderDraggableZone(visibleMain, 'main', false, { pillHeading: true })}
            </main>
          </div>
        </div>
      );
    }

    // 50. GREEN HALO PHOTO + COLORED ICON PILL SECTION BARS (Rohan Sharma / Devansh)
    if (style.layoutType === 'emerald-pill-sidebar') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside className="p-5 flex flex-col gap-5" style={{ borderRight: `1px solid ${style.borderColor}` }}>
            {hasPhoto && (
              <div className="flex justify-center">
                <div
                  className="p-2.5 rounded-full"
                  style={{ backgroundColor: style.accentTint }}
                >
                  {renderPhotoNode(false, false, 88)}
                </div>
              </div>
            )}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {renderSectionHeading('Personal Details', false, 0)}
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', false)}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <header className="pb-4 mb-5">
              <h1
                className="font-light tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.4}px`, color: style.textColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div
                  className="font-semibold uppercase tracking-[0.08em] mt-0.5"
                  style={{ fontSize: `${fontSizePx * 0.94}px`, color: style.primaryColor }}
                >
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            {renderDraggableZone(visibleMain, 'main', false, { greenIconPill: true })}
          </main>
        </div>
      );
    }

    // 51. ORGANIC PASTEL BLOB PORTRAIT + CLEAN 2-COLUMN SPLIT (Saurabh Tiwari)
    if (style.layoutType === 'pastel-blob-clean') {
      return (
        <div style={{ padding: `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
          <header className="flex items-start justify-between gap-6 pb-4 mb-5" style={{ borderBottom: `1.5px solid ${style.borderColor}` }}>
            <div className="min-w-0 flex-1">
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.25}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-semibold mt-0.5" style={{ fontSize: `${fontSizePx * 1.05}px`, color: style.textColor }}>
                  {data.basics.jobTitle}
                </div>
              )}
              {data.basics.summary && (
                <p className="mt-2 text-[0.9em]" style={{ color: style.mutedColor, lineHeight: style.lineHeight }}>
                  {data.basics.summary}
                </p>
              )}
            </div>
            {hasPhoto && (
              <div className="relative shrink-0 p-3">
                <svg viewBox="0 0 120 120" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                  <path
                    d="M24,18 C52,2 96,10 108,42 C118,74 96,110 62,114 C28,118 8,92 12,56 C15,34 12,24 24,18 Z"
                    fill={style.accentTint}
                  />
                  <circle cx="14" cy="98" r="3" fill={style.primaryColor} opacity="0.45" />
                  <text x="98" y="22" fontSize="14" fontWeight="bold" fill={style.primaryColor} opacity="0.5">+</text>
                </svg>
                <div className="relative z-10">{renderPhotoNode(false, false, 84)}</div>
              </div>
            )}
          </header>
          <div className="grid items-start gap-6" style={{ gridTemplateColumns: `1fr ${sidebarW}%` }}>
            <main className="min-w-0">
              {renderDraggableZone(visibleMain.filter((s) => s !== 'summary'), 'main', false)}
            </main>
            <aside className="min-w-0 space-y-4">
              <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
                {renderSectionHeading('Personal Details', false, 0)}
                {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
              </div>
              {renderDraggableZone(visibleSidebar, 'sidebar', false)}
            </aside>
          </div>
        </div>
      );
    }

    // 52. MINIMAL 4-POINT SPARKLE ACCENT 2-COLUMN (Simran Kaur)
    if (style.layoutType === 'diamond-star-clean') {
      return (
        <div
          className="grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <aside className="p-5 flex flex-col gap-5" style={{ borderRight: `1px solid ${style.borderColor}` }}>
            {hasPhoto && <div className="flex justify-center">{renderPhotoNode(false, false, 88)}</div>}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {renderCustomLayoutHeading('Personal Details', false, 0, { diamondStar: true })}
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: false }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', false, { diamondStar: true })}
          </aside>
          <main style={{ padding: `${marginPx}px` }}>
            <header className="pb-4 mb-5">
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.35}px`, color: style.textColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-semibold mt-0.5" style={{ fontSize: `${fontSizePx * 1.06}px`, color: style.primaryColor }}>
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            {renderDraggableZone(visibleMain, 'main', false, { diamondStar: true })}
          </main>
        </div>
      );
    }

    // 53. DARK TEAL LEFT RAIL + ANGLED CORNER WEDGE + BOXED ICONS (Naveen Prasad)
    if (style.layoutType === 'navy-diagonal-edge') {
      return (
        <div
          className="relative overflow-hidden grid items-stretch"
          style={{ gridTemplateColumns: `${sidebarW}% ${100 - sidebarW}%`, minHeight: `${pageMinHeightPx}px` }}
        >
          <svg
            viewBox="0 0 180 140"
            className="absolute top-0 right-0 w-36 h-28 pointer-events-none"
            aria-hidden="true"
          >
            <polygon points="35,0 180,0 180,140" fill={style.primaryColor} opacity="0.16" />
            <polygon points="95,0 180,0 180,85" fill={style.primaryColor} />
          </svg>
          <aside
            className="p-5 flex flex-col gap-5"
            style={{ backgroundColor: style.sidebarBg, color: style.sidebarText }}
          >
            {hasPhoto && <div className="flex justify-center">{renderPhotoNode(isSidebarDark, false, 88)}</div>}
            <div className="space-y-1.5" style={{ fontSize: `${fontSizePx * 0.8}px` }}>
              {renderSectionHeading('Personal Details', true, 0)}
              {contactItems.map((c, idx) => renderContactItem(c, idx, { onDark: isSidebarDark }))}
            </div>
            {renderDraggableZone(visibleSidebar, 'sidebar', true)}
          </aside>
          <main className="relative z-10" style={{ padding: `${marginPx}px` }}>
            <header className="pb-4 mb-5 pr-20" style={{ borderBottom: `1.5px solid ${style.borderColor}` }}>
              <h1
                className="font-bold tracking-tight leading-tight"
                style={{ fontSize: `${fontSizePx * 2.25}px`, color: style.primaryColor }}
              >
                {data.basics.fullName || 'Your Name'}
              </h1>
              {data.basics.jobTitle && (
                <div className="font-medium mt-0.5" style={{ fontSize: `${fontSizePx * 1.06}px`, color: style.textColor }}>
                  {data.basics.jobTitle}
                </div>
              )}
            </header>
            {renderDraggableZone(visibleMain, 'main', false, { boxedIcon: true })}
          </main>
        </div>
      );
    }

    // 54–56. CLASSIC SINGLE, SIDEBAR-LEFT, SIDEBAR-RIGHT
    if (isBanner) {
      return (
        <>
          {standardHeaderNode}
          {isTwoCol ? (
            <div
              className="grid items-stretch"
              style={{
                gridTemplateColumns:
                  style.layoutType === 'sidebar-left'
                    ? `${sidebarW}% ${100 - sidebarW}%`
                    : `${100 - sidebarW}% ${sidebarW}%`,
                minHeight: `${pageMinHeightPx - 140}px`,
              }}
            >
              {style.layoutType === 'sidebar-left' ? (
                <>
                  <aside style={{ backgroundColor: style.sidebarBg, color: style.sidebarText, padding: `22px ${Math.round(marginPx * 0.65)}px` }}>
                    {hasPhoto && effectivePhotoPos === 'sidebar-top' && (
                      <div className="mb-4 flex justify-center">{renderPhotoNode(isSidebarDark)}</div>
                    )}
                    {renderDraggableZone(visibleSidebar, 'sidebar', true)}
                  </aside>
                  <main style={{ padding: `22px ${marginPx}px` }}>
                    {renderDraggableZone(visibleMain, 'main', false)}
                  </main>
                </>
              ) : (
                <>
                  <main style={{ padding: `22px ${marginPx}px` }}>
                    {renderDraggableZone(visibleMain, 'main', false)}
                  </main>
                  <aside style={{ backgroundColor: style.sidebarBg, color: style.sidebarText, padding: `22px ${Math.round(marginPx * 0.65)}px` }}>
                    {hasPhoto && effectivePhotoPos === 'sidebar-top' && (
                      <div className="mb-4 flex justify-center">{renderPhotoNode(isSidebarDark)}</div>
                    )}
                    {renderDraggableZone(visibleSidebar, 'sidebar', true)}
                  </aside>
                </>
              )}
            </div>
          ) : (
            <main style={{ padding: `22px ${marginPx}px` }}>
              {renderDraggableZone(visibleMain, 'main', false)}
            </main>
          )}
        </>
      );
    }

    return (
      <div style={{ padding: isTwoCol ? 0 : `${marginPx}px`, minHeight: `${pageMinHeightPx}px` }}>
        {isTwoCol ? (
          <div
            className="grid items-stretch"
            style={{
              gridTemplateColumns:
                style.layoutType === 'sidebar-left'
                  ? `${sidebarW}% ${100 - sidebarW}%`
                  : `${100 - sidebarW}% ${sidebarW}%`,
              minHeight: `${pageMinHeightPx}px`,
            }}
          >
            {style.layoutType === 'sidebar-left' ? (
              <>
                <aside style={{ backgroundColor: style.sidebarBg, color: style.sidebarText, padding: `${marginPx}px ${Math.round(marginPx * 0.65)}px` }}>
                  {hasPhoto && effectivePhotoPos === 'sidebar-top' && (
                    <div className="mb-4 flex justify-center">{renderPhotoNode(isSidebarDark)}</div>
                  )}
                  {renderDraggableZone(visibleSidebar, 'sidebar', true)}
                </aside>
                <main style={{ padding: `${marginPx}px` }}>
                  <div className="mb-5">{standardHeaderNode}</div>
                  {renderDraggableZone(visibleMain, 'main', false)}
                </main>
              </>
            ) : (
              <>
                <main style={{ padding: `${marginPx}px` }}>
                  <div className="mb-5">{standardHeaderNode}</div>
                  {renderDraggableZone(visibleMain, 'main', false)}
                </main>
                <aside style={{ backgroundColor: style.sidebarBg, color: style.sidebarText, padding: `${marginPx}px ${Math.round(marginPx * 0.65)}px` }}>
                  {hasPhoto && effectivePhotoPos === 'sidebar-top' && (
                    <div className="mb-4 flex justify-center">{renderPhotoNode(isSidebarDark)}</div>
                  )}
                  {renderDraggableZone(visibleSidebar, 'sidebar', true)}
                </aside>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="mb-5">{standardHeaderNode}</div>
            {renderDraggableZone(visibleMain, 'main', false)}
          </>
        )}
      </div>
    );
  };

  return (
    <div
      className={previewOnly ? 'origin-top-left' : 'flex justify-center print:block'}
      style={{
        transform: `scale(${zoom})`,
        transformOrigin: previewOnly ? 'top left' : 'top center',
        width: previewOnly ? `${pageWidthPx}px` : undefined,
      }}
    >
      <article
        id={previewOnly ? undefined : 'resume-print-sheet'}
        className={`${previewOnly ? '' : 'doc-page-shadow print:shadow-none'} relative bg-white overflow-hidden`}
        style={{
          width: `${pageWidthPx}px`,
          minHeight: `${pageMinHeightPx}px`,
          fontFamily: fontMeta.cssFamily,
          fontSize: `${fontSizePx}px`,
          color: style.textColor,
          lineHeight: style.lineHeight,
          pointerEvents: previewOnly ? 'none' : undefined,
          userSelect: previewOnly ? 'none' : undefined,
        }}
      >
        {renderPageContent()}
        {renderQrBadge()}
      </article>
    </div>
  );
};
