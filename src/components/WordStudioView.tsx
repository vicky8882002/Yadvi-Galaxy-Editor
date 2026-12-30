import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Download,
  Share2,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Quote,
  Copy,
  RemoveFormatting,
  AArrowUp,
  AArrowDown,
  MoveVertical,
  Image as ImageIcon,
  FileImage,
  FileText,
  Loader2,
  Check,
} from 'lucide-react';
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
import { detectFontsFromDocx, type DetectedFont } from '../lib/fontDetect';
import {
  blocksToCleanHtml,
  blocksToPlainText,
  exportBlocksToDocx,
  parseDocxFile,
  renderWordBlocksToImages,
  wordBlocksToPdfBytes,
  type WordBlock,
  type WordBlockType,
} from '../lib/docEngine';
import { bundleFilesAsZip } from '../lib/imageEngine';

interface WordStudioViewProps {
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void>;
}

const STARTER_BLOCKS: WordBlock[] = [
  {
    id: 'w-1',
    type: 'h1',
    text: 'Quarterly Operations Report',
    align: 'left',
    bold: true,
    color: '#0f172a',
  },
  {
    id: 'w-2',
    type: 'p',
    text: 'Write directly in this document, import an existing Word (.docx) file, or switch the typeface across more than 1,000 Google Fonts. Export to .docx, PDF, or high-resolution page images.',
    align: 'left',
    fontSize: 14,
    color: '#334155',
  },
  {
    id: 'w-3',
    type: 'h2',
    text: 'Key Highlights',
    bold: true,
    color: '#0f172a',
  },
  {
    id: 'w-4',
    type: 'bullet',
    text: 'Upload any .docx file to edit text blocks, headings, alignment, and images.',
    fontSize: 14,
    color: '#334155',
  },
  {
    id: 'w-5',
    type: 'bullet',
    text: 'Convert directly into PDF, PNG/JPG page images, HTML, or clean plain text.',
    fontSize: 14,
    color: '#334155',
  },
];

export const WordStudioView: React.FC<WordStudioViewProps> = ({ onProtectedExport }) => {
  const [title, setTitle] = useState('Quarterly_Operations_Report');
  const [fontFamily, setFontFamily] = useState('Plus Jakarta Sans');
  const [blocks, setBlocks] = useState<WordBlock[]>(STARTER_BLOCKS);
  const [selectedBlockId, setSelectedBlockId] = useState<string>('w-1');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [detectedFonts, setDetectedFonts] = useState<DetectedFont[]>([]);
  const [pageCount, setPageCount] = useState(1);

  const docxInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const docContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = docContentRef.current;
    if (!el) return;
    const PAGE_HEIGHT_PX = 1056;
    const VERTICAL_PADDING_PX = 112; // py-14 (56px top + 56px bottom)
    const updatePages = () => {
      const totalH = el.scrollHeight + VERTICAL_PADDING_PX;
      setPageCount(Math.max(1, Math.ceil((totalH - 2) / PAGE_HEIGHT_PX)));
    };
    updatePages();
    const ro = new ResizeObserver(updatePages);
    ro.observe(el);
    return () => ro.disconnect();
  }, [blocks, fontFamily]);

  const selectedBlock = blocks.find((b) => b.id === selectedBlockId) || blocks[0];
  const isTextBlock = Boolean(selectedBlock && selectedBlock.type !== 'image');

  const getEffectiveFontSize = (b?: WordBlock): number => {
    if (!b) return 14;
    if (b.fontSize) return b.fontSize;
    if (b.type === 'h1') return 30;
    if (b.type === 'h2') return 22;
    if (b.type === 'h3') return 17;
    return 14;
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const handleImportDocx = async (file: File) => {
    setBusy('import');
    try {
      const [parsed, fonts] = await Promise.all([
        parseDocxFile(file),
        detectFontsFromDocx(file),
      ]);
      setTitle(file.name.replace(/\.(docx|doc)$/i, '') || 'Word_Document');
      setBlocks(parsed.blocks);
      setSelectedBlockId(parsed.blocks[0]?.id || '');
      setDetectedFonts(fonts);
      if (fonts[0]) {
        setFontFamily(fonts[0].matchedFamily);
        showNotice(`Imported "${file.name}" · Auto-matched font: ${fonts[0].matchedFamily}.`);
      } else {
        showNotice(`Imported ${parsed.blocks.length} content blocks from "${file.name}".`);
      }
    } catch {
      showNotice('Could not read that Word file. Please upload a valid .docx file.');
    } finally {
      setBusy(null);
    }
  };

  const handleInsertImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const newBlock: WordBlock = {
        id: crypto.randomUUID(),
        type: 'image',
        text: file.name,
        imageSrc: String(reader.result),
        imageWidthPct: 75,
        align: 'center',
      };
      setBlocks((prev) => [...prev, newBlock]);
      setSelectedBlockId(newBlock.id);
      showNotice(`Embedded "${file.name}" into your Word document.`);
    };
    reader.readAsDataURL(file);
  };

  const addBlock = (type: Exclude<WordBlockType, 'image'>) => {
    const nb: WordBlock = {
      id: crypto.randomUUID(),
      type,
      text:
        type === 'h1'
          ? 'New Heading'
          : type === 'h2'
          ? 'Section Title'
          : type === 'bullet' || type === 'numbered'
          ? 'List item'
          : '',
      align: 'left',
      bold: type === 'h1' || type === 'h2' || type === 'h3',
      italic: type === 'quote',
      fontSize: type === 'h1' ? 30 : type === 'h2' ? 22 : type === 'h3' ? 17 : 14,
      color: type === 'quote' ? '#475569' : '#0f172a',
      lineHeight: 1.5,
      letterSpacing: 0,
      textTransform: 'none',
    };
    setBlocks((prev) => [...prev, nb]);
    setSelectedBlockId(nb.id);
  };

  const updateBlock = (id: string, patch: Partial<WordBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const duplicateBlock = (id: string) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      if (idx < 0) return prev;
      const copy: WordBlock = { ...prev[idx], id: crypto.randomUUID() };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      setSelectedBlockId(copy.id);
      return next;
    });
  };

  const clearBlockFormatting = (id: string) => {
    updateBlock(id, {
      bold: false,
      italic: false,
      underline: false,
      strikethrough: false,
      color: '#0f172a',
      highlightColor: 'transparent',
      lineHeight: 1.5,
      letterSpacing: 0,
      textTransform: 'none',
      align: 'left',
    });
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => {
      if (prev.length <= 1) return prev;
      const remaining = prev.filter((b) => b.id !== id);
      if (selectedBlockId === id && remaining[0]) {
        setSelectedBlockId(remaining[0].id);
      }
      return remaining;
    });
  };

  const safeBase = title.trim().replace(/[^a-zA-Z0-9_-]+/g, '_') || 'Document';

  const handleExportDocx = async (mode: 'download' | 'share') => {
    setBusy('docx');
    try {
      const blob = await exportBlocksToDocx(title, blocks, fontFamily);
      await onProtectedExport(
        blob,
        `${safeBase}.docx`,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'word-studio',
        mode
      );
    } finally {
      setBusy(null);
    }
  };

  const handleExportPdf = async (mode: 'download' | 'share') => {
    setBusy('pdf');
    try {
      const bytes = await wordBlocksToPdfBytes(blocks, fontFamily);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      await onProtectedExport(blob, `${safeBase}.pdf`, 'application/pdf', 'word-to-pdf', mode);
    } finally {
      setBusy(null);
    }
  };

  const handleExportImages = async () => {
    setBusy('img');
    try {
      const pages = await renderWordBlocksToImages(blocks, fontFamily, 'image/png', 150);
      if (pages.length === 1) {
        await onProtectedExport(pages[0].blob, `${safeBase}_page_1.png`, 'image/png', 'word-to-image', 'download');
      } else {
        const zip = await bundleFilesAsZip(
          pages.map((p) => ({ name: `${safeBase}_page_${p.pageNumber}.png`, blob: p.blob }))
        );
        await onProtectedExport(zip, `${safeBase}_pages.zip`, 'application/zip', 'word-to-image', 'download');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleExportText = async (ext: 'txt' | 'html') => {
    if (ext === 'txt') {
      const blob = new Blob([blocksToPlainText(blocks)], { type: 'text/plain' });
      await onProtectedExport(blob, `${safeBase}.txt`, 'text/plain', 'word-studio', 'download');
    } else {
      const blob = new Blob([blocksToCleanHtml(title, blocks, fontFamily)], { type: 'text/html' });
      await onProtectedExport(blob, `${safeBase}.html`, 'text/html', 'word-studio', 'download');
    }
  };

  return (
    <div className="h-[calc(100dvh-116px)] md:h-[calc(100vh-64px)] bg-slate-100 dark:bg-slate-950 flex flex-col overflow-hidden">
      {/* Top Word Action Bar (pinned) */}
      <div className="shrink-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 sm:px-4 py-2 sm:py-2.5 flex flex-nowrap md:flex-wrap items-center justify-between gap-2.5 overflow-x-auto no-scrollbar">
        <div className="flex flex-nowrap md:flex-wrap items-center gap-2 shrink-0">
          <input
            ref={docxInputRef}
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportDocx(f);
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
              if (f) handleInsertImage(f);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => docxInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Open .docx
          </button>

          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 whitespace-nowrap cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Insert Image
          </button>
        </div>

        <div className="flex flex-nowrap md:flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleExportDocx('share')}
            disabled={!!busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            Save to Drive
          </button>
          <button
            type="button"
            onClick={handleExportImages}
            disabled={!!busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          >
            {busy === 'img' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileImage className="w-3.5 h-3.5" />}
            To Image
          </button>
          <button
            type="button"
            onClick={() => handleExportPdf('download')}
            disabled={!!busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
          >
            {busy === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
            To PDF
          </button>
          <button
            type="button"
            onClick={() => handleExportDocx('download')}
            disabled={!!busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {busy === 'docx' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Download .docx
          </button>
        </div>
      </div>

      {/* Fixed Always-Visible MS Word–Style Home Ribbon (no overflow clipping so dropdowns open cleanly) */}
      <div className="shrink-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/95 px-3 py-1.5 flex flex-wrap items-stretch gap-y-1.5 gap-x-1 text-xs shadow-xs">
        {/* Font Group */}
        <RibbonGroup label="Font">
          <FontPicker compact value={fontFamily} onChange={setFontFamily} />

          <select
            aria-label="Font size"
            disabled={!isTextBlock}
            value={
              FONT_SIZE_PRESETS.includes(
                getEffectiveFontSize(selectedBlock) as (typeof FONT_SIZE_PRESETS)[number]
              )
                ? getEffectiveFontSize(selectedBlock)
                : ''
            }
            onChange={(e) => {
              const val = Number(e.target.value);
              if (val && selectedBlock) updateBlock(selectedBlock.id, { fontSize: val });
            }}
            className="h-7 w-14 px-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums cursor-pointer disabled:opacity-40"
            title="Font size"
          >
            {!FONT_SIZE_PRESETS.includes(
              getEffectiveFontSize(selectedBlock) as (typeof FONT_SIZE_PRESETS)[number]
            ) && <option value="">{getEffectiveFontSize(selectedBlock)}</option>}
            {FONT_SIZE_PRESETS.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!isTextBlock}
            onClick={() =>
              selectedBlock &&
              updateBlock(selectedBlock.id, { fontSize: stepFontSize(getEffectiveFontSize(selectedBlock), 1) })
            }
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            title="Increase font size"
          >
            <AArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!isTextBlock}
            onClick={() =>
              selectedBlock &&
              updateBlock(selectedBlock.id, { fontSize: stepFontSize(getEffectiveFontSize(selectedBlock), -1) })
            }
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            title="Decrease font size"
          >
            <AArrowDown className="w-3.5 h-3.5" />
          </button>

          <select
            aria-label="Font thickness (weight)"
            title="Font thickness (100–900)"
            disabled={!isTextBlock}
            value={
              selectedBlock?.fontWeight ||
              (selectedBlock?.bold ||
              selectedBlock?.type === 'h1' ||
              selectedBlock?.type === 'h2' ||
              selectedBlock?.type === 'h3'
                ? '700'
                : '400')
            }
            onChange={(e) => {
              if (!selectedBlock) return;
              const nextWeight = e.target.value as FontWeightValue;
              loadGoogleFont(fontFamily, nextWeight);
              updateBlock(selectedBlock.id, {
                fontWeight: nextWeight,
                bold: Number(nextWeight) >= 600,
              });
            }}
            className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono tabular-nums text-slate-800 dark:text-slate-100 disabled:opacity-40 cursor-pointer"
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
              disabled={!isTextBlock}
              onClick={() => {
                if (!selectedBlock) return;
                const nextBold = !selectedBlock.bold;
                const nextWeight: FontWeightValue = nextBold ? '700' : '400';
                loadGoogleFont(fontFamily, nextWeight);
                updateBlock(selectedBlock.id, { bold: nextBold, fontWeight: nextWeight });
              }}
              className={`h-6 w-6 inline-flex items-center justify-center rounded disabled:opacity-40 cursor-pointer ${
                selectedBlock?.bold || Number(selectedBlock?.fontWeight || 0) >= 600
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Bold (700)"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!isTextBlock}
              onClick={() => selectedBlock && updateBlock(selectedBlock.id, { italic: !selectedBlock.italic })}
              className={`h-6 w-6 inline-flex items-center justify-center rounded disabled:opacity-40 cursor-pointer ${
                selectedBlock?.italic
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!isTextBlock}
              onClick={() => selectedBlock && updateBlock(selectedBlock.id, { underline: !selectedBlock.underline })}
              className={`h-6 w-6 inline-flex items-center justify-center rounded disabled:opacity-40 cursor-pointer ${
                selectedBlock?.underline
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Underline"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!isTextBlock}
              onClick={() =>
                selectedBlock && updateBlock(selectedBlock.id, { strikethrough: !selectedBlock.strikethrough })
              }
              className={`h-6 w-6 inline-flex items-center justify-center rounded disabled:opacity-40 cursor-pointer ${
                selectedBlock?.strikethrough
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
          </div>

          <CaseMenuButton
            disabled={!isTextBlock}
            value={(selectedBlock?.textTransform || 'none') as TextCaseMode}
            onChange={(mode) => selectedBlock && updateBlock(selectedBlock.id, { textTransform: mode })}
          />

          <button
            type="button"
            disabled={!isTextBlock}
            onClick={() => selectedBlock && clearBlockFormatting(selectedBlock.id)}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
            title="Clear all formatting"
          >
            <RemoveFormatting className="w-3.5 h-3.5" />
          </button>

          <ColorSwatchPopover
            mode="text"
            disabled={!isTextBlock}
            value={selectedBlock?.color || '#0f172a'}
            onChange={(color) => selectedBlock && updateBlock(selectedBlock.id, { color })}
            title="Font color"
          />

          <ColorSwatchPopover
            mode="highlight"
            disabled={!isTextBlock}
            value={selectedBlock?.highlightColor || 'transparent'}
            onChange={(highlightColor) => selectedBlock && updateBlock(selectedBlock.id, { highlightColor })}
            title="Text highlight color"
          />
        </RibbonGroup>

        {/* Paragraph Group */}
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
                  onClick={() => selectedBlock && updateBlock(selectedBlock.id, { align: al.id })}
                  className={`h-6 w-6 inline-flex items-center justify-center rounded cursor-pointer ${
                    (selectedBlock?.align || 'left') === al.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              disabled={!isTextBlock}
              title="Bullet list"
              onClick={() =>
                selectedBlock &&
                updateBlock(selectedBlock.id, { type: selectedBlock.type === 'bullet' ? 'p' : 'bullet' })
              }
              className={`h-6 w-6 inline-flex items-center justify-center rounded disabled:opacity-40 cursor-pointer ${
                selectedBlock?.type === 'bullet'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!isTextBlock}
              title="Numbered list"
              onClick={() =>
                selectedBlock &&
                updateBlock(selectedBlock.id, { type: selectedBlock.type === 'numbered' ? 'p' : 'numbered' })
              }
              className={`h-6 w-6 inline-flex items-center justify-center rounded disabled:opacity-40 cursor-pointer ${
                selectedBlock?.type === 'numbered'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!isTextBlock}
              title="Quote block"
              onClick={() =>
                selectedBlock &&
                updateBlock(selectedBlock.id, { type: selectedBlock.type === 'quote' ? 'p' : 'quote' })
              }
              className={`h-6 w-6 inline-flex items-center justify-center rounded disabled:opacity-40 cursor-pointer ${
                selectedBlock?.type === 'quote'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Quote className="w-3.5 h-3.5" />
            </button>
          </div>

          <label
            className="inline-flex items-center gap-1 h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            title="Line spacing"
          >
            <MoveVertical className="w-3 h-3 text-slate-400" />
            <select
              aria-label="Line spacing"
              disabled={!isTextBlock}
              value={selectedBlock?.lineHeight ?? 1.5}
              onChange={(e) =>
                selectedBlock && updateBlock(selectedBlock.id, { lineHeight: Number(e.target.value) })
              }
              className="bg-transparent text-[11px] font-mono tabular-nums focus:outline-none disabled:opacity-40 cursor-pointer"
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
            disabled={!isTextBlock}
            value={selectedBlock?.letterSpacing ?? 0}
            onChange={(e) =>
              selectedBlock && updateBlock(selectedBlock.id, { letterSpacing: Number(e.target.value) })
            }
            className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] disabled:opacity-40 cursor-pointer"
          >
            {LETTER_SPACING_PRESETS.map((ls) => (
              <option key={ls.value} value={ls.value}>
                {ls.label}
              </option>
            ))}
          </select>
        </RibbonGroup>

        {/* Styles Group */}
        <RibbonGroup label="Styles">
          <select
            aria-label="Block type"
            disabled={!isTextBlock}
            value={isTextBlock ? selectedBlock.type : 'p'}
            onChange={(e) =>
              selectedBlock && updateBlock(selectedBlock.id, { type: e.target.value as WordBlockType })
            }
            className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
          >
            <option value="p">Paragraph</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
            <option value="bullet">Bullet List</option>
            <option value="numbered">Numbered List</option>
            <option value="quote">Quote</option>
          </select>

          <select
            aria-label="Quick style preset"
            disabled={!isTextBlock}
            defaultValue=""
            onChange={(e) => {
              const preset = QUICK_STYLE_PRESETS.find((p) => p.id === e.target.value);
              if (preset && selectedBlock) {
                updateBlock(selectedBlock.id, {
                  type: preset.blockType || selectedBlock.type,
                  fontSize: preset.fontSize,
                  bold: preset.bold,
                  fontWeight: preset.bold ? '700' : '400',
                  italic: preset.italic,
                  color: preset.color,
                  lineHeight: preset.lineHeight,
                  letterSpacing: preset.letterSpacing,
                });
              }
              e.target.value = '';
            }}
            className="h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] disabled:opacity-40 cursor-pointer"
          >
            <option value="">Quick Styles…</option>
            {QUICK_STYLE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </RibbonGroup>

        {/* Block & Export Group */}
        <RibbonGroup label="Block & Export" className="ml-auto">
          {selectedBlock?.type === 'image' && (
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 pr-1">
              Width
              <input
                type="range"
                min={25}
                max={100}
                value={selectedBlock.imageWidthPct ?? 75}
                onChange={(e) => updateBlock(selectedBlock.id, { imageWidthPct: Number(e.target.value) })}
                className="w-16 accent-rose-600"
              />
              <span className="font-mono tabular-nums text-[10px] w-7">{selectedBlock.imageWidthPct ?? 75}%</span>
            </label>
          )}

          <button
            type="button"
            disabled={!selectedBlock}
            onClick={() => selectedBlock && moveBlock(selectedBlock.id, -1)}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Move block up"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!selectedBlock}
            onClick={() => selectedBlock && moveBlock(selectedBlock.id, 1)}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Move block down"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!selectedBlock}
            onClick={() => selectedBlock && duplicateBlock(selectedBlock.id)}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Duplicate block"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!selectedBlock || blocks.length <= 1}
            onClick={() => selectedBlock && removeBlock(selectedBlock.id)}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 disabled:opacity-35 cursor-pointer"
            title="Delete block"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleExportText('html')}
            className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            HTML
          </button>
          <button
            type="button"
            onClick={() => handleExportText('txt')}
            className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            TXT
          </button>
        </RibbonGroup>
      </div>

      {/* Document Sheet */}
      <div className="flex-1 overflow-y-auto p-6 sm:p-10">
        <div className="mx-auto w-full max-w-[816px]">
          <div className="w-full mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Document title"
                className="text-sm font-semibold bg-transparent text-slate-800 dark:text-slate-200 border-b border-transparent hover:border-slate-300 focus:border-rose-500 focus:outline-none px-1 py-0.5"
              />
              {detectedFonts.length > 0 && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Detected:{' '}
                  {detectedFonts.slice(0, 3).map((f, i) => (
                    <React.Fragment key={f.matchedFamily}>
                      {i > 0 && ' · '}
                      <button
                        type="button"
                        onClick={() => setFontFamily(f.matchedFamily)}
                        className="underline decoration-dotted hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        {f.matchedFamily}
                      </button>
                    </React.Fragment>
                  ))}
                </span>
              )}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {pageCount} {pageCount === 1 ? 'page' : 'pages'} ·{' '}
              {blocks.reduce((sum, b) => sum + (b.type === 'image' ? 0 : b.text.split(/\s+/).filter(Boolean).length), 0)} words
            </span>
          </div>

          <article
            className="relative shrink-0 w-full h-auto bg-white text-slate-900 doc-page-shadow rounded-sm px-10 sm:px-16 py-14"
            style={{
              fontFamily: `"${fontFamily}", sans-serif`,
              backgroundColor: '#ffffff',
              minHeight: `${pageCount * 1056}px`,
            }}
          >
            {/* Subtle page-break guides so every page displays cleanly on a continuous white sheet */}
            {pageCount > 1 &&
              Array.from({ length: pageCount - 1 }).map((_, idx) => (
                <div
                  key={idx}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-slate-200 flex justify-end pr-3"
                  style={{ top: `${(idx + 1) * 1056}px` }}
                >
                  <span className="-mt-2.5 bg-white px-1.5 text-[10px] font-mono text-slate-400">
                    Page {idx + 2}
                  </span>
                </div>
              ))}

            <div ref={docContentRef} className="space-y-4">
          {blocks.map((block, bIdx) => {
            const active = block.id === selectedBlockId;
            let numberedIndex = 0;
            if (block.type === 'numbered') {
              for (let j = bIdx; j >= 0 && blocks[j].type === 'numbered'; j--) {
                numberedIndex += 1;
              }
            }
            const hasHighlight = Boolean(block.highlightColor && block.highlightColor !== 'transparent');
            return (
              <div
                key={block.id}
                onClick={() => setSelectedBlockId(block.id)}
                className={`group relative rounded-lg px-2 py-1 -mx-2 transition-colors ${
                  active ? 'bg-rose-50/45 ring-1 ring-rose-300/70' : 'hover:bg-slate-50'
                }`}
              >
                <div
                  className={`absolute -right-2 -top-3 z-10 flex items-center gap-0.5 rounded-md border border-slate-200 bg-white shadow-xs p-0.5 transition-opacity ${
                    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      moveBlock(block.id, -1);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      moveBlock(block.id, 1);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateBlock(block.id);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                    title="Duplicate block"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeBlock(block.id);
                    }}
                    className="p-1 text-slate-500 hover:text-rose-600 cursor-pointer"
                    title="Remove block"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                {block.type === 'image' && block.imageSrc ? (
                  <div
                    className={`flex ${
                      block.align === 'right'
                        ? 'justify-end'
                        : block.align === 'left'
                        ? 'justify-start'
                        : 'justify-center'
                    }`}
                  >
                    <img
                      src={block.imageSrc}
                      alt={block.text}
                      style={{ width: `${block.imageWidthPct ?? 75}%` }}
                      className="rounded max-w-full h-auto"
                    />
                  </div>
                ) : (
                  <div
                    className={
                      block.type === 'bullet' || block.type === 'numbered'
                        ? 'flex items-start gap-2.5'
                        : block.type === 'quote'
                        ? 'border-l-[3px] border-slate-300 pl-3.5'
                        : ''
                    }
                  >
                    {block.type === 'bullet' && (
                      <span className="mt-0.5 text-slate-500 select-none font-bold">&bull;</span>
                    )}
                    {block.type === 'numbered' && (
                      <span className="mt-0.5 text-slate-500 select-none font-mono text-sm min-w-[1.25rem]">
                        {numberedIndex}.
                      </span>
                    )}
                    <textarea
                      value={block.text}
                      rows={Math.max(
                        1,
                        block.text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 72)), 0)
                      )}
                      onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                      placeholder={block.type === 'p' ? 'Start writing...' : 'Enter heading...'}
                      className="w-full resize-none focus:outline-none overflow-hidden rounded-sm px-1"
                      style={{
                        backgroundColor: hasHighlight ? block.highlightColor : 'transparent',
                        textAlign: block.align || 'left',
                        color: block.color || '#0f172a',
                        fontWeight:
                          block.fontWeight ||
                          (block.bold || block.type === 'h1' || block.type === 'h2' || block.type === 'h3'
                            ? 700
                            : 400),
                        fontStyle: block.italic || block.type === 'quote' ? 'italic' : 'normal',
                        textDecoration: combineTextDecoration(block.underline, block.strikethrough),
                        textTransform: block.textTransform || 'none',
                        lineHeight: block.lineHeight ?? 1.5,
                        letterSpacing: block.letterSpacing ? `${block.letterSpacing}em` : undefined,
                        fontSize: `${getEffectiveFontSize(block)}px`,
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center gap-2">
            {(
              [
                { type: 'p', label: 'Paragraph' },
                { type: 'h1', label: 'Heading 1' },
                { type: 'h2', label: 'Heading 2' },
                { type: 'bullet', label: 'Bullet item' },
                { type: 'numbered', label: 'Numbered item' },
                { type: 'quote', label: 'Quote' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.type}
                type="button"
                onClick={() => addBlock(btn.type)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                {btn.label}
              </button>
            ))}
          </div>
            </div>
          </article>
        </div>
      </div>

      {notice && (
        <div className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-xs font-medium shadow-lg">
          <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
          {notice}
        </div>
      )}
    </div>
  );
};
