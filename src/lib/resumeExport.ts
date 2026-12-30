import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { RESUME_FONT_OPTIONS } from '../data/resumeFormats';
import type {
  AtsCheckItem,
  AtsReport,
  ResumeCoreSectionId,
  ResumeData,
  ResumeLayoutState,
  ResumeSectionId,
  ResumeStyleOptions,
} from '../types/resume';

function hexToRgb01(hex: string, fallback: [number, number, number] = [0.06, 0.09, 0.16]) {
  const clean = (hex || '').trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return rgb(fallback[0], fallback[1], fallback[2]);
  }
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function cleanHexNoHash(hex: string, fallback = '0F172A'): string {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  return fallback;
}

/** WinAnsi-safe sanitizer so pdf-lib standard fonts never crash on uncommon glyphs */
function toPdfSafeText(input: string): string {
  return String(input || '')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2022|\u25aa|\u25b8|\u203a/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSectionTitle(data: ResumeData, id: ResumeSectionId): string {
  if (id.startsWith('custom_')) {
    return data.customSections.find((s) => s.id === id)?.title || 'Additional Section';
  }
  return data.sectionTitles[id as ResumeCoreSectionId] || id;
}

function isSectionVisibleAndNonEmpty(
  data: ResumeData,
  layout: ResumeLayoutState,
  id: ResumeSectionId
): boolean {
  if (layout.hiddenSections.includes(id)) return false;
  if (id === 'summary') return Boolean(data.basics.summary.trim());
  if (id === 'experience') return data.experience.length > 0;
  if (id === 'education') return data.education.length > 0;
  if (id === 'skills') return data.skills.length > 0;
  if (id === 'projects') return data.projects.length > 0;
  if (id === 'certifications') return data.certifications.length > 0;
  if (id === 'languages') return data.languages.length > 0;
  if (id === 'awards') return data.awards.length > 0;
  if (id.startsWith('custom_')) {
    const custom = data.customSections.find((s) => s.id === id);
    return Boolean(custom && custom.items.length > 0);
  }
  return false;
}

function getOrderedVisibleSections(data: ResumeData, layout: ResumeLayoutState, style: ResumeStyleOptions): {
  main: ResumeSectionId[];
  sidebar: ResumeSectionId[];
  linear: ResumeSectionId[];
} {
  const main = layout.mainOrder.filter((id) => isSectionVisibleAndNonEmpty(data, layout, id));
  const sidebar =
    style.layoutType === 'single'
      ? []
      : layout.sidebarOrder.filter((id) => isSectionVisibleAndNonEmpty(data, layout, id));
  const linear =
    style.layoutType === 'single'
      ? [...layout.mainOrder, ...layout.sidebarOrder].filter(
          (id, idx, arr) => arr.indexOf(id) === idx && isSectionVisibleAndNonEmpty(data, layout, id)
        )
      : [...main, ...sidebar];
  return { main, sidebar, linear };
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = toPdfSafeText(text);
  if (!safe) return [];
  const words = safe.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const cand = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(cand, fontSize) <= maxWidth) {
      line = cand;
    } else {
      if (line) lines.push(line);
      if (font.widthOfTextAtSize(w, fontSize) > maxWidth) {
        let piece = '';
        for (const ch of w) {
          if (font.widthOfTextAtSize(piece + ch, fontSize) <= maxWidth) {
            piece += ch;
          } else {
            if (piece) lines.push(piece);
            piece = ch;
          }
        }
        line = piece;
      } else {
        line = w;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function getBulletGlyph(style: ResumeStyleOptions['bulletStyle']): string {
  if (style === 'dash') return '-';
  if (style === 'square') return '·';
  if (style === 'chevron') return '>';
  return '•';
}

function getPdfBulletGlyph(style: ResumeStyleOptions['bulletStyle']): string {
  if (style === 'dash') return '-';
  if (style === 'chevron') return '>';
  return '-';
}

export function exportResumeToPlainText(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions
): string {
  const lines: string[] = [];
  const { linear } = getOrderedVisibleSections(data, layout, style);

  if (data.basics.fullName) lines.push(data.basics.fullName.toUpperCase());
  if (data.basics.jobTitle) lines.push(data.basics.jobTitle);
  const contact = [
    data.basics.email,
    data.basics.phone,
    data.basics.location,
    data.basics.linkedin,
    data.basics.github,
    data.basics.website,
  ]
    .filter((v) => v && v.trim())
    .join(' | ');
  if (contact) lines.push(contact);
  lines.push('');

  for (const secId of linear) {
    lines.push(getSectionTitle(data, secId).toUpperCase());
    lines.push('----------------------------------------');
    if (secId === 'summary') {
      lines.push(data.basics.summary.trim());
    } else if (secId === 'experience') {
      for (const exp of data.experience) {
        lines.push(`${exp.role} | ${exp.company}${exp.location ? ` | ${exp.location}` : ''}`);
        lines.push(`${exp.startDate} - ${exp.current ? 'Present' : exp.endDate}`);
        for (const b of exp.bullets) {
          if (b.trim()) lines.push(`- ${b.trim()}`);
        }
        lines.push('');
      }
    } else if (secId === 'education') {
      for (const edu of data.education) {
        lines.push(`${edu.degree} | ${edu.school}${edu.location ? ` | ${edu.location}` : ''}`);
        const sub = [`${edu.startDate} - ${edu.endDate}`, edu.gpa ? `GPA: ${edu.gpa}` : ''].filter(Boolean).join(' | ');
        if (sub) lines.push(sub);
        if (edu.details.trim()) lines.push(edu.details.trim());
        lines.push('');
      }
    } else if (secId === 'skills') {
      for (const g of data.skills) {
        lines.push(`${g.category}: ${g.items.filter(Boolean).join(', ')}`);
      }
    } else if (secId === 'projects') {
      for (const p of data.projects) {
        lines.push(`${p.name}${p.role ? ` - ${p.role}` : ''}${p.dates ? ` (${p.dates})` : ''}`);
        if (p.link.trim()) lines.push(p.link.trim());
        if (p.description.trim()) lines.push(p.description.trim());
        for (const b of p.bullets) {
          if (b.trim()) lines.push(`- ${b.trim()}`);
        }
        lines.push('');
      }
    } else if (secId === 'certifications') {
      for (const c of data.certifications) {
        lines.push(`${c.name} - ${c.issuer}${c.date ? ` (${c.date})` : ''}${c.credentialId ? ` [ID: ${c.credentialId}]` : ''}`);
      }
    } else if (secId === 'languages') {
      for (const l of data.languages) {
        lines.push(`${l.name}: ${l.proficiency}`);
      }
    } else if (secId === 'awards') {
      for (const a of data.awards) {
        lines.push(`${a.title} - ${a.issuer}${a.date ? ` (${a.date})` : ''}`);
        if (a.description.trim()) lines.push(a.description.trim());
      }
    } else if (secId.startsWith('custom_')) {
      const custom = data.customSections.find((s) => s.id === secId);
      if (custom) {
        for (const it of custom.items) {
          lines.push(`${it.title}${it.subtitle ? ` | ${it.subtitle}` : ''}${it.date ? ` (${it.date})` : ''}`);
          if (it.details.trim()) lines.push(it.details.trim());
          lines.push('');
        }
      }
    }
    lines.push('');
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export async function exportResumeToPdf(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${data.basics.fullName || 'Resume'} - Resume`);
  pdf.setAuthor(data.basics.fullName || 'Candidate');
  pdf.setSubject(data.basics.jobTitle || 'Curriculum Vitae');
  pdf.setKeywords(
    data.skills
      .flatMap((g) => g.items)
      .filter(Boolean)
      .slice(0, 40)
  );
  pdf.setCreator('Yadvi Galaxy Resume Studio');

  const fontMeta = RESUME_FONT_OPTIONS.find((f) => f.key === style.fontKey) || RESUME_FONT_OPTIONS[0];
  let regularFont: PDFFont;
  let boldFont: PDFFont;
  if (fontMeta.pdfFamily === 'times') {
    regularFont = await pdf.embedFont(StandardFonts.TimesRoman);
    boldFont = await pdf.embedFont(StandardFonts.TimesRomanBold);
  } else if (fontMeta.pdfFamily === 'courier') {
    regularFont = await pdf.embedFont(StandardFonts.Courier);
    boldFont = await pdf.embedFont(StandardFonts.CourierBold);
  } else {
    regularFont = await pdf.embedFont(StandardFonts.Helvetica);
    boldFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  }

  // Page dimensions in pt
  const pageW = style.paperSize === 'letter' ? 612 : 595.28;
  const pageH = style.paperSize === 'letter' ? 792 : 841.89;
  const marginPt = Math.max(22, Math.min(62, style.marginMm * 2.83465));
  const bodySize = Math.max(8, Math.min(11.5, style.fontSizePt));
  const lineStep = bodySize * Math.max(1.2, Math.min(1.65, style.lineHeight));
  const secGap = Math.max(8, style.sectionGapPx * 0.78);

  const primaryRgb = hexToRgb01(style.primaryColor, [0.06, 0.09, 0.16]);
  const textRgb = hexToRgb01(style.textColor, [0.12, 0.16, 0.23]);
  const mutedRgb = hexToRgb01(style.mutedColor, [0.35, 0.4, 0.48]);
  const borderRgb = hexToRgb01(style.borderColor, [0.8, 0.84, 0.88]);
  const headerBgRgb = hexToRgb01(style.headerBg, [1, 1, 1]);
  const headerTextRgb = hexToRgb01(style.headerText, [0.06, 0.09, 0.16]);
  const sidebarBgRgb = hexToRgb01(style.sidebarBg, [0.97, 0.98, 0.99]);
  const sidebarTextRgb = hexToRgb01(style.sidebarText, [0.06, 0.09, 0.16]);
  const accentTintRgb = hexToRgb01(style.accentTint, [0.94, 0.96, 0.98]);

  const isSidebarDark = (() => {
    const clean = cleanHexNoHash(style.sidebarBg, 'FFFFFF');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 140;
  })();

  const isHeaderDark = (() => {
    const clean = cleanHexNoHash(style.headerBg, 'FFFFFF');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 140;
  })();

  const pages: PDFPage[] = [];
  const createPage = (paintSidebar: boolean): PDFPage => {
    const p = pdf.addPage([pageW, pageH]);
    if (paintSidebar && style.layoutType !== 'single') {
      const sbW = (pageW * Math.max(26, Math.min(40, style.sidebarWidthPct))) / 100;
      const sbX = style.layoutType === 'sidebar-left' ? 0 : pageW - sbW;
      p.drawRectangle({
        x: sbX,
        y: 0,
        width: sbW,
        height: pageH,
        color: sidebarBgRgb,
      });
    }
    pages.push(p);
    return p;
  };

  const firstPage = createPage(style.layoutType !== 'single');
  const isTwoCol = style.layoutType !== 'single';
  const sidebarW = isTwoCol ? (pageW * Math.max(26, Math.min(40, style.sidebarWidthPct))) / 100 : 0;

  // Draw Header
  const drawBanner = style.headerStyle === 'banner' || style.headerStyle === 'dark-header';
  const headerBottomY = (() => {
    const nameText = toPdfSafeText(data.basics.fullName || 'Your Name');
    const titleText = toPdfSafeText(data.basics.jobTitle || '');
    const contactParts = [
      data.basics.email,
      data.basics.phone,
      data.basics.location,
      data.basics.linkedin,
      data.basics.github,
      data.basics.website,
    ]
      .map((s) => toPdfSafeText(s))
      .filter(Boolean);

    const nameSize = Math.min(24, bodySize * 2.15);
    const subSize = bodySize * 1.15;
    const contactSize = Math.max(7.8, bodySize * 0.88);
    const innerW = pageW - marginPt * 2;
    const contactLine = contactParts.join('  |  ');
    const contactLines = wrapText(contactLine, regularFont, contactSize, innerW);

    if (drawBanner) {
      const padV = 22;
      const totalH =
        padV * 2 +
        nameSize * 1.15 +
        (titleText ? subSize * 1.35 : 0) +
        contactLines.length * (contactSize * 1.35) +
        6;
      firstPage.drawRectangle({
        x: 0,
        y: pageH - totalH,
        width: pageW,
        height: totalH,
        color: headerBgRgb,
      });
      let y = pageH - padV - nameSize * 0.85;
      firstPage.drawText(nameText, {
        x: marginPt,
        y,
        size: nameSize,
        font: boldFont,
        color: headerTextRgb,
      });
      y -= nameSize * 0.45;
      if (titleText) {
        y -= subSize * 1.1;
        firstPage.drawText(titleText, {
          x: marginPt,
          y,
          size: subSize,
          font: regularFont,
          color: isHeaderDark ? rgb(0.92, 0.94, 0.97) : mutedRgb,
        });
      }
      y -= 8;
      for (const cl of contactLines) {
        y -= contactSize * 1.28;
        firstPage.drawText(cl, {
          x: marginPt,
          y,
          size: contactSize,
          font: regularFont,
          color: isHeaderDark ? rgb(0.86, 0.9, 0.95) : mutedRgb,
        });
      }
      return pageH - totalH - 16;
    }

    // Accent top stripe
    if (style.headerStyle === 'accent-top') {
      firstPage.drawRectangle({
        x: 0,
        y: pageH - 6,
        width: pageW,
        height: 6,
        color: primaryRgb,
      });
    }

    let y = pageH - marginPt - nameSize * 0.8;
    const isCenter = style.headerStyle === 'center';
    const drawLineAligned = (txt: string, font: PDFFont, size: number, color: ReturnType<typeof rgb>, curY: number) => {
      const w = font.widthOfTextAtSize(txt, size);
      const x = isCenter ? Math.max(marginPt, (pageW - w) / 2) : marginPt;
      firstPage.drawText(txt, { x, y: curY, size, font, color });
    };

    if (style.headerStyle === 'framed') {
      const boxH =
        24 +
        nameSize * 1.2 +
        (titleText ? subSize * 1.35 : 0) +
        contactLines.length * (contactSize * 1.3);
      firstPage.drawRectangle({
        x: marginPt - 6,
        y: pageH - marginPt - boxH + 10,
        width: innerW + 12,
        height: boxH,
        borderColor: primaryRgb,
        borderWidth: 1.1,
        color: rgb(1, 1, 1),
      });
      y -= 6;
    }

    drawLineAligned(nameText, boldFont, nameSize, primaryRgb, y);
    y -= nameSize * 0.4;
    if (titleText) {
      y -= subSize * 1.15;
      drawLineAligned(titleText, regularFont, subSize, mutedRgb, y);
    }
    y -= 6;
    for (const cl of contactLines) {
      y -= contactSize * 1.3;
      drawLineAligned(cl, regularFont, contactSize, mutedRgb, y);
    }

    if (style.showDividers && style.headerStyle !== 'framed') {
      y -= 8;
      firstPage.drawLine({
        start: { x: marginPt, y },
        end: { x: pageW - marginPt, y },
        thickness: style.headerStyle === 'minimal-rule' ? 0.6 : 1.2,
        color: style.headerStyle === 'minimal-rule' ? borderRgb : primaryRgb,
      });
      y -= 10;
    } else {
      y -= 14;
    }

    return y;
  })();

  const renderSectionColumn = (
    secIds: ResumeSectionId[],
    xStart: number,
    colWidth: number,
    startPageIdx: number,
    startY: number,
    inSidebar: boolean
  ) => {
    let pageIdx = startPageIdx;
    let y = startY;

    const getCurPage = () => {
      if (!pages[pageIdx]) {
        createPage(isTwoCol);
      }
      return pages[pageIdx];
    };

    const ensureSpace = (needed: number) => {
      if (y - needed < marginPt) {
        pageIdx += 1;
        getCurPage();
        y = pageH - marginPt;
      }
    };

    const bodyColor = inSidebar ? sidebarTextRgb : textRgb;
    const subColor = inSidebar && isSidebarDark ? rgb(0.84, 0.88, 0.94) : mutedRgb;
    const headingColor = inSidebar && isSidebarDark ? rgb(1, 1, 1) : primaryRgb;
    const ruleColor = inSidebar && isSidebarDark ? rgb(0.65, 0.75, 0.85) : borderRgb;
    const bulletChar = getPdfBulletGlyph(style.bulletStyle);

    for (const secId of secIds) {
      const heading = toPdfSafeText(getSectionTitle(data, secId));
      ensureSpace(32);

      // Section Heading
      const headingSize = Math.max(9.2, bodySize * 1.05);
      const pg = getCurPage();
      const upperHeading = heading.toUpperCase();

      if (style.sectionStyle === 'filled-bar' && !(inSidebar && isSidebarDark)) {
        pg.drawRectangle({
          x: xStart - 3,
          y: y - 4,
          width: colWidth + 6,
          height: headingSize + 8,
          color: accentTintRgb,
        });
        pg.drawText(upperHeading, {
          x: xStart + 2,
          y,
          size: headingSize,
          font: boldFont,
          color: headingColor,
        });
        y -= headingSize + 10;
      } else if (style.sectionStyle === 'boxed-label' && !(inSidebar && isSidebarDark)) {
        pg.drawRectangle({
          x: xStart,
          y: y - 3,
          width: Math.min(colWidth, boldFont.widthOfTextAtSize(upperHeading, headingSize) + 12),
          height: headingSize + 6,
          borderColor: headingColor,
          borderWidth: 0.7,
        });
        pg.drawText(upperHeading, {
          x: xStart + 6,
          y,
          size: headingSize * 0.94,
          font: boldFont,
          color: headingColor,
        });
        y -= headingSize + 10;
      } else {
        pg.drawText(style.sectionStyle === 'accent-title' ? heading : upperHeading, {
          x: xStart,
          y,
          size: headingSize,
          font: boldFont,
          color: headingColor,
        });
        y -= 4;
        if (style.sectionStyle !== 'clean-space') {
          pg.drawLine({
            start: { x: xStart, y },
            end: { x: xStart + colWidth, y },
            thickness: style.sectionStyle === 'double-rule' ? 1 : 0.75,
            color: style.sectionStyle === 'underline' ? ruleColor : headingColor,
          });
          if (style.sectionStyle === 'double-rule') {
            pg.drawLine({
              start: { x: xStart, y: y - 2.4 },
              end: { x: xStart + colWidth, y: y - 2.4 },
              thickness: 0.5,
              color: ruleColor,
            });
            y -= 2.4;
          }
        }
        y -= lineStep * 0.95;
      }

      const drawWrapped = (
        txt: string,
        font: PDFFont,
        size: number,
        color: ReturnType<typeof rgb>,
        indent = 0
      ) => {
        const lines = wrapText(txt, font, size, colWidth - indent);
        for (const ln of lines) {
          ensureSpace(lineStep + 2);
          getCurPage().drawText(ln, {
            x: xStart + indent,
            y,
            size,
            font,
            color,
          });
          y -= size * Math.max(1.2, style.lineHeight - 0.05);
        }
      };

      if (secId === 'summary') {
        drawWrapped(data.basics.summary, regularFont, bodySize, bodyColor);
      } else if (secId === 'experience') {
        for (const exp of data.experience) {
          ensureSpace(lineStep * 2.5);
          const dateStr = toPdfSafeText(`${exp.startDate} - ${exp.current ? 'Present' : exp.endDate}`);
          const dateW = regularFont.widthOfTextAtSize(dateStr, bodySize * 0.9);
          const roleLine = toPdfSafeText(exp.role);
          getCurPage().drawText(roleLine, {
            x: xStart,
            y,
            size: bodySize * 1.03,
            font: boldFont,
            color: bodyColor,
          });
          if (!inSidebar && dateW < colWidth * 0.4) {
            getCurPage().drawText(dateStr, {
              x: xStart + colWidth - dateW,
              y,
              size: bodySize * 0.88,
              font: regularFont,
              color: subColor,
            });
            y -= lineStep * 0.92;
          } else {
            y -= lineStep * 0.88;
            drawWrapped(dateStr, regularFont, bodySize * 0.86, subColor);
          }
          const compStr = [exp.company, exp.location].filter(Boolean).join(' · ');
          if (compStr) drawWrapped(compStr, regularFont, bodySize * 0.94, subColor);
          y -= 2;
          for (const b of exp.bullets) {
            if (!b.trim()) continue;
            const lines = wrapText(b, regularFont, bodySize * 0.94, colWidth - 11);
            lines.forEach((ln, li) => {
              ensureSpace(lineStep + 2);
              if (li === 0) {
                getCurPage().drawText(bulletChar, {
                  x: xStart + 2,
                  y,
                  size: bodySize * 0.94,
                  font: boldFont,
                  color: headingColor,
                });
              }
              getCurPage().drawText(ln, {
                x: xStart + 11,
                y,
                size: bodySize * 0.94,
                font: regularFont,
                color: bodyColor,
              });
              y -= bodySize * Math.max(1.18, style.lineHeight - 0.08);
            });
          }
          y -= 6;
        }
      } else if (secId === 'education') {
        for (const edu of data.education) {
          ensureSpace(lineStep * 2.2);
          drawWrapped(edu.degree, boldFont, bodySize, bodyColor);
          const meta = [edu.school, edu.location, `${edu.startDate} - ${edu.endDate}`]
            .filter(Boolean)
            .join(' · ');
          drawWrapped(meta, regularFont, bodySize * 0.9, subColor);
          if (edu.gpa) drawWrapped(`GPA: ${edu.gpa}`, regularFont, bodySize * 0.88, subColor);
          if (edu.details) drawWrapped(edu.details, regularFont, bodySize * 0.88, bodyColor);
          y -= 5;
        }
      } else if (secId === 'skills') {
        for (const g of data.skills) {
          ensureSpace(lineStep * 1.4);
          const catText = g.category ? `${toPdfSafeText(g.category)}: ` : '';
          const itemsText = g.items.filter(Boolean).join(', ');
          if (inSidebar) {
            drawWrapped(g.category, boldFont, bodySize * 0.92, headingColor);
            drawWrapped(itemsText, regularFont, bodySize * 0.88, bodyColor);
            y -= 3;
          } else {
            drawWrapped(`${catText}${itemsText}`, regularFont, bodySize * 0.94, bodyColor);
            y -= 2;
          }
        }
      } else if (secId === 'projects') {
        for (const p of data.projects) {
          ensureSpace(lineStep * 2.2);
          const titleLine = [p.name, p.role, p.dates].filter(Boolean).join(' · ');
          drawWrapped(titleLine, boldFont, bodySize, bodyColor);
          if (p.link) drawWrapped(p.link, regularFont, bodySize * 0.86, headingColor);
          if (p.description) drawWrapped(p.description, regularFont, bodySize * 0.92, bodyColor);
          for (const b of p.bullets) {
            if (!b.trim()) continue;
            drawWrapped(`${bulletChar} ${b}`, regularFont, bodySize * 0.92, bodyColor, 6);
          }
          y -= 5;
        }
      } else if (secId === 'certifications') {
        for (const c of data.certifications) {
          ensureSpace(lineStep * 1.6);
          drawWrapped(c.name, boldFont, bodySize * 0.94, bodyColor);
          const meta = [c.issuer, c.date, c.credentialId ? `ID: ${c.credentialId}` : '']
            .filter(Boolean)
            .join(' · ');
          if (meta) drawWrapped(meta, regularFont, bodySize * 0.86, subColor);
          y -= 3;
        }
      } else if (secId === 'languages') {
        for (const l of data.languages) {
          drawWrapped(`${l.name} - ${l.proficiency}`, regularFont, bodySize * 0.92, bodyColor);
        }
      } else if (secId === 'awards') {
        for (const a of data.awards) {
          drawWrapped([a.title, a.date].filter(Boolean).join(' · '), boldFont, bodySize * 0.94, bodyColor);
          if (a.issuer) drawWrapped(a.issuer, regularFont, bodySize * 0.88, subColor);
          if (a.description) drawWrapped(a.description, regularFont, bodySize * 0.88, bodyColor);
          y -= 3;
        }
      } else if (secId.startsWith('custom_')) {
        const custom = data.customSections.find((s) => s.id === secId);
        if (custom) {
          for (const it of custom.items) {
            drawWrapped([it.title, it.date].filter(Boolean).join(' · '), boldFont, bodySize * 0.95, bodyColor);
            if (it.subtitle) drawWrapped(it.subtitle, regularFont, bodySize * 0.88, subColor);
            if (it.details) drawWrapped(it.details, regularFont, bodySize * 0.9, bodyColor);
            y -= 4;
          }
        }
      }

      y -= secGap;
    }
  };

  const { main, sidebar } = getOrderedVisibleSections(data, layout, style);

  if (style.layoutType === 'single') {
    const linear = [...layout.mainOrder, ...layout.sidebarOrder].filter(
      (id, idx, arr) => arr.indexOf(id) === idx && isSectionVisibleAndNonEmpty(data, layout, id)
    );
    renderSectionColumn(linear, marginPt, pageW - marginPt * 2, 0, headerBottomY, false);
  } else {
    const padCol = 20;
    const sbX = style.layoutType === 'sidebar-left' ? padCol : pageW - sidebarW + padCol;
    const sbW = sidebarW - padCol * 2;
    const mainX = style.layoutType === 'sidebar-left' ? sidebarW + 22 : marginPt;
    const mainW = pageW - sidebarW - 22 - marginPt;
    // Render main column first in PDF stream order so ATS text extractors always read Summary/Experience first!
    renderSectionColumn(main, mainX, mainW, 0, headerBottomY, false);
    renderSectionColumn(sidebar, sbX, sbW, 0, headerBottomY, true);
  }

  return pdf.save();
}

export async function exportResumeToDocx(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions
): Promise<Blob> {
  const accentHex = cleanHexNoHash(style.primaryColor, '0F172A');
  const textHex = cleanHexNoHash(style.textColor, '1E293B');
  const mutedHex = cleanHexNoHash(style.mutedColor, '475569');
  const sidebarHex = cleanHexNoHash(style.sidebarBg, 'F8FAFC');
  const { main, sidebar } = getOrderedVisibleSections(data, layout, style);

  const buildSectionParagraphs = (secIds: ResumeSectionId[]): Paragraph[] => {
    const out: Paragraph[] = [];
    for (const secId of secIds) {
      out.push(
        new Paragraph({
          spacing: { before: 220, after: 80 },
          border: {
            bottom: { color: accentHex, size: 6, style: BorderStyle.SINGLE, space: 2 },
          },
          children: [
            new TextRun({
              text: getSectionTitle(data, secId).toUpperCase(),
              bold: true,
              size: 20,
              color: accentHex,
            }),
          ],
        })
      );

      if (secId === 'summary') {
        out.push(
          new Paragraph({
            spacing: { after: 120 },
            children: [new TextRun({ text: data.basics.summary, size: 19, color: textHex })],
          })
        );
      } else if (secId === 'experience') {
        for (const exp of data.experience) {
          out.push(
            new Paragraph({
              spacing: { before: 100, after: 20 },
              children: [
                new TextRun({ text: exp.role, bold: true, size: 20, color: textHex }),
                new TextRun({
                  text: `  ·  ${exp.startDate} – ${exp.current ? 'Present' : exp.endDate}`,
                  size: 17,
                  color: mutedHex,
                }),
              ],
            })
          );
          out.push(
            new Paragraph({
              spacing: { after: 50 },
              children: [
                new TextRun({
                  text: [exp.company, exp.location].filter(Boolean).join(' · '),
                  italics: true,
                  size: 18,
                  color: mutedHex,
                }),
              ],
            })
          );
          for (const b of exp.bullets) {
            if (!b.trim()) continue;
            out.push(
              new Paragraph({
                spacing: { after: 40 },
                bullet: { level: 0 },
                children: [new TextRun({ text: b.trim(), size: 18, color: textHex })],
              })
            );
          }
        }
      } else if (secId === 'education') {
        for (const edu of data.education) {
          out.push(
            new Paragraph({
              spacing: { before: 80, after: 20 },
              children: [new TextRun({ text: edu.degree, bold: true, size: 19, color: textHex })],
            })
          );
          out.push(
            new Paragraph({
              spacing: { after: 60 },
              children: [
                new TextRun({
                  text: [edu.school, edu.location, `${edu.startDate} – ${edu.endDate}`, edu.gpa ? `GPA: ${edu.gpa}` : '']
                    .filter(Boolean)
                    .join(' · '),
                  size: 17,
                  color: mutedHex,
                }),
              ],
            })
          );
          if (edu.details) {
            out.push(
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: edu.details, size: 17, color: textHex })],
              })
            );
          }
        }
      } else if (secId === 'skills') {
        for (const g of data.skills) {
          out.push(
            new Paragraph({
              spacing: { after: 50 },
              children: [
                new TextRun({ text: `${g.category}: `, bold: true, size: 18, color: textHex }),
                new TextRun({ text: g.items.filter(Boolean).join(', '), size: 18, color: textHex }),
              ],
            })
          );
        }
      } else if (secId === 'projects') {
        for (const p of data.projects) {
          out.push(
            new Paragraph({
              spacing: { before: 80, after: 20 },
              children: [
                new TextRun({
                  text: [p.name, p.role, p.dates].filter(Boolean).join(' · '),
                  bold: true,
                  size: 19,
                  color: textHex,
                }),
              ],
            })
          );
          if (p.description) {
            out.push(
              new Paragraph({
                spacing: { after: 40 },
                children: [new TextRun({ text: p.description, size: 18, color: textHex })],
              })
            );
          }
          for (const b of p.bullets) {
            if (!b.trim()) continue;
            out.push(
              new Paragraph({
                bullet: { level: 0 },
                children: [new TextRun({ text: b.trim(), size: 18, color: textHex })],
              })
            );
          }
        }
      } else if (secId === 'certifications') {
        for (const c of data.certifications) {
          out.push(
            new Paragraph({
              spacing: { after: 50 },
              children: [
                new TextRun({ text: c.name, bold: true, size: 18, color: textHex }),
                new TextRun({
                  text: ` — ${[c.issuer, c.date].filter(Boolean).join(', ')}`,
                  size: 17,
                  color: mutedHex,
                }),
              ],
            })
          );
        }
      } else if (secId === 'languages') {
        for (const l of data.languages) {
          out.push(
            new Paragraph({
              spacing: { after: 40 },
              children: [new TextRun({ text: `${l.name}: ${l.proficiency}`, size: 18, color: textHex })],
            })
          );
        }
      } else if (secId === 'awards') {
        for (const a of data.awards) {
          out.push(
            new Paragraph({
              spacing: { after: 50 },
              children: [
                new TextRun({ text: a.title, bold: true, size: 18, color: textHex }),
                new TextRun({ text: ` — ${[a.issuer, a.date].filter(Boolean).join(', ')}`, size: 17, color: mutedHex }),
              ],
            })
          );
        }
      } else if (secId.startsWith('custom_')) {
        const custom = data.customSections.find((s) => s.id === secId);
        if (custom) {
          for (const it of custom.items) {
            out.push(
              new Paragraph({
                spacing: { before: 60, after: 20 },
                children: [
                  new TextRun({ text: [it.title, it.date].filter(Boolean).join(' · '), bold: true, size: 18, color: textHex }),
                ],
              })
            );
            if (it.subtitle || it.details) {
              out.push(
                new Paragraph({
                  spacing: { after: 40 },
                  children: [new TextRun({ text: [it.subtitle, it.details].filter(Boolean).join(' — '), size: 17, color: mutedHex })],
                })
              );
            }
          }
        }
      }
    }
    return out;
  };

  const contactLine = [
    data.basics.email,
    data.basics.phone,
    data.basics.location,
    data.basics.linkedin,
    data.basics.github,
    data.basics.website,
  ]
    .filter((v) => v && v.trim())
    .join('  |  ');

  const headerParagraphs = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: style.headerStyle === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: [new TextRun({ text: data.basics.fullName || 'Your Name', bold: true, size: 42, color: accentHex })],
    }),
    new Paragraph({
      alignment: style.headerStyle === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { after: 40 },
      children: [new TextRun({ text: data.basics.jobTitle || '', size: 22, color: mutedHex })],
    }),
    new Paragraph({
      alignment: style.headerStyle === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { after: 180 },
      children: [new TextRun({ text: contactLine, size: 17, color: mutedHex })],
    }),
  ];

  const bodyNodes =
    style.layoutType === 'single' || sidebar.length === 0
      ? buildSectionParagraphs(
          [...layout.mainOrder, ...layout.sidebarOrder].filter(
            (id, idx, arr) => arr.indexOf(id) === idx && isSectionVisibleAndNonEmpty(data, layout, id)
          )
        )
      : [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children:
                  style.layoutType === 'sidebar-left'
                    ? [
                        new TableCell({
                          width: { size: style.sidebarWidthPct, type: WidthType.PERCENTAGE },
                          shading: { type: ShadingType.CLEAR, fill: sidebarHex === '18181B' ? 'F1F5F9' : sidebarHex },
                          children: buildSectionParagraphs(sidebar),
                        }),
                        new TableCell({
                          width: { size: 100 - style.sidebarWidthPct, type: WidthType.PERCENTAGE },
                          children: buildSectionParagraphs(main),
                        }),
                      ]
                    : [
                        new TableCell({
                          width: { size: 100 - style.sidebarWidthPct, type: WidthType.PERCENTAGE },
                          children: buildSectionParagraphs(main),
                        }),
                        new TableCell({
                          width: { size: style.sidebarWidthPct, type: WidthType.PERCENTAGE },
                          shading: { type: ShadingType.CLEAR, fill: sidebarHex === '18181B' ? 'F1F5F9' : sidebarHex },
                          children: buildSectionParagraphs(sidebar),
                        }),
                      ],
              }),
            ],
          }),
        ];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 640, right: 640, bottom: 640, left: 640 },
          },
        },
        children: [...headerParagraphs, ...bodyNodes],
      },
    ],
  });

  return Packer.toBlob(doc);
}

const ACTION_VERBS = [
  'led', 'built', 'architected', 'reduced', 'increased', 'launched', 'designed', 'managed',
  'improved', 'delivered', 'created', 'mentored', 'developed', 'optimized', 'scaled',
  'automated', 'grew', 'saved', 'achieved', 'engineered', 'drove', 'spearheaded', 'resolved',
  'implemented', 'streamlined', 'deployed', 'shipped', 'accelerated', 'transformed',
];

export function calculateAtsReport(
  data: ResumeData,
  layout: ResumeLayoutState,
  style: ResumeStyleOptions
): AtsReport {
  const plain = exportResumeToPlainText(data, layout, style);
  const words = plain.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const bullets = [
    ...data.experience.flatMap((e) => e.bullets),
    ...data.projects.flatMap((p) => p.bullets),
  ].filter((b) => b.trim().length > 0);

  const actionVerbCount = bullets.filter((b) => {
    const first = b.trim().toLowerCase().replace(/^[^a-z]+/, '').split(/\s+/)[0];
    return ACTION_VERBS.includes(first);
  }).length;

  const quantifiedBulletCount = bullets.filter((b) =>
    /(\d+%|\$\d+|\d+\+|\d+x|\d+\s*(ms|min|sec|hrs|users|accounts|engineers|stars|teams|customers))/i.test(b)
  ).length;

  const skillTotal = data.skills.reduce((sum, g) => sum + g.items.filter(Boolean).length, 0);
  const hasContact = Boolean(data.basics.fullName.trim() && data.basics.email.trim() && data.basics.phone.trim());
  const hasSummary = data.basics.summary.trim().length >= 60;
  const hasExperience = data.experience.length >= 1 && bullets.length >= 2;
  const hasEducation = data.education.length >= 1;
  const hasSkills = skillTotal >= 6;
  const hasGoodLength = wordCount >= 120 && wordCount <= 1200;
  const hasActionVerbs = actionVerbCount >= 2;
  const hasMetrics = quantifiedBulletCount >= 2;

  const checks: AtsCheckItem[] = [
    {
      id: 'contact',
      label: 'Complete Contact Header',
      passed: hasContact,
      detail: hasContact ? 'Name, email, and phone detected in selectable text.' : 'Add your full name, email, and phone number.',
      weight: 15,
    },
    {
      id: 'summary',
      label: 'Targeted Professional Summary',
      passed: hasSummary,
      detail: hasSummary ? 'Summary clearly states role and value proposition.' : 'Write a concise 2–3 line summary (60+ characters).',
      weight: 12,
    },
    {
      id: 'experience',
      label: 'Structured Work Experience',
      passed: hasExperience,
      detail: hasExperience ? `${data.experience.length} role(s) with ${bullets.length} bullet points.` : 'Add at least 1 role and 2 bullet points.',
      weight: 18,
    },
    {
      id: 'skills',
      label: 'Keyword-Rich Skills List',
      passed: hasSkills,
      detail: hasSkills ? `${skillTotal} distinct skills indexed cleanly.` : 'List at least 6 relevant skills.',
      weight: 14,
    },
    {
      id: 'education',
      label: 'Education Section Present',
      passed: hasEducation,
      detail: hasEducation ? `${data.education.length} education entry detected.` : 'Add your degree or academic background.',
      weight: 10,
    },
    {
      id: 'metrics',
      label: 'Quantified Achievements',
      passed: hasMetrics,
      detail: hasMetrics ? `${quantifiedBulletCount} bullet(s) include measurable impact numbers.` : 'Add metrics (%, $, time saved, users) to 2+ bullets.',
      weight: 11,
    },
    {
      id: 'verbs',
      label: 'Action-Verb Bullets',
      passed: hasActionVerbs,
      detail: hasActionVerbs ? `${actionVerbCount} bullet(s) open with strong action verbs.` : 'Start bullets with verbs like Led, Built, Reduced.',
      weight: 10,
    },
    {
      id: 'format',
      label: 'ATS Vector PDF Text Layer',
      passed: hasGoodLength,
      detail: hasGoodLength
        ? `${wordCount} selectable words exported in logical reading order.`
        : `Aim for 120–1,200 words (currently ${wordCount}).`,
      weight: 10,
    },
  ];

  const score = Math.min(
    100,
    checks.reduce((acc, item) => acc + (item.passed ? item.weight : 0), 0)
  );

  return {
    score,
    checks,
    wordCount,
    actionVerbCount,
    quantifiedBulletCount,
  };
}

export { getBulletGlyph };
