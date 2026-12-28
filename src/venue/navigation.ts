import { pageLabels } from '../editor/content';

const { home: _homepageLabel, ...navigation } = pageLabels;
export { navigation };

export type VenuePage = 'home' | keyof typeof navigation;
export type PreviewMode = 'draft' | 'published' | undefined;

export function isVenuePage(page: string): page is VenuePage {
  return Object.hasOwn(pageLabels, page);
}

export function venuePath(page: VenuePage, preview?: PreviewMode) {
  if (preview) return '/preview/?page=' + page + (preview === 'published' ? '&published=1' : '');
  return page === 'home' ? '/' : '/' + page + '/';
}
