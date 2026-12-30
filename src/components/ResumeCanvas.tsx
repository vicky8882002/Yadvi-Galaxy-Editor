import React, { useState } from 'react';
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
import { RESUME_FONT_OPTIONS } from '../data/resumeFormats';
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
  selectedSection: ResumeSectionId | null;
  onSelectSection: (sectionId: ResumeSectionId) => void;
  onMoveSection: (
    sectionId: ResumeSectionId,
    targetZone: ResumeDropZone,
    targetIndex: number
  ) => void;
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

export const ResumeCanvas: React.FC<ResumeCanvasProps> = ({
  data,
  layout,
  style,
  zoom,
  selectedSection,
  onSelectSection,
  onMoveSection,
}) => {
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
  const isTwoCol = style.layoutType !== 'single';
  const bulletGlyph = getBulletGlyph(style.bulletStyle);

  // Page size in px at 96dpi (A4: 794x1123, Letter: 816x1056)
  const pageWidthPx = style.paperSize === 'letter' ? 816 : 794;
  const pageMinHeightPx = style.paperSize === 'letter' ? 1056 : 1123;
  const marginPx = Math.round(style.marginMm * 3.1);
  const fontSizePx = style.fontSizePt * 1.32;

  const isHidden = (id: ResumeSectionId) => layout.hiddenSections.includes(id);

  const visibleMain = (
    isTwoCol
      ? layout.mainOrder
      : [...layout.mainOrder, ...layout.sidebarOrder].filter(
          (id, idx, arr) => arr.indexOf(id) === idx
        )
  ).filter((id) => !isHidden(id));

  const visibleSidebar = isTwoCol ? layout.sidebarOrder.filter((id) => !isHidden(id)) : [];

  const handleDragStart = (e: React.DragEvent, id: ResumeSectionId) => {
    setDraggingId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDropTarget(null);
  };

  const handleDragOverItem = (
    e: React.DragEvent,
    zone: ResumeDropZone,
    index: number
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const insertIdx = e.clientY > midY ? index + 1 : index;
    setDropTarget({ zone, index: insertIdx });
  };

  const handleDropOnZone = (
    e: React.DragEvent,
    zone: ResumeDropZone,
    fallbackIndex: number
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rawId = (e.dataTransfer.getData('text/plain') || draggingId) as ResumeSectionId | null;
    if (!rawId) return;
    const targetIdx = dropTarget && dropTarget.zone === zone ? dropTarget.index : fallbackIndex;
    onMoveSection(rawId, zone, targetIdx);
    setDraggingId(null);
    setDropTarget(null);
  };

  const renderSectionHeading = (label: string, inSidebar: boolean) => {
    const color = inSidebar && isSidebarDark ? '#FFFFFF' : style.primaryColor;
    const ruleColor =
      inSidebar && isSidebarDark ? 'rgba(255,255,255,0.28)' : style.borderColor;
    const size = Math.max(11, fontSizePx * 1.03);

    if (style.sectionStyle === 'filled-bar') {
      return (
        <div
          className="px-2 py-1 mb-2 font-bold uppercase tracking-wider rounded-[2px]"
          style={{
            fontSize: `${size}px`,
            color,
            backgroundColor:
              inSidebar && isSidebarDark ? 'rgba(255,255,255,0.12)' : style.accentTint,
          }}
        >
          {label}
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

  const renderSectionBody = (secId: ResumeSectionId, inSidebar: boolean) => {
    const bodyColor = inSidebar ? style.sidebarText : style.textColor;
    const mutedColor =
      inSidebar && isSidebarDark ? 'rgba(241,245,249,0.78)' : style.mutedColor;
    const accentColor = inSidebar && isSidebarDark ? '#FFFFFF' : style.primaryColor;
    const chipBg =
      inSidebar && isSidebarDark ? 'rgba(255,255,255,0.14)' : style.accentTint;
    const chipBorder =
      inSidebar && isSidebarDark ? 'rgba(255,255,255,0.28)' : style.borderColor;

    if (secId === 'summary') {
      return (
        <p style={{ color: bodyColor, lineHeight: style.lineHeight }}>
          {data.basics.summary || 'Add your professional summary in the editor panel.'}
        </p>
      );
    }

    if (secId === 'experience') {
      return (
        <div className="space-y-2.5">
          {data.experience.map((exp) => (
            <div key={exp.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="font-bold" style={{ color: bodyColor }}>
                  {exp.role}
                </span>
                <span
                  className="text-[0.88em] tabular-nums"
                  style={{ color: mutedColor }}
                >
                  {exp.startDate} – {exp.current ? 'Present' : exp.endDate}
                </span>
              </div>
              <div className="text-[0.92em] font-medium" style={{ color: mutedColor }}>
                {exp.company && (() => {
                  const href = normalizeSafeHref(exp.companyUrl || '', 'url');
                  return href ? (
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
                <div className="flex flex-wrap gap-1.5">
                  {g.items.filter(Boolean).map((item, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded text-[0.86em] font-medium"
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
                <div className="flex items-center justify-between gap-2 text-[0.9em]">
                  <span className="font-semibold" style={{ color: bodyColor }}>
                    {g.category || g.items.slice(0, 2).join(', ')}
                  </span>
                  <span className="text-[0.82em] tabular-nums" style={{ color: mutedColor }}>
                    {g.level}/5
                  </span>
                </div>
                <div
                  className="h-1.5 rounded-full overflow-hidden mt-1"
                  style={{
                    backgroundColor:
                      inSidebar && isSidebarDark ? 'rgba(255,255,255,0.18)' : style.borderColor,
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
                  <div className="text-[0.84em] mt-0.5" style={{ color: mutedColor }}>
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
                  <span className="font-semibold text-[0.92em]" style={{ color: bodyColor }}>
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
                                ? 'rgba(255,255,255,0.22)'
                                : style.borderColor,
                        }}
                      />
                    ))}
                  </span>
                </div>
                <div className="text-[0.84em]" style={{ color: mutedColor }}>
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
                      {' '}
                      · {p.role}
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
                  <div className="text-[0.86em]" style={{ color: accentColor }}>
                    {href ? (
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
                      p.link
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
                  {credHref ? (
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
                <div className="text-[0.86em]" style={{ color: mutedColor }}>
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
      return (
        <div className="space-y-1">
          {data.languages.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-2 text-[0.92em]">
              <span className="font-semibold" style={{ color: bodyColor }}>
                {l.name}
              </span>
              <span className="text-[0.86em]" style={{ color: mutedColor }}>
                {l.proficiency}
              </span>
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
                <div className="text-[0.86em]" style={{ color: mutedColor }}>
                  {a.issuer}
                </div>
              )}
              {a.description && (
                <div className="text-[0.88em]" style={{ color: bodyColor }}>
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
                <div className="text-[0.86em]" style={{ color: mutedColor }}>
                  {it.subtitle}
                </div>
              )}
              {it.details && (
                <div className="text-[0.88em]" style={{ color: bodyColor }}>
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

  const renderDraggableZone = (
    items: ResumeSectionId[],
    zone: ResumeDropZone,
    inSidebar: boolean
  ) => {
    const isDropZoneEnd =
      dropTarget?.zone === zone && dropTarget.index >= items.length;
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (items.length === 0) {
            setDropTarget({ zone, index: 0 });
          }
        }}
        onDrop={(e) => handleDropOnZone(e, zone, items.length)}
        className="flex flex-col min-h-[140px]"
        style={{ gap: `${style.sectionGapPx}px` }}
      >
        {items.length === 0 && (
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

        {items.map((secId, index) => {
          const isBeingDragged = draggingId === secId;
          const showTopLine =
            dropTarget?.zone === zone && dropTarget.index === index && draggingId !== secId;
          const isSelected = selectedSection === secId;

          return (
            <section
              key={secId}
              draggable
              onDragStart={(e) => handleDragStart(e, secId)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => handleDragOverItem(e, zone, index)}
              onDrop={(e) => handleDropOnZone(e, zone, index)}
              onClick={() => onSelectSection(secId)}
              className={`group relative rounded-md transition-opacity cursor-pointer ${
                isBeingDragged ? 'opacity-40' : 'opacity-100'
              } ${
                isSelected
                  ? 'ring-2 ring-rose-500/40 print:ring-0'
                  : 'hover:ring-1 hover:ring-slate-400/40 print:hover:ring-0'
              }`}
              title={`Drag to reorder "${getSectionLabel(data, secId)}" or click to edit`}
            >
              {showTopLine && (
                <div
                  className="print:hidden absolute -top-2 left-0 right-0 h-[3px] rounded-full z-20"
                  style={{ backgroundColor: '#E11D48' }}
                />
              )}

              {/* Subtle Hover Drag Handle + Edit button (never printed) */}
              <div className="print:hidden opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity absolute -top-2.5 right-1 flex items-center gap-0.5 rounded-md border border-slate-300 bg-white text-slate-700 shadow-sm px-1 py-0.5 z-10">
                <span className="cursor-grab active:cursor-grabbing p-0.5" title="Drag section">
                  <GripVertical className="w-3 h-3" />
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSection(secId);
                  }}
                  className="p-0.5 hover:text-rose-600 cursor-pointer"
                  title="Edit section"
                >
                  <Pencil className="w-2.5 h-2.5" />
                </button>
              </div>

              {renderSectionHeading(getSectionLabel(data, secId), inSidebar)}
              {renderSectionBody(secId, inSidebar)}
            </section>
          );
        })}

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
  const contactItems: Array<{ icon: React.ComponentType<{ className?: string }>; label: string; href: string | null }> = [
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
  const photoFocusY = Math.max(0, Math.min(100, style.photoFocusY ?? 25));

  const renderPhotoNode = (onDark: boolean) => {
    if (!hasPhoto) return null;
    const borderCol = onDark ? 'rgba(255,255,255,0.55)' : style.borderColor;
    if (photoClip.isFramed) {
      return (
        <div
          className="shrink-0 bg-white p-1.5 shadow-sm"
          style={{
            width: `${photoDims.width + 12}px`,
            height: `${photoDims.height + 12}px`,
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
          width: `${photoDims.width}px`,
          height: `${photoDims.height}px`,
          borderRadius: photoClip.borderRadius,
          clipPath: photoClip.clipPath,
          objectPosition: `50% ${photoFocusY}%`,
          border: photoShape === 'hexagon' ? undefined : `2px solid ${borderCol}`,
        }}
      />
    );
  };

  const renderContactItem = (
    c: { icon: React.ComponentType<{ className?: string }>; label: string; href: string | null },
    idx: number,
    alignRight = false
  ) => {
    const Icon = c.icon;
    const linkClass = style.underlineLinks !== false
      ? 'underline decoration-1 underline-offset-2'
      : 'hover:underline';
    const content = (
      <>
        {alignRight && <span className="truncate">{c.label}</span>}
        {style.showIcons && <Icon className="w-3 h-3 shrink-0 opacity-85" />}
        {!alignRight && <span className="truncate">{c.label}</span>}
      </>
    );
    if (c.href) {
      return (
        <a
          key={idx}
          href={c.href}
          target={c.href.startsWith('http') ? '_blank' : undefined}
          rel={c.href.startsWith('http') ? 'noopener noreferrer' : undefined}
          onClick={(e) => e.stopPropagation()}
          className={`inline-flex items-center gap-1 whitespace-nowrap max-w-full ${linkClass}`}
          style={{ color: isHeaderDark ? '#FFFFFF' : style.primaryColor }}
        >
          {content}
        </a>
      );
    }
    return (
      <span key={idx} className="inline-flex items-center gap-1 whitespace-nowrap max-w-full">
        {content}
      </span>
    );
  };

  const headerPhotoInLeft = hasPhoto && effectivePhotoPos === 'header-left';
  const headerPhotoInRight = hasPhoto && effectivePhotoPos === 'header-right';
  const headerPhotoInCenter = hasPhoto && effectivePhotoPos === 'center';

  const headerNode = (
    <header
      className={style.headerStyle === 'framed' ? 'p-4' : ''}
      style={{
        backgroundColor: isBanner ? style.headerBg : 'transparent',
        color: isBanner ? style.headerText : style.textColor,
        padding: isBanner ? `${Math.max(22, marginPx * 0.72)}px ${marginPx}px` : undefined,
        borderTop:
          style.headerStyle === 'accent-top' ? `6px solid ${style.primaryColor}` : undefined,
        border:
          style.headerStyle === 'framed' ? `1.5px solid ${style.primaryColor}` : undefined,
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
                  fontSize: `${fontSizePx * 1.15}px`,
                  color: isHeaderDark ? 'rgba(241,245,249,0.9)' : style.mutedColor,
                }}
              >
                {data.basics.jobTitle}
              </div>
            )}
          </div>
        </div>

        {headerPhotoInRight && !style.headerStyle.includes('split') && renderPhotoNode(isHeaderDark)}

        {style.headerStyle === 'split' && (
          <div className="flex items-center gap-3 shrink-0">
            <div
              className="text-right space-y-0.5 shrink-0 flex flex-col items-end"
              style={{
                fontSize: `${fontSizePx * 0.84}px`,
                color: isHeaderDark ? 'rgba(241,245,249,0.88)' : style.mutedColor,
              }}
            >
              {contactItems.map((c, idx) => renderContactItem(c, idx, true))}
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
          style={{
            fontSize: `${fontSizePx * 0.85}px`,
            color: isHeaderDark ? 'rgba(241,245,249,0.88)' : style.mutedColor,
          }}
        >
          {contactItems.map((c, idx) => renderContactItem(c, idx, false))}
        </div>
      )}
    </header>
  );

  const sidebarW = Math.max(26, Math.min(40, style.sidebarWidthPct));

  return (
    <div
      className="flex justify-center print:block"
      style={{
        transform: `scale(${zoom})`,
        transformOrigin: 'top center',
      }}
    >
      <article
        id="resume-print-sheet"
        className="doc-page-shadow print:shadow-none bg-white overflow-hidden"
        style={{
          width: `${pageWidthPx}px`,
          minHeight: `${pageMinHeightPx}px`,
          fontFamily: fontMeta.cssFamily,
          fontSize: `${fontSizePx}px`,
          color: style.textColor,
          lineHeight: style.lineHeight,
        }}
      >
        {isBanner ? (
          <>
            {headerNode}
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
                    <aside
                      style={{
                        backgroundColor: style.sidebarBg,
                        color: style.sidebarText,
                        padding: `22px ${Math.round(marginPx * 0.65)}px`,
                      }}
                    >
                      {hasPhoto && effectivePhotoPos === 'sidebar-top' && (
                        <div className="mb-4 flex justify-center">{renderPhotoNode(isSidebarDark)}</div>
                      )}
                      {renderDraggableZone(visibleSidebar, 'sidebar', true)}
                    </aside>
                    <main
                      style={{
                        padding: `22px ${marginPx}px`,
                      }}
                    >
                      {renderDraggableZone(visibleMain, 'main', false)}
                    </main>
                  </>
                ) : (
                  <>
                    <main
                      style={{
                        padding: `22px ${marginPx}px`,
                      }}
                    >
                      {renderDraggableZone(visibleMain, 'main', false)}
                    </main>
                    <aside
                      style={{
                        backgroundColor: style.sidebarBg,
                        color: style.sidebarText,
                        padding: `22px ${Math.round(marginPx * 0.65)}px`,
                      }}
                    >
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
        ) : (
          <div
            style={{
              padding: isTwoCol ? 0 : `${marginPx}px`,
              minHeight: `${pageMinHeightPx}px`,
            }}
          >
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
                    <aside
                      style={{
                        backgroundColor: style.sidebarBg,
                        color: style.sidebarText,
                        padding: `${marginPx}px ${Math.round(marginPx * 0.65)}px`,
                      }}
                    >
                      {hasPhoto && effectivePhotoPos === 'sidebar-top' && (
                        <div className="mb-4 flex justify-center">{renderPhotoNode(isSidebarDark)}</div>
                      )}
                      {renderDraggableZone(visibleSidebar, 'sidebar', true)}
                    </aside>
                    <main
                      style={{
                        padding: `${marginPx}px`,
                      }}
                    >
                      <div className="mb-5">{headerNode}</div>
                      {renderDraggableZone(visibleMain, 'main', false)}
                    </main>
                  </>
                ) : (
                  <>
                    <main
                      style={{
                        padding: `${marginPx}px`,
                      }}
                    >
                      <div className="mb-5">{headerNode}</div>
                      {renderDraggableZone(visibleMain, 'main', false)}
                    </main>
                    <aside
                      style={{
                        backgroundColor: style.sidebarBg,
                        color: style.sidebarText,
                        padding: `${marginPx}px ${Math.round(marginPx * 0.65)}px`,
                      }}
                    >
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
                <div className="mb-5">{headerNode}</div>
                {renderDraggableZone(visibleMain, 'main', false)}
              </>
            )}
          </div>
        )}
      </article>
    </div>
  );
};
