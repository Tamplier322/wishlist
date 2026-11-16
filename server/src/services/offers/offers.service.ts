import { env } from '../../config/env';
import { offersProviderErrors } from '../../config/metrics';
import { sharedCache } from '../cache';
import type { BestPrice, Offer, OffersResult, WishKind } from '../../types/domain';
import { buildSearchLinks } from './providers/search-links';
import { CheapSharkProvider } from './providers/cheapshark.provider';
import { DummyJsonProvider } from './providers/dummyjson.provider';
import { FakeStoreProvider } from './providers/fake-store.provider';
import { GoogleBooksProvider } from './providers/google-books.provider';
import { ITunesProvider } from './providers/itunes.provider';
import { OpenLibraryProvider } from './providers/open-library.provider';
import { SteamMarketProvider } from './providers/steam-market.provider';
import type { OfferProvider } from './providers/types';
import { canRequest, recordFailure, recordSuccess } from './circuit-breaker';
import { dedupeOffers, matchScoreAny, rankOffers, totalPriceOf } from './matching';
import { buildQueryPlan } from './query';
import { resolveCategory } from './catalog';
import { translateToEnglish } from './translation';
import { recordBestPrice } from '../price-history.service';

const steam = new SteamMarketProvider();
const cheapShark = new CheapSharkProvider();
const googleBooks = new GoogleBooksProvider();
const openLibrary = new OpenLibraryProvider();
const iTunes = new ITunesProvider();
const dummyJson = new DummyJsonProvider();
const fakeStore = new FakeStoreProvider();

const MAX_OFFERS = 24;

const STRONG_MATCH = 2;

const GENERAL_PRODUCTS: readonly OfferProvider[] = [dummyJson, fakeStore];

function selectProviders(kind: WishKind): readonly OfferProvider[] {
  switch (kind) {
    case 'skin':
      return [steam, dummyJson];
    case 'game':
      return [cheapShark, dummyJson];
    case 'book':
      return [googleBooks, openLibrary, dummyJson];
    case 'app':
      return [iTunes, dummyJson];
    default:
      return GENERAL_PRODUCTS;
  }
}

async function searchProvider(
  provider: OfferProvider,
  variants: readonly string[],
  kind: WishKind,
): Promise<Offer[]> {
  if (!canRequest(provider.name)) return [];

  const collected: Offer[] = [];
  const seen = new Set<string>();
  let lastError: unknown = null;

  for (const query of variants.slice(0, 3)) {
    try {
      const offers = await provider.findOffers({ query, kind });
      for (const offer of offers) {
        const key = `${offer.provider}|${offer.title}|${offer.price ?? ''}|${offer.currency}`;
        if (seen.has(key)) continue;
        seen.add(key);
        collected.push(offer);
      }
      if (collected.length >= 6) break;
    } catch (error) {
      lastError = error;
    }
  }

  if (collected.length > 0) {
    recordSuccess(provider.name);
    return collected;
  }
  if (lastError) {
    recordFailure(provider.name);
    offersProviderErrors.inc({ provider: provider.name });
    throw lastError;
  }
  recordSuccess(provider.name);
  return [];
}

function primaryScoreOf(offer: Offer): number {
  return offer.relevanceScore ?? offer.matchScore ?? 99;
}

function keywordScoreOf(offer: Offer): number {
  return offer.matchScore ?? offer.relevanceScore ?? 99;
}

function hasImage(offer: Offer): boolean {
  return offer.imageUrl !== null && offer.imageUrl !== '';
}

function hasPrice(offer: Offer): boolean {
  return offer.price !== null && offer.price > 0;
}

function preferPrimary<T>(matches: T[], primary: (offer: T) => boolean, related: (offer: T) => boolean): T[] {
  const strong = matches.filter(primary);
  return strong.length > 0 ? strong : matches.filter(related);
}

function pickBestImage(offers: Offer[]): string | null {
  const withImage = offers.filter(hasImage);
  const candidates = preferPrimary(
    withImage,
    (offer) => primaryScoreOf(offer) <= STRONG_MATCH,
    (offer) => keywordScoreOf(offer) <= STRONG_MATCH,
  );
  if (candidates.length === 0) return null;

  const ranked = [...candidates].sort((left, right) => {
    const priceRank = Number(hasPrice(right)) - Number(hasPrice(left));
    if (priceRank !== 0) return priceRank;
    return (right.rating ?? -1) - (left.rating ?? -1);
  });

  return ranked[0].imageUrl;
}

function findBestPrice(offers: Offer[]): BestPrice | null {
  const priced = offers.filter((offer): offer is Offer & { price: number } => hasPrice(offer));
  const relevant = preferPrimary(
    priced,
    (offer) => primaryScoreOf(offer) <= STRONG_MATCH,
    (offer) => keywordScoreOf(offer) <= STRONG_MATCH,
  );
  if (relevant.length === 0) return null;

  const best = relevant.reduce((current, offer) => {
    const currentTotal = totalPriceOf(current) ?? Number.MAX_SAFE_INTEGER;
    const offerTotal = totalPriceOf(offer) ?? Number.MAX_SAFE_INTEGER;
    return offerTotal < currentTotal ? offer : current;
  });

  return {
    price: best.price,
    currency: best.currency,
    provider: best.provider,
    exact: best.exact === true,
    shipping: best.shipping ?? null,
    totalPrice: totalPriceOf(best),
  };
}

export async function findOffers(query: string, kind: WishKind): Promise<OffersResult> {
  const trimmed = query.trim();
  const cacheKey = `offers:${kind}:${trimmed.toLowerCase()}`;
  const cached = await sharedCache.get<OffersResult>(cacheKey);
  if (cached) return cached;

  const plan = buildQueryPlan(trimmed);
  const primaryVariants = [...plan.primary];
  const category = resolveCategory(trimmed);
  if (category && !primaryVariants.some((value) => value.toLowerCase() === category.term)) {
    primaryVariants.unshift(category.term);
  }
  const keywordVariants = [...plan.keywords];
  const selected = selectProviders(kind);
  const collected: Offer[] = [];
  const providersUsed = new Set<string>();

  function addVariants(primary: readonly string[], keywords: readonly string[]): string[] {
    const added: string[] = [];
    for (const value of [...primary, ...keywords]) {
      const key = value.toLowerCase();
      if (primaryVariants.some((entry) => entry.toLowerCase() === key)) continue;
      if (keywordVariants.some((entry) => entry.toLowerCase() === key)) continue;
      if (primary.includes(value)) primaryVariants.push(value);
      else keywordVariants.push(value);
      added.push(value);
    }
    return added;
  }

  async function collectFrom(variantList: readonly string[]): Promise<void> {
    const settled = await Promise.allSettled(
      selected.map((provider) => searchProvider(provider, variantList, kind)),
    );

    settled.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        if (result.value.length > 0) {
          collected.push(...result.value);
          providersUsed.add(selected[index].name);
        }
        return;
      }

      if (process.env.NODE_ENV !== 'production') {
        console.warn(`[offers] ${selected[index].name} failed:`, result.reason);
      }
    });
  }

  await collectFrom([...primaryVariants, ...keywordVariants]);

  const hasLatinOnly = primaryVariants.some(
    (value) => /[a-z]/i.test(value) && !/[а-яё]/i.test(value),
  );
  const relevantCount = collected.filter(
    (offer) => matchScoreAny(offer.title, primaryVariants) <= 3,
  ).length;

  if (!hasLatinOnly && relevantCount < 3) {
    const translated = await translateToEnglish(trimmed);
    if (translated) {
      const translatedPlan = buildQueryPlan(translated);
      const extra = addVariants(translatedPlan.primary, translatedPlan.keywords);
      if (extra.length > 0) await collectFrom(extra);
    }
  }

  const ranked = dedupeOffers(rankOffers(collected, primaryVariants, keywordVariants));
  const offers = ranked
    .filter((offer) => (offer.matchScore ?? 5) <= 4)
    .slice(0, MAX_OFFERS);

  const output: OffersResult = {
    query: trimmed,
    kind,
    offers,
    searchLinks: buildSearchLinks(trimmed, kind),
    providersUsed: Array.from(providersUsed),
    bestPrice: findBestPrice(offers),
  };

  await sharedCache.set(cacheKey, output, env.offersCacheTtlMs);
  recordBestPrice(trimmed, kind, output.bestPrice);
  return output;
}

export async function findRelevantOfferImage(
  offers: Offer[],
  _query: string,
): Promise<string | null> {
  return pickBestImage(offers);
}

export async function findBestImage(query: string, kind: WishKind): Promise<string | null> {
  const result = await findOffers(query, kind);
  return pickBestImage(result.offers);
}
