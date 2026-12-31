import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Upload,
  Type,
  Image as ImageIcon,
  Square,
  Circle,
  Minus,
  PenTool,
  MousePointer2,
  Download,
  Share2,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Plus,
  Trash2,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Copy,
  Layers,
  Loader2,
  Check,
  Sparkles,
  Droplets,
  ScanText,
  Signature,
  Pencil,
  RemoveFormatting,
  AArrowUp,
  AArrowDown,
  MoveVertical,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildDefaultLayoutForType,
  buildStyleFromFormat,
  getResumeFormatById,
} from '../data/resumeFormats';
import { importResumeFromFile } from '../lib/resumeImporter';
import { loadPdfFromHandoff, saveAtsSnapshot } from '../lib/atsSnapshot';
import { FontPicker } from './FontPicker';
import {
  CaseMenuButton,
  ColorSwatchPopover,
  FONT_SIZE_PRESETS,
  FONT_WEIGHT_PRESETS,
  LETTER_SPACING_PRESETS,
  LINE_SPACING_PRESETS,
  QUICK_STYLE_PRESETS,
  RibbonGroup,
  combineTextDecoration,
  stepFontSize,
  type FontWeightValue,
  type TextCaseMode,
} from './EditorRibbonParts';
import { loadGoogleFont } from '../data/googleFonts';
import { detectFontsFromPdf, type DetectedFont } from '../lib/fontDetect';
import { getPdfIconById } from '../data/pdfIcons';
import { IconStampModal, SignModal, WatermarkModal } from './PdfEditorModals';
import {
  createStarterPdf,
  exportEditedPdf,
  extractPdfEditableTextElements,
  extractPdfTextByPage,
  renderPdfBytesToPreviews,
  type PdfErasedRect,
  type PdfOverlayElement,
  type PdfPageInfo,
  type PdfWatermarkConfig,
} from '../lib/pdfEngine';

type ToolMode = 'select' | 'text' | 'rect' | 'circle' | 'line' | 'draw';

interface PdfEditorViewProps {
  incomingImage?: { dataUrl: string; name: string } | null;
  incomingPdf?: { bytes: Uint8Array; name: string } | null;
  onConsumeIncomingImage: () => void;
  onConsumeIncomingPdf?: () => void;
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void>;
}

const MAX_HISTORY = 25;

export const PdfEditorView: React.FC<PdfEditorViewProps> = ({
  incomingImage,
  incomingPdf,
  onConsumeIncomingImage,
  onConsumeIncomingPdf,
  onProtectedExport,
}) => {
  const [pdfName, setPdfName] = useState('Project_Brief.pdf');
  const [basePdfBytes, setBasePdfBytes] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState<PdfPageInfo[]>([]);
  const [activePageId, setActivePageId] = useState<string>('');
  const [elements, setElements] = useState<PdfOverlayElement[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [tool, setTool] = useState<ToolMode>('select');
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [detectedFonts, setDetectedFonts] = useState<DetectedFont[]>([]);
  const [erasedRects, setErasedRects] = useState<PdfErasedRect[]>([]);
  const [watermark, setWatermark] = useState<PdfWatermarkConfig | null>(null);
  const [ocrBusy, setOcrBusy] = useState(false);

  // Modals
  const [signOpen, setSignOpen] = useState(false);
  const [iconOpen, setIconOpen] = useState(false);
  const [watermarkOpen, setWatermarkOpen] = useState(false);
  const [exportAtsPromptOpen, setExportAtsPromptOpen] = useState(false);
  const [checkingAts, setCheckingAts] = useState(false);

  // History stacks for undo/redo
  const [past, setPast] = useState<PdfOverlayElement[][]>([]);
  const [future, setFuture] = useState<PdfOverlayElement[][]>([]);
  const [erasedPast, setErasedPast] = useState<PdfErasedRect[][]>([]);
  const [erasedFuture, setErasedFuture] = useState<PdfErasedRect[][]>([]);

  // Drawing & dragging state
  const [drawingStroke, setDrawingStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const [drawColor, setDrawColor] = useState('#0f172a');
  const [drawWidth, setDrawWidth] = useState(2.5);

  // Persistent default text formatting (keeps ribbon active even when nothing is selected)
  const [defaultTextStyle, setDefaultTextStyle] = useState<{
    fontFamily: string;
    fontSize: number;
    fontWeight: FontWeightValue;
    fontStyle: 'normal' | 'italic';
    textDecoration: 'none' | 'underline';
    strikethrough: boolean;
    textTransform: TextCaseMode;
    textAlign: 'left' | 'center' | 'right' | 'justify';
    color: string;
    bgColor: string;
    borderColor: string;
    borderWidth: number;
    lineHeight: number;
    letterSpacing: number;
  }>({
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 16,
    fontWeight: '400',
    fontStyle: 'normal',
    textDecoration: 'none',
    strikethrough: false,
    textTransform: 'none',
    textAlign: 'left',
    color: '#0f172a',
    bgColor: 'transparent',
    borderColor: 'transparent',
    borderWidth: 0,
    lineHeight: 1.25,
    letterSpacing: 0,
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    stageW: number;
    stageH: number;
  } | null>(null);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  const commitElements = useCallback(
    (next: PdfOverlayElement[] | ((prev: PdfOverlayElement[]) => PdfOverlayElement[])) => {
      setElements((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), prev]);
        setFuture([]);
        return resolved;
      });
    },
    []
  );

  // Bootstrap starter PDF once on mount
  useEffect(() => {
    let mounted = true;
    createStarterPdf()
      .then(async (bytes) => {
        const previews = await renderPdfBytesToPreviews(bytes, 1.5);
        if (!mounted) return;
        setBasePdfBytes(bytes);
        setPages(previews);
        if (previews[0]) {
          setActivePageId(previews[0].id);
          setElements([
            {
              id: 'sample-heading',
              pageId: previews[0].id,
              type: 'text',
              x: 0.08,
              y: 0.24,
              width: 0.84,
              height: 0.08,
              text: 'Edit this text or choose from 1,000+ Google Fonts',
              fontFamily: 'Playfair Display',
              fontSize: 22,
              fontWeight: '600',
              fontStyle: 'normal',
              textDecoration: 'none',
              textAlign: 'left',
              color: '#0f172a',
              bgColor: 'transparent',
              opacity: 1,
            },
          ]);
          loadGoogleFont('Playfair Display');
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Consume PDF handed off from Free ATS Resume Checker (in-memory prop or IndexedDB)
  useEffect(() => {
    const consume = async (bytes: Uint8Array, name: string) => {
      if (!bytes.length) return;
      const safeName = name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`;
      const f = new File(
        [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
        safeName,
        { type: 'application/pdf' }
      );
      await handleLoadPdf(f);
    };

    if (incomingPdf && incomingPdf.bytes.length > 0) {
      void consume(incomingPdf.bytes, incomingPdf.name);
      onConsumeIncomingPdf?.();
      return;
    }

    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('from') === 'ats') {
      void loadPdfFromHandoff().then((rec) => {
        if (rec) void consume(rec.bytes, rec.name);
      });
    }
  }, [incomingPdf]);

  // Consume image passed in from Background Remover or Resizer
  useEffect(() => {
    if (!incomingImage || !activePageId) return;
    const imgEl = new Image();
    imgEl.onload = () => {
      const ratio = imgEl.naturalHeight / Math.max(1, imgEl.naturalWidth);
      const w = 0.34;
      const h = Math.min(0.45, w * ratio * 0.72);
      const newId = crypto.randomUUID();
      commitElements((prev) => [
        ...prev,
        {
          id: newId,
          pageId: activePageId,
          type: 'image',
          x: 0.32,
          y: 0.38,
          width: w,
          height: Math.max(0.08, h),
          imageSrc: incomingImage.dataUrl,
          imageName: incomingImage.name,
          opacity: 1,
          rotation: 0,
        },
      ]);
      setSelectedId(newId);
      setTool('select');
      flashToast(`Attached "${incomingImage.name}" to your PDF page.`);
      onConsumeIncomingImage();
    };
    imgEl.src = incomingImage.dataUrl;
  }, [incomingImage, activePageId, commitElements, flashToast, onConsumeIncomingImage]);

  const activePage = pages.find((p) => p.id === activePageId) || pages[0];
  const pageElements = elements.filter((e) => activePage && e.pageId === activePage.id);
  const selectedEl = elements.find((e) => e.id === selectedId) || null;

  const updateElement = useCallback(
    (id: string, patch: Partial<PdfOverlayElement>, recordHistory = false) => {
      const applyPatch = (e: PdfOverlayElement): PdfOverlayElement => {
        if (e.id !== id) return e;
        const merged = { ...e, ...patch };
        if (e.isExistingPdfText) {
          merged.modified = true;
        }
        return merged;
      };
      if (recordHistory) {
        commitElements((prev) => prev.map(applyPatch));
      } else {
        setElements((prev) => prev.map(applyPatch));
      }
    },
    [commitElements]
  );

  const activeTextEl = selectedEl?.type === 'text' ? selectedEl : null;
  const activeTextStyle = {
    fontFamily: activeTextEl?.fontFamily || defaultTextStyle.fontFamily,
    fontSize: activeTextEl?.fontSize ?? defaultTextStyle.fontSize,
    fontWeight: activeTextEl?.fontWeight || defaultTextStyle.fontWeight,
    fontStyle: activeTextEl?.fontStyle || defaultTextStyle.fontStyle,
    textDecoration: activeTextEl?.textDecoration || defaultTextStyle.textDecoration,
    strikethrough: activeTextEl?.strikethrough ?? defaultTextStyle.strikethrough,
    textTransform: (activeTextEl?.textTransform || defaultTextStyle.textTransform) as TextCaseMode,
    textAlign: (activeTextEl?.textAlign || defaultTextStyle.textAlign) as 'left' | 'center' | 'right' | 'justify',
    color: activeTextEl?.color || defaultTextStyle.color,
    bgColor: activeTextEl?.bgColor ?? defaultTextStyle.bgColor,
    borderColor: activeTextEl?.borderColor ?? defaultTextStyle.borderColor,
    borderWidth: activeTextEl?.borderWidth ?? defaultTextStyle.borderWidth,
    lineHeight: activeTextEl?.lineHeight ?? defaultTextStyle.lineHeight,
    letterSpacing: activeTextEl?.letterSpacing ?? defaultTextStyle.letterSpacing,
  };

  const applyTextPatch = useCallback(
    (patch: Partial<typeof defaultTextStyle>, recordHistory = false) => {
      if (patch.fontFamily || patch.fontWeight) {
        loadGoogleFont(patch.fontFamily || activeTextStyle.fontFamily, patch.fontWeight || activeTextStyle.fontWeight);
      }
      setDefaultTextStyle((prev) => ({ ...prev, ...patch }));
      if (activeTextEl) {
        updateElement(activeTextEl.id, patch, recordHistory);
      }
    },
    [activeTextEl, updateElement]
  );

  const handleClearTextFormatting = () => {
    applyTextPatch(
      {
        fontWeight: '400',
        fontStyle: 'normal',
        textDecoration: 'none',
        strikethrough: false,
        textTransform: 'none',
        color: '#0f172a',
        bgColor: 'transparent',
        borderColor: 'transparent',
        borderWidth: 0,
        lineHeight: 1.25,
        letterSpacing: 0,
      },
      true
    );
  };

  const handleUndo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setFuture((f) => [elements, ...f.slice(0, MAX_HISTORY - 1)]);
    setPast((h) => h.slice(0, -1));
    setElements(prev);
    if (erasedPast.length > 0) {
      const prevErased = erasedPast[erasedPast.length - 1];
      setErasedFuture((f) => [erasedRects, ...f.slice(0, MAX_HISTORY - 1)]);
      setErasedPast((h) => h.slice(0, -1));
      setErasedRects(prevErased);
    }
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((h) => [...h, elements]);
    setFuture((f) => f.slice(1));
    setElements(next);
    if (erasedFuture.length > 0) {
      const nextErased = erasedFuture[0];
      setErasedPast((h) => [...h, erasedRects]);
      setErasedFuture((f) => f.slice(1));
      setErasedRects(nextErased);
    }
  };

  const handleLoadPdf = async (file: File) => {
    setLoading(true);
    try {
      const ab = await file.arrayBuffer();
      const bytes = new Uint8Array(ab);
      const [previews, foundFonts] = await Promise.all([
        renderPdfBytesToPreviews(bytes, 1.5),
        detectFontsFromPdf(bytes),
      ]);
      const extractedTextEls = await extractPdfEditableTextElements(bytes, previews);
      setBasePdfBytes(bytes);
      setPages(previews);
      setDetectedFonts(foundFonts);
      setPdfName(file.name.toLowerCase().endsWith('.pdf') ? file.name : `${file.name}.pdf`);
      setActivePageId(previews[0]?.id || '');
      setElements(extractedTextEls);
      setErasedRects([]);
      setErasedPast([]);
      setErasedFuture([]);
      setPast([]);
      setFuture([]);
      setSelectedId(null);
      setEditingTextId(null);
      if (foundFonts[0]) {
        setDefaultTextStyle((prev) => ({ ...prev, fontFamily: foundFonts[0].matchedFamily }));
      }
      const fontSummary = foundFonts[0]
        ? ` Auto-matched font: ${foundFonts[0].matchedFamily}.`
        : '';
      if (extractedTextEls.length > 0) {
        flashToast(
          `Loaded ${previews.length} page${previews.length === 1 ? '' : 's'} with ${extractedTextEls.length} editable text block${extractedTextEls.length === 1 ? '' : 's'}. Click any text to edit.${fontSummary}`
        );
      } else {
        flashToast(
          `Loaded ${previews.length} scanned/image page${previews.length === 1 ? '' : 's'}. Click OCR in the toolbar to detect text.`
        );
      }
    } catch {
      flashToast('Could not read that PDF file. Please choose a valid PDF.');
    } finally {
      setLoading(false);
    }
  };

  const handleAttachImageFile = (file: File) => {
    if (!activePage) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
        const w = 0.34;
        const h = Math.min(0.42, w * aspect * (activePage.widthPt / Math.max(1, activePage.heightPt)));
        const id = crypto.randomUUID();
        commitElements((prev) => [
          ...prev,
          {
            id,
            pageId: activePage.id,
            type: 'image',
            x: 0.3,
            y: 0.35,
            width: w,
            height: Math.max(0.08, h),
            imageSrc: dataUrl,
            imageName: file.name,
            opacity: 1,
            rotation: 0,
          },
        ]);
        setSelectedId(id);
        setTool('select');
        flashToast(`Attached "${file.name}" — drag corners to resize.`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const addQuickElement = (type: Exclude<ToolMode, 'select' | 'draw'>, xNorm = 0.14, yNorm = 0.3) => {
    if (!activePage) return;
    const id = crypto.randomUUID();
    let el: PdfOverlayElement;
    if (type === 'text') {
      el = {
        id,
        pageId: activePage.id,
        type: 'text',
        x: Math.min(0.65, Math.max(0.02, xNorm)),
        y: Math.min(0.85, Math.max(0.02, yNorm)),
        width: 0.38,
        height: 0.09,
        text: 'Type your text here',
        fontFamily: defaultTextStyle.fontFamily || detectedFonts[0]?.matchedFamily || 'Plus Jakarta Sans',
        fontSize: defaultTextStyle.fontSize,
        fontWeight: defaultTextStyle.fontWeight,
        fontStyle: defaultTextStyle.fontStyle,
        textDecoration: defaultTextStyle.textDecoration,
        strikethrough: defaultTextStyle.strikethrough,
        textTransform: defaultTextStyle.textTransform,
        textAlign: defaultTextStyle.textAlign,
        color: defaultTextStyle.color,
        bgColor: defaultTextStyle.bgColor,
        borderColor: defaultTextStyle.borderColor,
        borderWidth: defaultTextStyle.borderWidth,
        lineHeight: defaultTextStyle.lineHeight,
        letterSpacing: defaultTextStyle.letterSpacing,
        opacity: 1,
      };
    } else if (type === 'rect') {
      el = {
        id,
        pageId: activePage.id,
        type: 'rect',
        x: xNorm,
        y: yNorm,
        width: 0.24,
        height: 0.14,
        fillColor: 'rgba(225,29,72,0.12)',
        strokeColor: '#e11d48',
        strokeWidth: 2,
        opacity: 1,
      };
    } else if (type === 'circle') {
      el = {
        id,
        pageId: activePage.id,
        type: 'circle',
        x: xNorm,
        y: yNorm,
        width: 0.18,
        height: 0.13,
        fillColor: 'rgba(15,23,42,0.06)',
        strokeColor: '#0f172a',
        strokeWidth: 2,
        opacity: 1,
      };
    } else {
      el = {
        id,
        pageId: activePage.id,
        type: 'line',
        x: xNorm,
        y: yNorm,
        width: 0.3,
        height: 0.03,
        strokeColor: '#0f172a',
        strokeWidth: 2.5,
        opacity: 1,
      };
    }
    commitElements((prev) => [...prev, el]);
    setSelectedId(id);
    if (type === 'text') setEditingTextId(id);
    setTool('select');
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current || !activePage) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    if (tool === 'draw') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrawingStroke([{ x: nx, y: ny }]);
      setSelectedId(null);
      return;
    }

    if (tool !== 'select') {
      addQuickElement(tool, nx, ny);
      return;
    }

    setSelectedId(null);
    setEditingTextId(null);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();

    if (drawingStroke) {
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      setDrawingStroke((prev) => (prev ? [...prev, { x: nx, y: ny }] : null));
      return;
    }

    if (!dragRef.current) return;
    const d = dragRef.current;
    if (Math.abs(e.clientX - d.startX) < 3 && Math.abs(e.clientY - d.startY) < 3) {
      return;
    }
    const dx = (e.clientX - d.startX) / d.stageW;
    const dy = (e.clientY - d.startY) / d.stageH;

    if (d.mode === 'move') {
      updateElement(d.id, {
        x: Math.max(-0.05, Math.min(0.95, d.origX + dx)),
        y: Math.max(-0.05, Math.min(0.95, d.origY + dy)),
      });
    } else {
      updateElement(d.id, {
        width: Math.max(0.05, Math.min(1, d.origW + dx)),
        height: Math.max(0.03, Math.min(1, d.origH + dy)),
      });
    }
  };

  const handleStagePointerUp = () => {
    if (drawingStroke && drawingStroke.length > 1 && activePage) {
      const xs = drawingStroke.map((p) => p.x);
      const ys = drawingStroke.map((p) => p.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const maxX = Math.max(...xs);
      const maxY = Math.max(...ys);
      const id = crypto.randomUUID();
      commitElements((prev) => [
        ...prev,
        {
          id,
          pageId: activePage.id,
          type: 'draw',
          x: minX,
          y: minY,
          width: Math.max(0.02, maxX - minX),
          height: Math.max(0.02, maxY - minY),
          strokeColor: drawColor,
          strokeWidth: drawWidth,
          points: drawingStroke,
          opacity: 1,
        },
      ]);
    }
    setDrawingStroke(null);
    if (dragRef.current) {
      dragRef.current = null;
    }
  };

  const startDrag = (
    e: React.PointerEvent,
    el: PdfOverlayElement,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    if (!stageRef.current) return;
    if (mode === 'move' && editingTextId === el.id) return;
    const rect = stageRef.current.getBoundingClientRect();
    setSelectedId(el.id);
    dragRef.current = {
      id: el.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
      stageW: rect.width,
      stageH: rect.height,
    };
    setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), elements]);
    setFuture([]);
  };

  const addBlankPage = () => {
    const c = document.createElement('canvas');
    c.width = 595;
    c.height = 842;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 595, 842);
    const newPage: PdfPageInfo = {
      id: `blank-${crypto.randomUUID().slice(0, 8)}`,
      sourceIndex: null,
      rotation: 0,
      widthPt: 595.28,
      heightPt: 841.89,
      previewUrl: c.toDataURL('image/png'),
    };
    setPages((p) => [...p, newPage]);
    setActivePageId(newPage.id);
    flashToast('Added a new blank A4 page.');
  };

  const rotateActivePage = () => {
    if (!activePage) return;
    setPages((prev) =>
      prev.map((p) => (p.id === activePage.id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const deleteActivePage = () => {
    if (!activePage || pages.length <= 1) {
      flashToast('A PDF must contain at least one page.');
      return;
    }
    const nextPages = pages.filter((p) => p.id !== activePage.id);
    setPages(nextPages);
    setElements((els) => els.filter((e) => e.pageId !== activePage.id));
    setActivePageId(nextPages[0].id);
    setSelectedId(null);
  };

  const buildAndStorePdfAtsSnapshot = async (source: 'export' | 'pdf-editor') => {
    setCheckingAts(true);
    try {
      const pdfBytes = await exportEditedPdf({
        basePdfBytes,
        pages,
        elements,
        erasedRects,
        watermark,
      });
      const outName = pdfName.toLowerCase().endsWith('.pdf') ? pdfName : `${pdfName}.pdf`;
      const file = new File([new Uint8Array(pdfBytes)], outName, { type: 'application/pdf' });
      const imported = await importResumeFromFile(file);
      const fmt = getResumeFormatById('universal-ats-classic');
      saveAtsSnapshot({
        data: imported.data,
        layout: buildDefaultLayoutForType(fmt.layoutType),
        formatId: fmt.id,
        style: buildStyleFromFormat(fmt, { showPhoto: false, showIcons: false }),
        source,
        fileName: outName,
      });
      return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
    } catch {
      return null;
    } finally {
      setCheckingAts(false);
    }
  };

  const executeDownload = async (mode: 'download' | 'share', prebuiltBlob?: Blob | null) => {
    if (pages.length === 0) return;
    setExporting(true);
    try {
      const outName = pdfName.toLowerCase().endsWith('.pdf') ? pdfName : `${pdfName}.pdf`;
      let blob = prebuiltBlob || null;
      if (!blob) {
        const pdfBytes = await exportEditedPdf({
          basePdfBytes,
          pages,
          elements,
          erasedRects,
          watermark,
        });
        blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      }
      await onProtectedExport(blob, outName, 'application/pdf', 'pdf-editor', mode);
    } catch (err: any) {
      flashToast(err?.message || 'Could not export PDF.');
    } finally {
      setExporting(false);
    }
  };

  const handleExport = async (mode: 'download' | 'share') => {
    if (pages.length === 0) return;
    if (mode === 'share') {
      await executeDownload('share');
      return;
    }
    setExportAtsPromptOpen(true);
  };

  const handleInsertSignature = (dataUrl: string, label: string) => {
    if (!activePage) return;
    const img = new Image();
    img.onload = () => {
      const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
      const w = 0.28;
      const h = Math.max(0.06, Math.min(0.24, w * aspect * (activePage.widthPt / Math.max(1, activePage.heightPt))));
      const id = crypto.randomUUID();
      commitElements((prev) => [
        ...prev,
        {
          id,
          pageId: activePage.id,
          type: 'image',
          x: 0.36,
          y: 0.68,
          width: w,
          height: h,
          imageSrc: dataUrl,
          imageName: label,
          opacity: 1,
          rotation: 0,
        },
      ]);
      setSelectedId(id);
      setTool('select');
      flashToast('Signature placed — drag to position or resize.');
    };
    img.src = dataUrl;
  };

  const handleInsertIcon = (iconId: string, color: string, label: string) => {
    if (!activePage) return;
    const w = 0.085;
    const h = w * (activePage.widthPt / Math.max(1, activePage.heightPt));
    const id = crypto.randomUUID();
    commitElements((prev) => [
      ...prev,
      {
        id,
        pageId: activePage.id,
        type: 'icon',
        x: 0.44,
        y: 0.42,
        width: w,
        height: Math.max(0.04, h),
        iconId,
        iconColor: color,
        imageName: label,
        opacity: 1,
        rotation: 0,
      },
    ]);
    setSelectedId(id);
    setTool('select');
    flashToast(`Inserted "${label}" icon.`);
  };

  const handleInsertStamp = (stampLabel: string, color: string) => {
    if (!activePage) return;
    const id = crypto.randomUUID();
    commitElements((prev) => [
      ...prev,
      {
        id,
        pageId: activePage.id,
        type: 'icon',
        x: 0.32,
        y: 0.36,
        width: 0.32,
        height: 0.075,
        stampLabel,
        iconColor: color,
        imageName: `Stamp ${stampLabel}`,
        opacity: 0.9,
        rotation: -12,
      },
    ]);
    setSelectedId(id);
    setTool('select');
    flashToast(`Inserted "${stampLabel}" stamp.`);
  };

  const handleRunEditorOcr = async () => {
    if (!activePage || ocrBusy) return;
    setOcrBusy(true);
    try {
      // First check if the current PDF already has native editable text
      const existingOnPage = elements.filter((e) => e.pageId === activePage.id && e.type === 'text');
      if (basePdfBytes && activePage.sourceIndex !== null) {
        const nativePages = await extractPdfTextByPage(basePdfBytes);
        const pageTxt = (nativePages[activePage.sourceIndex] || '').trim();
        if (pageTxt.replace(/\s+/g, '').length >= 10) {
          if (existingOnPage.length === 0) {
            const extracted = await extractPdfEditableTextElements(basePdfBytes, [activePage]);
            commitElements((prev) => [...prev, ...extracted]);
            flashToast(`Detected ${extracted.length} editable native text block(s) on this page.`);
          } else {
            flashToast(`This page already has ${existingOnPage.length} editable text block(s). Double-click any line to edit.`);
          }
          return;
        }
      }

      // Scanned page fallback: Tesseract.js OCR
      flashToast('Running OCR on scanned page...');
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      try {
        const res = await worker.recognize(activePage.previewUrl);
        const lines = (res.data.text || '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === 0) {
          flashToast('No readable text detected on this page.');
          return;
        }
        const added: PdfOverlayElement[] = lines.slice(0, 60).map((line, idx) => ({
          id: `ocr-${activePage.id}-${crypto.randomUUID().slice(0, 6)}`,
          pageId: activePage.id,
          type: 'text',
          x: 0.08,
          y: Math.min(0.92, 0.08 + idx * 0.032),
          width: 0.84,
          height: 0.03,
          text: line,
          fontFamily: detectedFonts[0]?.matchedFamily || 'Plus Jakarta Sans',
          fontSize: 12,
          fontWeight: '400',
          fontStyle: 'normal',
          textDecoration: 'none',
          textAlign: 'left',
          color: '#0f172a',
          bgColor: 'transparent',
          lineHeight: 1.2,
          opacity: 1,
          rotation: 0,
        }));
        commitElements((prev) => [...prev, ...added]);
        flashToast(`OCR added ${added.length} editable text line(s) to this page.`);
      } finally {
        await worker.terminate().catch(() => undefined);
      }
    } catch (err: any) {
      flashToast(err?.message || 'OCR could not download language data right now.');
    } finally {
      setOcrBusy(false);
    }
  };

  const duplicateSelected = () => {
    if (!selectedEl) return;
    const copy: PdfOverlayElement = {
      ...selectedEl,
      id: crypto.randomUUID(),
      isExistingPdfText: false,
      origRect: undefined,
      origText: undefined,
      modified: true,
      x: Math.min(0.85, selectedEl.x + 0.03),
      y: Math.min(0.85, selectedEl.y + 0.03),
    };
    commitElements((prev) => [...prev, copy]);
    setSelectedId(copy.id);
  };

  const bringToFront = () => {
    if (!selectedEl) return;
    commitElements((prev) => [...prev.filter((e) => e.id !== selectedEl.id), selectedEl]);
  };

  const deleteSelected = () => {
    if (!selectedEl) return;
    if (selectedEl.isExistingPdfText && selectedEl.origRect) {
      const nextErased: PdfErasedRect = {
        pageId: selectedEl.pageId,
        x: selectedEl.origRect.x,
        y: selectedEl.origRect.y,
        width: selectedEl.origRect.width,
        height: selectedEl.origRect.height,
        coverBg: selectedEl.coverBg || '#ffffff',
      };
      setErasedPast((h) => [...h.slice(-(MAX_HISTORY - 1)), erasedRects]);
      setErasedFuture([]);
      setErasedRects((prev) => [...prev, nextErased]);
    }
    commitElements((prev) => prev.filter((e) => e.id !== selectedEl.id));
    setSelectedId(null);
    setEditingTextId(null);
  };

  const displayWidth = activePage ? Math.min(820, Math.max(360, activePage.widthPt * 1.15)) * zoom : 660;
  const displayHeight = activePage ? displayWidth * (activePage.heightPt / Math.max(1, activePage.widthPt)) : 930;

  return (
    <div className="flex flex-col h-[calc(100dvh-116px)] md:h-[calc(100vh-64px)] overflow-hidden bg-slate-100 dark:bg-slate-950">
      {/* Studio Toolbar (permanently fixed) */}
      <div className="shrink-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-2 flex flex-nowrap md:flex-wrap items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex flex-nowrap md:flex-wrap items-center gap-1.5 shrink-0">
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleLoadPdf(f);
              e.target.value = '';
            }}
          />
          <input
            ref={imgInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleAttachImageFile(f);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Open PDF
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1" />

          {(
            [
              { id: 'select', icon: MousePointer2, label: 'Select' },
              { id: 'text', icon: Type, label: 'Text' },
              { id: 'rect', icon: Square, label: 'Box' },
              { id: 'circle', icon: Circle, label: 'Circle' },
              { id: 'line', icon: Minus, label: 'Line' },
              { id: 'draw', icon: PenTool, label: 'Draw' },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 whitespace-nowrap cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Image</span>
          </button>

          <button
            type="button"
            onClick={() => setIconOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            title="Add vector icon or stamp"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Icons</span>
          </button>

          <button
            type="button"
            onClick={() => setSignOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            title="Sign document"
          >
            <Signature className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign</span>
          </button>

          <button
            type="button"
            onClick={() => setWatermarkOpen(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
              watermark?.enabled
                ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Add text or image watermark"
          >
            <Droplets className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Watermark</span>
            {watermark?.enabled && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
          </button>

          <button
            type="button"
            onClick={handleRunEditorOcr}
            disabled={ocrBusy || loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            title="Detect editable text or run OCR on scanned page"
          >
            {ocrBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanText className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">OCR</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-1 border-r border-slate-200 dark:border-slate-800 pr-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={past.length === 0}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
              title="Undo"
              aria-label="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
              title="Redo"
              aria-label="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <a
            href="/ats-checker?source=pdf-editor"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void buildAndStorePdfAtsSnapshot('pdf-editor');
            }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/70 text-xs font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap"
            title="Check this PDF's ATS rank in a new tab"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {checkingAts ? 'Checking...' : 'Check ATS Rank'}
          </a>

          <button
            type="button"
            onClick={() => handleExport('share')}
            disabled={exporting || loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            Save to Drive
          </button>

          <button
            type="button"
            onClick={() => handleExport('download')}
            disabled={exporting || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download PDF
          </button>
        </div>
      </div>

      {/* Fixed Always-Visible MS Word–Style Formatting Ribbon (no overflow clipping so dropdowns open cleanly) */}
      <div className="shrink-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/95 px-3 py-1.5 flex flex-wrap items-stretch gap-y-1.5 gap-x-1 text-xs shadow-xs">
        {/* Font Group */}
        <RibbonGroup label={activeTextEl ? 'Font · Selected' : 'Font · Default'}>
          <FontPicker
            compact
            value={activeTextStyle.fontFamily}
            onChange={(family) => applyTextPatch({ fontFamily: family }, true)}
          />

          <select
            aria-label="Font size"
            value={FONT_SIZE_PRESETS.includes(activeTextStyle.fontSize as (typeof FONT_SIZE_PRESETS)[number]) ? activeTextStyle.fontSize : ''}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (val) applyTextPatch({ fontSize: val }, true);
            }}
            className="h-7 w-14 px-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums cursor-pointer"
            title="Font size"
          >
            {!FONT_SIZE_PRESETS.includes(activeTextStyle.fontSize as (typeof FONT_SIZE_PRESETS)[number]) && (
              <option value="">{activeTextStyle.fontSize}</option>
            )}
            {FONT_SIZE_PRESETS.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => applyTextPatch({ fontSize: stepFontSize(activeTextStyle.fontSize, 1) }, true)}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            title="Increase font size"
          >
            <AArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyTextPatch({ fontSize: stepFontSize(activeTextStyle.fontSize, -1) }, true)}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            title="Decrease font size"
          >
            <AArrowDown className="w-3.5 h-3.5" />
          </button>

          <select
            aria-label="Font thickness (weight)"
            title="Font thickness (100–900)"
            value={activeTextStyle.fontWeight}
            onChange={(e) => applyTextPatch({ fontWeight: e.target.value as FontWeightValue }, true)}
            className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono tabular-nums text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            {FONT_WEIGHT_PRESETS.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() =>
                applyTextPatch(
                  { fontWeight: Number(activeTextStyle.fontWeight) >= 600 ? '400' : '700' },
                  true
                )
              }
              className={`h-6 w-6 inline-flex items-center justify-center rounded cursor-pointer ${
                Number(activeTextStyle.fontWeight) >= 600
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Bold (700)"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                applyTextPatch({ fontStyle: activeTextStyle.fontStyle === 'italic' ? 'normal' : 'italic' }, true)
              }
              className={`h-6 w-6 inline-flex items-center justify-center rounded cursor-pointer ${
                activeTextStyle.fontStyle === 'italic'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                applyTextPatch(
                  { textDecoration: activeTextStyle.textDecoration === 'underline' ? 'none' : 'underline' },
                  true
                )
              }
              className={`h-6 w-6 inline-flex items-center justify-center rounded cursor-pointer ${
                activeTextStyle.textDecoration === 'underline'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Underline"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyTextPatch({ strikethrough: !activeTextStyle.strikethrough }, true)}
              className={`h-6 w-6 inline-flex items-center justify-center rounded cursor-pointer ${
                activeTextStyle.strikethrough
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
          </div>

          <CaseMenuButton
            value={activeTextStyle.textTransform}
            onChange={(mode) => applyTextPatch({ textTransform: mode }, true)}
          />

          <button
            type="button"
            onClick={handleClearTextFormatting}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            title="Clear all formatting"
          >
            <RemoveFormatting className="w-3.5 h-3.5" />
          </button>

          <ColorSwatchPopover
            mode="text"
            value={activeTextStyle.color}
            onChange={(color) => applyTextPatch({ color })}
            title="Font color"
          />

          <ColorSwatchPopover
            mode="highlight"
            value={activeTextStyle.bgColor}
            onChange={(bgColor) => applyTextPatch({ bgColor })}
            title="Text highlight color"
          />
        </RibbonGroup>

        {/* Paragraph & Styles Group */}
        <RibbonGroup label="Paragraph">
          <div className="flex items-center gap-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            {(
              [
                { id: 'left', icon: AlignLeft, label: 'Align left' },
                { id: 'center', icon: AlignCenter, label: 'Align center' },
                { id: 'right', icon: AlignRight, label: 'Align right' },
                { id: 'justify', icon: AlignJustify, label: 'Justify' },
              ] as const
            ).map((al) => {
              const Icon = al.icon;
              return (
                <button
                  key={al.id}
                  type="button"
                  title={al.label}
                  onClick={() => applyTextPatch({ textAlign: al.id }, true)}
                  className={`h-6 w-6 inline-flex items-center justify-center rounded cursor-pointer ${
                    activeTextStyle.textAlign === al.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-1 h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" title="Line spacing">
            <MoveVertical className="w-3 h-3 text-slate-400" />
            <select
              aria-label="Line spacing"
              value={activeTextStyle.lineHeight}
              onChange={(e) => applyTextPatch({ lineHeight: Number(e.target.value) }, true)}
              className="bg-transparent text-[11px] font-mono tabular-nums focus:outline-none cursor-pointer"
            >
              {LINE_SPACING_PRESETS.map((ls) => (
                <option key={ls.value} value={ls.value}>
                  {ls.label}
                </option>
              ))}
            </select>
          </label>

          <select
            aria-label="Character spacing"
            title="Letter spacing"
            value={activeTextStyle.letterSpacing}
            onChange={(e) => applyTextPatch({ letterSpacing: Number(e.target.value) }, true)}
            className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] cursor-pointer"
          >
            {LETTER_SPACING_PRESETS.map((ls) => (
              <option key={ls.value} value={ls.value}>
                {ls.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Quick text style"
            title="Quick style preset"
            defaultValue=""
            onChange={(e) => {
              const preset = QUICK_STYLE_PRESETS.find((p) => p.id === e.target.value);
              if (preset) {
                applyTextPatch(
                  {
                    fontSize: preset.fontSize,
                    fontWeight: preset.bold ? '700' : '400',
                    fontStyle: preset.italic ? 'italic' : 'normal',
                    color: preset.color,
                    lineHeight: preset.lineHeight,
                    letterSpacing: preset.letterSpacing,
                  },
                  true
                );
              }
              e.target.value = '';
            }}
            className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] cursor-pointer"
          >
            <option value="">Styles…</option>
            {QUICK_STYLE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            title="Toggle text box border"
            onClick={() =>
              applyTextPatch(
                activeTextStyle.borderWidth > 0
                  ? { borderColor: 'transparent', borderWidth: 0 }
                  : { borderColor: '#cbd5e1', borderWidth: 1.5 },
                true
              )
            }
            className={`h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer ${
              activeTextStyle.borderWidth > 0
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Box
          </button>
        </RibbonGroup>

        {/* Ink & Shape Group (always mounted) */}
        <RibbonGroup label={tool === 'draw' ? 'Pen Ink' : 'Object Style'}>
          {selectedEl?.type === 'rect' || selectedEl?.type === 'circle' || selectedEl?.type === 'line' ? (
            <>
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                Stroke
                <input
                  type="color"
                  value={selectedEl.strokeColor || '#0f172a'}
                  onChange={(e) => updateElement(selectedEl.id, { strokeColor: e.target.value })}
                  className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                Fill
                <input
                  type="color"
                  disabled={selectedEl.type === 'line'}
                  value={selectedEl.fillColor?.startsWith('#') ? selectedEl.fillColor : '#fecdd3'}
                  onChange={(e) => updateElement(selectedEl.id, { fillColor: e.target.value })}
                  className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent disabled:opacity-35"
                />
              </label>
            </>
          ) : selectedEl?.type === 'icon' ? (
            <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
              Icon
              <input
                type="color"
                value={selectedEl.iconColor || '#e11d48'}
                onChange={(e) => updateElement(selectedEl.id, { iconColor: e.target.value })}
                className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
              />
            </label>
          ) : (
            <>
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400" title="Pen ink color">
                Ink
                <input
                  type="color"
                  value={drawColor}
                  onChange={(e) => setDrawColor(e.target.value)}
                  className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400" title="Pen width">
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={drawWidth}
                  onChange={(e) => setDrawWidth(Number(e.target.value))}
                  className="w-14 accent-rose-600"
                />
                <span className="font-mono tabular-nums w-5 text-[10px]">{drawWidth}</span>
              </label>
            </>
          )}

          <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 pl-1" title="Opacity">
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              disabled={!selectedEl}
              value={selectedEl?.opacity ?? 1}
              onChange={(e) => selectedEl && updateElement(selectedEl.id, { opacity: Number(e.target.value) })}
              className="w-14 accent-rose-600 disabled:opacity-35"
            />
            <span className="font-mono tabular-nums text-[10px] w-7 text-right">
              {Math.round((selectedEl?.opacity ?? 1) * 100)}%
            </span>
          </label>
        </RibbonGroup>

        {/* Arrange Group (always mounted) */}
        <RibbonGroup label="Arrange" className="ml-auto">
          <button
            type="button"
            disabled={!selectedEl || selectedEl.type === 'draw'}
            onClick={() =>
              selectedEl &&
              updateElement(selectedEl.id, { rotation: ((selectedEl.rotation ?? 0) - 90) % 360 }, true)
            }
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            title="Rotate left 90°"
            aria-label="Rotate left 90 degrees"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!selectedEl || selectedEl.type === 'draw'}
            onClick={() =>
              selectedEl &&
              updateElement(selectedEl.id, { rotation: ((selectedEl.rotation ?? 0) + 90) % 360 }, true)
            }
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            title="Rotate right 90°"
            aria-label="Rotate right 90 degrees"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <input
            type="number"
            disabled={!selectedEl || selectedEl.type === 'draw'}
            value={selectedEl?.rotation ?? 0}
            onChange={(e) =>
              selectedEl && updateElement(selectedEl.id, { rotation: Number(e.target.value) || 0 })
            }
            className="h-7 w-12 px-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums text-[11px] disabled:opacity-35"
            title="Rotation degrees"
          />
          <button
            type="button"
            disabled={!selectedEl || (selectedEl.type !== 'image' && selectedEl.type !== 'icon')}
            onClick={() => selectedEl && updateElement(selectedEl.id, { flipX: !selectedEl.flipX }, true)}
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md border disabled:opacity-35 disabled:pointer-events-none cursor-pointer ${
              selectedEl?.flipX
                ? 'border-rose-500 bg-rose-50 text-rose-600 dark:bg-rose-500/20'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
            }`}
            title="Flip horizontally"
            aria-label="Flip horizontally"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!selectedEl || (selectedEl.type !== 'image' && selectedEl.type !== 'icon')}
            onClick={() => selectedEl && updateElement(selectedEl.id, { flipY: !selectedEl.flipY }, true)}
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md border disabled:opacity-35 disabled:pointer-events-none cursor-pointer ${
              selectedEl?.flipY
                ? 'border-rose-500 bg-rose-50 text-rose-600 dark:bg-rose-500/20'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
            }`}
            title="Flip vertically"
            aria-label="Flip vertically"
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!selectedEl}
            onClick={bringToFront}
            className="h-7 px-2 inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            title="Bring to front"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden xl:inline text-[11px]">Front</span>
          </button>
          <button
            type="button"
            disabled={!selectedEl}
            onClick={duplicateSelected}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            title="Duplicate"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!selectedEl}
            onClick={deleteSelected}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            title="Delete element"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </RibbonGroup>
      </div>

      {/* Workspace Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Page Thumbnails Sidebar */}
        <aside className="hidden lg:flex w-52 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto p-3 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              Pages ({pages.length})
            </span>
            <button
              type="button"
              onClick={addBlankPage}
              className="p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Add blank page"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {pages.map((p, idx) => {
              const active = p.id === activePage?.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActivePageId(p.id);
                    setSelectedId(null);
                  }}
                  className={`w-full rounded-xl p-2 border transition-colors text-left cursor-pointer ${
                    active
                      ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div
                    className="aspect-[1/1.41] w-full bg-white rounded-md overflow-hidden border border-slate-100"
                    style={{ backgroundColor: '#ffffff' }}
                  >
                    <img
                      src={p.previewUrl}
                      alt={`Page ${idx + 1}`}
                      className="w-full h-full object-contain"
                      style={{ transform: `rotate(${p.rotation}deg)` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <span>Page {idx + 1}</span>
                    {p.rotation !== 0 && <span>{p.rotation}&deg;</span>}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5">
            <button
              type="button"
              onClick={rotateActivePage}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCw className="w-3 h-3" />
              Rotate
            </button>
            <button
              type="button"
              onClick={deleteActivePage}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>
        </aside>

        {/* Center Canvas Stage */}
        <main className="flex-1 overflow-auto p-6 sm:p-8 flex flex-col items-center">
          <div className="mb-4 w-full max-w-3xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={pdfName}
                onChange={(e) => setPdfName(e.target.value)}
                aria-label="Output PDF file name"
                className="px-2.5 py-1 text-xs font-medium rounded-lg border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-rose-500 bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none max-w-[240px]"
              />
              {detectedFonts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Detected fonts:</span>
                  {detectedFonts.slice(0, 3).map((df) => (
                    <button
                      key={df.matchedFamily}
                      type="button"
                      onClick={() => {
                        applyTextPatch({ fontFamily: df.matchedFamily }, true);
                        flashToast(
                          selectedEl?.type === 'text'
                            ? `Applied detected font "${df.matchedFamily}".`
                            : `Default font set to "${df.matchedFamily}".`
                        );
                      }}
                      className="underline decoration-dotted hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      style={{ fontFamily: `"${df.matchedFamily}", sans-serif` }}
                      title={`Matched from "${df.rawName}"`}
                    >
                      {df.matchedFamily}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
                className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-xs tabular-nums w-12 text-center text-slate-700 dark:text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {loading || !activePage ? (
            <div className="flex flex-col items-center justify-center py-28 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin mb-3" />
              <span className="text-sm">Preparing PDF canvas...</span>
            </div>
          ) : (
            <div
              ref={stageRef}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerLeave={handleStagePointerUp}
              className={`relative bg-white doc-page-shadow select-none overflow-hidden shrink-0 ${
                tool === 'draw' ? 'cursor-crosshair' : tool === 'text' ? 'cursor-text' : 'cursor-default'
              }`}
              style={{
                width: `${displayWidth}px`,
                height: `${displayHeight}px`,
                backgroundColor: '#ffffff',
              }}
            >
              <img
                src={activePage.previewUrl}
                alt="PDF page preview"
                draggable={false}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                style={{ transform: `rotate(${activePage.rotation}deg)` }}
              />

              {/* Cover rects for deleted or modified original PDF text */}
              {erasedRects
                .filter((r) => r.pageId === activePage.id)
                .map((r, i) => (
                  <div
                    key={`er-${i}`}
                    className="absolute pointer-events-none"
                    style={{
                      left: `${r.x * 100}%`,
                      top: `${r.y * 100}%`,
                      width: `${r.width * 100}%`,
                      height: `${r.height * 100}%`,
                      backgroundColor: r.coverBg || '#ffffff',
                    }}
                  />
                ))}
              {pageElements
                .filter((el) => el.isExistingPdfText && (el.modified || editingTextId === el.id) && el.origRect)
                .map((el) => (
                  <div
                    key={`orig-cov-${el.id}`}
                    className="absolute pointer-events-none"
                    style={{
                      left: `${el.origRect!.x * 100}%`,
                      top: `${el.origRect!.y * 100}%`,
                      width: `${el.origRect!.width * 100}%`,
                      height: `${el.origRect!.height * 100}%`,
                      backgroundColor: el.coverBg || '#ffffff',
                    }}
                  />
                ))}

              {/* Live Watermark Layer */}
              {watermark?.enabled &&
                (watermark.scope === 'all' || watermark.pageId === activePage.id) && (
                  <div className="absolute inset-0 pointer-events-none overflow-hidden z-[5]">
                    {(watermark.layout === 'tiled'
                      ? Array.from({ length: 12 }).map((_, i) => ({
                          left: `${(((i % 3) + 0.5) / 3) * 100}%`,
                          top: `${((Math.floor(i / 3) + 0.5) / 4) * 100}%`,
                        }))
                      : watermark.layout === 'top'
                      ? [{ left: '50%', top: '14%' }]
                      : watermark.layout === 'bottom'
                      ? [{ left: '50%', top: '86%' }]
                      : [{ left: '50%', top: '50%' }]
                    ).map((pos, idx) => (
                      <div
                        key={idx}
                        className="absolute flex items-center justify-center whitespace-nowrap"
                        style={{
                          left: pos.left,
                          top: pos.top,
                          opacity: watermark.opacity,
                          transform: `translate(-50%, -50%) rotate(${watermark.rotation}deg)`,
                          width: watermark.mode === 'image' ? `${watermark.imageScale * 100}%` : undefined,
                        }}
                      >
                        {watermark.mode === 'text' ? (
                          <span
                            className="font-bold tracking-wide"
                            style={{
                              fontFamily: `"${watermark.fontFamily}", sans-serif`,
                              fontSize: `${watermark.fontSize * (displayWidth / activePage.widthPt) * (watermark.layout === 'tiled' ? 0.65 : 1)}px`,
                              color: watermark.color,
                            }}
                          >
                            {watermark.text}
                          </span>
                        ) : (
                          watermark.imageSrc && (
                            <img
                              src={watermark.imageSrc}
                              alt="Watermark"
                              className="w-full h-auto object-contain"
                              draggable={false}
                            />
                          )
                        )}
                      </div>
                    ))}
                  </div>
                )}

              {/* Live SVG layer for shapes & freehand strokes */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none z-[8]" viewBox="0 0 100 100" preserveAspectRatio="none">
                {pageElements
                  .filter((e) => e.type === 'draw' && e.points && e.points.length > 1)
                  .map((e) => {
                    const d = e
                      .points!.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x * 100} ${pt.y * 100}`)
                      .join(' ');
                    return (
                      <path
                        key={e.id}
                        d={d}
                        fill="none"
                        stroke={e.strokeColor || '#0f172a'}
                        strokeWidth={(e.strokeWidth ?? 2.5) * 0.25}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={e.opacity ?? 1}
                      />
                    );
                  })}
                {drawingStroke && drawingStroke.length > 1 && (
                  <path
                    d={drawingStroke
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x * 100} ${pt.y * 100}`)
                      .join(' ')}
                    fill="none"
                    stroke={drawColor}
                    strokeWidth={drawWidth * 0.25}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </svg>

              {/* Interactive Overlay Elements */}
              {pageElements.map((el) => {
                if (el.type === 'draw') return null;
                const isSelected = selectedId === el.id;
                const isEditing = editingTextId === el.id;
                const isUntouchedPdfText = Boolean(el.isExistingPdfText && !el.modified && !isEditing);
                const transformParts: string[] = [];
                if (el.rotation) transformParts.push(`rotate(${el.rotation}deg)`);
                if (el.flipX || el.flipY) transformParts.push(`scale(${el.flipX ? -1 : 1}, ${el.flipY ? -1 : 1})`);

                const styleObj: React.CSSProperties = {
                  left: `${el.x * 100}%`,
                  top: `${el.y * 100}%`,
                  width: `${el.width * 100}%`,
                  height: `${el.height * 100}%`,
                  opacity: el.opacity ?? 1,
                  transform: transformParts.length ? transformParts.join(' ') : undefined,
                };

                return (
                  <div
                    key={el.id}
                    style={styleObj}
                    onPointerDown={(e) => startDrag(e, el, 'move')}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (el.type === 'text') setEditingTextId(el.id);
                    }}
                    className={`absolute group ${
                      isSelected
                        ? 'ring-2 ring-rose-500 z-20'
                        : el.isExistingPdfText && !el.modified
                        ? 'hover:ring-1 hover:ring-dashed hover:ring-sky-500/80 hover:bg-sky-500/5 z-10'
                        : 'hover:ring-1 hover:ring-rose-400/70 z-10'
                    }`}
                  >
                    {el.type === 'text' && (
                      <div
                        className="w-full h-full px-0.5 py-0 overflow-hidden"
                        style={{
                          backgroundColor:
                            el.bgColor && el.bgColor !== 'transparent'
                              ? el.bgColor
                              : 'transparent',
                          border:
                            el.borderColor && el.borderColor !== 'transparent' && (el.borderWidth ?? 0) > 0
                              ? `${el.borderWidth}px solid ${el.borderColor}`
                              : undefined,
                        }}
                      >
                        {isEditing ? (
                          <textarea
                            autoFocus
                            value={el.text || ''}
                            onChange={(e) => updateElement(el.id, { text: e.target.value })}
                            onBlur={() => setEditingTextId(null)}
                            className="w-full h-full resize-none bg-transparent focus:outline-none overflow-hidden"
                            style={{
                              fontFamily: `"${el.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                              fontSize: `${(el.fontSize ?? 16) * (displayWidth / activePage.widthPt)}px`,
                              fontWeight: el.fontWeight || '400',
                              fontStyle: el.fontStyle || 'normal',
                              textDecoration: combineTextDecoration(
                                el.textDecoration === 'underline',
                                el.strikethrough
                              ),
                              textTransform: el.textTransform || 'none',
                              textAlign: el.textAlign || 'left',
                              letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
                              color: el.color || '#0f172a',
                              lineHeight: el.lineHeight ?? 1.25,
                            }}
                          />
                        ) : (
                          <div
                            className={`w-full h-full whitespace-pre-wrap break-words cursor-move ${
                              isUntouchedPdfText ? 'text-transparent select-none' : ''
                            }`}
                            style={{
                              fontFamily: `"${el.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                              fontSize: `${(el.fontSize ?? 16) * (displayWidth / activePage.widthPt)}px`,
                              fontWeight: el.fontWeight || '400',
                              fontStyle: el.fontStyle || 'normal',
                              textDecoration: combineTextDecoration(
                                el.textDecoration === 'underline',
                                el.strikethrough
                              ),
                              textTransform: el.textTransform || 'none',
                              textAlign: el.textAlign || 'left',
                              letterSpacing: el.letterSpacing ? `${el.letterSpacing}em` : undefined,
                              color: isUntouchedPdfText ? 'transparent' : el.color || '#0f172a',
                              lineHeight: el.lineHeight ?? 1.25,
                            }}
                            title={el.isExistingPdfText ? 'Double-click or press pencil to edit original text' : undefined}
                          >
                            {el.text}
                          </div>
                        )}
                      </div>
                    )}

                    {el.type === 'image' && el.imageSrc && (
                      <img
                        src={el.imageSrc}
                        alt={el.imageName || 'PDF attachment'}
                        draggable={false}
                        className="w-full h-full object-contain cursor-move"
                      />
                    )}

                    {el.type === 'icon' && (
                      el.stampLabel ? (
                        <div
                          className="w-full h-full flex items-center justify-center rounded-md border-[3px] font-extrabold tracking-wider select-none cursor-move px-2"
                          style={{
                            color: el.iconColor || '#059669',
                            borderColor: el.iconColor || '#059669',
                            fontSize: `${Math.max(10, Math.min(26, el.height * displayHeight * 0.52))}px`,
                          }}
                        >
                          {el.stampLabel}
                        </div>
                      ) : (
                        (() => {
                          const def = getPdfIconById(el.iconId);
                          if (!def) return null;
                          return (
                            <svg
                              viewBox={def.viewBox}
                              className="w-full h-full cursor-move"
                              fill="none"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                            >
                              {def.paths.map((pt, idx) => (
                                <path
                                  key={idx}
                                  d={pt.d}
                                  fill={pt.fill ? el.iconColor || def.defaultColor : 'none'}
                                  stroke={pt.stroke !== false || !pt.fill ? el.iconColor || def.defaultColor : 'none'}
                                />
                              ))}
                            </svg>
                          );
                        })()
                      )
                    )}

                    {el.type === 'rect' && (
                      <div
                        className="w-full h-full cursor-move"
                        style={{
                          backgroundColor: el.fillColor || 'transparent',
                          border: `${el.strokeWidth ?? 2}px solid ${el.strokeColor || '#e11d48'}`,
                        }}
                      />
                    )}

                    {el.type === 'circle' && (
                      <div
                        className="w-full h-full rounded-full cursor-move"
                        style={{
                          backgroundColor: el.fillColor || 'transparent',
                          border: `${el.strokeWidth ?? 2}px solid ${el.strokeColor || '#0f172a'}`,
                        }}
                      />
                    )}

                    {el.type === 'line' && (
                      <div className="w-full h-full flex items-center cursor-move">
                        <div
                          className="w-full"
                          style={{
                            height: `${el.strokeWidth ?? 2.5}px`,
                            backgroundColor: el.strokeColor || '#0f172a',
                          }}
                        />
                      </div>
                    )}

                    {isSelected && el.type === 'text' && !isEditing && (
                      <button
                        type="button"
                        aria-label="Edit text"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingTextId(el.id);
                        }}
                        className="absolute -top-3 -right-3 w-6 h-6 rounded-full bg-slate-900 text-white border-2 border-white shadow flex items-center justify-center cursor-pointer hover:bg-rose-600"
                        title="Edit text"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}

                    {isSelected && (
                      <button
                        type="button"
                        aria-label="Resize element"
                        onPointerDown={(e) => startDrag(e, el, 'resize')}
                        className="absolute -right-2 -bottom-2 w-4 h-4 rounded-full bg-rose-600 border-2 border-white shadow cursor-nwse-resize"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            Click or double-click any text on uploaded PDFs to edit · Sign in required when downloading or saving to free cloud drives
          </p>
        </main>
      </div>

      <SignModal
        open={signOpen}
        onClose={() => setSignOpen(false)}
        onInsertSignature={handleInsertSignature}
      />
      <IconStampModal
        open={iconOpen}
        onClose={() => setIconOpen(false)}
        onInsertIcon={handleInsertIcon}
        onInsertStamp={handleInsertStamp}
      />
      <WatermarkModal
        open={watermarkOpen}
        activePageId={activePage?.id || ''}
        current={watermark}
        onClose={() => setWatermarkOpen(false)}
        onSave={(wm) => {
          setWatermark(wm);
          flashToast(wm ? 'Watermark applied to your PDF.' : 'Watermark removed.');
        }}
      />

      {exportAtsPromptOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setExportAtsPromptOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                  Check ATS rank before downloading?
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  If this PDF is a resume, we can store it, open your ATS rank report in a new tab, and start your download together.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportAtsPromptOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <a
                href="/ats-checker?source=export"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  setExportAtsPromptOpen(false);
                  void buildAndStorePdfAtsSnapshot('export').then((blob) =>
                    executeDownload('download', blob)
                  );
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                View ATS Rank &amp; Download PDF
              </a>
              <button
                type="button"
                onClick={() => {
                  setExportAtsPromptOpen(false);
                  void executeDownload('download');
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4" />
                Simply Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-xs font-medium shadow-lg">
          <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
          {toast}
        </div>
      )}
    </div>
  );
};
