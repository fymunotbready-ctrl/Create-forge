export type ScreenName = 'discover' | 'studio' | 'market' | 'projects' | 'profile';

export type CreationKind = 'image' | 'html' | 'audio' | 'video' | 'pdf' | 'text' | 'file';

export interface Creation {
  id: string;
  title: string;
  tagline: string;
  category: string;
  kind: CreationKind;
  /** cover image URL, or an empty string */
  cover: string;
  hasFile: boolean;
  fileName: string;
  fileType: string;
  fileSize: number;
  /** price in US cents; 0 means free */
  priceCents: number;
  authorId: string;
  authorName: string;
  authorColor: string;
  status: 'draft' | 'published';
  likes: number;
  views: number;
  createdAt: number;
  updatedAt: number;
}

export interface CreatorProfile {
  id: string;
  name: string;
  bio: string;
  color: string;
  username?: string;
  followers: number;
  following: number;
}

export interface SessionUser {
  sub: string;
  name: string;
  email: string;
  picture: string;
}

export const CATEGORIES = ['All', 'Art', 'Story', 'Game', 'Music', 'Video', 'Comic', 'Other'];

export const KIND_LABEL: Record<CreationKind, string> = {
  image: 'Image',
  html: 'Interactive',
  audio: 'Audio',
  video: 'Video',
  pdf: 'PDF',
  text: 'Writing',
  file: 'File',
};

export const CATEGORY_COVER: Record<string, string> = {
  Art: 'linear-gradient(160deg,#3b5bdb 0%,#1a1f3a 100%)',
  Story: 'linear-gradient(160deg,#b45309 0%,#2a1a0a 100%)',
  Game: 'linear-gradient(160deg,#6d28d9 0%,#1a0f33 100%)',
  Music: 'linear-gradient(160deg,#059669 0%,#0a2418 100%)',
  Video: 'linear-gradient(160deg,#db2777 0%,#2a0f1f 100%)',
  Comic: 'linear-gradient(160deg,#d97706 0%,#2a1f0a 100%)',
  Other: 'linear-gradient(160deg,#475569 0%,#0e1117 100%)',
};

export const coverFor = (c: Pick<Creation, 'cover' | 'category'>) =>
  c.cover || CATEGORY_COVER[c.category] || CATEGORY_COVER.Other;

export const contentUrl = (id: string, v: number) => `/api/file/${id}/content?v=${v}`;
