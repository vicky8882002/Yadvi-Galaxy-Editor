import type {
  AuthMethodsConfig,
  EmailLayoutPresetId,
  EmailProviderId,
  EmailSettingsConfig,
  EmailTemplateConfig,
  EmailTemplatesMap,
  OAuthProviderId,
} from '../types.ts';

export interface OAuthProviderMeta {
  id: OAuthProviderId;
  label: string;
  defaultButtonText: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  setupUrl: string;
  scopeSummary: string;
  notes?: string;
}

export const OAUTH_PROVIDER_META: OAuthProviderMeta[] = [
  {
    id: 'google',
    label: 'Google',
    defaultButtonText: 'Continue with Google',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    setupUrl: 'https://console.cloud.google.com/apis/credentials',
    scopeSummary: 'openid email profile',
  },
  {
    id: 'microsoft',
    label: 'Microsoft / Outlook',
    defaultButtonText: 'Continue with Microsoft',
    clientIdEnv: 'MICROSOFT_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_CLIENT_SECRET',
    setupUrl: 'https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps',
    scopeSummary: 'openid email profile User.Read',
  },
  {
    id: 'github',
    label: 'GitHub',
    defaultButtonText: 'Continue with GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    setupUrl: 'https://github.com/settings/developers',
    scopeSummary: 'read:user user:email',
  },
  {
    id: 'apple',
    label: 'Apple',
    defaultButtonText: 'Continue with Apple',
    clientIdEnv: 'APPLE_CLIENT_ID',
    clientSecretEnv: 'APPLE_CLIENT_SECRET',
    setupUrl: 'https://developer.apple.com/account/resources/identifiers',
    scopeSummary: 'name email',
    notes: 'Requires Services ID & client secret JWT generated from your Apple Developer key.',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    defaultButtonText: 'Continue with Facebook',
    clientIdEnv: 'FACEBOOK_CLIENT_ID',
    clientSecretEnv: 'FACEBOOK_CLIENT_SECRET',
    setupUrl: 'https://developers.facebook.com/apps/',
    scopeSummary: 'email public_profile',
  },
  {
    id: 'discord',
    label: 'Discord',
    defaultButtonText: 'Continue with Discord',
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    setupUrl: 'https://discord.com/developers/applications',
    scopeSummary: 'identify email',
  },
  {
    id: 'twitter',
    label: 'X (Twitter)',
    defaultButtonText: 'Continue with X',
    clientIdEnv: 'TWITTER_CLIENT_ID',
    clientSecretEnv: 'TWITTER_CLIENT_SECRET',
    setupUrl: 'https://developer.x.com/en/portal/dashboard',
    scopeSummary: 'users.read tweet.read',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    defaultButtonText: 'Continue with LinkedIn',
    clientIdEnv: 'LINKEDIN_CLIENT_ID',
    clientSecretEnv: 'LINKEDIN_CLIENT_SECRET',
    setupUrl: 'https://www.linkedin.com/developers/apps',
    scopeSummary: 'openid profile email',
  },
  {
    id: 'yahoo',
    label: 'Yahoo',
    defaultButtonText: 'Continue with Yahoo',
    clientIdEnv: 'YAHOO_CLIENT_ID',
    clientSecretEnv: 'YAHOO_CLIENT_SECRET',
    setupUrl: 'https://developer.yahoo.com/apps/',
    scopeSummary: 'openid profile email',
  },
  {
    id: 'slack',
    label: 'Slack',
    defaultButtonText: 'Continue with Slack',
    clientIdEnv: 'SLACK_CLIENT_ID',
    clientSecretEnv: 'SLACK_CLIENT_SECRET',
    setupUrl: 'https://api.slack.com/apps',
    scopeSummary: 'openid profile email',
  },
];

export interface EmailProviderMeta {
  id: EmailProviderId;
  label: string;
  kind: 'preview' | 'smtp' | 'api';
  description: string;
  defaultHost?: string;
  defaultPort?: number;
  defaultSecure?: boolean;
  envVars: string[];
  docsUrl?: string;
}

export const EMAIL_PROVIDER_META: EmailProviderMeta[] = [
  {
    id: 'preview_outbox',
    label: 'Preview / Test Outbox',
    kind: 'preview',
    description: 'Captures every rendered HTML email in the Admin Outbox so you can test flows safely without external credentials.',
    envVars: [],
  },
  {
    id: 'custom_smtp',
    label: 'Custom SMTP',
    kind: 'smtp',
    description: 'Any standard SMTP server (cPanel, Hostinger, Fastmail, Mailcow, Postfix).',
    defaultHost: 'smtp.example.com',
    defaultPort: 587,
    defaultSecure: false,
    envVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'],
  },
  {
    id: 'gmail_smtp',
    label: 'Gmail / Google Workspace SMTP',
    kind: 'smtp',
    description: 'Send through Gmail or Google Workspace using an App Password.',
    defaultHost: 'smtp.gmail.com',
    defaultPort: 465,
    defaultSecure: true,
    envVars: ['GMAIL_USER', 'GMAIL_APP_PASSWORD'],
    docsUrl: 'https://support.google.com/accounts/answer/185833',
  },
  {
    id: 'outlook_smtp',
    label: 'Outlook / Microsoft 365 SMTP',
    kind: 'smtp',
    description: 'STARTTLS delivery via Microsoft 365 / Outlook.com SMTP AUTH.',
    defaultHost: 'smtp.office365.com',
    defaultPort: 587,
    defaultSecure: false,
    envVars: ['OUTLOOK_USER', 'OUTLOOK_PASSWORD'],
  },
  {
    id: 'outlook_graph',
    label: 'Microsoft Graph Mail API',
    kind: 'api',
    description: 'Modern OAuth-backed REST email API for Outlook & Microsoft 365 tenants.',
    envVars: [
      'OUTLOOK_GRAPH_CLIENT_ID',
      'OUTLOOK_GRAPH_CLIENT_SECRET',
      'OUTLOOK_GRAPH_TENANT_ID',
      'OUTLOOK_GRAPH_SENDER',
    ],
  },
  {
    id: 'yahoo_smtp',
    label: 'Yahoo Mail SMTP',
    kind: 'smtp',
    description: 'Send via Yahoo Mail SSL SMTP using an app-specific password.',
    defaultHost: 'smtp.mail.yahoo.com',
    defaultPort: 465,
    defaultSecure: true,
    envVars: ['YAHOO_EMAIL', 'YAHOO_APP_PASSWORD'],
  },
  {
    id: 'zoho_smtp',
    label: 'Zoho Mail SMTP',
    kind: 'smtp',
    description: 'Business mail delivery via Zoho Mail Pro SMTP.',
    defaultHost: 'smtppro.zoho.com',
    defaultPort: 465,
    defaultSecure: true,
    envVars: ['ZOHO_USER', 'ZOHO_PASSWORD'],
  },
  {
    id: 'icloud_smtp',
    label: 'iCloud Mail SMTP',
    kind: 'smtp',
    description: 'Send through Apple iCloud Mail using an app-specific password.',
    defaultHost: 'smtp.mail.me.com',
    defaultPort: 587,
    defaultSecure: false,
    envVars: ['ICLOUD_USER', 'ICLOUD_APP_PASSWORD'],
  },
  {
    id: 'amazon_ses_smtp',
    label: 'Amazon SES SMTP',
    kind: 'smtp',
    description: 'High-volume AWS Simple Email Service over SMTP.',
    defaultHost: 'email-smtp.us-east-1.amazonaws.com',
    defaultPort: 587,
    defaultSecure: false,
    envVars: ['AWS_SES_SMTP_HOST', 'AWS_SES_SMTP_USER', 'AWS_SES_SMTP_PASS'],
  },
  {
    id: 'resend',
    label: 'Resend API',
    kind: 'api',
    description: 'Modern developer-first transactional REST API.',
    envVars: ['RESEND_API_KEY'],
    docsUrl: 'https://resend.com/api-keys',
  },
  {
    id: 'sendgrid',
    label: 'SendGrid API',
    kind: 'api',
    description: 'Twilio SendGrid v3 Web API for reliable transactional email.',
    envVars: ['SENDGRID_API_KEY'],
    docsUrl: 'https://app.sendgrid.com/settings/api_keys',
  },
  {
    id: 'mailgun',
    label: 'Mailgun API',
    kind: 'api',
    description: 'REST API delivery via Mailgun US or EU regions.',
    envVars: ['MAILGUN_API_KEY', 'MAILGUN_DOMAIN'],
    docsUrl: 'https://app.mailgun.com/',
  },
  {
    id: 'brevo',
    label: 'Brevo (Sendinblue) API',
    kind: 'api',
    description: 'Transactional REST email via Brevo v3 SMTP API.',
    envVars: ['BREVO_API_KEY'],
  },
  {
    id: 'postmark',
    label: 'Postmark API',
    kind: 'api',
    description: 'Fast transactional inbox delivery via Postmark Server Token.',
    envVars: ['POSTMARK_SERVER_TOKEN'],
  },
  {
    id: 'mailjet',
    label: 'Mailjet API',
    kind: 'api',
    description: 'European-hosted transactional email via Mailjet v3.1 API.',
    envVars: ['MAILJET_API_KEY', 'MAILJET_SECRET_KEY'],
  },
];

export const EMAIL_LAYOUT_PRESETS: Array<{
  id: EmailLayoutPresetId;
  label: string;
  description: string;
  swatchBg: string;
  swatchAccent: string;
}> = [
  { id: 'petal_minimal', label: 'Petal Minimal Card', description: 'Airy centered white card with clean hairline border', swatchBg: '#f8fafc', swatchAccent: '#e11d48' },
  { id: 'petal_brand_header', label: 'Petal Brand Header', description: 'Full-width colored brand banner capping the card', swatchBg: '#fff1f2', swatchAccent: '#e11d48' },
  { id: 'petal_soft_gradient', label: 'Petal Soft Gradient', description: 'Warm gradient strip with rounded shadow panel', swatchBg: '#eef2ff', swatchAccent: '#4f46e5' },
  { id: 'petal_split_accent', label: 'Petal Left Accent', description: 'Signature vertical accent rail beside the card content', swatchBg: '#f8fafc', swatchAccent: '#0f766e' },
  { id: 'petal_editorial', label: 'Petal Editorial Serif', description: 'Classic publication typography with fine dividers', swatchBg: '#faf8f5', swatchAccent: '#1c1917' },
  { id: 'petal_dark_card', label: 'Petal Dark Obsidian', description: 'High-contrast dark mode transactional email card', swatchBg: '#0f172a', swatchAccent: '#f43f5e' },
  { id: 'petal_outline', label: 'Petal Crisp Outline', description: 'Flat neo-brutal framed card with bold button', swatchBg: '#ffffff', swatchAccent: '#111827' },
  { id: 'petal_badge_center', label: 'Petal Badge Center', description: 'Centered pill badge, icon mark, and focused CTA', swatchBg: '#f1f5f9', swatchAccent: '#2563eb' },
  { id: 'petal_compact', label: 'Petal Compact Utility', description: 'Tight fast-scanning layout ideal for OTP codes', swatchBg: '#f9fafb', swatchAccent: '#059669' },
  { id: 'petal_two_col_footer', label: 'Petal Two-Col Footer', description: 'Rich card paired with two-column support footer', swatchBg: '#f8fafc', swatchAccent: '#7c3aed' },
];

export const DEFAULT_AUTH_METHODS: AuthMethodsConfig = {
  emailPasswordEnabled: true,
  registrationEnabled: true,
  forgotPasswordEnabled: true,
  magicLinkOtpEnabled: true,
  otpExpiryMinutes: 15,
  resetExpiryMinutes: 30,
  requireVerificationNotice: false,
  loginDesignId: 'design-001',
  oauthProviders: OAUTH_PROVIDER_META.map((meta, idx) => ({
    id: meta.id,
    label: meta.label,
    enabled: meta.id === 'google' || meta.id === 'microsoft' || meta.id === 'github',
    order: idx + 1,
    buttonText: meta.defaultButtonText,
  })),
  updatedAt: 0,
};

export const DEFAULT_EMAIL_SETTINGS: EmailSettingsConfig = {
  activeProvider: 'preview_outbox',
  fromName: 'Yadvi Galaxy',
  fromEmail: 'no-reply@yadvigalaxy.app',
  replyTo: 'support@yadvigalaxy.app',
  smtpHost: 'smtp.gmail.com',
  smtpPort: 587,
  smtpSecure: false,
  mailgunDomain: '',
  mailgunRegion: 'us',
  updatedAt: 0,
};

function makeTemplate(overrides: EmailTemplateConfig): EmailTemplateConfig {
  return overrides;
}

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplatesMap = {
  signin_code: makeTemplate({
    id: 'signin_code',
    label: 'Sign-In Magic Code',
    layout: 'petal_minimal',
    subject: 'Your {{brandName}} sign-in code: {{code}}',
    preheader: 'Use this one-time code to finish signing in securely.',
    badgeText: 'Secure Sign-In',
    greeting: 'Hi {{name}},',
    heading: 'Sign in to {{brandName}}',
    bodyText: 'Enter the one-time verification code below on the sign-in screen to access your studio and 30-day vault. This code expires in {{expiresMinutes}} minutes.',
    secondaryText: 'If you did not request this sign-in code, you can safely ignore this email.',
    ctaLabel: 'Open {{brandName}}',
    footerNote: 'Sent securely by {{brandName}}. Never share your one-time sign-in code with anyone.',
    brandColor: '#e11d48',
    bgColor: '#f8fafc',
    cardBgColor: '#ffffff',
    textColor: '#0f172a',
    buttonTextColor: '#ffffff',
    logoUrl: '',
    borderRadius: 16,
    showCodeBox: true,
    fontFamily: 'inter',
  }),
  signup_welcome: makeTemplate({
    id: 'signup_welcome',
    label: 'Sign-Up Welcome',
    layout: 'petal_brand_header',
    subject: 'Welcome to {{brandName}}, {{name}}!',
    preheader: 'Your document studio & 30-day secure vault are ready.',
    badgeText: 'Welcome Aboard',
    greeting: 'Hello {{name}},',
    heading: 'Your account is ready',
    bodyText: 'Thanks for joining {{brandName}}! You can now edit PDFs with 1,000+ fonts, run hybrid OCR, convert across 72 formats, and share finished files directly to your favorite cloud drives.',
    secondaryText: 'Remember: files stored inside your temporary vault automatically expire and are permanently deleted after 30 days for your privacy.',
    ctaLabel: 'Launch Studio',
    footerNote: 'You received this welcome email because you signed up with {{email}}.',
    brandColor: '#e11d48',
    bgColor: '#f8fafc',
    cardBgColor: '#ffffff',
    textColor: '#0f172a',
    buttonTextColor: '#ffffff',
    logoUrl: '',
    borderRadius: 16,
    showCodeBox: false,
    fontFamily: 'inter',
  }),
  forgot_password: makeTemplate({
    id: 'forgot_password',
    label: 'Forgot / Reset Password',
    layout: 'petal_split_accent',
    subject: 'Reset your {{brandName}} password',
    preheader: 'Follow the secure link below to choose a new password.',
    badgeText: 'Password Reset',
    greeting: 'Hi {{name}},',
    heading: 'Reset your password',
    bodyText: 'We received a request to reset the password for your {{brandName}} account ({{email}}). Click the button below or use the reset code inside the app. This link expires in {{expiresMinutes}} minutes.',
    secondaryText: 'If you did not request a password reset, no action is needed and your current password remains unchanged.',
    ctaLabel: 'Choose New Password',
    footerNote: 'For security, this link can only be used once and expires automatically.',
    brandColor: '#4f46e5',
    bgColor: '#f8fafc',
    cardBgColor: '#ffffff',
    textColor: '#0f172a',
    buttonTextColor: '#ffffff',
    logoUrl: '',
    borderRadius: 14,
    showCodeBox: true,
    fontFamily: 'inter',
  }),
  password_changed: makeTemplate({
    id: 'password_changed',
    label: 'Password Changed Alert',
    layout: 'petal_badge_center',
    subject: 'Your {{brandName}} password was updated',
    preheader: 'Security notification for your account.',
    badgeText: 'Security Alert',
    greeting: 'Hi {{name}},',
    heading: 'Password successfully changed',
    bodyText: 'The password for your {{brandName}} account ({{email}}) was just changed. Previous sessions have been signed out to keep your files protected.',
    secondaryText: 'If this was not you, please reset your password immediately from the login screen or contact our support team.',
    ctaLabel: 'Go to Sign In',
    footerNote: 'Automated account security alert from {{brandName}}.',
    brandColor: '#059669',
    bgColor: '#f1f5f9',
    cardBgColor: '#ffffff',
    textColor: '#0f172a',
    buttonTextColor: '#ffffff',
    logoUrl: '',
    borderRadius: 18,
    showCodeBox: false,
    fontFamily: 'inter',
  }),
};
