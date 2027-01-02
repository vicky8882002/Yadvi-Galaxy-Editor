export type AppTab =
  | 'home'
  | 'pdf-editor'
  | 'unlock-pdf'
  | 'word-studio'
  | 'resume-maker'
  | 'ats-checker'
  | 'invoice'
  | 'converter'
  | 'bg-remover'
  | 'resizer'
  | 'bulk-resizer'
  | 'vault'
  | 'blog'
  | 'post'
  | 'page'
  | 'pricing'
  | 'store'
  | 'privacy-policy'
  | 'terms-and-conditions'
  | 'refund-policy'
  | 'contact'
  | 'forum'
  | 'account'
  | 'admin'
  | 'auth';

export type UserRole = 'admin' | 'customer';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  company?: string;
  notes?: string;
  jobTitle?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  taxId?: string;
  bio?: string;
  avatarUrl?: string;
  customFields?: Record<string, string>;
  createdAt: number;
  updatedAt?: number;
}

export interface VaultFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  tool: string;
  createdAt: number;
  expiresAt: number;
  remainingMs: number;
  shareActive: boolean;
}

export interface AdminVaultFile extends VaultFile {
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
}

export interface AdminCustomerRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  company: string;
  notes: string;
  jobTitle?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  taxId?: string;
  bio?: string;
  avatarUrl?: string;
  customFields?: Record<string, string>;
  createdAt: number;
  updatedAt?: number;
  activeFiles: number;
  activeBytes: number;
}

export interface SystemErrorLog {
  id: string;
  timestamp: number;
  level: 'error' | 'warn' | 'info';
  source: 'server' | 'client' | 'auth' | 'vault' | 'converter' | 'admin';
  message: string;
  path?: string;
}

export type AdPlacementId =
  | 'header_below'
  | 'home_mid'
  | 'converter_top'
  | 'editor_below'
  | 'sidebar_slot'
  | 'footer_above';

export type AdFormat = 'auto' | 'horizontal' | 'rectangle' | 'vertical';

export interface AdSlotConfig {
  id: AdPlacementId;
  label: string;
  shortcode: string;
  enabled: boolean;
  slotId: string;
  format: AdFormat;
  fullWidthResponsive: boolean;
  houseTitle?: string;
  houseUrl?: string;
}

export interface FooterLinkItem {
  label: string;
  url: string;
}

export interface HeaderMenuItem {
  id: string;
  label: string;
  url: string;
  icon?: string;
  color?: string;
  activeColor?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  openInNewTab?: boolean;
  visible?: boolean;
  description?: string;
  children?: HeaderMenuItem[];
}

export interface ToolOverride {
  title?: string;
  slug?: string;
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
}

export type CmsContentType = 'post' | 'page';
export type CmsContentStatus = 'published' | 'draft';

export interface CmsContentItem {
  id: string;
  type: CmsContentType;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  featuredImage: string;
  videoUrl: string;
  category: string;
  tags: string[];
  author: string;
  status: CmsContentStatus;
  seoTitle: string;
  seoDescription: string;
  showInFooter?: boolean;
  createdAt: number;
  updatedAt: number;
  publishedAt?: number;
}

export interface SiteConfig {
  brandName: string;
  brandFirst: string;
  brandAccent: string;
  accentColor: 'rose' | 'indigo' | 'emerald' | 'amber' | 'slate';
  logoUrl: string;
  logoImageEnabled?: boolean;
  logoTextEnabled?: boolean;
  logoTextPosition?: 'left' | 'right' | 'top' | 'bottom';
  logoTextFirstColor?: string;
  logoTextAccentColor?: string;
  logoFontFamily?: string;
  logoFontSize?: number;
  logoFontWeight?: '500' | '600' | '700' | '800' | '900';
  logoTaglineEnabled?: boolean;
  logoTaglineText?: string;
  logoTaglineColor?: string;
  faviconUrl?: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementUrl: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroImageUrl: string;
  footerTagline: string;
  footerCopyright: string;
  contactEmail: string;
  footerLinks: FooterLinkItem[];
  seoDefaultTitle: string;
  seoDefaultDescription: string;
  seoPageOverrides?: Record<string, SeoPageOverride>;
  contactConfig?: ContactFormConfig;
  adsenseEnabled: boolean;
  adsenseClientId: string;
  adsTxtContent?: string;
  adSlots: AdSlotConfig[];
  forceSsl: boolean;
  sslUpgradeAssets: boolean;
  sslHstsEnabled: boolean;
  headerMenu?: HeaderMenuItem[];
  toolOverrides?: Record<string, ToolOverride>;
  loginDesignId?: string;
  topBarConfig?: TopBarConfig;
  popupConfig?: PopupBoxConfig;
  adminSlug?: string;
  updatedAt: number;
}

export interface PendingSharePayload {
  blob: Blob;
  name: string;
  mimeType: string;
  tool: string;
  vaultFile?: VaultFile;
}

export interface PendingAuthAction {
  label: string;
  run: (token: string, user: AuthUser) => Promise<void> | void;
}

export type OAuthProviderId =
  | 'google'
  | 'microsoft'
  | 'github'
  | 'apple'
  | 'facebook'
  | 'discord'
  | 'twitter'
  | 'linkedin'
  | 'yahoo'
  | 'slack';

export interface OAuthProviderToggle {
  id: OAuthProviderId;
  label: string;
  enabled: boolean;
  order: number;
  buttonText: string;
  note?: string;
}

export interface AuthMethodsConfig {
  emailPasswordEnabled: boolean;
  registrationEnabled: boolean;
  forgotPasswordEnabled: boolean;
  magicLinkOtpEnabled: boolean;
  otpExpiryMinutes: number;
  resetExpiryMinutes: number;
  requireVerificationNotice: boolean;
  loginDesignId: string;
  oauthProviders: OAuthProviderToggle[];
  updatedAt: number;
}

export interface PublicOAuthProviderInfo {
  id: OAuthProviderId;
  label: string;
  buttonText: string;
  enabled: boolean;
  configured: boolean;
  order: number;
}

export interface PublicAuthConfig {
  emailPasswordEnabled: boolean;
  registrationEnabled: boolean;
  forgotPasswordEnabled: boolean;
  magicLinkOtpEnabled: boolean;
  loginDesignId: string;
  oauthProviders: PublicOAuthProviderInfo[];
}

export type EmailProviderId =
  | 'preview_outbox'
  | 'custom_smtp'
  | 'gmail_smtp'
  | 'outlook_smtp'
  | 'yahoo_smtp'
  | 'zoho_smtp'
  | 'icloud_smtp'
  | 'amazon_ses_smtp'
  | 'resend'
  | 'sendgrid'
  | 'mailgun'
  | 'brevo'
  | 'postmark'
  | 'mailjet'
  | 'outlook_graph';

export interface EmailSettingsConfig {
  activeProvider: EmailProviderId;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  mailgunDomain: string;
  mailgunRegion: 'us' | 'eu';
  updatedAt: number;
}

export type EmailTemplateId =
  | 'signin_code'
  | 'signup_welcome'
  | 'forgot_password'
  | 'password_changed';

export type EmailLayoutPresetId =
  | 'petal_minimal'
  | 'petal_brand_header'
  | 'petal_soft_gradient'
  | 'petal_split_accent'
  | 'petal_editorial'
  | 'petal_dark_card'
  | 'petal_outline'
  | 'petal_badge_center'
  | 'petal_compact'
  | 'petal_two_col_footer';

export interface EmailTemplateConfig {
  id: EmailTemplateId;
  label: string;
  layout: EmailLayoutPresetId;
  subject: string;
  preheader: string;
  badgeText: string;
  greeting: string;
  heading: string;
  bodyText: string;
  secondaryText: string;
  ctaLabel: string;
  footerNote: string;
  brandColor: string;
  bgColor: string;
  cardBgColor: string;
  textColor: string;
  buttonTextColor: string;
  logoUrl: string;
  borderRadius: number;
  showCodeBox: boolean;
  fontFamily: 'system' | 'inter' | 'georgia' | 'mono';
}

export interface EmailTemplatesMap {
  signin_code: EmailTemplateConfig;
  signup_welcome: EmailTemplateConfig;
  forgot_password: EmailTemplateConfig;
  password_changed: EmailTemplateConfig;
}

export interface EmailOutboxEntry {
  id: string;
  timestamp: number;
  to: string;
  from: string;
  subject: string;
  templateId: EmailTemplateId | 'test';
  provider: EmailProviderId;
  status: 'captured' | 'sent' | 'failed';
  error?: string;
  html: string;
}

export interface AdminProviderStatusItem {
  id: string;
  label: string;
  envVars: Array<{ name: string; configured: boolean }>;
  configured: boolean;
}

export type LoginDesignCategory =
  | 'Minimal'
  | 'Corporate'
  | 'Gradient'
  | 'Dark'
  | 'Editorial'
  | 'Split'
  | 'Glass'
  | 'Creative'
  | 'Warm'
  | 'Tech';

export type LoginLayoutType =
  | 'centered'
  | 'split-left'
  | 'split-right'
  | 'floating-card'
  | 'minimal-line'
  | 'framed-border'
  | 'top-banner'
  | 'glass-overlay'
  | 'editorial-grid'
  | 'offset-right';

export type LoginBgPattern =
  | 'solid'
  | 'mesh-gradient'
  | 'dot-grid'
  | 'line-grid'
  | 'radial-glow'
  | 'stripe'
  | 'wave-band'
  | 'spotlight'
  | 'duotone'
  | 'paper-grain';

export type LoginCardShape = 'sharp' | 'soft' | 'rounded' | 'pill' | 'outlined' | 'elevated' | 'flat';

export interface LoginDesignSpec {
  id: string;
  index: number;
  name: string;
  category: LoginDesignCategory;
  description: string;
  isDark: boolean;
  layout: LoginLayoutType;
  bgPattern: LoginBgPattern;
  cardShape: LoginCardShape;
  fontStyle: 'sans' | 'serif' | 'mono' | 'display';
  primaryColor: string;
  secondaryColor: string;
  pageBg: string;
  cardBg: string;
  panelBg: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  buttonText: string;
  tagline: string;
  badge: string;
}

export type BillingInterval = 'free' | 'one_time' | 'day' | 'week' | 'month' | 'year';
export type QuotaPeriod = 'day' | 'week' | 'month';
export type ProductType = 'product' | 'pack' | 'single_unlock';
export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded';
export type PaymentMethodId =
  | 'razorpay'
  | 'phonepe'
  | 'paytm'
  | 'cashfree'
  | 'payu'
  | 'instamojo'
  | 'ccavenue'
  | 'billdesk'
  | 'upi'
  | 'stripe'
  | 'paypal'
  | 'paddle'
  | 'lemon_squeezy'
  | 'wise'
  | 'authorize_net'
  | 'square'
  | 'adyen'
  | 'mollie'
  | 'checkout_com'
  | 'braintree'
  | 'twocheckout'
  | 'crypto'
  | 'card'
  | 'bank_transfer'
  | 'free';

export interface SubscriptionPlan {
  id: string;
  name: string;
  slug: string;
  description: string;
  badge: string;
  price: number;
  interval: BillingInterval;
  features: string[];
  downloadsPerPeriod: number;
  downloadPeriod: QuotaPeriod;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  creditsIncluded: number;
  featured: boolean;
  active: boolean;
  sortOrder: number;
}

export interface ProductSubscriptionOverride {
  enabled: boolean;
  label: string;
  price: number;
  interval: BillingInterval;
  trialDays: number;
  downloadsPerPeriod: number;
  downloadPeriod: QuotaPeriod;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  overrideGlobalPlan: boolean;
  features: string[];
  badge: string;
  updatedAt: number;
}

export interface StoreProduct {
  id: string;
  name: string;
  slug: string;
  sku: string;
  category: string;
  description: string;
  type: ProductType;
  price: number;
  comparePrice: number | null;
  imageUrl: string;
  creditsBonus: number;
  unlockDays: number;
  isDigital: boolean;
  stock: number;
  active: boolean;
  subscriptionOverride?: ProductSubscriptionOverride | null;
  createdAt: number;
}

export interface DownloadGateRules {
  enabled: boolean;
  subscriptionEnabled?: boolean;
  guestFreeDownloadsLimit?: number;
  loginRequiredAfterGuest?: boolean;
  freeDownloadsLimit: number;
  freePeriod: QuotaPeriod;
  allowFreeLowQuality: boolean;
  freeMaxKb: number;
  freeQualityPercent: number;
  requirePaidForFullQuality: boolean;
  requirePaidForHighCompression: boolean;
  oneTimeUnlockPrice: number;
  singleUnlockLabel: string;
  multiFilePackPrice?: number;
  multiFilePackCount?: number;
  highCompressionPrice: number;
  singleUnlimitedEnabled?: boolean;
  singleUnlimitedPrice?: number;
  singleUnlimitedHours?: number;
  singleUnlimitedMinutes?: number;
  singleUnlimitedLabel?: string;
  hcUnlimitedEnabled?: boolean;
  hcUnlimitedPrice?: number;
  hcUnlimitedHours?: number;
  hcUnlimitedMinutes?: number;
  hcUnlimitedLabel?: string;
  currencySymbol: string;
  currencyCode: string;
  instantDemoApproval: boolean;
  paymentInstructions: string;
  enabledPaymentGateways?: PaymentMethodId[];
  enableStorePage: boolean;
  enableCartCheckout: boolean;
  freeLiteLabel?: string;
  freeLiteDesc?: string;
  freeLiteCtaLabel?: string;
  fullHdLabel?: string;
  fullHdDesc?: string;
  fullHdCtaLabel?: string;
  highCompressionLabel?: string;
  highCompressionDesc?: string;
  highCompressionCtaLabel?: string;
  gatewaySecrets?: Record<string, string>;
}

export interface OrderLineItem {
  kind:
    | 'plan'
    | 'product'
    | 'product_subscription'
    | 'single_unlock'
    | 'single_unlimited_pass'
    | 'multi_file_pack'
    | 'high_compression_unlock'
    | 'hc_unlimited_pass';
  refId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface StoreOrder {
  id: string;
  orderNumber: string;
  userId: string | null;
  visitorId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes: string;
  items: OrderLineItem[];
  subtotal: number;
  total: number;
  currencyCode: string;
  currencySymbol: string;
  paymentMethod: PaymentMethodId;
  status: OrderStatus;
  createdAt: number;
  paidAt: number | null;
  approvedBy: string;
  isSandbox?: boolean;
}

export interface ProductSubEntitlement {
  productId: string;
  productName: string;
  label: string;
  expiresAt: number | null;
  downloadsPerPeriod: number;
  downloadPeriod: QuotaPeriod;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  overrideGlobalPlan: boolean;
  updatedAt: number;
}

export interface MemberEntitlement {
  key: string;
  userId: string | null;
  email: string;
  name: string;
  planId: string;
  planName: string;
  expiresAt: number | null;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  downloadsPerPeriod: number;
  downloadPeriod: QuotaPeriod;
  credits: number;
  singleUnlockCredits: number;
  fullHdUnlimitedUntil?: number | null;
  highCompressionUnlimitedUntil?: number | null;
  productSubscriptions?: Record<string, ProductSubEntitlement>;
  updatedAt: number;
}

export interface EffectiveMemberStatus {
  authenticated: boolean;
  isPremium: boolean;
  planId: string;
  planName: string;
  expiresAt: number | null;
  credits: number;
  singleUnlockCredits: number;
  period: QuotaPeriod;
  limit: number;
  used: number;
  remaining: number;
  periodResetAt: number;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  fullHdUnlimitedUntil?: number | null;
  highCompressionUnlimitedUntil?: number | null;
  guestLimit?: number;
  memberFreeLimit?: number;
  subscriptionEnabled?: boolean;
  guestFreeExpired?: boolean;
  memberFreeExpired?: boolean;
  visitorToken?: string;
  effectiveSource?: 'free' | 'main_plan' | 'product_override';
  activeOverrideProductId?: string | null;
  activeOverrideProductName?: string | null;
  productSubscriptions?: ProductSubEntitlement[];
}

export type SandboxPersonaId =
  | 'free_guest'
  | 'free_member'
  | 'limit_reached'
  | 'main_pro'
  | 'product_override';

export interface SandboxEventLog {
  id: string;
  timestamp: number;
  action: string;
  status: 'ok' | 'blocked' | 'error';
  httpCode: number;
  message: string;
  detail?: string;
}

export interface SandboxStateResponse {
  persona: SandboxPersonaId;
  rules: DownloadGateRules;
  plans: SubscriptionPlan[];
  products: StoreProduct[];
  member: EffectiveMemberStatus;
  orders: StoreOrder[];
  events: SandboxEventLog[];
}

export interface CurrencyEntry {
  code: string;
  symbol: string;
  name: string;
  rateFromUsd: number;
  decimals: number;
  enabled: boolean;
}

export interface FxSyncMeta {
  autoSyncEnabled: boolean;
  intervalHours: number;
  lastSyncedAt: number | null;
  nextSyncAt: number | null;
  source: string;
  lastStatus: 'never' | 'ok' | 'error';
  lastError: string;
  updatedCount: number;
}

export interface TopBarConfig {
  enabled: boolean;
  welcomeText: string;
  linkUrl: string;
  bgColor: string;
  textColor: string;
  showTranslator: boolean;
  showCurrencySwitcher: boolean;
  showCartButton: boolean;
}

export type PopupDesignCategory =
  | 'Minimal'
  | 'Offer'
  | 'Glass'
  | 'Dark'
  | 'Editorial'
  | 'Gradient'
  | 'Corporate'
  | 'Coupon'
  | 'Corner'
  | 'Announcement';

export type PopupLayoutType =
  | 'center-modal'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-banner'
  | 'split-left'
  | 'split-right'
  | 'floating-card'
  | 'ribbon-modal'
  | 'compact-toast';

export interface PopupDesignSpec {
  id: string;
  index: number;
  name: string;
  category: PopupDesignCategory;
  layout: PopupLayoutType;
  isDark: boolean;
  primaryColor: string;
  secondaryColor: string;
  cardBg: string;
  accentBg: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  buttonText: string;
  radius: number;
  shadow: 'soft' | 'bold' | 'flat' | 'glow';
  fontStyle: 'sans' | 'serif' | 'mono' | 'display';
  borderWidth: number;
  hasAccentStripe: boolean;
  dashedBorder?: boolean;
}

export interface PopupBoxConfig {
  enabled: boolean;
  designId: string;
  badgeText: string;
  title: string;
  body: string;
  imageUrl: string;
  couponCode: string;
  primaryCtaLabel: string;
  primaryCtaUrl: string;
  dismissLabel: string;
  trigger: 'on_load' | 'delay' | 'exit_intent' | 'scroll';
  delaySeconds: number;
  frequency: 'always' | 'once_per_session' | 'once_per_day';
  targetPages: 'all' | 'home_only' | 'store_only';
  showBackdrop: boolean;
  customPrimaryColor?: string;
  customBgColor?: string;
  customTextColor?: string;
}

export interface SeoPageOverride {
  title?: string;
  description?: string;
  keywords?: string;
  canonicalUrl?: string;
  heading?: string;
  content?: string;
  contentText?: string;
  robots?: 'index, follow' | 'noindex, follow' | 'index, nofollow' | 'noindex, nofollow';
}

export type ContactFieldType = 'text' | 'email' | 'phone' | 'textarea' | 'dropdown' | 'checkbox';

export interface ContactFormField {
  id: string;
  label: string;
  type: ContactFieldType;
  placeholder?: string;
  required: boolean;
  enabled?: boolean;
  options?: string[]; // used by dropdown
}

export interface ContactFormConfig {
  enabled: boolean;
  heading: string;
  subheading: string;
  recipientEmails: string; // comma-separated recipient emails (defaults to siteConfig.contactEmail)
  phoneNumber: string;
  whatsappNumber: string;
  whatsappDefaultMessage?: string;
  address: string;
  officeHours: string;
  submitLabel: string;
  successMessage: string;
  showForumButtonEveryPage: boolean;
  forumButtonLabel: string;
  fields: ContactFormField[];
}

export type ForumTicketStatus = 'open' | 'closed' | 'permanently_closed';

export interface ForumAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  sha256: string;
  scanStatus: 'clean' | 'blocked';
  scanEngine: string;
  scanDetail: string;
  scannedAt: number;
  isImage: boolean;
  downloadUrl: string;
}

export interface ForumReply {
  id: string;
  ticketId: string;
  authorName: string;
  authorEmail?: string;
  authorRole: 'admin' | 'customer' | 'guest';
  message: string;
  suggestion?: string;
  attachments: ForumAttachment[];
  createdAt: number;
}

export interface ForumTicket {
  id: string;
  ticketNumber: string;
  title: string;
  category: string;
  description: string;
  pageUrl?: string;
  authorName: string;
  authorEmail?: string;
  authorUserId?: string;
  authorRole: 'admin' | 'customer' | 'guest';
  status: ForumTicketStatus;
  pinned?: boolean;
  attachments: ForumAttachment[];
  repliesCount: number;
  createdAt: number;
  updatedAt: number;
  closedBy?: 'admin' | 'author';
  closedAt?: number;
}

export interface ForumTicketDetail extends ForumTicket {
  replies: ForumReply[];
}

export interface ForumCategoryOption {
  id: string;
  label: string;
  description: string;
  color: 'rose' | 'emerald' | 'amber' | 'indigo' | 'slate' | 'sky';
}

export interface ContactSubmissionRecord {
  id: string;
  fields: Record<string, string>;
  recipientEmails: string[];
  createdAt: number;
  emailed: boolean;
  emailNote?: string;
}

