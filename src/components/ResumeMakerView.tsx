import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  Link2,
  Loader2,
  Palette,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
  LayoutTemplate,
  AlertCircle,
  Edit3,
  Import,
  ArrowLeftRight,
  QrCode,
  SlidersHorizontal,
  Type,
  MoveVertical,
} from 'lucide-react';
import samplePortraitUrl from '../assets/images/resume_sample_portrait_1798653082183.jpg';
import {
  DEFAULT_RESUME_DATA,
  DEFAULT_SECTION_TITLES,
  RESUME_COLOR_PALETTES,
  RESUME_FONT_OPTIONS,
  RESUME_FORMATS,
  RESUME_LAYOUT_LABELS,
  RESUME_PHOTO_POSITIONS,
  RESUME_PHOTO_SHAPES,
  applyCustomAccentToStyle,
  applyPaletteToStyle,
  buildDefaultLayoutForType,
  buildStyleFromFormat,
  getResumeFormatById,
  isSingleColumnLayout,
} from '../data/resumeFormats';
import { ResumeCanvas, type ResumeDropZone } from './ResumeCanvas';
import { ResumeFormatGallery } from './ResumeFormatGallery';
import { UniversalAtsPanel } from './UniversalAtsPanel';
import {
  calculateAtsReport,
  exportResumeToDocx,
  exportResumeToJson,
  exportResumeToPdf,
  exportResumeToPlainText,
} from '../lib/resumeExport';
import {
  applyWorkdayFixes,
  calculateWorkdayReport,
  exportWorkdayDocx,
  exportWorkdayPdf,
  exportWorkdayPlainText,
} from '../lib/workdayCompat';
import {
  getAtsTierLabel,
  saveAtsSnapshot,
  saveResumeDraftSnapshot,
} from '../lib/atsSnapshot';
import {
  compressPhotoToDataUrl,
  formatLinkLabel,
  normalizeSafeHref,
} from '../lib/resumeHelpers';
import {
  importResumeFromFile,
  importResumeFromTextOrJson,
  importResumeFromUrl,
  mergeImportedResume,
  type ImportedResumeResult,
} from '../lib/resumeImporter';
import type {
  ResumeBulletStyle,
  ResumeColorPalette,
  ResumeCoreSectionId,
  ResumeData,
  ResumeDocumentSnapshot,
  ResumeFontKey,
  ResumeFormatSpec,
  ResumeHeaderStyle,
  ResumeLayoutState,
  ResumeLayoutType,
  ResumeSectionId,
  ResumeSectionTitleStyle,
  ResumeSkillStyle,
  ResumeStyleOptions,
} from '../types/resume';

const DRAFT_STORAGE_KEY = 'yadvi-galaxy-resume-draft-v1';
const PHOTO_DISABLED_KEY = 'yadvi-galaxy-resume-photo-disabled';

function readPhotoDisabledFlag(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(PHOTO_DISABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function writePhotoDisabledFlag(disabled: boolean) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PHOTO_DISABLED_KEY, disabled ? '1' : '0');
    }
  } catch {
    // ignore storage errors
  }
}

interface ResumeMakerViewProps {
  initialMode?: 'content' | 'import' | 'ats';
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void> | void;
}

type StudioTab = 'content' | 'import' | 'formats' | 'design' | 'ats';
type MobileMode = 'edit' | 'import' | 'formats' | 'design' | 'ats' | 'preview';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadInitialSnapshot(): ResumeDocumentSnapshot {
  const defaultFmt = RESUME_FORMATS[0];
  const photoDisabled = readPhotoDisabledFlag();
  const defaultData = structuredClone(DEFAULT_RESUME_DATA);
  defaultData.basics.photoDataUrl = samplePortraitUrl;
  const fallback: ResumeDocumentSnapshot = {
    data: defaultData,
    layout: buildDefaultLayoutForType(defaultFmt.layoutType),
    formatId: defaultFmt.id,
    style: buildStyleFromFormat(defaultFmt, {
      showPhoto: !photoDisabled,
    }),
  };
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed?.data?.basics || !parsed?.style) return fallback;
    const savedPhoto = String(parsed.data.basics?.photoDataUrl || '').trim();
    const resolvedPhoto = savedPhoto || (photoDisabled ? '' : samplePortraitUrl);
    const resolvedShowPhoto = photoDisabled
      ? false
      : savedPhoto
        ? parsed.style?.showPhoto !== false
        : true;
    return {
      data: {
        ...structuredClone(DEFAULT_RESUME_DATA),
        ...parsed.data,
        basics: {
          ...structuredClone(DEFAULT_RESUME_DATA.basics),
          ...(parsed.data.basics || {}),
          photoDataUrl: resolvedPhoto,
          links: Array.isArray(parsed.data.basics?.links) ? parsed.data.basics.links : [],
        },
        sectionTitles: {
          ...DEFAULT_SECTION_TITLES,
          ...(parsed.data.sectionTitles || {}),
        },
      },
      layout: parsed.layout || fallback.layout,
      formatId: typeof parsed.formatId === 'string' ? parsed.formatId : fallback.formatId,
      style: { ...fallback.style, ...(parsed.style || {}), showPhoto: resolvedShowPhoto },
    };
  } catch {
    return fallback;
  }
}

export const ResumeMakerView: React.FC<ResumeMakerViewProps> = ({
  initialMode,
  onProtectedExport,
}) => {
  const initial = useMemo(() => loadInitialSnapshot(), []);
  const [data, setData] = useState<ResumeData>(initial.data);
  const [layout, setLayout] = useState<ResumeLayoutState>(initial.layout);
  const [formatId, setFormatId] = useState<string>(initial.formatId);
  const [style, setStyle] = useState<ResumeStyleOptions>(initial.style);

  const [history, setHistory] = useState<ResumeDocumentSnapshot[]>([]);
  const [future, setFuture] = useState<ResumeDocumentSnapshot[]>([]);

  const resolveInitialStudioTab = (): StudioTab => {
    if (initialMode === 'ats') return 'ats';
    if (initialMode === 'import') return 'import';
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const m = (params.get('mode') || params.get('tab') || '').toLowerCase();
      if (m === 'import') return 'import';
      if (m === 'formats') return 'formats';
      if (m === 'design') return 'design';
      if (m === 'ats' || m === 'workday') return 'ats';
    }
    return 'content';
  };

  const [studioTab, setStudioTab] = useState<StudioTab>(resolveInitialStudioTab);
  const [mobileMode, setMobileMode] = useState<MobileMode>(() => {
    if (initialMode === 'ats') return 'ats';
    if (initialMode === 'import') return 'import';
    if (typeof window === 'undefined') return 'edit';
    const params = new URLSearchParams(window.location.search);
    const m = (params.get('mode') || params.get('tab') || '').toLowerCase();
    if (m === 'import') return 'import';
    if (m === 'formats') return 'formats';
    if (m === 'design') return 'design';
    if (m === 'ats' || m === 'workday') return 'ats';
    if (m === 'preview') return 'preview';
    return 'edit';
  });

  useEffect(() => {
    if (initialMode === 'ats') {
      setStudioTab('ats');
      setMobileMode('ats');
    } else if (initialMode === 'import') {
      setStudioTab('import');
      setMobileMode('import');
    }
  }, [initialMode]);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const [pendingExportChoice, setPendingExportChoice] = useState<{
    mode: 'standard' | 'ats';
    kind: 'pdf' | 'docx' | 'txt';
  } | null>(null);

  const [selectedSection, setSelectedSection] = useState<ResumeSectionId | null>('basics' as any);
  const [openAccordion, setOpenAccordion] = useState<string>('basics');
  const [mobileSheetTab, setMobileSheetTab] = useState<
    null | 'style' | 'typography' | 'spacing' | 'layout'
  >(null);

  const [zoom, setZoom] = useState<number>(0.78);
  const [autoFit, setAutoFit] = useState<boolean>(true);
  const canvasHostRef = useRef<HTMLDivElement>(null);

  // Import state
  const [importText, setImportText] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<ImportedResumeResult | null>(null);
  const [lastImportedFileName, setLastImportedFileName] = useState<string | null>(null);
  const [exportingKind, setExportingKind] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Persist draft locally
  useEffect(() => {
    try {
      const snap: ResumeDocumentSnapshot = { data, layout, formatId, style };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // ignore quota errors
    }
  }, [data, layout, formatId, style]);

  // Auto-fit zoom based on container width (great on both mobile 375px and desktop 1440px!)
  useEffect(() => {
    if (!autoFit) return;
    const updateZoom = () => {
      const el = canvasHostRef.current;
      const pageW = style.paperSize === 'letter' ? 816 : 794;
      const availW = el ? el.clientWidth - 28 : window.innerWidth - 28;
      if (availW <= 0) return;
      const next = Math.max(0.36, Math.min(1.05, availW / pageW));
      setZoom(Number(next.toFixed(2)));
    };
    updateZoom();
    window.addEventListener('resize', updateZoom);
    return () => window.removeEventListener('resize', updateZoom);
  }, [autoFit, style.paperSize, mobileMode, studioTab]);

  const pushHistory = () => {
    setHistory((h) => [...h.slice(-24), structuredClone({ data, layout, formatId, style })]);
    setFuture([]);
  };

  const handleUndo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setFuture((f) => [structuredClone({ data, layout, formatId, style }), ...f.slice(0, 24)]);
      setData(prev.data);
      setLayout(prev.layout);
      setFormatId(prev.formatId);
      setStyle(prev.style);
      return h.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-24), structuredClone({ data, layout, formatId, style })]);
      setData(next.data);
      setLayout(next.layout);
      setFormatId(next.formatId);
      setStyle(next.style);
      return f.slice(1);
    });
  };

  const atsReport = useMemo(() => calculateAtsReport(data, layout, style), [data, layout, style]);
  const parserReport = useMemo(() => calculateWorkdayReport(data, layout, style), [data, layout, style]);
  const activeFormat = useMemo(() => getResumeFormatById(formatId), [formatId]);

  const handleSelectFormat = (
    fmt: ResumeFormatSpec,
    overridePalette?: ResumeColorPalette | null,
    overrideCustomHex?: string | null
  ) => {
    pushHistory();
    setFormatId(fmt.id);
    let nextStyle = buildStyleFromFormat(fmt, {
      paperSize: style.paperSize,
      showPhoto: Boolean(style.showPhoto && data.basics.photoDataUrl),
      photoSizePx: style.photoSizePx,
      photoFocusY: style.photoFocusY,
      showIcons: style.showIcons,
      showDividers: style.showDividers,
      underlineLinks: style.underlineLinks,
    });
    if (overridePalette) {
      nextStyle = applyPaletteToStyle(nextStyle, overridePalette);
    } else if (overrideCustomHex) {
      nextStyle = applyCustomAccentToStyle(nextStyle, overrideCustomHex);
    }
    setStyle(nextStyle);
    const customIds = data.customSections.map((s) => s.id);
    const nextSingle = isSingleColumnLayout(fmt.layoutType);
    const prevSingle = isSingleColumnLayout(style.layoutType);
    if (nextSingle && !prevSingle) {
      const merged = [...layout.mainOrder, ...layout.sidebarOrder].filter(
        (id, idx, arr) => arr.indexOf(id) === idx
      );
      setLayout({ mainOrder: merged, sidebarOrder: [], hiddenSections: layout.hiddenSections });
    } else if (!nextSingle && prevSingle) {
      setLayout(buildDefaultLayoutForType(fmt.layoutType, customIds));
    }
    showToast(`Applied "${fmt.name}"`);
    if (window.innerWidth < 1024) {
      setMobileMode('preview');
    }
  };

  const handleQuickColorChange = (
    palette: ResumeColorPalette | null,
    customHex?: string | null
  ) => {
    setStyle((s) => {
      if (palette) return applyPaletteToStyle(s, palette);
      if (customHex) return applyCustomAccentToStyle(s, customHex);
      return applyPaletteToStyle(
        s,
        RESUME_COLOR_PALETTES.find((p) => p.primaryColor === activeFormat.primaryColor) ||
          RESUME_COLOR_PALETTES[0]
      );
    });
  };

  const handleMoveSection = (
    sectionId: ResumeSectionId,
    targetZone: ResumeDropZone,
    targetIndex: number
  ) => {
    pushHistory();
    setLayout((prev) => {
      const nextMain = prev.mainOrder.filter((id) => id !== sectionId);
      const nextSidebar = prev.sidebarOrder.filter((id) => id !== sectionId);
      const targetList = targetZone === 'sidebar' ? nextSidebar : nextMain;
      const safeIdx = Math.max(0, Math.min(targetList.length, targetIndex));
      targetList.splice(safeIdx, 0, sectionId);
      return { ...prev, mainOrder: nextMain, sidebarOrder: nextSidebar };
    });
  };

  const handleSwapSidebarAndMain = () => {
    if (isSingleColumnLayout(style.layoutType)) {
      const customIds = data.customSections.map((s) => s.id);
      setStyle((s) => ({ ...s, layoutType: 'sidebar-left' }));
      setLayout(buildDefaultLayoutForType('sidebar-left', customIds));
      showToast('Switched to two-column layout so you can swap Sidebar ↔ Main.');
      return;
    }
    pushHistory();
    setLayout((prev) => ({
      ...prev,
      mainOrder: [...prev.sidebarOrder],
      sidebarOrder: [...prev.mainOrder],
    }));
    showToast('Swapped Sidebar sections ↔ Main sections.');
  };

  const handleFlipSidebarSide = () => {
    pushHistory();
    setStyle((s) => {
      const leftSide = new Set<ResumeLayoutType>([
        'sidebar-left',
        'diagonal-left',
        'sidebar-card-left',
        'vertical-name',
        'date-left-column',
        'minimal-two-col',
        'sidebar-stripe-edge',
        'corner-triangle',
        'overlap-name-rail',
        'hero-name-left-rail',
        'navy-rail-split-band',
        'circled-badge-timeline',
        'timeline-dot-rail',
        'hatched-dark-sidebar',
        'navy-timeline-sidebar',
        'yellow-star-sidebar',
        'amber-corner-charcoal',
        'emerald-pixel-sidebar',
        'wave-starburst-header',
        'dark-pill-hero',
        'emerald-pill-sidebar',
        'diamond-star-clean',
        'navy-diagonal-edge',
      ]);
      const nextType: ResumeLayoutType = leftSide.has(s.layoutType)
        ? 'sidebar-right'
        : 'sidebar-left';
      return { ...s, layoutType: nextType };
    });
    showToast('Flipped sidebar between Left and Right.');
  };

  const handleMoveSectionToZone = (secId: ResumeSectionId, zone: ResumeDropZone) => {
    if (isSingleColumnLayout(style.layoutType)) {
      setStyle((s) => ({ ...s, layoutType: 'sidebar-left' }));
    }
    handleMoveSection(
      secId,
      zone,
      zone === 'sidebar' ? layout.sidebarOrder.length : layout.mainOrder.length
    );
    showToast(`Moved section to ${zone === 'sidebar' ? 'Sidebar' : 'Main Column'}.`);
  };

  const handleResetToTemplateDefault = () => {
    const fmt = getResumeFormatById(formatId) || RESUME_FORMATS[0];
    pushHistory();
    setStyle(buildStyleFromFormat(fmt, { showPhoto: style.showPhoto }));
    setLayout(
      buildDefaultLayoutForType(
        fmt.layoutType,
        data.customSections.map((s) => s.id)
      )
    );
    showToast(`Reset design to "${fmt.name}" defaults.`);
  };

  const handleToggleSectionHidden = (id: ResumeSectionId) => {
    pushHistory();
    setLayout((prev) => ({
      ...prev,
      hiddenSections: prev.hiddenSections.includes(id)
        ? prev.hiddenSections.filter((x) => x !== id)
        : [...prev.hiddenSections, id],
    }));
  };

  const handleTogglePhoto = (enabled: boolean) => {
    pushHistory();
    writePhotoDisabledFlag(!enabled);
    if (enabled && !data.basics.photoDataUrl) {
      setData((d) => ({ ...d, basics: { ...d.basics, photoDataUrl: samplePortraitUrl } }));
    }
    setStyle((s) => ({ ...s, showPhoto: enabled }));
    showToast(enabled ? 'Profile photo enabled.' : 'Profile photo disabled — hidden cleanly.');
  };

  const handleUseDemoPhoto = () => {
    pushHistory();
    writePhotoDisabledFlag(false);
    setData((d) => ({ ...d, basics: { ...d.basics, photoDataUrl: samplePortraitUrl } }));
    setStyle((s) => ({ ...s, showPhoto: true }));
    showToast('Demo profile photo restored.');
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressPhotoToDataUrl(file, 640);
      pushHistory();
      writePhotoDisabledFlag(false);
      setData((d) => ({ ...d, basics: { ...d.basics, photoDataUrl: dataUrl } }));
      setStyle((s) => ({ ...s, showPhoto: true }));
      setOpenAccordion('photo');
      if (studioTab !== 'content') setStudioTab('content');
      showToast('Profile photo replaced — included in your resume & exports.');
    } catch (err: any) {
      showToast(err?.message || 'Could not load that image.');
    }
  };

  const handleAddCustomSection = () => {
    pushHistory();
    const id = `custom_${uid('sec').replace(/[^a-z0-9_]/gi, '')}` as `custom_${string}`;
    setData((d) => ({
      ...d,
      customSections: [
        ...d.customSections,
        {
          id,
          title: 'Publications / Volunteer',
          items: [
            { id: uid('ci'), title: 'Item title', subtitle: 'Organization', date: '2025', details: 'Brief highlight or impact.' },
          ],
        },
      ],
    }));
    setLayout((l) => ({ ...l, mainOrder: [...l.mainOrder, id] }));
    setOpenAccordion(id);
    setSelectedSection(id);
  };

  const persistCurrentForAtsChecker = (source: 'export' | 'editor') => {
    saveResumeDraftSnapshot(data, layout, formatId, style, !style.showPhoto);
    saveAtsSnapshot({
      data,
      layout,
      formatId,
      style,
      source,
      fileName: data.basics.fullName ? `${data.basics.fullName} Resume` : 'Resume',
    });
  };

  const executeExport = async (kind: 'pdf' | 'docx' | 'txt' | 'json' | 'print') => {
    setExportSheetOpen(false);
    const baseName = (data.basics.fullName || 'resume')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'resume';

    if (kind === 'print') {
      window.print();
      return;
    }

    setExportingKind(kind);
    try {
      if (kind === 'pdf') {
        const bytes = await exportResumeToPdf(data, layout, style);
        const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
          type: 'application/pdf',
        });
        await onProtectedExport(blob, `${baseName}-resume.pdf`, 'application/pdf', 'resume-maker', 'download');
        showToast('ATS PDF exported with clickable links!');
      } else if (kind === 'docx') {
        const blob = await exportResumeToDocx(data, layout, style);
        await onProtectedExport(
          blob,
          `${baseName}-resume.docx`,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'resume-maker',
          'download'
        );
        showToast('Word (.docx) exported with clickable links!');
      } else if (kind === 'txt') {
        const text = exportResumeToPlainText(data, layout, style);
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        await onProtectedExport(blob, `${baseName}-resume.txt`, 'text/plain', 'resume-maker', 'download');
        showToast('Plain text exported!');
      } else if (kind === 'json') {
        const json = exportResumeToJson(data, layout, formatId, style);
        const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        await onProtectedExport(blob, `${baseName}-resume.json`, 'application/json', 'resume-maker', 'download');
        showToast('Resume JSON saved (re-import anytime)!');
      }
    } catch (err: any) {
      showToast(err?.message || 'Export failed. Please try again.');
    } finally {
      setExportingKind(null);
    }
  };

  const handleExport = async (kind: 'pdf' | 'docx' | 'txt' | 'json' | 'print') => {
    setExportSheetOpen(false);
    if (kind === 'json' || kind === 'print') {
      await executeExport(kind);
      return;
    }
    persistCurrentForAtsChecker('export');
    setPendingExportChoice({ mode: 'standard', kind });
  };

  const handleOptimizeUniversalAts = () => {
    pushHistory();
    const res = applyWorkdayFixes(data, layout, style, formatId);
    setData(res.data);
    setLayout(res.layout);
    setStyle(res.style);
    showToast(
      res.changes.length > 0
        ? `Corrected ATS issues (design kept): ${res.changes.join(', ')}`
        : 'No text or date issues found. Your resume design and layout are untouched.'
    );
  };

  const executeExportUniversalAts = async (kind: 'pdf' | 'docx' | 'txt') => {
    setExportSheetOpen(false);
    const baseName =
      (data.basics.fullName || 'resume')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'resume';
    setExportingKind(`ats-${kind}`);
    try {
      if (kind === 'pdf') {
        const bytes = await exportWorkdayPdf(data, layout, style);
        const blob = new Blob(
          [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
          { type: 'application/pdf' }
        );
        await onProtectedExport(
          blob,
          `${baseName}-ats-resume.pdf`,
          'application/pdf',
          'resume-maker',
          'download'
        );
        showToast('ATS-safe PDF exported (single-column, compatible with all job sites).');
      } else if (kind === 'docx') {
        const blob = await exportWorkdayDocx(data, layout, style);
        await onProtectedExport(
          blob,
          `${baseName}-ats-resume.docx`,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'resume-maker',
          'download'
        );
        showToast('ATS-safe Word (.docx) exported (zero tables or images).');
      } else {
        const text = exportWorkdayPlainText(data, layout);
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        await onProtectedExport(
          blob,
          `${baseName}-ats-resume.txt`,
          'text/plain',
          'resume-maker',
          'download'
        );
        showToast('ATS plain text (.txt) exported.');
      }
    } catch (err: any) {
      showToast(err?.message || 'ATS export failed. Please try again.');
    } finally {
      setExportingKind(null);
    }
  };

  const handleExportUniversalAts = async (kind: 'pdf' | 'docx' | 'txt') => {
    setExportSheetOpen(false);
    persistCurrentForAtsChecker('export');
    setPendingExportChoice({ mode: 'ats', kind });
  };

  const handleAddSkillKeyword = (keyword: string) => {
    const clean = keyword.trim();
    if (!clean) return;
    pushHistory();
    setData((d) => {
      const exists = d.skills.some((g) =>
        g.items.some((item) => item.trim().toLowerCase() === clean.toLowerCase())
      );
      if (exists) return d;
      if (d.skills.length === 0) {
        return {
          ...d,
          skills: [{ id: uid('sk'), category: 'Core Skills', items: [clean], level: 4 }],
        };
      }
      const nextSkills = [...d.skills];
      nextSkills[0] = { ...nextSkills[0], items: [...nextSkills[0].items, clean] };
      return { ...d, skills: nextSkills };
    });
    showToast(`Added "${clean}" to Skills.`);
  };

  // --- Import Handlers ---
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStudioTab('import');
    setMobileMode('import');
    setExportSheetOpen(false);
    setImporting(true);
    setImportError(null);
    try {
      const res = await importResumeFromFile(file);
      setLastImportedFileName(file.name);
      setImportPreview(res);
      showToast(`Parsed "${file.name}". Choose Replace or Merge below.`);
    } catch (err: any) {
      setImportError(err?.message || 'Could not parse the uploaded resume file.');
    } finally {
      setImporting(false);
    }
  };

  const handleImportPasted = () => {
    if (!importText.trim()) {
      setImportError('Paste resume text, LinkedIn copy, Markdown, or JSON first.');
      return;
    }
    setImportError(null);
    try {
      const res = importResumeFromTextOrJson(importText, 'Pasted content');
      setImportPreview(res);
    } catch (err: any) {
      setImportError(err?.message || 'Could not parse pasted text.');
    }
  };

  const handleImportUrl = async () => {
    if (!importUrl.trim()) {
      setImportError('Enter a public website or portfolio URL.');
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const res = await importResumeFromUrl(importUrl.trim());
      setImportPreview(res);
    } catch (err: any) {
      setImportError(err?.message || 'Could not import from that URL. Try copying the page text instead.');
    } finally {
      setImporting(false);
    }
  };

  const applyImport = (mode: 'replace' | 'merge') => {
    if (!importPreview) return;
    pushHistory();
    const incomingCustomIds = (importPreview.data.customSections || []).map((cs) => cs.id);
    if (mode === 'replace') {
      const nextData = {
        ...importPreview.data,
        basics: {
          ...importPreview.data.basics,
          photoDataUrl: importPreview.data.basics.photoDataUrl || data.basics.photoDataUrl,
        },
      };
      setData(nextData);
      if (importPreview.layout) {
        setLayout(importPreview.layout);
      } else {
        setLayout((prev) => {
          const existing = new Set([...prev.mainOrder, ...prev.sidebarOrder]);
          const toAdd = incomingCustomIds.filter((id) => !existing.has(id));
          if (toAdd.length === 0) return prev;
          if (prev.sidebarOrder.length > 0) {
            return { ...prev, sidebarOrder: [...prev.sidebarOrder, ...toAdd] };
          }
          return { ...prev, mainOrder: [...prev.mainOrder, ...toAdd] };
        });
      }
      if (importPreview.formatId) setFormatId(importPreview.formatId);
      if (importPreview.style) setStyle(importPreview.style);
    } else {
      setData((prev) => mergeImportedResume(prev, importPreview.data));
      if (incomingCustomIds.length > 0) {
        setLayout((prev) => {
          const existing = new Set([...prev.mainOrder, ...prev.sidebarOrder]);
          const toAdd = incomingCustomIds.filter((id) => !existing.has(id));
          if (toAdd.length === 0) return prev;
          if (prev.sidebarOrder.length > 0) {
            return { ...prev, sidebarOrder: [...prev.sidebarOrder, ...toAdd] };
          }
          return { ...prev, mainOrder: [...prev.mainOrder, ...toAdd] };
        });
      }
    }
    showToast(mode === 'replace' ? 'Resume replaced with imported data.' : 'Imported sections merged into your resume.');
    setImportPreview(null);
    setImportText('');
    setImportUrl('');
    setStudioTab('content');
    setMobileMode('preview');
  };

  const handleResetDemo = () => {
    pushHistory();
    writePhotoDisabledFlag(false);
    const fmt = RESUME_FORMATS[0];
    const nextData = structuredClone(DEFAULT_RESUME_DATA);
    nextData.basics.photoDataUrl = samplePortraitUrl;
    setData(nextData);
    setLayout(buildDefaultLayoutForType(fmt.layoutType));
    setFormatId(fmt.id);
    setStyle(buildStyleFromFormat(fmt, { showPhoto: true }));
    showToast('Reset to sample resume with demo photo.');
  };

  const inputCls =
    'w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/35';

  const labelCls = 'block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1';

  const updateBasics = (patch: Partial<ResumeData['basics']>) => {
    setData((d) => ({ ...d, basics: { ...d.basics, ...patch } }));
  };

  const accordionHeader = (id: string, title: string, count?: number) => {
    const open = openAccordion === id;
    return (
      <button
        type="button"
        onClick={() => setOpenAccordion(open ? '' : id)}
        className="w-full flex items-center justify-between px-3 py-3 text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
      >
        <span className="truncate">
          {title}
          {count !== undefined && (
            <span className="ml-1.5 text-[11px] font-normal text-slate-400 tabular-nums">({count})</span>
          )}
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
      </button>
    );
  };

  const moveItem = <T,>(arr: T[], fromIdx: number, toIdx: number): T[] => {
    if (toIdx < 0 || toIdx >= arr.length || fromIdx === toIdx) return arr;
    const next = [...arr];
    const [item] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, item);
    return next;
  };

  const handleMoveSectionOrder = (secId: ResumeSectionId, direction: -1 | 1) => {
    pushHistory();
    setLayout((prev) => {
      const mainIdx = prev.mainOrder.indexOf(secId);
      if (mainIdx !== -1) {
        const nextIdx = mainIdx + direction;
        if (nextIdx < 0 || nextIdx >= prev.mainOrder.length) return prev;
        return { ...prev, mainOrder: moveItem(prev.mainOrder, mainIdx, nextIdx) };
      }
      const sideIdx = prev.sidebarOrder.indexOf(secId);
      if (sideIdx !== -1) {
        const nextIdx = sideIdx + direction;
        if (nextIdx < 0 || nextIdx >= prev.sidebarOrder.length) return prev;
        return { ...prev, sidebarOrder: moveItem(prev.sidebarOrder, sideIdx, nextIdx) };
      }
      return prev;
    });
  };

  const renderMoveButtons = (
    idx: number,
    length: number,
    onMove: (nextIdx: number) => void,
    label: string,
  ) => (
    <div className="inline-flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        disabled={idx <= 0}
        onClick={() => onMove(idx - 1)}
        className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
        aria-label={`Move ${label} up`}
        title={`Move ${label} up`}
      >
        <ChevronUp className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        disabled={idx >= length - 1}
        onClick={() => onMove(idx + 1)}
        className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
        aria-label={`Move ${label} down`}
        title={`Move ${label} down`}
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const customLinks = Array.isArray(data.basics.links) ? data.basics.links : [];

  const isDemoPhoto = Boolean(data.basics.photoDataUrl && data.basics.photoDataUrl === samplePortraitUrl);

  const renderContentTab = () => (
    <div className="space-y-3">
      {/* Always-Visible Demo/Uploaded Profile Photo Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
            {style.showPhoto && data.basics.photoDataUrl ? (
              <img
                src={data.basics.photoDataUrl}
                alt={data.basics.fullName || 'Profile photo'}
                className="w-full h-full object-cover"
                style={{ objectPosition: `50% ${style.photoFocusY ?? 25}%` }}
              />
            ) : (
              <Camera className="w-5 h-5 text-slate-400" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(style.showPhoto)}
                onChange={(e) => handleTogglePhoto(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-rose-600 accent-rose-600 cursor-pointer"
              />
              <span>Include profile photo</span>
            </label>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {!style.showPhoto
                ? 'Disabled — photo is completely hidden in resume & exports.'
                : isDemoPhoto
                  ? 'Showing demo headshot. Replace with your own photo.'
                  : 'Using your uploaded photo in resume & PDF/Word exports.'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isDemoPhoto || !data.basics.photoDataUrl ? 'Upload / Replace Photo' : 'Replace Photo'}</span>
          </button>
          {!isDemoPhoto && (
            <button
              type="button"
              onClick={handleUseDemoPhoto}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer min-h-[40px]"
              title="Restore default demo headshot"
            >
              Demo Pic
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpenAccordion(openAccordion === 'photo' ? '' : 'photo')}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            Frame
          </button>
        </div>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
      {/* Basics & Clickable Links */}
      <div>
        {accordionHeader('basics', 'Header, Contact & Clickable Links')}
        {openAccordion === 'basics' && (
          <div className="px-3 pb-4 pt-1 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className={labelCls}>Full Name</label>
                <input className={inputCls} value={data.basics.fullName} onChange={(e) => updateBasics({ fullName: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Job Title / Headline</label>
                <input className={inputCls} value={data.basics.jobTitle} onChange={(e) => updateBasics({ jobTitle: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Email (clickable mailto:)</label>
                <input type="email" className={inputCls} value={data.basics.email} onChange={(e) => updateBasics({ email: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Phone (clickable tel:)</label>
                <input className={inputCls} value={data.basics.phone} onChange={(e) => updateBasics({ phone: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Location</label>
                <input className={inputCls} value={data.basics.location} onChange={(e) => updateBasics({ location: e.target.value })} placeholder="City, State / Country" />
              </div>
              <div>
                <label className={labelCls}>LinkedIn URL</label>
                <input className={inputCls} value={data.basics.linkedin} onChange={(e) => updateBasics({ linkedin: e.target.value })} placeholder="https://linkedin.com/in/..." />
              </div>
              <div>
                <label className={labelCls}>GitHub URL</label>
                <input className={inputCls} value={data.basics.github} onChange={(e) => updateBasics({ github: e.target.value })} placeholder="https://github.com/..." />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Website / Portfolio URL</label>
                <input className={inputCls} value={data.basics.website} onChange={(e) => updateBasics({ website: e.target.value })} placeholder="https://yourportfolio.com" />
              </div>
            </div>

            {/* Extra Custom Clickable Links */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5 text-rose-600" />
                  Extra Clickable Links
                </span>
                <button
                  type="button"
                  onClick={() => {
                    pushHistory();
                    updateBasics({
                      links: [...customLinks, { id: uid('lnk'), label: 'Behance', url: 'https://' }],
                    });
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add link
                </button>
              </div>
              {customLinks.map((lnk, idx) => (
                <div key={lnk.id} className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                  <input
                    className={`${inputCls} flex-1 min-w-[90px] sm:max-w-[120px]`}
                    placeholder="Label"
                    value={lnk.label}
                    onChange={(e) => {
                      const next = [...customLinks];
                      next[idx] = { ...lnk, label: e.target.value };
                      updateBasics({ links: next });
                    }}
                  />
                  <input
                    className={`${inputCls} flex-[2] min-w-[130px]`}
                    placeholder="https://..."
                    value={lnk.url}
                    onChange={(e) => {
                      const next = [...customLinks];
                      next[idx] = { ...lnk, url: e.target.value };
                      updateBasics({ links: next });
                    }}
                  />
                  {renderMoveButtons(
                    idx,
                    customLinks.length,
                    (nextIdx) => {
                      pushHistory();
                      updateBasics({ links: moveItem(customLinks, idx, nextIdx) });
                    },
                    `link ${idx + 1}`,
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      pushHistory();
                      updateBasics({ links: customLinks.filter((x) => x.id !== lnk.id) });
                    }}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                    aria-label="Remove link"
                    title="Remove link"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={style.underlineLinks !== false}
                  onChange={(e) => setStyle((s) => ({ ...s, underlineLinks: e.target.checked }))}
                  className="rounded border-slate-300 text-rose-600"
                />
                Underline clickable links (PDF, Word &amp; preview)
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Portrait Photo & Frame Shapes */}
      <div>
        {accordionHeader('photo', 'Profile Photo & Frame Format')}
        {openAccordion === 'photo' && (
          <div className="px-3 pb-4 pt-1 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(style.showPhoto)}
                  onChange={(e) => handleTogglePhoto(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600 accent-rose-600"
                />
                Include photo in resume
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Replace Photo
                </button>
                {!isDemoPhoto && (
                  <button
                    type="button"
                    onClick={handleUseDemoPhoto}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Demo
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className={labelCls}>Or paste image URL</label>
              <input
                className={inputCls}
                value={
                  !data.basics.photoDataUrl ||
                  data.basics.photoDataUrl.startsWith('data:') ||
                  data.basics.photoDataUrl === samplePortraitUrl
                    ? ''
                    : data.basics.photoDataUrl
                }
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (!v || /^https?:\/\//i.test(v)) {
                    writePhotoDisabledFlag(false);
                    updateBasics({ photoDataUrl: v || samplePortraitUrl });
                    setStyle((s) => ({ ...s, showPhoto: true }));
                  }
                }}
                placeholder="https://example.com/headshot.jpg"
              />
            </div>

            <div>
              <label className={labelCls}>Photo Shape / Frame</label>
              <div className="grid grid-cols-4 gap-1.5">
                {RESUME_PHOTO_SHAPES.map((sh) => (
                  <button
                    key={sh.value}
                    type="button"
                    onClick={() => setStyle((s) => ({ ...s, photoShape: sh.value, showPhoto: true }))}
                    className={`py-2 px-1 text-[10px] font-medium rounded-lg border transition-colors cursor-pointer ${
                      (style.photoShape || 'circle') === sh.value
                        ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className={labelCls}>Photo Position</label>
              <div className="grid grid-cols-2 gap-1.5">
                {RESUME_PHOTO_POSITIONS.map((pos) => (
                  <button
                    key={pos.value}
                    type="button"
                    onClick={() => setStyle((s) => ({ ...s, photoPosition: pos.value, showPhoto: true }))}
                    className={`py-2 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                      (style.photoPosition || 'header-left') === pos.value
                        ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Size ({style.photoSizePx ?? 78}px)</label>
                <input
                  type="range"
                  min={56}
                  max={128}
                  value={style.photoSizePx ?? 78}
                  onChange={(e) => setStyle((s) => ({ ...s, photoSizePx: Number(e.target.value) }))}
                  className="w-full accent-rose-600"
                />
              </div>
              <div>
                <label className={labelCls}>Vertical crop ({style.photoFocusY ?? 25}%)</label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={style.photoFocusY ?? 25}
                  onChange={(e) => setStyle((s) => ({ ...s, photoFocusY: Number(e.target.value) }))}
                  className="w-full accent-rose-600"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Summary */}
      <div>
        {accordionHeader('summary', data.sectionTitles.summary)}
        {openAccordion === 'summary' && (
          <div className="px-3 pb-4 pt-1 space-y-2">
            <textarea
              rows={4}
              className={inputCls}
              value={data.basics.summary}
              onChange={(e) => updateBasics({ summary: e.target.value })}
              placeholder="Write a sharp 2–4 line summary highlighting impact and core strengths."
            />
          </div>
        )}
      </div>

      {/* Experience */}
      <div>
        {accordionHeader('experience', data.sectionTitles.experience, data.experience.length)}
        {openAccordion === 'experience' && (
          <div className="px-3 pb-4 pt-1 space-y-3">
            {data.experience.map((exp, idx) => (
              <div key={exp.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                    Role #{idx + 1}{exp.role ? ` · ${exp.role}` : ''}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {renderMoveButtons(
                      idx,
                      data.experience.length,
                      (nextIdx) => {
                        pushHistory();
                        setData((d) => ({ ...d, experience: moveItem(d.experience, idx, nextIdx) }));
                      },
                      `experience ${idx + 1}`,
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory();
                        setData((d) => ({ ...d, experience: d.experience.filter((x) => x.id !== exp.id) }));
                      }}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      aria-label="Delete experience"
                      title="Delete experience"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input className={inputCls} placeholder="Role title" value={exp.role} onChange={(e) => {
                    const next = [...data.experience]; next[idx] = { ...exp, role: e.target.value }; setData((d) => ({ ...d, experience: next }));
                  }} />
                  <input className={inputCls} placeholder="Company" value={exp.company} onChange={(e) => {
                    const next = [...data.experience]; next[idx] = { ...exp, company: e.target.value }; setData((d) => ({ ...d, experience: next }));
                  }} />
                  <input className={inputCls} placeholder="Company link (optional)" value={exp.companyUrl || ''} onChange={(e) => {
                    const next = [...data.experience]; next[idx] = { ...exp, companyUrl: e.target.value }; setData((d) => ({ ...d, experience: next }));
                  }} />
                  <input className={inputCls} placeholder="Location" value={exp.location} onChange={(e) => {
                    const next = [...data.experience]; next[idx] = { ...exp, location: e.target.value }; setData((d) => ({ ...d, experience: next }));
                  }} />
                  <input className={inputCls} placeholder="Start date" value={exp.startDate} onChange={(e) => {
                    const next = [...data.experience]; next[idx] = { ...exp, startDate: e.target.value }; setData((d) => ({ ...d, experience: next }));
                  }} />
                  <input className={inputCls} placeholder="End date" disabled={exp.current} value={exp.current ? 'Present' : exp.endDate} onChange={(e) => {
                    const next = [...data.experience]; next[idx] = { ...exp, endDate: e.target.value }; setData((d) => ({ ...d, experience: next }));
                  }} />
                </div>
                <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input type="checkbox" checked={exp.current} onChange={(e) => {
                    const next = [...data.experience]; next[idx] = { ...exp, current: e.target.checked }; setData((d) => ({ ...d, experience: next }));
                  }} />
                  Currently working here
                </label>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Bullet Points</span>
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory();
                        const next = [...data.experience];
                        next[idx] = { ...exp, bullets: [...exp.bullets, ''] };
                        setData((d) => ({ ...d, experience: next }));
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add bullet
                    </button>
                  </div>
                  {exp.bullets.map((b, bIdx) => (
                    <div key={bIdx} className="flex items-center gap-1">
                      <input
                        className={inputCls}
                        placeholder={`Achievement #${bIdx + 1}`}
                        value={b}
                        onChange={(e) => {
                          const next = [...data.experience];
                          const bullets = [...exp.bullets];
                          bullets[bIdx] = e.target.value;
                          next[idx] = { ...exp, bullets };
                          setData((d) => ({ ...d, experience: next }));
                        }}
                      />
                      {renderMoveButtons(
                        bIdx,
                        exp.bullets.length,
                        (nextBIdx) => {
                          pushHistory();
                          const next = [...data.experience];
                          next[idx] = { ...exp, bullets: moveItem(exp.bullets, bIdx, nextBIdx) };
                          setData((d) => ({ ...d, experience: next }));
                        },
                        `bullet ${bIdx + 1}`,
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          pushHistory();
                          const next = [...data.experience];
                          next[idx] = { ...exp, bullets: exp.bullets.filter((_, i) => i !== bIdx) };
                          setData((d) => ({ ...d, experience: next }));
                        }}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label="Remove bullet"
                        title="Remove bullet"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                pushHistory();
                setData((d) => ({
                  ...d,
                  experience: [
                    ...d.experience,
                    { id: uid('exp'), role: 'Role Title', company: 'Company Name', location: '', startDate: '2023', endDate: 'Present', current: true, bullets: ['Delivered measurable impact using ...'] },
                  ],
                }));
              }}
              className="w-full py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-600 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Experience
            </button>
          </div>
        )}
      </div>

      {/* Education */}
      <div>
        {accordionHeader('education', data.sectionTitles.education, data.education.length)}
        {openAccordion === 'education' && (
          <div className="px-3 pb-4 pt-1 space-y-3">
            {data.education.map((edu, idx) => (
              <div key={edu.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                    Education #{idx + 1}{edu.degree ? ` · ${edu.degree}` : ''}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {renderMoveButtons(
                      idx,
                      data.education.length,
                      (nextIdx) => {
                        pushHistory();
                        setData((d) => ({ ...d, education: moveItem(d.education, idx, nextIdx) }));
                      },
                      `education ${idx + 1}`,
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory();
                        setData((d) => ({ ...d, education: d.education.filter((x) => x.id !== edu.id) }));
                      }}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      aria-label="Delete education"
                      title="Delete education"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input className={`${inputCls} col-span-2`} placeholder="Degree" value={edu.degree} onChange={(e) => {
                    const next = [...data.education]; next[idx] = { ...edu, degree: e.target.value }; setData((d) => ({ ...d, education: next }));
                  }} />
                  <input className={inputCls} placeholder="School / University" value={edu.school} onChange={(e) => {
                    const next = [...data.education]; next[idx] = { ...edu, school: e.target.value }; setData((d) => ({ ...d, education: next }));
                  }} />
                  <input className={inputCls} placeholder="Location" value={edu.location} onChange={(e) => {
                    const next = [...data.education]; next[idx] = { ...edu, location: e.target.value }; setData((d) => ({ ...d, education: next }));
                  }} />
                  <input className={inputCls} placeholder="Start" value={edu.startDate} onChange={(e) => {
                    const next = [...data.education]; next[idx] = { ...edu, startDate: e.target.value }; setData((d) => ({ ...d, education: next }));
                  }} />
                  <input className={inputCls} placeholder="End" value={edu.endDate} onChange={(e) => {
                    const next = [...data.education]; next[idx] = { ...edu, endDate: e.target.value }; setData((d) => ({ ...d, education: next }));
                  }} />
                  <input className={inputCls} placeholder="GPA (optional)" value={edu.gpa} onChange={(e) => {
                    const next = [...data.education]; next[idx] = { ...edu, gpa: e.target.value }; setData((d) => ({ ...d, education: next }));
                  }} />
                  <input className={inputCls} placeholder="Honors / coursework" value={edu.details} onChange={(e) => {
                    const next = [...data.education]; next[idx] = { ...edu, details: e.target.value }; setData((d) => ({ ...d, education: next }));
                  }} />
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                pushHistory();
                setData((d) => ({
                  ...d,
                  education: [...d.education, { id: uid('edu'), degree: 'Degree', school: 'University', location: '', startDate: '2019', endDate: '2023', gpa: '', details: '' }],
                }));
              }}
              className="w-full py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-600 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Education
            </button>
          </div>
        )}
      </div>

      {/* Skills */}
      <div>
        {accordionHeader('skills', data.sectionTitles.skills, data.skills.length)}
        {openAccordion === 'skills' && (
          <div className="px-3 pb-4 pt-1 space-y-3">
            {data.skills.map((g, idx) => (
              <div key={g.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
                <div className="flex items-center gap-1.5">
                  <input className={inputCls} placeholder="Group name" value={g.category} onChange={(e) => {
                    const next = [...data.skills]; next[idx] = { ...g, category: e.target.value }; setData((d) => ({ ...d, skills: next }));
                  }} />
                  {renderMoveButtons(
                    idx,
                    data.skills.length,
                    (nextIdx) => {
                      pushHistory();
                      setData((d) => ({ ...d, skills: moveItem(d.skills, idx, nextIdx) }));
                    },
                    `skill group ${idx + 1}`,
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      pushHistory();
                      setData((d) => ({ ...d, skills: d.skills.filter((x) => x.id !== g.id) }));
                    }}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                    aria-label="Delete skill group"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  className={inputCls}
                  placeholder="Comma-separated skills"
                  value={g.items.join(', ')}
                  onChange={(e) => {
                    const next = [...data.skills];
                    next[idx] = { ...g, items: e.target.value.split(',').map((s) => s.trim()) };
                    setData((d) => ({ ...d, skills: next }));
                  }}
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>Proficiency level</span>
                  <input type="range" min={1} max={5} value={g.level} onChange={(e) => {
                    const next = [...data.skills]; next[idx] = { ...g, level: Number(e.target.value) }; setData((d) => ({ ...d, skills: next }));
                  }} className="w-28 accent-rose-600" />
                  <span className="tabular-nums font-medium">{g.level}/5</span>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                pushHistory();
                setData((d) => ({ ...d, skills: [...d.skills, { id: uid('sk'), category: 'Tools', items: ['Skill A', 'Skill B'], level: 4 }] }));
              }}
              className="w-full py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-600 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Skill Group
            </button>
          </div>
        )}
      </div>

      {/* Projects (with clickable links) */}
      <div>
        {accordionHeader('projects', data.sectionTitles.projects, data.projects.length)}
        {openAccordion === 'projects' && (
          <div className="px-3 pb-4 pt-1 space-y-3">
            {data.projects.map((p, idx) => (
              <div key={p.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                    Project #{idx + 1}{p.name ? ` · ${p.name}` : ''}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {renderMoveButtons(
                      idx,
                      data.projects.length,
                      (nextIdx) => {
                        pushHistory();
                        setData((d) => ({ ...d, projects: moveItem(d.projects, idx, nextIdx) }));
                      },
                      `project ${idx + 1}`,
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory();
                        setData((d) => ({ ...d, projects: d.projects.filter((x) => x.id !== p.id) }));
                      }}
                      className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      aria-label="Delete project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input className={inputCls} placeholder="Project name" value={p.name} onChange={(e) => {
                    const next = [...data.projects]; next[idx] = { ...p, name: e.target.value }; setData((d) => ({ ...d, projects: next }));
                  }} />
                  <input className={inputCls} placeholder="Dates" value={p.dates} onChange={(e) => {
                    const next = [...data.projects]; next[idx] = { ...p, dates: e.target.value }; setData((d) => ({ ...d, projects: next }));
                  }} />
                  <input className={`${inputCls} col-span-2`} placeholder="Clickable URL (https://...)" value={p.link} onChange={(e) => {
                    const next = [...data.projects]; next[idx] = { ...p, link: e.target.value }; setData((d) => ({ ...d, projects: next }));
                  }} />
                </div>
                <input className={inputCls} placeholder="Short description" value={p.description} onChange={(e) => {
                  const next = [...data.projects]; next[idx] = { ...p, description: e.target.value }; setData((d) => ({ ...d, projects: next }));
                }} />
                <textarea rows={2} className={inputCls} placeholder="Highlights (one per line)" value={p.bullets.join('\n')} onChange={(e) => {
                  const next = [...data.projects]; next[idx] = { ...p, bullets: e.target.value.split('\n') }; setData((d) => ({ ...d, projects: next }));
                }} />
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                pushHistory();
                setData((d) => ({
                  ...d,
                  projects: [...d.projects, { id: uid('prj'), name: 'Project Name', role: 'Creator', link: 'https://', dates: '2025', description: '', bullets: ['Built ...'] }],
                }));
              }}
              className="w-full py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-600 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Project
            </button>
          </div>
        )}
      </div>

      {/* Certifications (with clickable credential URL) */}
      <div>
        {accordionHeader('certifications', data.sectionTitles.certifications, data.certifications.length)}
        {openAccordion === 'certifications' && (
          <div className="px-3 pb-4 pt-1 space-y-2.5">
            {data.certifications.map((c, idx) => (
              <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
                <div className="flex items-center gap-1.5">
                  <input className={inputCls} placeholder="Certificate name" value={c.name} onChange={(e) => {
                    const next = [...data.certifications]; next[idx] = { ...c, name: e.target.value }; setData((d) => ({ ...d, certifications: next }));
                  }} />
                  {renderMoveButtons(
                    idx,
                    data.certifications.length,
                    (nextIdx) => {
                      pushHistory();
                      setData((d) => ({ ...d, certifications: moveItem(d.certifications, idx, nextIdx) }));
                    },
                    `certification ${idx + 1}`,
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      pushHistory();
                      setData((d) => ({ ...d, certifications: d.certifications.filter((x) => x.id !== c.id) }));
                    }}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                    aria-label="Delete certification"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input className={inputCls} placeholder="Issuer" value={c.issuer} onChange={(e) => {
                    const next = [...data.certifications]; next[idx] = { ...c, issuer: e.target.value }; setData((d) => ({ ...d, certifications: next }));
                  }} />
                  <input className={inputCls} placeholder="Year" value={c.date} onChange={(e) => {
                    const next = [...data.certifications]; next[idx] = { ...c, date: e.target.value }; setData((d) => ({ ...d, certifications: next }));
                  }} />
                </div>
                <input className={inputCls} placeholder="Credential verification URL (optional)" value={c.credentialUrl || ''} onChange={(e) => {
                  const next = [...data.certifications]; next[idx] = { ...c, credentialUrl: e.target.value }; setData((d) => ({ ...d, certifications: next }));
                }} />
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                pushHistory();
                setData((d) => ({ ...d, certifications: [...d.certifications, { id: uid('cert'), name: 'Certification', issuer: '', date: '2025', credentialId: '' }] }));
              }}
              className="w-full py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-600 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Certification
            </button>
          </div>
        )}
      </div>

      {/* Languages & Awards */}
      <div>
        {accordionHeader('languages', data.sectionTitles.languages, data.languages.length)}
        {openAccordion === 'languages' && (
          <div className="px-3 pb-4 pt-1 space-y-2">
            {data.languages.map((l, idx) => (
              <div key={l.id} className="flex items-center gap-1.5">
                <input className={inputCls} placeholder="Language" value={l.name} onChange={(e) => {
                  const next = [...data.languages]; next[idx] = { ...l, name: e.target.value }; setData((d) => ({ ...d, languages: next }));
                }} />
                <input className={inputCls} placeholder="Proficiency" value={l.proficiency} onChange={(e) => {
                  const next = [...data.languages]; next[idx] = { ...l, proficiency: e.target.value }; setData((d) => ({ ...d, languages: next }));
                }} />
                {renderMoveButtons(
                  idx,
                  data.languages.length,
                  (nextIdx) => {
                    pushHistory();
                    setData((d) => ({ ...d, languages: moveItem(d.languages, idx, nextIdx) }));
                  },
                  `language ${idx + 1}`,
                )}
                <button
                  type="button"
                  onClick={() => {
                    pushHistory();
                    setData((d) => ({ ...d, languages: d.languages.filter((x) => x.id !== l.id) }));
                  }}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                  aria-label="Delete language"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => { pushHistory(); setData((d) => ({ ...d, languages: [...d.languages, { id: uid('lang'), name: 'Spanish', proficiency: 'Conversational', level: 3 }] })); }} className="w-full py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-600 inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Language
            </button>
          </div>
        )}
      </div>

      <div>
        {accordionHeader('awards', data.sectionTitles.awards, data.awards.length)}
        {openAccordion === 'awards' && (
          <div className="px-3 pb-4 pt-1 space-y-2">
            {data.awards.map((a, idx) => (
              <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-2">
                <div className="flex items-center gap-1.5">
                  <input className={inputCls} placeholder="Award title" value={a.title} onChange={(e) => {
                    const next = [...data.awards]; next[idx] = { ...a, title: e.target.value }; setData((d) => ({ ...d, awards: next }));
                  }} />
                  {renderMoveButtons(
                    idx,
                    data.awards.length,
                    (nextIdx) => {
                      pushHistory();
                      setData((d) => ({ ...d, awards: moveItem(d.awards, idx, nextIdx) }));
                    },
                    `award ${idx + 1}`,
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      pushHistory();
                      setData((d) => ({ ...d, awards: d.awards.filter((x) => x.id !== a.id) }));
                    }}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                    aria-label="Delete award"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input className={inputCls} placeholder="Issuer" value={a.issuer} onChange={(e) => {
                    const next = [...data.awards]; next[idx] = { ...a, issuer: e.target.value }; setData((d) => ({ ...d, awards: next }));
                  }} />
                  <input className={inputCls} placeholder="Year" value={a.date} onChange={(e) => {
                    const next = [...data.awards]; next[idx] = { ...a, date: e.target.value }; setData((d) => ({ ...d, awards: next }));
                  }} />
                </div>
                <input className={inputCls} placeholder="Details" value={a.description} onChange={(e) => {
                  const next = [...data.awards]; next[idx] = { ...a, description: e.target.value }; setData((d) => ({ ...d, awards: next }));
                }} />
              </div>
            ))}
            <button type="button" onClick={() => { pushHistory(); setData((d) => ({ ...d, awards: [...d.awards, { id: uid('awd'), title: 'Award', issuer: '', date: '2025', description: '' }] })); }} className="w-full py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-600 inline-flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Award
            </button>
          </div>
        )}
      </div>

      {/* Custom sections */}
      {data.customSections.map((cs, csIdx) => (
        <div key={cs.id}>
          {accordionHeader(cs.id, cs.title, cs.items.length)}
          {openAccordion === cs.id && (
            <div className="px-3 pb-4 pt-1 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <input className={inputCls} value={cs.title} onChange={(e) => {
                  const next = [...data.customSections]; next[csIdx] = { ...cs, title: e.target.value }; setData((d) => ({ ...d, customSections: next }));
                }} />
                {renderMoveButtons(
                  csIdx,
                  data.customSections.length,
                  (nextIdx) => {
                    pushHistory();
                    setData((d) => ({ ...d, customSections: moveItem(d.customSections, csIdx, nextIdx) }));
                  },
                  `section ${cs.title}`,
                )}
                <button type="button" onClick={() => {
                  pushHistory();
                  setData((d) => ({ ...d, customSections: d.customSections.filter((x) => x.id !== cs.id) }));
                  setLayout((l) => ({
                    mainOrder: l.mainOrder.filter((x) => x !== cs.id),
                    sidebarOrder: l.sidebarOrder.filter((x) => x !== cs.id),
                    hiddenSections: l.hiddenSections.filter((x) => x !== cs.id),
                  }));
                }} className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0" aria-label="Delete custom section">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              {cs.items.map((it, iIdx) => (
                <div key={it.id} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-slate-500">Item #{iIdx + 1}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {renderMoveButtons(
                        iIdx,
                        cs.items.length,
                        (nextIIdx) => {
                          pushHistory();
                          const next = [...data.customSections];
                          next[csIdx] = { ...cs, items: moveItem(cs.items, iIdx, nextIIdx) };
                          setData((d) => ({ ...d, customSections: next }));
                        },
                        `item ${iIdx + 1}`,
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          pushHistory();
                          const next = [...data.customSections];
                          next[csIdx] = { ...cs, items: cs.items.filter((x) => x.id !== it.id) };
                          setData((d) => ({ ...d, customSections: next }));
                        }}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Delete item"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <input className={inputCls} placeholder="Title" value={it.title} onChange={(e) => {
                    const next = [...data.customSections];
                    const items = [...cs.items]; items[iIdx] = { ...it, title: e.target.value };
                    next[csIdx] = { ...cs, items }; setData((d) => ({ ...d, customSections: next }));
                  }} />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input className={inputCls} placeholder="Subtitle" value={it.subtitle} onChange={(e) => {
                      const next = [...data.customSections];
                      const items = [...cs.items]; items[iIdx] = { ...it, subtitle: e.target.value };
                      next[csIdx] = { ...cs, items }; setData((d) => ({ ...d, customSections: next }));
                    }} />
                    <input className={inputCls} placeholder="Date" value={it.date} onChange={(e) => {
                      const next = [...data.customSections];
                      const items = [...cs.items]; items[iIdx] = { ...it, date: e.target.value };
                      next[csIdx] = { ...cs, items }; setData((d) => ({ ...d, customSections: next }));
                    }} />
                  </div>
                  <input className={inputCls} placeholder="Details" value={it.details} onChange={(e) => {
                    const next = [...data.customSections];
                    const items = [...cs.items]; items[iIdx] = { ...it, details: e.target.value };
                    next[csIdx] = { ...cs, items }; setData((d) => ({ ...d, customSections: next }));
                  }} />
                </div>
              ))}
              <button type="button" onClick={() => {
                pushHistory();
                const next = [...data.customSections];
                next[csIdx] = { ...cs, items: [...cs.items, { id: uid('ci'), title: 'New item', subtitle: '', date: '', details: '' }] };
                setData((d) => ({ ...d, customSections: next }));
              }} className="w-full py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                + Add item
              </button>
            </div>
          )}
        </div>
      ))}

      {/* QR Code */}
      <div>
        {accordionHeader('qrcode', 'QR Code (Optional)')}
        {openAccordion === 'qrcode' && (
          <div className="px-3 pb-4 pt-1 space-y-3">
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <QrCode className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Add a scannable QR code in the bottom corner of your CV for instant contact or portfolio access.</span>
            </div>
            <div>
              <label className={labelCls}>QR Code Type</label>
              <select
                className={inputCls}
                value={data.qrCode?.type || 'disabled'}
                onChange={(e) => {
                  const nextType = e.target.value as NonNullable<ResumeData['qrCode']>['type'];
                  setData((d) => ({
                    ...d,
                    qrCode: {
                      type: nextType,
                      value: d.qrCode?.value || '',
                      label:
                        d.qrCode?.label ||
                        (nextType === 'vcard'
                          ? 'Save Contact'
                          : nextType === 'whatsapp'
                            ? 'WhatsApp'
                            : nextType === 'website'
                              ? 'Portfolio'
                              : ''),
                      sizePx: d.qrCode?.sizePx || 58,
                    },
                  }));
                }}
              >
                <option value="disabled">Disabled (Hidden)</option>
                <option value="vcard">Contact Card (vCard)</option>
                <option value="website">Website / Portfolio</option>
                <option value="social">LinkedIn / Social Profile</option>
                <option value="phone">Phone Call Link</option>
                <option value="whatsapp">WhatsApp Chat</option>
                <option value="email">Email Address</option>
                <option value="text">Custom Text</option>
              </select>
            </div>
            {data.qrCode && data.qrCode.type !== 'disabled' && (
              <>
                <div>
                  <label className={labelCls}>Custom URL or Text (optional)</label>
                  <input
                    className={inputCls}
                    placeholder="Leave blank to auto-use your profile details"
                    value={data.qrCode.value || ''}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        qrCode: { ...d.qrCode!, value: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelCls}>Caption</label>
                    <input
                      className={inputCls}
                      placeholder="e.g. Scan CV"
                      value={data.qrCode.label || ''}
                      onChange={(e) =>
                        setData((d) => ({
                          ...d,
                          qrCode: { ...d.qrCode!, label: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Size ({data.qrCode.sizePx || 58}px)</label>
                    <input
                      type="range"
                      min={46}
                      max={82}
                      value={data.qrCode.sizePx || 58}
                      onChange={(e) =>
                        setData((d) => ({
                          ...d,
                          qrCode: { ...d.qrCode!, sizePx: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-rose-600 mt-2"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="p-3 bg-slate-50/70 dark:bg-slate-900">
        <button
          type="button"
          onClick={handleAddCustomSection}
          className="w-full py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Custom Section
        </button>
      </div>
      </div>
    </div>
  );

  const renderImportTab = () => (
    <div className="space-y-4 pb-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Import Resume From Any Source
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Upload a PDF, Word (.docx), HTML, TXT, Markdown, JSON Resume, or Yadvi export — or paste a public portfolio URL. All detected clickable links, skills, roles, and education map straight into our editor format.
        </p>

        <button
          type="button"
          disabled={importing}
          onClick={() => importFileRef.current?.click()}
          className="w-full mt-2 py-6 px-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-rose-500 bg-slate-50 dark:bg-slate-800/40 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer"
        >
          {importing ? (
            <Loader2 className="w-6 h-6 text-rose-600 animate-spin" />
          ) : (
            <Upload className="w-6 h-6 text-rose-600" />
          )}
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {lastImportedFileName
              ? 'Reupload a different PDF, DOCX, JSON, HTML or TXT'
              : 'Tap to upload PDF, DOCX, JSON, HTML or TXT'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Preserves embedded PDF &amp; Word hyperlinks automatically
          </div>
        </button>

        {lastImportedFileName && (
          <div className="mt-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              Last uploaded: <span className="font-semibold text-slate-900 dark:text-slate-100">{lastImportedFileName}</span>
            </div>
            <button
              type="button"
              disabled={importing}
              onClick={() => importFileRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-500 text-[11px] font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3 h-3" />
              Reupload Resume
            </button>
          </div>
        )}
      </div>

      {/* Import from another website URL */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        <label className="text-xs font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-rose-600" />
          Import From Website / Portfolio URL
        </label>
        <div className="flex gap-2">
          <input
            type="url"
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="https://example.com/my-resume"
            className={inputCls}
          />
          <button
            type="button"
            disabled={importing}
            onClick={handleImportUrl}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fetch
          </button>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Works with public portfolio pages, online CVs, and hosted JSON Resume URLs. Private/login-walled sites (like LinkedIn) can be imported by pasting their exported PDF or text below.
        </p>
      </div>

      {/* Paste text / JSON */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        <label className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Paste Resume Text, Markdown, or JSON
        </label>
        <textarea
          rows={6}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder="Paste text copied from LinkedIn, Indeed, Canva, FlowCV, or JSON Resume..."
          className={inputCls}
        />
        <button
          type="button"
          onClick={handleImportPasted}
          className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
        >
          Parse Pasted Resume
        </button>
      </div>

      {importError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{importError}</span>
        </div>
      )}

      {importPreview && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                Ready to import · {importPreview.sourceLabel}
              </div>
              <div className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                {importPreview.data.basics.fullName || 'Unnamed candidate'}
                {importPreview.data.basics.jobTitle ? ` · ${importPreview.data.basics.jobTitle}` : ''}
              </div>
            </div>
            <button type="button" onClick={() => setImportPreview(null)} className="text-emerald-700 dark:text-emerald-300 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-[11px] bg-white/80 dark:bg-slate-900/60 rounded-lg p-2.5 tabular-nums">
            <div><div className="font-bold text-slate-900 dark:text-slate-100">{importPreview.stats.experience}</div><div className="text-slate-500">Roles</div></div>
            <div><div className="font-bold text-slate-900 dark:text-slate-100">{importPreview.stats.education}</div><div className="text-slate-500">Education</div></div>
            <div><div className="font-bold text-slate-900 dark:text-slate-100">{importPreview.stats.skills}</div><div className="text-slate-500">Skills</div></div>
            <div><div className="font-bold text-slate-900 dark:text-slate-100">{importPreview.stats.projects}</div><div className="text-slate-500">Projects</div></div>
            <div><div className="font-bold text-slate-900 dark:text-slate-100">{importPreview.stats.certifications}</div><div className="text-slate-500">Certs</div></div>
            <div><div className="font-bold text-slate-900 dark:text-slate-100">{importPreview.stats.links}</div><div className="text-slate-500">Links</div></div>
          </div>
          {importPreview.warnings.map((w, i) => (
            <div key={i} className="text-[11px] text-amber-800 dark:text-amber-300">
              Note: {w}
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => applyImport('replace')}
              className="py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              Replace Resume
            </button>
            <button
              type="button"
              onClick={() => applyImport('merge')}
              className="py-2.5 rounded-lg border border-emerald-700 text-emerald-800 dark:text-emerald-200 text-xs font-semibold hover:bg-emerald-100/50 cursor-pointer"
            >
              Merge Into Current
            </button>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={() => importFileRef.current?.click()}
            className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-400 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-rose-600" />
            Choose Another File (Reupload)
          </button>
        </div>
      )}
    </div>
  );

  const renderDesignTab = () => (
    <div className="space-y-4 pb-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Color Palettes</div>
        <div className="grid grid-cols-2 gap-1.5">
          {RESUME_COLOR_PALETTES.map((pal) => {
            const active = pal.primaryColor === style.primaryColor;
            return (
              <button
                key={pal.id}
                type="button"
                onClick={() => setStyle((s) => applyPaletteToStyle(s, pal))}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left cursor-pointer ${
                  active ? 'border-rose-600 bg-rose-50/50 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <span className="w-4 h-4 rounded-full shrink-0 border border-black/10" style={{ backgroundColor: pal.primaryColor }} />
                <span className="text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate">{pal.name}</span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
            Theme Color
            <input type="color" value={style.primaryColor} onChange={(e) => setStyle((s) => applyCustomAccentToStyle(s, e.target.value))} className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer" />
          </label>
          <label className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
            Sidebar
            <input type="color" value={style.sidebarBg} onChange={(e) => setStyle((s) => ({ ...s, sidebarBg: e.target.value }))} className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer" />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
        <div>
          <label className={labelCls}>Font Family</label>
          <select className={inputCls} value={style.fontKey} onChange={(e) => setStyle((s) => ({ ...s, fontKey: e.target.value as ResumeFontKey }))}>
            {RESUME_FONT_OPTIONS.map((f) => (
              <option key={f.key} value={f.key}>{f.label}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelCls}>Paper Size</label>
            <select className={inputCls} value={style.paperSize} onChange={(e) => setStyle((s) => ({ ...s, paperSize: e.target.value as 'a4' | 'letter' }))}>
              <option value="a4">A4 (210 × 297 mm)</option>
              <option value="letter">US Letter (8.5 × 11 in)</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Layout Architecture</label>
            <select className={inputCls} value={style.layoutType} onChange={(e) => {
              const nextType = e.target.value as ResumeLayoutType;
              setStyle((s) => ({ ...s, layoutType: nextType }));
              const customIds = data.customSections.map((s) => s.id);
              if (isSingleColumnLayout(nextType)) {
                const merged = [...layout.mainOrder, ...layout.sidebarOrder].filter((id, idx, arr) => arr.indexOf(id) === idx);
                setLayout({ mainOrder: merged, sidebarOrder: [], hiddenSections: layout.hiddenSections });
              } else if (layout.sidebarOrder.length === 0) {
                setLayout(buildDefaultLayoutForType(nextType, customIds));
              }
            }}>
              {(Object.keys(RESUME_LAYOUT_LABELS) as ResumeLayoutType[]).map((lt) => (
                <option key={lt} value={lt}>{RESUME_LAYOUT_LABELS[lt]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Header Style</label>
            <select className={inputCls} value={style.headerStyle} onChange={(e) => setStyle((s) => ({ ...s, headerStyle: e.target.value as ResumeHeaderStyle }))}>
              {(['left', 'center', 'split', 'banner', 'dark-header', 'minimal-rule', 'framed', 'accent-top'] as ResumeHeaderStyle[]).map((hs) => (
                <option key={hs} value={hs}>{hs}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Section Style</label>
            <select className={inputCls} value={style.sectionStyle} onChange={(e) => setStyle((s) => ({ ...s, sectionStyle: e.target.value as ResumeSectionTitleStyle }))}>
              {(['underline', 'caps-rule', 'filled-bar', 'clean-space', 'double-rule', 'accent-title', 'boxed-label', 'corner-brackets', 'timeline-dot', 'pill-badge', 'ribbon', 'numbered'] as ResumeSectionTitleStyle[]).map((ss) => (
                <option key={ss} value={ss}>{ss}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Bullet Style</label>
            <select className={inputCls} value={style.bulletStyle} onChange={(e) => setStyle((s) => ({ ...s, bulletStyle: e.target.value as ResumeBulletStyle }))}>
              {(['disc', 'dash', 'square', 'chevron'] as ResumeBulletStyle[]).map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Skills Display</label>
            <select className={inputCls} value={style.skillStyle} onChange={(e) => setStyle((s) => ({ ...s, skillStyle: e.target.value as ResumeSkillStyle }))}>
              {(['comma', 'plain', 'columns', 'tags', 'bars', 'dots'] as ResumeSkillStyle[]).map((sk) => (
                <option key={sk} value={sk}>{sk}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <label className={labelCls}>Font Size ({style.fontSizePt.toFixed(1)}pt)</label>
            <input type="range" min={8.5} max={11.5} step={0.1} value={style.fontSizePt} onChange={(e) => setStyle((s) => ({ ...s, fontSizePt: Number(e.target.value) }))} className="w-full accent-rose-600" />
          </div>
          <div>
            <label className={labelCls}>Line Height ({style.lineHeight.toFixed(2)})</label>
            <input type="range" min={1.2} max={1.65} step={0.05} value={style.lineHeight} onChange={(e) => setStyle((s) => ({ ...s, lineHeight: Number(e.target.value) }))} className="w-full accent-rose-600" />
          </div>
          <div>
            <label className={labelCls}>Margins ({style.marginMm}mm)</label>
            <input type="range" min={8} max={22} value={style.marginMm} onChange={(e) => setStyle((s) => ({ ...s, marginMm: Number(e.target.value) }))} className="w-full accent-rose-600" />
          </div>
          <div>
            <label className={labelCls}>Section Gap ({style.sectionGapPx}px)</label>
            <input type="range" min={10} max={28} value={style.sectionGapPx} onChange={(e) => setStyle((s) => ({ ...s, sectionGapPx: Number(e.target.value) }))} className="w-full accent-rose-600" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 text-[11px] text-slate-700 dark:text-slate-300">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={style.showPhoto} onChange={(e) => handleTogglePhoto(e.target.checked)} /> Show Photo
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={style.showIcons} onChange={(e) => setStyle((s) => ({ ...s, showIcons: e.target.checked }))} /> Show Icons
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={style.showDividers} onChange={(e) => setStyle((s) => ({ ...s, showDividers: e.target.checked }))} /> Show Dividers
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={style.underlineLinks !== false} onChange={(e) => setStyle((s) => ({ ...s, underlineLinks: e.target.checked }))} /> Underline Links
          </label>
        </div>
      </div>

      {/* Section visibility, reorder & Sidebar <-> Main Swap */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Reorder &amp; Move Between Bars
          </div>
          <button
            type="button"
            onClick={handleResetToTemplateDefault}
            className="text-[10px] font-semibold text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset defaults
          </button>
        </div>

        {/* One-tap swap controls */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleSwapSidebarAndMain}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Swap Sidebar ↔ Main
          </button>
          <button
            type="button"
            onClick={handleFlipSidebarSide}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <LayoutTemplate className="w-3.5 h-3.5" /> Flip Left ↔ Right
          </button>
        </div>

        <div className="pt-1">
          <label className={labelCls}>Headline Case</label>
          <select
            className={inputCls}
            value={style.headlineCase || 'uppercase'}
            onChange={(e) =>
              setStyle((s) => ({
                ...s,
                headlineCase: e.target.value as NonNullable<ResumeStyleOptions['headlineCase']>,
              }))
            }
          >
            <option value="uppercase">UPPERCASE ALL LETTERS</option>
            <option value="title">Title Case</option>
            <option value="default">Original Case</option>
          </select>
        </div>

        {([
          { key: 'main', label: layout.sidebarOrder.length > 0 ? 'Main Column' : 'All Sections', list: layout.mainOrder },
          ...(layout.sidebarOrder.length > 0 ? [{ key: 'sidebar', label: 'Sidebar Column', list: layout.sidebarOrder }] : []),
        ] as Array<{ key: 'main' | 'sidebar'; label: string; list: ResumeSectionId[] }>).map((group) => (
          <div key={group.key} className="space-y-1">
            {group.label && (
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1 pt-1">
                {group.label}
              </div>
            )}
            {group.list.map((secId, sIdx) => {
              const hidden = layout.hiddenSections.includes(secId);
              const label = secId.startsWith('custom_')
                ? data.customSections.find((s) => s.id === secId)?.title || 'Custom Section'
                : data.sectionTitles[secId as ResumeCoreSectionId] || secId;
              const targetZone: ResumeDropZone = group.key === 'main' ? 'sidebar' : 'main';
              return (
                <div
                  key={secId}
                  className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleSectionHidden(secId)}
                    className="flex-1 flex items-center gap-2 text-left min-w-0 cursor-pointer"
                  >
                    {hidden ? <EyeOff className="w-3.5 h-3.5 text-slate-400 shrink-0" /> : <Eye className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    <span className={`truncate ${hidden ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-slate-200 font-medium'}`}>
                      {label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveSectionToZone(secId, targetZone)}
                    className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-600 shrink-0 cursor-pointer"
                    title={`Move to ${targetZone === 'sidebar' ? 'Sidebar' : 'Main Column'}`}
                  >
                    {targetZone === 'sidebar' ? '→ Side' : '→ Main'}
                  </button>
                  {renderMoveButtons(
                    sIdx,
                    group.list.length,
                    (nextIdx) => handleMoveSectionOrder(secId, nextIdx < sIdx ? -1 : 1),
                    `section ${label}`,
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );

  const renderAtsTab = (isMobile = false) => (
    <UniversalAtsPanel
      data={data}
      layout={layout}
      style={style}
      atsReport={atsReport}
      exportingKind={exportingKind}
      onOptimizeUniversalAts={handleOptimizeUniversalAts}
      onExportUniversalAts={handleExportUniversalAts}
      onAddSkillKeyword={handleAddSkillKeyword}
      onJumpToSection={(sec) => {
        setOpenAccordion(sec);
        if (isMobile) setMobileMode('edit');
        else setStudioTab('content');
      }}
    />
  );

  const activeLinksCount =
    (normalizeSafeHref(data.basics.email, 'email') ? 1 : 0) +
    (normalizeSafeHref(data.basics.phone, 'phone') ? 1 : 0) +
    (normalizeSafeHref(data.basics.linkedin, 'url') ? 1 : 0) +
    (normalizeSafeHref(data.basics.github, 'url') ? 1 : 0) +
    (normalizeSafeHref(data.basics.website, 'url') ? 1 : 0) +
    customLinks.filter((l) => normalizeSafeHref(l.url, 'url')).length +
    data.projects.filter((p) => normalizeSafeHref(p.link, 'url')).length +
    data.experience.filter((e) => normalizeSafeHref(e.companyUrl || '', 'url')).length +
    data.certifications.filter((c) => normalizeSafeHref(c.credentialUrl || '', 'url')).length;

  return (
    <div className="min-h-[calc(100dvh-56px)] lg:h-[calc(100dvh-64px)] flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Shared hidden inputs accessible from toolbar, zoom strip, and all studio tabs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadPhoto}
        className="hidden"
      />
      <input
        ref={importFileRef}
        type="file"
        accept=".pdf,.docx,.json,.txt,.md,.html,.htm"
        onChange={handleImportFile}
        className="hidden"
      />
      {/* Compact Workspace Toolbar */}
      <div className="print:hidden sticky top-14 md:top-16 z-30 h-12 sm:h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 sm:px-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-sm font-bold truncate">Resume Maker</h1>
          <span className="hidden sm:inline text-xs text-slate-400">·</span>
          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
            {activeFormat.name} · {RESUME_FORMATS.length} unique layouts · {activeLinksCount} links
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setStudioTab('ats');
              setMobileMode('ats');
            }}
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              studioTab === 'ats'
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:border-emerald-500'
            }`}
            title="Check compatibility across Workday, Naukri.com, Foundit, Shine.com, LinkedIn, Indeed & global ATS"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="tabular-nums">
              ATS {atsReport.score}/100 · {parserReport.passedCount}/{parserReport.totalCount}
            </span>
          </button>
          <a
            href="/ats-checker?source=editor"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => persistCurrentForAtsChecker('editor')}
            className="ats-shiny-btn hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
            title="Open full Free ATS Resume Checker in a new tab"
          >
            <ShieldCheck className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10">Check Free ATS</span>
          </a>
          <button
            type="button"
            disabled={importing}
            onClick={() => importFileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-rose-500 hover:text-rose-600 dark:hover:text-rose-400 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
            title="Upload or reupload a PDF, Word, JSON, HTML, or TXT resume"
          >
            {importing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-rose-600" />
            ) : (
              <Upload className="w-3.5 h-3.5 shrink-0 text-rose-600" />
            )}
            <span className="sm:hidden">Reupload</span>
            <span className="hidden sm:inline">Reupload Resume</span>
          </button>
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            title="Upload or replace your profile photo"
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Photo</span>
            <span className="hidden sm:inline">{isDemoPhoto ? 'Upload Photo' : 'Replace Photo'}</span>
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            className="hidden sm:inline-flex p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Reset sample resume"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={Boolean(exportingKind)}
            className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            {exportingKind === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => setExportSheetOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="md:hidden">Export</span>
            <span className="hidden md:inline">More</span>
          </button>
        </div>
      </div>

      {/* Main Split Studio (Desktop) / Single-Pane App View (Mobile) */}
      <div className="flex-1 flex flex-col lg:flex-row lg:overflow-hidden min-h-0">
        {/* Left Studio Panel — visible always on desktop, or according to mobileMode on mobile */}
        <aside
          className={`${
            mobileMode === 'preview' ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-[400px] xl:w-[430px] shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 lg:overflow-hidden print:hidden`}
        >
          {/* Desktop Segmented Studio Tabs */}
          <div className="hidden lg:grid grid-cols-5 gap-1 p-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
            {(
              [
                { id: 'content', label: 'Edit', icon: Edit3 },
                { id: 'import', label: 'Import', icon: Import },
                { id: 'formats', label: 'Layouts', icon: LayoutTemplate },
                { id: 'design', label: 'Design', icon: Palette },
                { id: 'ats', label: 'ATS', icon: ShieldCheck },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = studioTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStudioTab(t.id)}
                  className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 mb-0.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Panel Body */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 pb-36 lg:pb-6">
            {/* Desktop uses studioTab; Mobile uses mobileMode */}
            <div className="hidden lg:block">
              {studioTab === 'content' && renderContentTab()}
              {studioTab === 'import' && renderImportTab()}
              {studioTab === 'formats' && (
                <ResumeFormatGallery
                  activeFormatId={formatId}
                  userData={data}
                  photoEnabled={style.showPhoto}
                  onSelectFormat={handleSelectFormat}
                  onQuickColorChange={handleQuickColorChange}
                />
              )}
              {studioTab === 'design' && renderDesignTab()}
              {studioTab === 'ats' && renderAtsTab(false)}
            </div>
            <div className="lg:hidden">
              {mobileMode === 'edit' && renderContentTab()}
              {mobileMode === 'import' && renderImportTab()}
              {mobileMode === 'formats' && (
                <ResumeFormatGallery
                  activeFormatId={formatId}
                  userData={data}
                  photoEnabled={style.showPhoto}
                  onSelectFormat={handleSelectFormat}
                  onQuickColorChange={handleQuickColorChange}
                />
              )}
              {mobileMode === 'design' && renderDesignTab()}
              {mobileMode === 'ats' && renderAtsTab(true)}
            </div>
          </div>
        </aside>

        {/* Live Resume Canvas */}
        <div
          ref={canvasHostRef}
          className={`${
            mobileMode === 'preview' ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col items-center overflow-auto bg-slate-200/75 dark:bg-slate-950 p-3 sm:p-6 pb-36 lg:pb-12 relative`}
        >
          {/* Zoom Strip */}
          <div className="print:hidden sticky top-0 z-20 mb-4 inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-2 py-1 shadow-sm">
            <button
              type="button"
              onClick={() => {
                setAutoFit(false);
                setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))));
              }}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setAutoFit(true)}
              className="px-2 py-1 text-[11px] font-mono tabular-nums font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full cursor-pointer"
              title="Auto-fit page width"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoFit(false);
                setZoom((z) => Math.min(1.35, Number((z + 0.1).toFixed(2))));
              }}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
            <button
              type="button"
              disabled={importing}
              onClick={() => importFileRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
              title="Reupload a resume file (PDF, DOCX, JSON, HTML, TXT)"
            >
              <Upload className="w-3.5 h-3.5 text-rose-600" />
              <span>Reupload</span>
            </button>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer whitespace-nowrap"
              title="Upload or replace profile photo"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Photo</span>
            </button>
          </div>

          <div
            className="w-full flex justify-center print:block"
            style={{
              minHeight: `${Math.round((style.paperSize === 'letter' ? 1056 : 1123) * zoom + 24)}px`,
            }}
          >
            <ResumeCanvas
              data={data}
              layout={layout}
              style={style}
              zoom={zoom}
              selectedSection={selectedSection}
              onSelectSection={(secId) => {
                setSelectedSection(secId);
                setOpenAccordion(secId);
                setStudioTab('content');
              }}
              onMoveSection={handleMoveSection}
            />
          </div>
        </div>
      </div>

      {/* Mobile Preview Slide-up Customize Sheet (Templates | Style | Typography | Spacing | Layout) */}
      {mobileMode === 'preview' && mobileSheetTab && (
        <div
          className="print:hidden lg:hidden fixed inset-x-0 bottom-[114px] md:bottom-[58px] z-40 rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-2xl max-h-[55dvh] overflow-y-auto px-4 pt-3 pb-5 space-y-3"
          role="dialog"
          aria-label={`Customize ${mobileSheetTab}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold capitalize text-slate-900 dark:text-slate-100">
              {mobileSheetTab}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetToTemplateDefault}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
              <button
                type="button"
                onClick={() => setMobileSheetTab(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close customize sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {mobileSheetTab === 'style' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {RESUME_COLOR_PALETTES.slice(0, 12).map((pal) => {
                  const active = pal.primaryColor === style.primaryColor;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => setStyle((s) => applyPaletteToStyle(s, pal))}
                      className={`w-9 h-9 rounded-full border-2 flex items-center justify-center cursor-pointer transition-transform active:scale-95 ${
                        active ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: pal.primaryColor }}
                      aria-label={pal.name}
                    >
                      {active && <Check className="w-4 h-4 text-white" />}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Custom accent:</label>
                <input
                  type="color"
                  value={style.primaryColor}
                  onChange={(e) => setStyle((s) => applyCustomAccentToStyle(s, e.target.value))}
                  className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                />
              </div>
            </div>
          )}

          {mobileSheetTab === 'typography' && (
            <div className="space-y-3">
              <div>
                <label className={labelCls}>Headline style</label>
                <select
                  className={inputCls}
                  value={style.headlineCase || 'uppercase'}
                  onChange={(e) =>
                    setStyle((s) => ({
                      ...s,
                      headlineCase: e.target.value as NonNullable<ResumeStyleOptions['headlineCase']>,
                    }))
                  }
                >
                  <option value="uppercase">UPPERCASE ALL LETTERS</option>
                  <option value="title">Title Case</option>
                  <option value="default">Original Case</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Font</label>
                <select
                  className={inputCls}
                  value={style.fontKey}
                  onChange={(e) =>
                    setStyle((s) => ({ ...s, fontKey: e.target.value as ResumeFontKey }))
                  }
                >
                  {RESUME_FONT_OPTIONS.map((f) => (
                    <option key={f.key} value={f.key}>{f.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-medium mb-1">
                  <span>Font size</span>
                  <span className="font-mono tabular-nums">{style.fontSizePt.toFixed(1)} pt</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStyle((s) => ({ ...s, fontSizePt: Math.max(8, Number((s.fontSizePt - 0.5).toFixed(1))) }))}
                    className="w-9 h-9 rounded-full border border-slate-300 dark:border-slate-700 font-bold text-base cursor-pointer"
                  >
                    −
                  </button>
                  <input
                    type="range"
                    min={8}
                    max={13}
                    step={0.5}
                    value={style.fontSizePt}
                    onChange={(e) => setStyle((s) => ({ ...s, fontSizePt: Number(e.target.value) }))}
                    className="flex-1 accent-rose-600"
                  />
                  <button
                    type="button"
                    onClick={() => setStyle((s) => ({ ...s, fontSizePt: Math.min(13, Number((s.fontSizePt + 0.5).toFixed(1))) }))}
                    className="w-9 h-9 rounded-full border border-slate-300 dark:border-slate-700 font-bold text-base cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}

          {mobileSheetTab === 'spacing' && (
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span>Line height</span>
                  <span className="font-mono tabular-nums">{style.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={1.15}
                  max={1.7}
                  step={0.05}
                  value={style.lineHeight}
                  onChange={(e) => setStyle((s) => ({ ...s, lineHeight: Number(e.target.value) }))}
                  className="w-full accent-rose-600"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span>Section gap</span>
                  <span className="font-mono tabular-nums">{style.sectionGapPx} px</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={28}
                  value={style.sectionGapPx}
                  onChange={(e) => setStyle((s) => ({ ...s, sectionGapPx: Number(e.target.value) }))}
                  className="w-full accent-rose-600"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span>Page margins</span>
                  <span className="font-mono tabular-nums">{style.marginMm} mm</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={24}
                  value={style.marginMm}
                  onChange={(e) => setStyle((s) => ({ ...s, marginMm: Number(e.target.value) }))}
                  className="w-full accent-rose-600"
                />
              </div>
            </div>
          )}

          {mobileSheetTab === 'layout' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSwapSidebarAndMain}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" /> Swap Side ↔ Main
                </button>
                <button
                  type="button"
                  onClick={handleFlipSidebarSide}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <LayoutTemplate className="w-3.5 h-3.5" /> Flip Left ↔ Right
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileSheetTab(null);
                  setMobileMode('design');
                }}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                Open Full Section Order &amp; Column Controls
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mobile App Sub-Toolbar (above global bottom tab bar) */}
      <div className="print:hidden lg:hidden fixed bottom-[60px] md:bottom-0 left-0 right-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-1.5 py-1.5">
        {mobileMode === 'preview' ? (
          <div className="grid grid-cols-6 gap-1">
            <button
              type="button"
              onClick={() => {
                setMobileSheetTab(null);
                setMobileMode('edit');
              }}
              className="min-h-[42px] flex flex-col items-center justify-center rounded-xl text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Edit3 className="w-4 h-4 mb-0.5" /> Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileSheetTab(null);
                setMobileMode('formats');
              }}
              className="min-h-[42px] flex flex-col items-center justify-center rounded-xl text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LayoutTemplate className="w-4 h-4 mb-0.5" /> Templates
            </button>
            {(
              [
                { id: 'style', label: 'Style', icon: Palette },
                { id: 'typography', label: 'Type', icon: Type },
                { id: 'spacing', label: 'Spacing', icon: MoveVertical },
                { id: 'layout', label: 'Layout', icon: SlidersHorizontal },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = mobileSheetTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMobileSheetTab((cur) => (cur === item.id ? null : item.id))}
                  className={`min-h-[42px] flex flex-col items-center justify-center rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-0.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-6 gap-1">
            {(
              [
                { id: 'edit', label: 'Edit', icon: Edit3 },
                { id: 'import', label: 'Import', icon: Import },
                { id: 'formats', label: 'Layouts', icon: LayoutTemplate },
                { id: 'design', label: 'Design', icon: Palette },
                { id: 'ats', label: 'ATS', icon: ShieldCheck },
                { id: 'preview', label: 'Preview', icon: Eye },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              const active = mobileMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMobileSheetTab(null);
                    setMobileMode(m.id);
                  }}
                  className={`min-h-[42px] flex flex-col items-center justify-center rounded-xl text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-0.5" />
                  {m.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Export Bottom Sheet / Modal */}
      {exportSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setExportSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 pb-8 sm:pb-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">Export Resume</h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Clickable links &amp; portrait photo included
                </p>
              </div>
              <button type="button" onClick={() => setExportSheetOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              <div className="pb-2 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  ATS-safe for all job sites (Naukri, Foundit, Shine, Workday, LinkedIn &amp; Indeed)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportUniversalAts('pdf')}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> ATS PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportUniversalAts('docx')}
                    className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-emerald-600 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-semibold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" /> ATS DOCX
                  </button>
                </div>
              </div>
              <button type="button" onClick={() => handleExport('pdf')} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer">
                <FileText className="w-4 h-4" /> Download Designed PDF (with photo &amp; links)
              </button>
              <button type="button" onClick={() => handleExport('docx')} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer">
                <FileSpreadsheet className="w-4 h-4 text-blue-600" /> Download Designed Word (.docx)
              </button>
              <button type="button" onClick={() => handleExport('json')} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer">
                <FileJson className="w-4 h-4 text-emerald-600" /> Save Editable JSON Backup
              </button>
              <button type="button" onClick={() => handleExport('txt')} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer">
                <FileText className="w-4 h-4 text-slate-500" /> Download Plain Text (.txt)
              </button>
              <button type="button" onClick={() => handleExport('print')} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer">
                <Printer className="w-4 h-4 text-slate-500" /> Print / Save via Browser
              </button>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => importFileRef.current?.click()}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/20 hover:bg-rose-100/70 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-4 h-4" /> Reupload Resume (PDF, DOCX, JSON, TXT)
                </button>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <a
                href="/ats-checker?source=editor"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  persistCurrentForAtsChecker('editor');
                  setExportSheetOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 hover:bg-emerald-100/70 text-emerald-800 dark:text-emerald-300 text-xs font-semibold"
              >
                <ShieldCheck className="w-4 h-4" /> Check ATS Rank in New Tab
              </a>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 text-center">
              Active links: {formatLinkLabel(data.basics.website || data.basics.linkedin || data.basics.email) || 'none'} ({activeLinksCount} total)
            </div>
          </div>
        </div>
      )}

      {/* Export-Time ATS Rank Choice Modal */}
      {pendingExportChoice && (() => {
        const parserPct =
          parserReport.totalCount > 0
            ? (parserReport.passedCount / parserReport.totalCount) * 100
            : 100;
        const previewRank = Math.round(atsReport.score * 0.55 + parserPct * 0.45);
        const tier = getAtsTierLabel(previewRank);
        const runChosenExport = () => {
          const choice = pendingExportChoice;
          setPendingExportChoice(null);
          if (choice.mode === 'ats') {
            void executeExportUniversalAts(choice.kind);
          } else {
            void executeExport(choice.kind);
          }
        };
        return (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPendingExportChoice(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    Before you download your resume
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Your latest resume has been saved. Do you want to see your resume ATS rank in a new tab and download, or simply download your resume?
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingExportChoice(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  aria-label="Close dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Current ATS Rank Estimate
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {tier.label}
                  </div>
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                  {previewRank}/100
                </div>
              </div>

              <div className="space-y-2.5">
                <a
                  href="/ats-checker?source=export"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    persistCurrentForAtsChecker('export');
                    runChosenExport();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  View ATS Rank &amp; Download {pendingExportChoice.kind.toUpperCase()}
                </a>
                <button
                  type="button"
                  onClick={runChosenExport}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Simply Download Resume
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Subtle Toast */}
      {toast && (
        <div className="print:hidden fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-lg inline-flex items-center gap-1.5 max-w-[90vw]">
          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
};
