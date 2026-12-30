export interface CloudDriveOption {
  id: string;
  name: string;
  freeStorage: string;
  uploadUrl: string;
  supportsRemoteUrl: boolean;
  accent: string;
  note: string;
  badgeText: string;
}

export const FREE_CLOUD_DRIVES: CloudDriveOption[] = [
  {
    id: 'google-drive',
    name: 'Google Drive',
    freeStorage: '15 GB free',
    uploadUrl: 'https://drive.google.com/drive/my-drive',
    supportsRemoteUrl: false,
    accent: '#1a73e8',
    note: 'Open Drive in a new tab and drop the downloaded file, or send via device share menu on mobile.',
    badgeText: 'GD',
  },
  {
    id: 'onedrive',
    name: 'Microsoft OneDrive',
    freeStorage: '5 GB free',
    uploadUrl: 'https://onedrive.live.com/',
    supportsRemoteUrl: false,
    accent: '#0078d4',
    note: 'Save directly to your Microsoft account via Upload or drag-and-drop into OneDrive.',
    badgeText: 'OD',
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    freeStorage: '2 GB free',
    uploadUrl: 'https://www.dropbox.com/home',
    supportsRemoteUrl: true,
    accent: '#0061ff',
    note: 'Supports upload by dropping the file or pasting your Wallet share link into save-from-URL tools.',
    badgeText: 'DB',
  },
  {
    id: 'mega',
    name: 'MEGA',
    freeStorage: '20 GB free',
    uploadUrl: 'https://mega.nz/fm',
    supportsRemoteUrl: true,
    accent: '#d9272e',
    note: 'Generous 20 GB free encrypted storage. Use File Upload or paste the Wallet link.',
    badgeText: 'MG',
  },
  {
    id: 'pcloud',
    name: 'pCloud',
    freeStorage: '10 GB free',
    uploadUrl: 'https://my.pcloud.com/',
    supportsRemoteUrl: true,
    accent: '#17b9c4',
    note: 'Supports Remote Upload directly from the expiring Wallet link below.',
    badgeText: 'pC',
  },
  {
    id: 'box',
    name: 'Box',
    freeStorage: '10 GB free',
    uploadUrl: 'https://app.box.com/',
    supportsRemoteUrl: false,
    accent: '#0061d5',
    note: 'Ideal for business PDFs and Word documents. Upload to any Box folder.',
    badgeText: 'BX',
  },
  {
    id: 'proton-drive',
    name: 'Proton Drive',
    freeStorage: '5 GB free',
    uploadUrl: 'https://drive.proton.me/',
    supportsRemoteUrl: false,
    accent: '#6d4aff',
    note: 'End-to-end encrypted cloud storage. Upload your edited file after saving.',
    badgeText: 'PD',
  },
  {
    id: 'icloud',
    name: 'iCloud Drive',
    freeStorage: '5 GB free',
    uploadUrl: 'https://www.icloud.com/iclouddrive/',
    supportsRemoteUrl: false,
    accent: '#0284c7',
    note: 'Use the device share menu on iOS/macOS or open iCloud Drive in your browser.',
    badgeText: 'iC',
  },
  {
    id: 'mediafire',
    name: 'MediaFire',
    freeStorage: '10 GB free',
    uploadUrl: 'https://app.mediafire.com/myfiles',
    supportsRemoteUrl: true,
    accent: '#1299f3',
    note: 'Paste your Wallet share URL with MediaFire web upload or drag the file in.',
    badgeText: 'MF',
  },
  {
    id: 'terabox',
    name: 'TeraBox',
    freeStorage: '1 TB free',
    uploadUrl: 'https://www.terabox.com/',
    supportsRemoteUrl: true,
    accent: '#2563eb',
    note: 'Supports Remote Upload for Wallet expiring file links and desktop uploads.',
    badgeText: 'TB',
  },
];
