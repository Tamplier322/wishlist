import { findRelevantOfferImage, findOffers } from '../offers/offers.service';
import type { WishKind } from '../../types/domain';
import { fetchJson } from '../offers/providers/http';
import { translateToEnglish } from '../offers/translation';
import { resolveCategory } from '../offers/catalog';

interface WikiResponse {
  query?: {
    pages?: Record<string, { thumbnail?: { source?: string } }>;
  };
}

async function wikiImage(lang: 'ru' | 'en', query: string): Promise<string | null> {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*` +
    `&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=3` +
    `&prop=pageimages&piprop=thumbnail&pithumbsize=600`;

  try {
    const data = await fetchJson<WikiResponse>(url);
    const pages = data.query?.pages;
    if (!pages) return null;
    const withThumb = Object.values(pages).find((page) => page.thumbnail?.source);
    return withThumb?.thumbnail?.source ?? null;
  } catch {
    return null;
  }
}

export async function findItemImage(query: string, kind: WishKind): Promise<string | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const result = await findOffers(trimmed, kind);
  const fromCatalog = findRelevantOfferImage(result.offers, trimmed);
  if (fromCatalog) return fromCatalog;

  const category = resolveCategory(trimmed);
  const english = category?.term ?? (await translateToEnglish(trimmed));
  return (
    (await wikiImage('ru', category?.label ?? trimmed)) ??
    (await wikiImage('en', english ?? trimmed)) ??
    (english ? await wikiImage('ru', english) : null)
  );
}
