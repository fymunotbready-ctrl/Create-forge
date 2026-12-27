import { ME, MY_COLOR, MY_NAME } from '../data/seed';
import type { Creation } from '../types';
import { uid } from './format';

export function blankCreation(title = 'Untitled Idea', scene = 'dusk'): Creation {
  return {
    id: uid('p'),
    title,
    tagline: '',
    category: 'Story',
    cover: '',
    scene,
    authorId: ME,
    authorName: MY_NAME,
    authorColor: MY_COLOR,
    price: 0,
    published: false,
    items: [],
    rules: [],
    likes: 0,
    views: 0,
    sales: 0,
    updatedAt: Date.now(),
  };
}
