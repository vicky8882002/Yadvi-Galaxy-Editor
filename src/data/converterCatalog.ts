export type ConverterCategoryId =
  | 'pdf-office'
  | 'pdf-image'
  | 'doc-doc'
  | 'spreadsheet-data'
  | 'presentation'
  | 'image-image'
  | 'ebook'
  | 'audio'
  | 'video'
  | 'archive-utility';

export interface ConverterItem {
  serial: number;
  id: string;
  title: string;
  from: string;
  to: string;
  accept: string;
  description: string;
  mode: 'browser' | 'utility' | 'codec-info';
  multiple?: boolean;
  outputExt: string;
  supportsUrl?: boolean;
  selfHostedEngine?: string;
}

export interface ConverterCategory {
  id: ConverterCategoryId;
  number: string;
  label: string;
  shortLabel: string;
  summary: string;
  items: ConverterItem[];
}

export const CONVERTER_CATEGORIES: ConverterCategory[] = [
  {
    id: 'pdf-office',
    number: '01',
    label: 'PDF ↔ Office & Document Converters',
    shortLabel: 'PDF ↔ Office',
    summary: 'Serial #1–17: Convert PDFs to and from Word, Excel, PowerPoint, RTF, TXT, HTML/URL, Markdown, PDF/A, XML/JSON, and OpenDocument (.odt/.ods/.odp).',
    items: [
      { serial: 1, id: 'pdf-to-docx', title: 'PDF to Word', from: '.pdf', to: '.docx / .doc', accept: '.pdf', description: 'Extract text structure into an editable Word document with auto font detection.', mode: 'browser', outputExt: 'docx', selfHostedEngine: 'LibreOffice' },
      { serial: 2, id: 'docx-to-pdf', title: 'Word to PDF', from: '.doc / .docx', to: '.pdf', accept: '.docx,.doc', description: 'Paginate Word documents cleanly into PDF with auto-matched Google Fonts.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'LibreOffice' },
      { serial: 3, id: 'pdf-to-xlsx', title: 'PDF to Excel', from: '.pdf', to: '.xlsx / .xls', accept: '.pdf', description: 'Parse rows and tabular lines into a multi-sheet Excel workbook.', mode: 'browser', outputExt: 'xlsx', selfHostedEngine: 'Stirling-PDF' },
      { serial: 4, id: 'xlsx-to-pdf', title: 'Excel to PDF', from: '.xls / .xlsx', to: '.pdf', accept: '.xlsx,.xls,.csv', description: 'Render spreadsheet sheets cleanly to printable PDF pages.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'LibreOffice' },
      { serial: 5, id: 'pdf-to-pptx', title: 'PDF to PowerPoint', from: '.pdf', to: '.pptx / .ppt', accept: '.pdf', description: 'Turn every PDF page into a crisp full-bleed PowerPoint slide.', mode: 'browser', outputExt: 'pptx', selfHostedEngine: 'LibreOffice' },
      { serial: 6, id: 'pptx-to-pdf', title: 'PowerPoint to PDF', from: '.ppt / .pptx', to: '.pdf', accept: '.pptx,.ppt', description: 'Extract slide content from PPTX archives into a clean PDF.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'LibreOffice' },
      { serial: 7, id: 'pdf-to-rtf', title: 'PDF to RTF', from: '.pdf', to: '.rtf', accept: '.pdf', description: 'Convert PDF text into universal Rich Text Format.', mode: 'browser', outputExt: 'rtf', selfHostedEngine: 'Pandoc' },
      { serial: 8, id: 'rtf-to-pdf', title: 'RTF to PDF', from: '.rtf', to: '.pdf', accept: '.rtf', description: 'Strip RTF markup and typeset cleanly into PDF pages.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'LibreOffice' },
      { serial: 9, id: 'pdf-to-txt', title: 'PDF to TXT', from: '.pdf', to: '.txt', accept: '.pdf', description: 'Extract readable plain text page by page.', mode: 'browser', outputExt: 'txt' },
      { serial: 10, id: 'txt-to-pdf', title: 'TXT to PDF', from: '.txt', to: '.pdf', accept: '.txt,.log', description: 'Format plain text into clean A4 PDF pages.', mode: 'browser', outputExt: 'pdf' },
      { serial: 11, id: 'pdf-to-html', title: 'PDF to HTML', from: '.pdf', to: '.html', accept: '.pdf', description: 'Export PDF text as a standalone responsive HTML page.', mode: 'browser', outputExt: 'html', selfHostedEngine: 'Stirling-PDF' },
      { serial: 12, id: 'html-to-pdf', title: 'HTML / URL to PDF', from: '.html / URL', to: '.pdf', accept: '.html,.htm', description: 'Upload an HTML file or paste any public web URL to convert cleanly to PDF.', mode: 'browser', outputExt: 'pdf', supportsUrl: true, selfHostedEngine: 'Stirling-PDF' },
      { serial: 13, id: 'pdf-to-md', title: 'PDF to Markdown', from: '.pdf', to: '.md', accept: '.pdf', description: 'Convert extracted PDF pages into Markdown sections.', mode: 'browser', outputExt: 'md', selfHostedEngine: 'Pandoc' },
      { serial: 14, id: 'md-to-pdf', title: 'Markdown to PDF', from: '.md', to: '.pdf', accept: '.md,.markdown', description: 'Typeset Markdown headings, bullets, and prose into PDF.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'Pandoc' },
      { serial: 15, id: 'pdf-to-pdfa', title: 'PDF to PDF/A', from: '.pdf', to: '.pdf (archival)', accept: '.pdf', description: 'Rewrite PDF with archival metadata and clean object structure.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 16, id: 'pdf-to-json', title: 'PDF to XML / JSON', from: '.pdf', to: '.xml / .json', accept: '.pdf', description: 'Structured page, line, and detected-font extraction to JSON or XML.', mode: 'browser', outputExt: 'json' },
      { serial: 17, id: 'pdf-to-odt', title: 'PDF to OpenDocument', from: '.pdf', to: '.odt / .ods / .odp', accept: '.pdf', description: 'Choose ODT text, ODS spreadsheet, or ODP presentation archive output.', mode: 'browser', outputExt: 'odt', selfHostedEngine: 'LibreOffice' },
    ],
  },
  {
    id: 'pdf-image',
    number: '02',
    label: 'PDF ↔ Image Converters',
    shortLabel: 'PDF ↔ Image',
    summary: 'Serial #18–30: Render PDF pages to JPG, PNG, WEBP, TIFF, BMP, or SVG—and combine images back into multi-page PDFs.',
    items: [
      { serial: 18, id: 'pdf-to-jpg', title: 'PDF to JPG / JPEG', from: '.pdf', to: '.jpg', accept: '.pdf', description: 'Render every PDF page at 150 DPI JPEG (ZIP for multi-page).', mode: 'browser', outputExt: 'jpg' },
      { serial: 19, id: 'jpg-to-pdf', title: 'JPG / JPEG to PDF', from: '.jpg / .jpeg', to: '.pdf', accept: 'image/jpeg,.jpg,.jpeg', multiple: true, description: 'Merge one or more JPG images into a crisp PDF.', mode: 'browser', outputExt: 'pdf' },
      { serial: 20, id: 'pdf-to-png', title: 'PDF to PNG', from: '.pdf', to: '.png', accept: '.pdf', description: 'Lossless high-resolution PNG export for every page.', mode: 'browser', outputExt: 'png' },
      { serial: 21, id: 'png-to-pdf', title: 'PNG to PDF', from: '.png', to: '.pdf', accept: 'image/png,.png', multiple: true, description: 'Combine transparent or solid PNGs into PDF pages.', mode: 'browser', outputExt: 'pdf' },
      { serial: 22, id: 'pdf-to-webp', title: 'PDF to WEBP', from: '.pdf', to: '.webp', accept: '.pdf', description: 'Compact modern WEBP page renders for web sharing.', mode: 'browser', outputExt: 'webp' },
      { serial: 23, id: 'webp-to-pdf', title: 'WEBP to PDF', from: '.webp', to: '.pdf', accept: 'image/webp,.webp', multiple: true, description: 'Convert WEBP graphics into standard PDF documents.', mode: 'browser', outputExt: 'pdf' },
      { serial: 24, id: 'pdf-to-tiff', title: 'PDF to TIFF', from: '.pdf', to: '.tiff', accept: '.pdf', description: 'High-resolution print-ready TIFF export per PDF page.', mode: 'browser', outputExt: 'tiff', selfHostedEngine: 'ImageMagick' },
      { serial: 25, id: 'tiff-to-pdf', title: 'TIFF to PDF', from: '.tiff / .tif', to: '.pdf', accept: '.tiff,.tif,image/tiff', multiple: true, description: 'Convert browser-supported TIFF images to PDF.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'ImageMagick' },
      { serial: 26, id: 'pdf-to-bmp', title: 'PDF to BMP', from: '.pdf', to: '.bmp', accept: '.pdf', description: 'True 24-bit uncompressed bitmap image export.', mode: 'browser', outputExt: 'bmp' },
      { serial: 27, id: 'bmp-to-pdf', title: 'BMP to PDF', from: '.bmp', to: '.pdf', accept: '.bmp,image/bmp', multiple: true, description: 'Turn bitmap images into clean PDF pages.', mode: 'browser', outputExt: 'pdf' },
      { serial: 28, id: 'pdf-to-svg', title: 'PDF to SVG', from: '.pdf', to: '.svg', accept: '.pdf', description: 'Wrap high-DPI PDF page renders as scalable SVG documents.', mode: 'browser', outputExt: 'svg' },
      { serial: 29, id: 'svg-to-pdf', title: 'SVG to PDF', from: '.svg', to: '.pdf', accept: '.svg,image/svg+xml', multiple: true, description: 'Embed crisp SVG artwork directly onto PDF pages.', mode: 'browser', outputExt: 'pdf' },
      { serial: 30, id: 'heic-to-pdf', title: 'HEIC / HEIF to PDF', from: '.heic / .heif', to: '.pdf', accept: '.heic,.heif,image/heic,image/heif', multiple: true, description: 'Convert supported HEIC/HEIF photos to PDF.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'ImageMagick' },
    ],
  },
  {
    id: 'doc-doc',
    number: '03',
    label: 'Document ↔ Document Converters',
    shortLabel: 'Doc ↔ Doc',
    summary: 'Serial #31–37: Convert between Word, OpenDocument, HTML, Markdown, TXT, RTF, and LaTeX files.',
    items: [
      { serial: 31, id: 'doc-to-docx', title: 'DOC to DOCX / DOCX to DOC', from: '.doc / .docx', to: '.docx / .doc', accept: '.doc,.docx', description: 'Repackage readable DOC/DOCX text into modern .docx or legacy .doc.', mode: 'browser', outputExt: 'docx', selfHostedEngine: 'LibreOffice' },
      { serial: 32, id: 'docx-to-odt', title: 'DOCX to ODT / ODT to DOCX', from: '.docx / .odt', to: '.odt / .docx', accept: '.docx,.odt', description: 'Swap cleanly between Microsoft Word and OpenDocument Text.', mode: 'browser', outputExt: 'odt', selfHostedEngine: 'Pandoc' },
      { serial: 33, id: 'docx-to-html', title: 'DOCX to HTML / HTML to DOCX', from: '.docx / .html', to: '.html / .docx', accept: '.docx,.html,.htm', description: 'Convert Word formatting to standalone HTML or import HTML into Word.', mode: 'browser', outputExt: 'html', selfHostedEngine: 'Pandoc' },
      { serial: 34, id: 'docx-to-md', title: 'DOCX to Markdown / Markdown to DOCX', from: '.docx / .md', to: '.md / .docx', accept: '.docx,.md,.markdown', description: 'Convert Word headings and lists to Markdown and back.', mode: 'browser', outputExt: 'md', selfHostedEngine: 'Pandoc' },
      { serial: 35, id: 'docx-to-txt', title: 'DOCX to TXT / TXT to DOCX', from: '.docx / .txt', to: '.txt / .docx', accept: '.docx,.txt', description: 'Extract plain text from Word or wrap TXT into editable .docx.', mode: 'browser', outputExt: 'txt' },
      { serial: 36, id: 'docx-to-rtf', title: 'DOCX to RTF / RTF to DOCX', from: '.docx / .rtf', to: '.rtf / .docx', accept: '.docx,.rtf', description: 'Convert seamlessly between Word .docx and Rich Text Format.', mode: 'browser', outputExt: 'rtf', selfHostedEngine: 'Pandoc' },
      { serial: 37, id: 'tex-to-pdf', title: 'LaTeX (.tex) to PDF / DOCX / HTML', from: '.tex', to: '.pdf / .docx / .html', accept: '.tex,.txt', description: 'Convert LaTeX sections and body prose into PDF, Word, or HTML.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'Pandoc' },
    ],
  },
  {
    id: 'spreadsheet-data',
    number: '04',
    label: 'Spreadsheet & Data Converters',
    shortLabel: 'Sheets & Data',
    summary: 'Serial #38–45: Real SheetJS and YAML conversions across Excel, CSV, TSV, JSON, XML, YAML, ODS, HTML tables, and SQL dumps.',
    items: [
      { serial: 38, id: 'xls-to-xlsx', title: 'XLS to XLSX / XLSX to XLS', from: '.xls / .xlsx', to: '.xlsx / .xls', accept: '.xls,.xlsx', description: 'Upgrade legacy Excel files or export Excel 97–2003 compatibility.', mode: 'browser', outputExt: 'xlsx' },
      { serial: 39, id: 'xlsx-to-csv', title: 'XLSX to CSV / CSV to XLSX', from: '.xlsx / .csv', to: '.csv / .xlsx', accept: '.xlsx,.xls,.csv', description: 'Convert Excel spreadsheets to UTF-8 CSV or build .xlsx from CSV.', mode: 'browser', outputExt: 'csv' },
      { serial: 40, id: 'csv-to-tsv', title: 'CSV to TSV / TSV to CSV', from: '.csv / .tsv', to: '.tsv / .csv', accept: '.csv,.tsv', description: 'Swap cleanly between comma- and tab-delimited data tables.', mode: 'browser', outputExt: 'tsv' },
      { serial: 41, id: 'csv-to-json', title: 'CSV to JSON / JSON to CSV', from: '.csv / .json', to: '.json / .csv', accept: '.csv,.json', description: 'Convert spreadsheet rows into typed JSON objects or flatten back to CSV.', mode: 'browser', outputExt: 'json' },
      { serial: 42, id: 'json-to-xml', title: 'JSON to XML / XML to JSON', from: '.json / .xml', to: '.xml / .json', accept: '.json,.xml', description: 'Serialize JSON into XML trees or parse XML into structured JSON.', mode: 'browser', outputExt: 'xml' },
      { serial: 43, id: 'json-to-yaml', title: 'JSON to YAML / YAML to JSON', from: '.json / .yaml', to: '.yaml / .json', accept: '.json,.yaml,.yml', description: 'Validate and convert JSON config files to YAML and back.', mode: 'browser', outputExt: 'yaml' },
      { serial: 44, id: 'xlsx-to-ods', title: 'XLSX to ODS / ODS to XLSX', from: '.xlsx / .ods', to: '.ods / .xlsx', accept: '.xlsx,.xls,.ods', description: 'Convert between Excel XLSX and OpenDocument ODS spreadsheets.', mode: 'browser', outputExt: 'ods' },
      { serial: 45, id: 'xlsx-to-html', title: 'XLSX to HTML / SQL to CSV / JSON', from: '.xlsx / .sql', to: '.html / .csv / .json', accept: '.xlsx,.xls,.sql,.txt', description: 'Export workbooks as HTML tables or parse SQL INSERT rows into CSV/JSON.', mode: 'browser', outputExt: 'html' },
    ],
  },
  {
    id: 'presentation',
    number: '05',
    label: 'Presentation Converters',
    shortLabel: 'Presentations',
    summary: 'Serial #46–49: Build real PowerPoint decks from images or ODP files and export slides as PNG/JPG.',
    items: [
      { serial: 46, id: 'ppt-to-pptx', title: 'PPT to PPTX / PPTX to PPT', from: '.ppt / .pptx', to: '.pptx', accept: '.ppt,.pptx', description: 'Repackage readable slide content into a modern .pptx deck.', mode: 'browser', outputExt: 'pptx', selfHostedEngine: 'LibreOffice' },
      { serial: 47, id: 'pptx-to-odp', title: 'PPTX to ODP / ODP to PPTX', from: '.pptx / .odp', to: '.odp / .pptx', accept: '.pptx,.odp', description: 'Swap slide decks between PowerPoint and OpenDocument Presentation.', mode: 'browser', outputExt: 'odp', selfHostedEngine: 'LibreOffice' },
      { serial: 48, id: 'pptx-to-png', title: 'PPTX to JPG / PNG (Slide Export)', from: '.pptx', to: '.png / .jpg (ZIP)', accept: '.pptx', description: 'Export PowerPoint slide visuals and text cards as PNG or JPEG images.', mode: 'browser', outputExt: 'zip', selfHostedEngine: 'LibreOffice' },
      { serial: 49, id: 'images-to-pptx', title: 'Images to PPTX', from: 'Images', to: '.pptx', accept: 'image/*', multiple: true, description: 'Turn multiple images into a widescreen PowerPoint presentation.', mode: 'browser', outputExt: 'pptx' },
    ],
  },
  {
    id: 'image-image',
    number: '06',
    label: 'Image ↔ Image Converters',
    shortLabel: 'Image ↔ Image',
    summary: 'Serial #50–57: Convert JPG, PNG, WEBP, HEIC, ICO favicons, SVG, AVIF, TIFF, PSD, and RAW previews.',
    items: [
      { serial: 50, id: 'jpg-to-png', title: 'JPG to PNG / PNG to JPG', from: '.jpg / .png', to: '.png / .jpg', accept: 'image/jpeg,image/png,.jpg,.jpeg,.png', multiple: true, description: 'Lossless PNG or crisp JPEG conversion with batch ZIP download.', mode: 'browser', outputExt: 'png' },
      { serial: 51, id: 'img-to-webp', title: 'JPG / PNG to WEBP / WEBP to JPG / PNG', from: '.jpg / .png / .webp', to: '.webp / .png', accept: 'image/jpeg,image/png,image/webp', multiple: true, description: 'Modern web-optimized WEBP encoding and decoding.', mode: 'browser', outputExt: 'webp' },
      { serial: 52, id: 'heic-to-jpg', title: 'HEIC / HEIF to JPG / PNG', from: '.heic / .heif', to: '.jpg / .png', accept: '.heic,.heif,image/heic', description: 'Convert supported HEIC/HEIF photos to JPEG or PNG.', mode: 'browser', outputExt: 'jpg', selfHostedEngine: 'ImageMagick' },
      { serial: 53, id: 'img-to-ico', title: 'PNG / JPG to ICO (Favicons)', from: '.png / .jpg', to: '.ico', accept: 'image/*', description: 'Build a real multi-frame favicon .ico (32×32 & 64×64).', mode: 'browser', outputExt: 'ico' },
      { serial: 54, id: 'svg-to-png', title: 'SVG to PNG / JPG / Raster to SVG', from: '.svg / raster', to: '.png / .svg', accept: 'image/*', description: 'Rasterize SVG at 2× sharpness or wrap raster images into scalable SVG.', mode: 'browser', outputExt: 'png' },
      { serial: 55, id: 'img-to-avif', title: 'AVIF to JPG / PNG / JPG / PNG to AVIF', from: '.avif / .png / .jpg', to: '.png / .avif', accept: 'image/*,.avif', description: 'Decode AVIF or encode AVIF in browsers with native encoder support.', mode: 'browser', outputExt: 'avif', selfHostedEngine: 'ImageMagick' },
      { serial: 56, id: 'tiff-to-png', title: 'TIFF / PSD to JPG / PNG', from: '.tiff / .psd', to: '.png / .jpg', accept: '.tiff,.tif,.psd,image/tiff', description: 'Decode TIFF or extract embedded full-size PSD JPEG previews.', mode: 'browser', outputExt: 'png', selfHostedEngine: 'ImageMagick' },
      { serial: 57, id: 'psd-raw-info', title: 'RAW (CR2, NEF, ARW, DNG) to JPG / DNG', from: '.cr2 / .nef / .arw / .dng', to: '.jpg', accept: '.cr2,.nef,.arw,.dng', description: 'Extract full embedded JPEG previews directly from camera RAW files.', mode: 'browser', outputExt: 'jpg', selfHostedEngine: 'ImageMagick' },
    ],
  },
  {
    id: 'ebook',
    number: '07',
    label: 'eBook Converters',
    shortLabel: 'eBooks',
    summary: 'Serial #58–60: Build genuine EPUB eBooks from PDF, DOCX, TXT, or FB2, and convert EPUB chapters to PDF.',
    items: [
      { serial: 58, id: 'epub-to-pdf', title: 'EPUB to PDF / PDF to EPUB', from: '.epub / .pdf', to: '.pdf / .epub', accept: '.epub,.pdf', description: 'Convert e-reader EPUB chapters to PDF or package PDFs into valid .epub.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'Calibre' },
      { serial: 59, id: 'mobi-azw3-info', title: 'EPUB to MOBI / AZW3 / Reverse', from: '.mobi / .azw3 / .epub', to: '.epub / .azw3', accept: '.mobi,.azw3,.epub', description: 'Kindle MOBI/AZW3 binary conversion runs via the self-hosted Calibre engine.', mode: 'codec-info', outputExt: 'epub', selfHostedEngine: 'Calibre' },
      { serial: 60, id: 'docx-to-epub', title: 'FB2 / TXT / DOCX to EPUB', from: '.fb2 / .txt / .docx', to: '.epub', accept: '.fb2,.txt,.docx', description: 'Package FictionBook XML, plain text, or Word docs into valid .epub eBooks.', mode: 'browser', outputExt: 'epub', selfHostedEngine: 'Calibre' },
    ],
  },
  {
    id: 'audio',
    number: '08',
    label: 'Sound & Music Studio',
    shortLabel: 'Audio & Music',
    summary: 'Serial #61–65, #73–78: Convert MP3, WAV, OGG, M4A, AAC, FLAC, OPUS, ALAC, WMA, AC3, AIFF & M4R, adjust tempo/speed, pitch, volume, EQ, trim & fade.',
    items: [
      { serial: 61, id: 'audio-to-mp3', title: 'MP3 / WAV / Multi-Format Audio', from: '.mp3 / .wav / audio', to: '.mp3 / .wav / .ogg / .flac', accept: 'audio/*', description: 'Convert sound or music files to MP3, WAV, OGG, M4A, FLAC, OPUS, ALAC, WMA, AC3, or AIFF with tempo control.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
      { serial: 62, id: 'm4a-to-mp3', title: 'M4A / AAC to MP3 / WAV / OGG', from: '.m4a / .aac / .mp3', to: '.mp3 / .wav / .m4a', accept: 'audio/*', description: 'Decode Apple M4A/AAC tracks and re-encode to MP3, WAV, OGG, FLAC, or OPUS with optional speed adjustment.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
      { serial: 63, id: 'flac-to-mp3', title: 'FLAC / ALAC Lossless Converter', from: '.flac / .alac / .wav', to: '.mp3 / .flac / .wav', accept: 'audio/*', description: 'Convert studio FLAC, ALAC, or WAV music while choosing bitrate, sample rate, channels, and tempo.', mode: 'browser', outputExt: 'flac', selfHostedEngine: 'FFmpeg' },
      { serial: 64, id: 'ogg-to-mp3', title: 'OGG / OPUS to MP3 / WAV / M4A', from: '.ogg / .opus', to: '.mp3 / .wav / .ogg', accept: 'audio/*', description: 'Convert web OGG/OPUS voice and music streams into universally playable formats.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
      { serial: 65, id: 'video-to-mp3', title: 'Video to Music / Audio Extractor', from: 'Video (.mp4 / .mkv)', to: '.mp3 / .wav / .m4a', accept: 'video/*', description: 'Extract the soundtrack from MP4, MKV, MOV, AVI, or WEBM directly into any audio format.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
      { serial: 73, id: 'audio-tempo-changer', title: 'Sound & Music Tempo / Speed Changer', from: 'Audio / Video', to: '.mp3 / .wav / .ogg', accept: 'audio/*,video/*', description: 'Increase or slow down audio tempo (0.25x–3.0x) with live preview, pitch-preserve toggle, or Nightcore/Slowed mode.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
      { serial: 74, id: 'audio-format-converter', title: 'Universal Music Converter (11 Formats)', from: 'Any Sound / Music', to: '.mp3 / .flac / .m4a / .wma', accept: 'audio/*,video/*', description: 'Convert between MP3, WAV, OGG, M4A, FLAC, OPUS, ALAC, WMA, AC3, AIFF, and M4R with bitrate & Hz tuning.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
      { serial: 75, id: 'audio-trim-fade', title: 'Audio Trimmer & Fade In / Out', from: 'Audio / Music', to: '.mp3 / .wav / .m4a', accept: 'audio/*,video/*', description: 'Cut exact start/end times, apply smooth fade-in and fade-out, adjust tempo, and export cleanly.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
      { serial: 76, id: 'audio-volume-eq', title: 'Volume Booster, Bass / Treble & Normalize', from: 'Audio / Music', to: '.mp3 / .wav / .flac', accept: 'audio/*,video/*', description: 'Boost volume up to 300%, shape bass & treble EQ, apply EBU loudness normalization, and adjust tempo.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
      { serial: 77, id: 'audio-ringtone-maker', title: 'Ringtone & Clip Maker (.mp3 / .m4r / .wav)', from: 'Song / Audio', to: '.m4r / .mp3 / .wav', accept: 'audio/*,video/*', description: 'Trim a song into an iPhone (.m4r) or Android (.mp3) ringtone with fade-out and tempo control.', mode: 'browser', outputExt: 'm4r', selfHostedEngine: 'FFmpeg' },
      { serial: 78, id: 'audio-voice-studio', title: 'Podcast & Voice Note Converter (Mono/Clear)', from: 'Voice / Audio', to: '.mp3 / .opus / .wav', accept: 'audio/*,video/*', description: 'Convert voice notes and podcasts to crisp mono MP3/OPUS with loudness normalize and speed-up.', mode: 'browser', outputExt: 'mp3', selfHostedEngine: 'FFmpeg' },
    ],
  },
  {
    id: 'video',
    number: '09',
    label: 'Video Converters',
    shortLabel: 'Video',
    summary: 'Serial #66–69: Genuine animated GIF creation from video, frame/storyboard extraction, plus self-hosted FFmpeg container muxing.',
    items: [
      { serial: 66, id: 'video-codec-info', title: 'MP4 to MKV / AVI / MOV & Reverse', from: '.mp4 / .mkv / .avi / .mov', to: '.mp4 / .mkv', accept: 'video/*', description: 'Full MKV/AVI/MOV container muxing runs via the self-hosted FFmpeg engine.', mode: 'codec-info', outputExt: 'mp4', selfHostedEngine: 'FFmpeg' },
      { serial: 67, id: 'video-to-frames', title: 'MOV / WEBM to MP4 / Frames (ZIP & PDF)', from: '.mov / .webm / .mp4', to: '.zip / .pdf', accept: 'video/*', description: 'Extract 6 crisp key frames as PNG ZIP or printable PDF storyboard.', mode: 'browser', outputExt: 'zip', selfHostedEngine: 'FFmpeg' },
      { serial: 68, id: 'video-to-gif', title: 'MP4 / MOV / WEBM to Animated GIF', from: '.mp4 / .mov / .webm', to: '.gif', accept: 'video/*', description: 'Real animated GIF89a encoding right in your browser (480px, 6 fps).', mode: 'browser', outputExt: 'gif', selfHostedEngine: 'FFmpeg' },
      { serial: 69, id: 'legacy-video-info', title: 'TS / FLV / WMV to MP4', from: '.ts / .flv / .wmv', to: '.mp4', accept: 'video/*', description: 'Legacy TS/FLV/WMV transcoding runs via the self-hosted FFmpeg engine.', mode: 'codec-info', outputExt: 'mp4', selfHostedEngine: 'FFmpeg' },
    ],
  },
  {
    id: 'archive-utility',
    number: '10',
    label: 'Archive, OCR & PDF Utilities',
    shortLabel: 'Utilities & Archive',
    summary: 'Serial #70–72: Real ZIP ↔ TAR.GZ archiving, Tesseract OCR searchable PDFs, and full PDF utility suite with 1,000+ Google Fonts.',
    items: [
      { serial: 70, id: 'zip-targz', title: 'ZIP ↔ TAR.GZ Archive Converter', from: 'Files / .zip / .tar.gz', to: '.zip / .tar.gz', accept: '*/*', multiple: true, description: 'Create genuine .zip or POSIX .tar.gz archives, or convert .tar.gz to .zip (7Z/RAR via self-hosted engine).', mode: 'browser', outputExt: 'zip' },
      { serial: 71, id: 'ocr-searchable', title: 'Scanned PDF / Image to Searchable PDF / TXT (OCR)', from: '.pdf / Image', to: 'Searchable .pdf / .txt', accept: '.pdf,image/*', description: 'Real Tesseract.js OCR creates a selectable invisible text layer inside your PDF or exports plain text.', mode: 'browser', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 72, id: 'util-merge', title: 'Merge PDF', from: 'Multiple .pdf', to: '.pdf', accept: '.pdf', multiple: true, description: 'Combine multiple PDF documents into one ordered file.', mode: 'utility', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 72, id: 'util-split', title: 'Split PDF', from: '.pdf', to: '.pdf / .zip', accept: '.pdf', description: 'Extract specific page ranges or split every page into a ZIP.', mode: 'utility', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 72, id: 'util-compress', title: 'Compress PDF', from: '.pdf', to: '.pdf', accept: '.pdf', description: 'Optimize embedded resolution to shrink PDF file size.', mode: 'utility', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 72, id: 'util-rotate', title: 'Rotate PDF', from: '.pdf', to: '.pdf', accept: '.pdf', description: 'Rotate all PDF pages by 90°, 180°, or 270°.', mode: 'utility', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 72, id: 'util-protect', title: 'Protect PDF (AES-256 Lock)', from: '.pdf', to: '.fmpdf', accept: '.pdf', description: 'Encrypt any file with AES-256-GCM password protection.', mode: 'utility', outputExt: 'fmpdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 72, id: 'util-unlock', title: 'Unlock Protected File', from: '.fmpdf', to: '.pdf', accept: '.fmpdf,.enc', description: 'Decrypt an AES-256-GCM file protected with Yadvi Galaxy.', mode: 'utility', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 72, id: 'util-watermark', title: 'Watermark PDF (1,000+ Fonts)', from: '.pdf', to: '.pdf', accept: '.pdf', description: 'Stamp diagonal or centered text watermarks in any Google Font.', mode: 'utility', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
      { serial: 72, id: 'util-pagenums', title: 'Add Page Numbers (1,000+ Fonts)', from: '.pdf', to: '.pdf', accept: '.pdf', description: 'Number every PDF page with custom font, position, and format.', mode: 'utility', outputExt: 'pdf', selfHostedEngine: 'Stirling-PDF' },
    ],
  },
];
