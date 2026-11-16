import type { SearchLink, WishKind } from '../../../types/domain';
import { buildCategoryLinks } from '../catalog';

export function buildSearchLinks(query: string, kind: WishKind): SearchLink[] {
  return buildCategoryLinks(query, kind);
}
