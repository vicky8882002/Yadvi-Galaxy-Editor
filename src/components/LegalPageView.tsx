import React from 'react';
import { ShieldCheck, FileText, Ban, ArrowLeft, Clock, AlertTriangle, Mail } from 'lucide-react';
import type { AppTab } from '../types';

interface LegalPageViewProps {
  page: 'privacy-policy' | 'terms-and-conditions' | 'refund-policy';
  brandName: string;
  contactEmail?: string;
  onBackHome: () => void;
  onNavigateTab: (tab: AppTab) => void;
}

export const LegalPageView: React.FC<LegalPageViewProps> = ({
  page,
  brandName,
  contactEmail,
  onBackHome,
  onNavigateTab,
}) => {
  const emailDisplay = contactEmail || 'support@yadvigalaxy.com';
  const lastUpdated = 'December 27, 2026';

  return (
    <div className="max-w-4xl mx-auto px-5 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>
          <div className="flex items-center gap-2.5 pt-1">
            {page === 'privacy-policy' && <ShieldCheck className="w-6 h-6 text-emerald-600" />}
            {page === 'terms-and-conditions' && <FileText className="w-6 h-6 text-rose-600" />}
            {page === 'refund-policy' && <Ban className="w-6 h-6 text-amber-600" />}
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {page === 'privacy-policy' && 'Privacy Policy'}
              {page === 'terms-and-conditions' && 'Terms & Conditions'}
              {page === 'refund-policy' && 'Refund Policy'}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {brandName} · Effective &amp; Last Updated: {lastUpdated}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onNavigateTab('privacy-policy')}
            className={`px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
              page === 'privacy-policy'
                ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('terms-and-conditions')}
            className={`px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
              page === 'terms-and-conditions'
                ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Terms &amp; Conditions
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('refund-policy')}
            className={`px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
              page === 'refund-policy'
                ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            Refund Policy
          </button>
        </div>
      </div>

      <article className="space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {page === 'privacy-policy' && (
          <>
            <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-5 space-y-2">
              <h2 className="text-base font-semibold text-emerald-900 dark:text-emerald-200">
                Compliance Overview — India DPDP Act 2023 &amp; EU/UK GDPR
              </h2>
              <p className="text-xs sm:text-sm text-emerald-800 dark:text-emerald-300/90">
                This Privacy Policy explains how {brandName} collects, uses, stores, protects, and deletes personal
                data in compliance with India&apos;s <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>,
                applicable Indian Information Technology Rules, and the <strong>European Union / UK General Data Protection Regulation (GDPR)</strong>.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">1. Information We Collect</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><strong>Account Data:</strong> Name, email address, and encrypted authentication tokens when you sign up or sign in.</li>
                <li><strong>Uploaded Files:</strong> Documents, images, or media you upload solely to perform requested editing, conversion, or temporary sharing.</li>
                <li><strong>Order &amp; Billing Metadata:</strong> Selected plan, currency display preference, order reference, and payment verification status. We do not store full payment card numbers on our servers.</li>
                <li><strong>Technical &amp; Usage Data:</strong> IP address, browser type, device language, session cookies, and download quota counters to prevent abuse and secure the service.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">2. Purpose &amp; Lawful Basis (GDPR Art. 6 &amp; DPDP Sec. 4–7)</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><strong>Contract / Service Delivery:</strong> Processing your files, delivering downloads, and managing paid subscriptions or credit packs.</li>
                <li><strong>Consent:</strong> Optional cookies, advertising personalization (where enabled), and marketing announcements/popups. You may withdraw consent at any time.</li>
                <li><strong>Legitimate Interests &amp; Legal Compliance:</strong> Fraud prevention, rate limiting, system security, tax/accounting records, and responding to lawful requests.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">3. File Retention &amp; 30-Day Automatic Deletion</h2>
              <p>
                Uploaded and converted files stored on our servers are <strong>automatically and permanently deleted after 30 days</strong>.
                Once deleted, files cannot be recovered under any circumstances. Please download and back up your files before the 30-day window expires.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">4. Cookies, Google Translate &amp; Advertising (Google AdSense)</h2>
              <p>
                We use essential cookies for sign-in sessions, currency preferences, and cart functionality. When enabled, third-party services such as
                <strong> Google AdSense</strong> (verified via <code>/ads.txt</code>) and <strong>Google Translate</strong> may set cookies or process standard browser signals according to Google&apos;s Privacy Policy.
                You can control cookies through your browser settings or opt out of personalized ads via Google Ads Settings.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">5. Your Rights Under India DPDP Act 2023</h2>
              <p>As a Data Principal in India, you have the right to:</p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Request access to a summary of your personal data and processing activities.</li>
                <li>Request correction, completion, or updating of inaccurate personal data.</li>
                <li>Request erasure of personal data no longer necessary for the stated purpose.</li>
                <li>Withdraw consent at any time without affecting prior lawful processing.</li>
                <li>Register a grievance with our Grievance Officer listed below, or approach the Data Protection Board of India if unresolved.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">6. Your Rights Under EU/UK GDPR (Articles 15–22)</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Right of access, rectification, and erasure (&quot;right to be forgotten&quot;).</li>
                <li>Right to restrict or object to processing, including direct marketing.</li>
                <li>Right to data portability in a structured, machine-readable format.</li>
                <li>Right to lodge a complaint with your local EU/UK Supervisory Authority.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">7. International Transfers &amp; Security</h2>
              <p>
                We apply encryption in transit (HTTPS/TLS where configured), hashed passwords, access controls, and strict admin authorization.
                Where personal data is processed across borders, we rely on appropriate contractual safeguards consistent with GDPR and India&apos;s DPDP Act requirements.
                In the event of a qualifying personal data breach, we will notify affected users and relevant authorities as required by law.
              </p>
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 space-y-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Mail className="w-4 h-4 text-rose-600" />
                Grievance Officer &amp; Data Protection Contact
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                To exercise your DPDP Act or GDPR rights, email us at <strong>{emailDisplay}</strong> with the subject line &quot;Privacy / Data Request&quot;. We respond within statutory timelines (typically within 30 days).
              </p>
            </section>
          </>
        )}

        {page === 'terms-and-conditions' && (
          <>
            <section className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/25 p-5 space-y-2">
              <h2 className="text-base font-semibold text-rose-900 dark:text-rose-200 flex items-center gap-2">
                <Clock className="w-5 h-5" />
                Important: Automatic 30-Day File Deletion — No Recovery
              </h2>
              <p className="text-xs sm:text-sm text-rose-900/90 dark:text-rose-200/90">
                All files uploaded to or generated on {brandName} are <strong>automatically and permanently deleted after 30 days</strong>.
                Once a file is deleted, <strong>no recovery, backup restoration, or retrieval can or will be made</strong>. Users are solely responsible for downloading and keeping personal backups of their files.
              </p>
            </section>

            <section className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 p-5 space-y-2">
              <h2 className="text-base font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                Copyright, Piracy &amp; Content Takedown Notice
              </h2>
              <p className="text-xs sm:text-sm text-amber-900/90 dark:text-amber-200/90">
                You must only upload content that you own or have legal permission to process. If any <strong>pirated, unlawful, or copyright-infringing content</strong> is uploaded by a user, the website owner has the <strong>absolute right to immediately delete and remove such content</strong> upon receiving or acknowledging a copyright or legal complaint, with or without prior notice. The website owner, operators, and affiliates <strong>shall not be held responsible or liable</strong> for any pirated or copyright-infringing content uploaded by users.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">1. Acceptance of Terms</h2>
              <p>
                By accessing or using {brandName}, including its editors, converters, cloud vault, storefront, and subscription plans, you agree to be bound by these Terms &amp; Conditions and our Privacy Policy and Refund Policy.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">2. Acceptable Use</h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>Do not upload malware, malicious scripts, pirated media, or copyrighted material without authorization.</li>
                <li>Do not attempt to bypass download quotas, payment gates, rate limits, or security controls.</li>
                <li>Do not use the service for illegal, abusive, defamatory, or harmful purposes.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">3. File Lifecycle &amp; Zero-Recovery Clause</h2>
              <p>
                {brandName} is a temporary document and media processing platform, not a permanent archival storage provider. Every uploaded or exported file stored on our servers is automatically purged after <strong>30 days</strong>. No recovery, copy, or compensation will be provided for deleted files.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">4. Subscriptions, Pricing &amp; Currency Display</h2>
              <p>
                Displayed prices may be converted into your chosen currency using daily market exchange rates for convenience. Final order settlement is calculated and verified server-side in the store&apos;s base currency. All paid purchases are strictly non-refundable as stated in our Refund Policy.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">5. Limitation of Liability &amp; Indemnity</h2>
              <p>
                The service is provided &quot;as is&quot; and &quot;as available&quot; without warranties of any kind. To the fullest extent permitted by law, {brandName} and its owner shall not be liable for user-uploaded content (including pirated or infringing files), service interruptions, data loss, or indirect damages. You agree to indemnify the owner against claims arising from content you upload or your violation of these Terms.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">6. Reporting Copyright Infringement</h2>
              <p>
                Copyright owners or authorized agents may send a takedown notice containing proof of ownership and the relevant file link/details to <strong>{emailDisplay}</strong>. Upon receipt or acknowledgment, we reserve the right to remove the reported content promptly.
              </p>
            </section>
          </>
        )}

        {page === 'refund-policy' && (
          <>
            <section className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 p-5 space-y-2">
              <h2 className="text-base font-semibold text-amber-900 dark:text-amber-200">
                Strict No-Refund Policy
              </h2>
              <p className="text-xs sm:text-sm text-amber-900/90 dark:text-amber-200/90">
                All sales on {brandName} are <strong>final</strong>. <strong>No refunds, partial refunds, or credits</strong> will be provided for any purchase, including monthly/annual subscriptions, per-product subscriptions, credit packs, one-time HD file unlocks, high-compression unlocks, or digital store products.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">1. Why Refunds Are Not Offered</h2>
              <p>
                Because digital tools, download credits, file unlocks, and digital templates are delivered instantly upon order activation and cannot be returned, every payment is considered non-refundable once processed.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">2. Try Before You Buy</h2>
              <p>
                We encourage customers to test our free tools and review plan features, download quotas, and pricing details carefully before completing any purchase or subscription checkout.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">3. Cancellations &amp; Expiration</h2>
              <p>
                You may stop using or choose not to renew a subscription at any time. Stopping or cancelling does not trigger a refund for any remaining days, unused credits, or current billing cycle. Any files associated with your account remain subject to automatic <strong>30-day deletion with no recovery</strong>.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">4. Questions About Billing</h2>
              <p>
                If you encounter a technical issue accessing a paid feature you activated, please contact us at <strong>{emailDisplay}</strong> with your order number so our team can assist with restoring access.
              </p>
            </section>
          </>
        )}
      </article>
    </div>
  );
};
