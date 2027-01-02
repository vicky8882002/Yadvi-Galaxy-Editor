import type { ContactFormConfig, ForumCategoryOption } from '../types';

export const DEFAULT_CONTACT_CONFIG: ContactFormConfig = {
  enabled: true,
  heading: 'Contact Us',
  subheading:
    'Have a question, business inquiry, or feedback? Send us a message directly and our team will get back to you.',
  recipientEmails: '',
  phoneNumber: '',
  whatsappNumber: '',
  address: '',
  officeHours: 'Mon – Sat · 9:00 AM – 7:00 PM',
  submitLabel: 'Send Message',
  successMessage: 'Thank you! Your message has been sent to our team.',
  showForumButtonEveryPage: false,
  forumButtonLabel: 'Forum / Ticket',
  fields: [
    {
      id: 'fld-name',
      label: 'Full Name',
      type: 'text',
      placeholder: 'Enter your name',
      required: true,
    },
    {
      id: 'fld-email',
      label: 'Email Address',
      type: 'email',
      placeholder: 'you@example.com',
      required: true,
    },
    {
      id: 'fld-phone',
      label: 'Phone / WhatsApp',
      type: 'phone',
      placeholder: '+1 / +91 ...',
      required: false,
    },
    {
      id: 'fld-topic',
      label: 'Topic',
      type: 'dropdown',
      placeholder: 'Select a topic',
      required: true,
      options: [
        'General Inquiry',
        'ATS Resume Help',
        'PDF / Word Editor Issue',
        'Converter / Image Tool',
        'Feature Request',
        'Partnership / Billing',
      ],
    },
    {
      id: 'fld-message',
      label: 'Message',
      type: 'textarea',
      placeholder: 'Describe how we can help you...',
      required: true,
    },
  ],
};

export const DEFAULT_FORUM_CATEGORIES: ForumCategoryOption[] = [
  {
    id: 'issue-bug',
    label: 'Issue / Bug',
    description: 'Report something not working properly',
    color: 'rose',
  },
  {
    id: 'feature-request',
    label: 'Change / Feature Request',
    description: 'Suggest improvements or new tools',
    color: 'indigo',
  },
  {
    id: 'update',
    label: 'Updates & Releases',
    description: 'Announcements and platform updates',
    color: 'emerald',
  },
  {
    id: 'resume-ats',
    label: 'Resume & ATS',
    description: 'Templates, formatting, and job-site checks',
    color: 'amber',
  },
  {
    id: 'tools-converters',
    label: 'PDF, Word & Converters',
    description: 'Document editing, resizer, and file converters',
    color: 'sky',
  },
  {
    id: 'general',
    label: 'General Discussion',
    description: 'Questions, tips, and community feedback',
    color: 'slate',
  },
];

export function formatWhatsappHref(rawNumber: string, text?: string): string {
  const digits = String(rawNumber || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${query}`;
}
