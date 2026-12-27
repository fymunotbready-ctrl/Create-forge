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
  Art: 'linear-gradient(160deg,#22303f 0%,#0c1117 100%)',
  Story: 'linear-gradient(160deg,#3a2a1e 0%,#120d0a 100%)',
  Game: 'linear-gradient(160deg,#1f2a44 0%,#0a0e17 100%)',
  Music: 'linear-gradient(160deg,#1e3a33 0%,#0a1412 100%)',
  Video: 'linear-gradient(160deg,#3a1f2c 0%,#140b0f 100%)',
  Comic: 'linear-gradient(160deg,#3b3320 0%,#14110a 100%)',
  Other: 'linear-gradient(160deg,#2c2c30 0%,#0e0e10 100%)',
};

export const coverFor = (c: Pick<Creation, 'cover' | 'category'>) =>
  c.cover || CATEGORY_COVER[c.category] || CATEGORY_COVER.Other;

export const contentUrl = (id: string, v: number) => `/api/file/${id}/content?v=${v}`;
