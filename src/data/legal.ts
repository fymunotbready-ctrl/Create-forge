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
      'CreateForge is a place to share work made by people. To run it, we keep your profile, your uploads and a small amount of activity data on our infrastructure. We do not sell your data and we do not show ads.',
    ],
  },
  {
    heading: 'Your account',
    body: [
      'You sign in with Freebuff, using your Freebuff, Google, GitHub or Apple account. Freebuff confirms who you are. We receive a stable user ID for this app, and, with your consent, your display name, email address and profile picture.',
      'We never see or store your password. CreateForge has no separate password system.',
    ],
  },
  {
    heading: 'What we store',
    body: [
      'Profile: display name, bio and a default avatar colour.',
      'Your work: the files you upload, cover images, titles, descriptions, categories, publish status and the date you uploaded or changed them.',
      'Activity: likes, follows, view counts and the reports you send.',
      'Settings: your light or dark mode choice, kept in your browser’s local storage only.',
    ],
  },
  {
    heading: 'What other people can see',
    body: [
      'Published work is public: its title, description, cover, file, your display name, like count and view count. Anyone can open it and share its link.',
      'Drafts are private to you. Your bio and follower count are shown on your creator card when someone opens your name.',
    ],
  },
  {
    heading: 'Where data is stored',
    body: [
      'The app runs on Cloudflare Workers through Freebuff Sites. Your profile, work details and activity are stored in a Cloudflare D1 database. Uploaded files and covers are stored in Cloudflare R2 object storage. Data is kept in Cloudflare’s network for as long as your account and work exist.',
      'Sign-in is provided by Freebuff. Fonts load from Google Fonts. These providers receive standard connection data, such as your IP address and browser type, to deliver the service.',
    ],
  },
  {
    heading: 'Cookies',
    body: [
      'We use one cookie, set by Freebuff sign-in, to keep you signed in. It is HttpOnly and cannot be read by page scripts. We use no analytics cookies and no advertising cookies.',
    ],
  },
  {
    heading: 'Reports',
    body: [
      'When you report a work or a problem, the report is sent to our review team and stored with your user ID, the reason and the details you write. We use reports only for safety and moderation. Do not write sensitive personal data in a report.',
    ],
  },
  {
    heading: 'Children',
    body: [
      'CreateForge is not directed at children under 13. If you see something that should not be here, use Report in the app.',
    ],
  },
  {
    heading: 'Your choices',
    body: [
      'You can change your name and bio in Edit profile. You can delete any work at any time; deleting a work also removes its stored files. You can sign out from Settings.',
      'To close your account and remove your profile and works, email us at rickbusiness52@gmail.com from the address linked to your account. We reply within 3 working days.',
    ],
  },
  {
    heading: 'Changes to this policy',
    body: [
      'If we add features that change how data is handled, we will update this policy before they go live. The date at the top will change.',
    ],
  },
  {
    heading: 'Contact',
    body: [
      'For privacy questions or data requests, email us at rickbusiness52@gmail.com.',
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
    heading: 'Your account',
    body: [
      'You sign in with Freebuff. Keep your Freebuff, Google, GitHub or Apple account secure; you are responsible for what is done through your CreateForge account.',
      'Do not create accounts to evade a block or a content decision.',
    ],
  },
  {
    heading: 'Your creations',
    body: [
      'You keep ownership of what you make. By publishing, you give CreateForge permission to store, show and share your work with other people who use the app. This is a free, non-exclusive licence for running the service only.',
      'You confirm that you made the work yourself or have the right to share it, and that it does not break anyone’s copyright, privacy or other rights.',
    ],
  },
  {
    heading: 'Human-made only',
    body: [
      'Everything you publish must be made by a person. Do not upload AI-generated or AI-assisted images, text, music, video or code that was produced by a model.',
      'Every upload asks you to confirm the work is human-made. If a work is reported and looks AI-generated or stolen, we may hide or remove it and restrict repeat accounts.',
    ],
  },
  {
    heading: 'No payments',
    body: [
      'CreateForge is free to use. Work is shared for free and viewing it costs nothing. We do not process payments, and no one can earn money in the app today.',
    ],
  },
  {
    heading: 'Uploads and limits',
    body: [
      'You can upload images, audio, video, PDFs, writing, interactive HTML files and other files up to 40 MB, with a cover image up to 8 MB. We may change these limits.',
      'Interactive HTML files run in a restricted sandbox so they cannot access your account or other parts of the site.',
    ],
  },
  {
    heading: 'Community rules',
    body: [
      'Do not post hate, harassment, sexual content involving minors, private information about others, spam, scams, malware, or content that breaks the law.',
      'We may remove content, hide a work or restrict accounts that break these rules.',
    ],
  },
  {
    heading: 'Reports and moderation',
    body: [
      'Use Report in the app to flag works or problems. A person reviews reports. We may hide a reported work while we check it.',
      'If you believe your work was copied or reported by mistake, email rickbusiness52@gmail.com.',
    ],
  },
  {
    heading: 'Ending use',
    body: [
      'You can stop using the app at any time, delete your works and sign out. To close your account and remove your profile, email rickbusiness52@gmail.com.',
    ],
  },
  {
    heading: 'Disclaimer',
    body: [
      'The app is provided “as is”, without warranties. Work is uploaded by people, not by CreateForge, and we do not promise that every file is safe or correct.',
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
    description: 'How CreateForge handles your account, uploads and activity.',
    path: '/privacy',
  },
  terms: {
    title: 'Terms of Service — CreateForge',
    heading: 'Terms of Service',
    wordmark: 'Terms',
    description: 'The rules for using CreateForge and publishing human-made work.',
    path: '/terms',
  },
};
