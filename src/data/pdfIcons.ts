export interface PdfVectorIconDef {
  id: string;
  label: string;
  viewBox: string;
  /** Safe hardcoded SVG path/primitive instructions rendered with stroke or fill */
  paths: Array<{
    d: string;
    fill?: boolean;
    stroke?: boolean;
  }>;
  defaultColor: string;
}

export const PDF_VECTOR_ICONS: PdfVectorIconDef[] = [
  {
    id: 'check',
    label: 'Checkmark',
    viewBox: '0 0 24 24',
    paths: [{ d: 'M20 6L9 17l-5-5', stroke: true }],
    defaultColor: '#059669',
  },
  {
    id: 'check-circle',
    label: 'Verified',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', stroke: true },
      { d: 'M9 12l2 2 4-4', stroke: true },
    ],
    defaultColor: '#059669',
  },
  {
    id: 'x',
    label: 'Cross',
    viewBox: '0 0 24 24',
    paths: [{ d: 'M18 6L6 18M6 6l12 12', stroke: true }],
    defaultColor: '#dc2626',
  },
  {
    id: 'star',
    label: 'Star',
    viewBox: '0 0 24 24',
    paths: [
      {
        d: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
        fill: true,
        stroke: true,
      },
    ],
    defaultColor: '#d97706',
  },
  {
    id: 'heart',
    label: 'Heart',
    viewBox: '0 0 24 24',
    paths: [
      {
        d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
        fill: true,
      },
    ],
    defaultColor: '#e11d48',
  },
  {
    id: 'arrow-right',
    label: 'Arrow',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M5 12h14', stroke: true },
      { d: 'M12 5l7 7-7 7', stroke: true },
    ],
    defaultColor: '#0f172a',
  },
  {
    id: 'warning',
    label: 'Warning',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', stroke: true },
      { d: 'M12 9v4M12 17h.01', stroke: true },
    ],
    defaultColor: '#d97706',
  },
  {
    id: 'info',
    label: 'Info',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', stroke: true },
      { d: 'M12 16v-4M12 8h.01', stroke: true },
    ],
    defaultColor: '#2563eb',
  },
  {
    id: 'mail',
    label: 'Email',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', stroke: true },
      { d: 'M22 6l-10 7L2 6', stroke: true },
    ],
    defaultColor: '#0f172a',
  },
  {
    id: 'phone',
    label: 'Phone',
    viewBox: '0 0 24 24',
    paths: [
      {
        d: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
        stroke: true,
      },
    ],
    defaultColor: '#0f172a',
  },
  {
    id: 'globe',
    label: 'Website',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', stroke: true },
      { d: 'M2 12h20', stroke: true },
      { d: 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z', stroke: true },
    ],
    defaultColor: '#2563eb',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', stroke: true },
      { d: 'M16 2v4M8 2v4M3 10h18', stroke: true },
    ],
    defaultColor: '#0f172a',
  },
  {
    id: 'map-pin',
    label: 'Location',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z', stroke: true },
      { d: 'M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', stroke: true },
    ],
    defaultColor: '#e11d48',
  },
  {
    id: 'lock',
    label: 'Lock',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z', stroke: true },
      { d: 'M7 11V7a5 5 0 0 1 10 0v4', stroke: true },
    ],
    defaultColor: '#334155',
  },
  {
    id: 'shield',
    label: 'Shield',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', stroke: true },
      { d: 'M9 12l2 2 4-4', stroke: true },
    ],
    defaultColor: '#059669',
  },
  {
    id: 'thumbs-up',
    label: 'Approve',
    viewBox: '0 0 24 24',
    paths: [
      {
        d: 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3',
        stroke: true,
      },
    ],
    defaultColor: '#2563eb',
  },
  {
    id: 'flag',
    label: 'Flag',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z', fill: true, stroke: true },
      { d: 'M4 22v-7', stroke: true },
    ],
    defaultColor: '#e11d48',
  },
  {
    id: 'clock',
    label: 'Clock',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', stroke: true },
      { d: 'M12 6v6l4 2', stroke: true },
    ],
    defaultColor: '#334155',
  },
  {
    id: 'bookmark',
    label: 'Bookmark',
    viewBox: '0 0 24 24',
    paths: [{ d: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z', fill: true }],
    defaultColor: '#7c3aed',
  },
  {
    id: 'award',
    label: 'Award',
    viewBox: '0 0 24 24',
    paths: [
      { d: 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', stroke: true },
      { d: 'M8.21 13.89L7 23l5-3 5 3-1.21-9.12', stroke: true },
    ],
    defaultColor: '#d97706',
  },
];

export interface PdfStampDef {
  id: string;
  label: string;
  defaultColor: string;
}

export const PDF_STAMPS: PdfStampDef[] = [
  { id: 'approved', label: 'APPROVED', defaultColor: '#059669' },
  { id: 'paid', label: 'PAID', defaultColor: '#0284c7' },
  { id: 'verified', label: 'VERIFIED', defaultColor: '#0d9488' },
  { id: 'final', label: 'FINAL', defaultColor: '#4f46e5' },
  { id: 'confidential', label: 'CONFIDENTIAL', defaultColor: '#dc2626' },
  { id: 'draft', label: 'DRAFT', defaultColor: '#64748b' },
  { id: 'copy', label: 'COPY', defaultColor: '#d97706' },
  { id: 'void', label: 'VOID', defaultColor: '#be123c' },
];

export function getPdfIconById(id?: string): PdfVectorIconDef | undefined {
  if (!id) return undefined;
  return PDF_VECTOR_ICONS.find((icon) => icon.id === id);
}
