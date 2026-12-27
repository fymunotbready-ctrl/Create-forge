// Legal content for CreateForge. Used by the in-app legal screens
// and by scripts/prerender-legal.mjs, which writes the public
// /privacy and /terms pages at build time.

export type LegalKind = 'privacy' | 'terms';

export const LEGAL_UPDATED = '27 December 2026';

export const SUPPORT_EMAIL = 'rickbusiness52@gmail.com';

export interface LegalSection {
  heading: string;
  body: string[];
}

export const PRIVACY: LegalSection[] = [
  {
    heading: 'The short version',
    body: [
      'CreateForge is an app for human-made creations. In this version, everything you make and do stays in your own browser. We have no server that stores your data, no account system yet, and we do not track you.',
    ],
  },
  {
    heading: 'What is stored on your device',
    body: [
      'Your display name, bio, projects (scenes, items and rules), published listings, likes, follows, purchases, reports and settings are saved in your browser’s local storage under the key createforge_state_v1.',
      'This data is not sent to us or to other people. If you clear your browser data, it is deleted.',
    ],
  },
  {
    heading: 'What we do not collect',
    body: [
      'This version does not collect your email address, password, contacts, photos, location or advertising ID. There are no analytics and no advertising cookies.',
    ],
  },
  {
    heading: 'Service providers',
    body: [
      'The app is hosted on Cloudflare (Freebuff Sites). Fonts load from Google Fonts. Cover photos are served from the app’s own site. These providers receive standard connection data, such as your IP address and browser type, to deliver the files.',
    ],
  },
  {
    heading: 'Reports',
    body: [
      'When you use Report in the app, the report is saved on your device only. It is not sent to a review team yet. To send a report to us now, email rickbusiness52@gmail.com. Do not write sensitive personal data in a report.',
    ],
  },
  {
    heading: 'Children',
    body: [
      'CreateForge is not directed at children under 13. If you see something that should not be here, use Report a problem in Settings.',
    ],
  },
  {
    heading: 'Your choices',
    body: [
      'You can change your profile in Edit profile. You can clear all local data with Reset demo data in Settings, or by clearing site data in your browser settings.',
    ],
  },
  {
    heading: 'Sample photo credits',
    body: [
      'Sample covers use real photos under CC BY 2.0 and CC0 licenses, and one public-domain comic cover. The full list is in Settings → Photo credits.',
    ],
  },
  {
    heading: 'Changes to this policy',
    body: [
      'When real accounts, cloud storage, payments or analytics are added, this policy will be updated before those features go live. The date at the top will change.',
    ],
  },
  {
    heading: 'Contact',
    body: [
      'For privacy questions or data requests, email us at rickbusiness52@gmail.com. We reply within 3 working days.',
    ],
  },
];

export const TERMS: LegalSection[] = [
  {
    heading: 'Using CreateForge',
    body: ['By using CreateForge you agree to these terms. If you do not agree, do not use the app.'],
  },
  {
    heading: 'Who can use it',
    body: ['You must be at least 13 years old, or the minimum age for online consent in your country.'],
  },
  {
    heading: 'Your creations',
    body: [
      'You keep ownership of what you make. You give us permission to show the creations you publish to other people who use the app.',
    ],
  },
  {
    heading: 'Human-made only',
    body: [
      'Everything you publish must be made by a person. Do not upload AI-generated content, stolen work, or anything you do not have the right to share.',
    ],
  },
  {
    heading: 'Marketplace and payments',
    body: [
      'In this version, unlocking a creation is simulated and stored on your device. No real money is charged. Earnings shown in the app are sample data.',
      'Real payments will be added later with their own terms.',
    ],
  },
  {
    heading: 'Community rules',
    body: [
      'Do not post hate, harassment, sexual content involving minors, private information about others, spam, malware, or content that breaks the law.',
      'We may remove content and restrict accounts that break these rules.',
    ],
  },
  {
    heading: 'Reports',
    body: [
      'Use Report in the app to flag creations or problems. In this version, reports are stored on your device only. You can also email rickbusiness52@gmail.com.',
    ],
  },
  {
    heading: 'Ending use',
    body: ['You can stop using the app at any time. You can delete your projects and local data in Settings.'],
  },
  {
    heading: 'Disclaimer',
    body: [
      'The app is provided “as is”, without warranties. Features may change or be removed while the app is in development.',
    ],
  },
  {
    heading: 'Limitation of liability',
    body: [
      'To the extent the law allows, CreateForge is not liable for indirect or incidental losses that come from using the app.',
    ],
  },
  {
    heading: 'Changes to these terms',
    body: ['We may update these terms. The date at the top shows the latest version.'],
  },
  {
    heading: 'Contact',
    body: ['Questions about these terms? Email rickbusiness52@gmail.com. We reply within 3 working days.'],
  },
];

export const LEGAL_META: Record<LegalKind, { title: string; heading: string; wordmark: string; description: string; path: string }> = {
  privacy: {
    title: 'Privacy Policy — CreateForge',
    heading: 'Privacy Policy',
    wordmark: 'Privacy',
    description: 'How CreateForge handles your data. In this version, everything stays on your device.',
    path: '/privacy',
  },
  terms: {
    title: 'Terms of Service — CreateForge',
    heading: 'Terms of Service',
    wordmark: 'Terms',
    description: 'The rules for using CreateForge, publishing human-made creations and selling them.',
    path: '/terms',
  },
};
