import { env, isAiEnabled } from '../../config/env';
import { logger } from '../../config/logger';
import { sharedCache } from '../cache';
import { findOffers } from '../offers/offers.service';
import { buildCategoryLinks } from '../offers/catalog';
import { findItemImage } from '../images/image.service';
import { findItemRecordById, updateItem, type ItemPatch } from '../../repositories/item.repository';
import { emitWishlistChange } from '../../socket/events';
import type { BestPrice, Offer, OffersResult, WishKind } from '../../types/domain';

export interface AiProductResult extends OffersResult {
  title: string;
  imageUrl: string | null;
  price: number | null;
  currency: string;
  productUrl: string | null;
  store: string | null;
  ai: boolean;
}

interface RawOffer {
  title?: unknown;
  price?: unknown;
  currency?: unknown;
  store?: unknown;
  url?: unknown;
  image?: unknown;
}

interface RawProduct {
  title?: unknown;
  query?: unknown;
  category?: unknown;
  image?: unknown;
  price?: unknown;
  currency?: unknown;
  store?: unknown;
  productUrl?: unknown;
  offers?: unknown;
}

interface ChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

const MAX_OFFERS = 10;

const SYSTEM_PROMPT = [
  'Ты — помощник по подбору товаров в интернет-магазинах по всему миру.',
  'Пользователь называет товар на русском или английском языке, часто неточно.',
  'Определи точное название товара и короткий поисковый запрос для магазинов (лучше на английском).',
  'Укажи категорию одним словом и ориентировочную цену, если уверен.',
  'Конкретные товары с рабочими ссылками добавляй в offers только если действительно уверен,',
  'иначе оставь offers пустым. НИКОГДА не выдумывай URL.',
  'Работай по всему миру, не ограничивайся одним регионом.',
  'Отвечай ТОЛЬКО валидным JSON без пояснений и без markdown.',
  'Формат:',
  '{"title":string,"query":string,"category":string,"price":number|null,"currency":string,',
  '"store":string|null,"productUrl":string|null,',
  '"offers":[{"title":string,"price":number|null,"currency":string,"store":string,"url":string,"image":string|null}]}',
].join(' ');

function validUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    return new URL(trimmed).toString();
  } catch {
    return null;
  }
}

function normalizePrice(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function normalizeCurrency(value: unknown): string {
  if (typeof value === 'string') {
    const code = value.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(code)) return code;
  }
  return 'USD';
}

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseJson(content: string): RawProduct | null {
  const trimmed = content.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(trimmed) as RawProduct;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1)) as RawProduct;
    } catch {
      return null;
    }
  }
}

interface AttemptResult {
  product: RawProduct | null;
  retryWithoutJson: boolean;
}

const FALLBACK_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'z-ai/glm-5.3:free',
  'google/gemma-4-31b-it:free',
];

function modelChain(): string[] {
  const seen = new Set<string>();
  const chain: string[] = [];
  for (const model of [env.ai.model, ...FALLBACK_MODELS]) {
    const trimmed = model.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      chain.push(trimmed);
    }
  }
  return chain;
}

async function callAiOnce(
  model: string,
  query: string,
  kind: WishKind,
  jsonMode: boolean,
  timeoutMs: number,
): Promise<AttemptResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${env.ai.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
        'HTTP-Referer': env.appUrl,
        'X-Title': 'Wishlist',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 1600,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Товар: ${query}. Категория: ${kind}.` },
        ],
      }),
    });

    if (!response.ok) {
      logger.warn({ status: response.status, model, jsonMode }, 'ai-product: запрос отклонён');
      return { product: null, retryWithoutJson: jsonMode && response.status < 500 };
    }

    const data = (await response.json()) as ChatResponse;
    const content = data.choices?.[0]?.message?.content ?? '';
    const product = content ? parseJson(content) : null;
    if (product) logger.info({ model }, 'ai-product: ИИ вернул результат');
    return { product, retryWithoutJson: false };
  } catch (error) {
    logger.warn({ err: error, model, jsonMode }, 'ai-product: ошибка запроса к ИИ');
    return { product: null, retryWithoutJson: false };
  } finally {
    clearTimeout(timer);
  }
}

async function callAi(query: string, kind: WishKind): Promise<RawProduct | null> {
  if (!isAiEnabled) return null;

  const deadline = Date.now() + env.ai.timeoutMs;
  for (const model of modelChain()) {
    const remaining = deadline - Date.now();
    if (remaining <= 1500) break;

    const strict = await callAiOnce(model, query, kind, true, Math.min(remaining, 14_000));
    if (strict.product) return strict.product;
    if (!strict.retryWithoutJson) continue;

    const relaxed = await callAiOnce(
      model,
      query,
      kind,
      false,
      Math.min(deadline - Date.now(), 14_000),
    );
    if (relaxed.product) return relaxed.product;
  }
  return null;
}

function toOffers(raw: RawProduct): Offer[] {
  if (!Array.isArray(raw.offers)) return [];
  const offers: Offer[] = [];
  raw.offers.forEach((entry, index) => {
    if (typeof entry !== 'object' || entry === null) return;
    const offer = entry as RawOffer;
    const url = validUrl(offer.url);
    const title = normalizeText(offer.title);
    if (!url || !title) return;
    const price = normalizePrice(offer.price);
    offers.push({
      id: `ai-${index}`,
      provider: normalizeText(offer.store) || 'Магазин',
      title,
      price,
      currency: normalizeCurrency(offer.currency),
      rating: null,
      ratingSource: null,
      extra: null,
      imageUrl: validUrl(offer.image),
      url,
      exact: index === 0,
    });
  });
  return offers;
}

function computeBestPrice(offers: Offer[]): BestPrice | null {
  const priced = offers.filter(
    (offer): offer is Offer & { price: number } => offer.price !== null && offer.price > 0,
  );
  if (priced.length === 0) return null;
  const best = priced.reduce((current, offer) => (offer.price < current.price ? offer : current));
  return {
    price: best.price,
    currency: best.currency,
    provider: best.provider,
    exact: best.exact === true,
    shipping: null,
    totalPrice: best.totalPrice ?? best.price,
  };
}

function dedupe(offers: Offer[]): Offer[] {
  const seen = new Set<string>();
  const result: Offer[] = [];
  for (const offer of offers) {
    const key = offer.url || `${offer.provider}|${offer.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(offer);
  }
  return result;
}

const STORE_SEARCHES: Array<{ name: string; search: (query: string) => string }> = [
  {
    name: 'Google Покупки',
    search: (query) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(query)}`,
  },
  {
    name: 'Яндекс Маркет',
    search: (query) => `https://market.yandex.ru/search?text=${encodeURIComponent(query)}`,
  },
  {
    name: 'Ozon',
    search: (query) => `https://www.ozon.ru/search/?text=${encodeURIComponent(query)}`,
  },
  {
    name: 'Wildberries',
    search: (query) =>
      `https://www.wildberries.ru/catalog/0/search.aspx?search=${encodeURIComponent(query)}`,
  },
  {
    name: 'Amazon',
    search: (query) => `https://www.amazon.com/s?k=${encodeURIComponent(query)}`,
  },
  {
    name: 'eBay',
    search: (query) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}`,
  },
  {
    name: 'AliExpress',
    search: (query) => `https://www.aliexpress.com/wholesale?SearchText=${encodeURIComponent(query)}`,
  },
];

function storeSearchOffers(title: string, searchQuery: string): Offer[] {
  return STORE_SEARCHES.map((store, index) => ({
    id: `store-${index}`,
    provider: store.name,
    title: `${title} · ${store.name}`,
    price: null,
    currency: 'RUB',
    rating: null,
    ratingSource: null,
    extra: null,
    imageUrl: null,
    url: store.search(searchQuery),
    exact: false,
  }));
}

async function fallbackResult(query: string, kind: WishKind): Promise<AiProductResult> {
  const result = await findOffers(query, kind);
  const imageUrl =
    result.offers.find((offer) => offer.imageUrl)?.imageUrl ?? (await findItemImage(query, kind));
  const best = result.bestPrice;
  const offers = dedupe([...result.offers, ...storeSearchOffers(query, query)]).slice(0, MAX_OFFERS);
  return {
    query,
    kind,
    title: query,
    imageUrl: imageUrl ?? null,
    price: best?.price ?? null,
    currency: best?.currency ?? 'USD',
    productUrl: result.offers.find((offer) => offer.url)?.url ?? offers[0]?.url ?? null,
    store: best?.provider ?? null,
    offers,
    searchLinks: result.searchLinks,
    providersUsed: result.providersUsed,
    bestPrice: result.bestPrice,
    ai: false,
  };
}

async function buildFromAi(query: string, kind: WishKind, raw: RawProduct): Promise<AiProductResult> {
  const title = normalizeText(raw.title) || query;
  const searchQuery = normalizeText(raw.query) || title;
  const aiOffers = toOffers(raw);

  const provider = await findOffers(searchQuery, kind);
  const stores = storeSearchOffers(title, searchQuery);
  const merged = dedupe([...provider.offers, ...aiOffers, ...stores]).slice(0, MAX_OFFERS);

  let imageUrl: string | null =
    provider.offers.find((offer) => offer.imageUrl)?.imageUrl ??
    aiOffers.find((offer) => offer.imageUrl)?.imageUrl ??
    validUrl(raw.image);
  if (!imageUrl) imageUrl = await findItemImage(searchQuery, kind);

  const price = provider.bestPrice?.price ?? normalizePrice(raw.price);
  const currency = provider.bestPrice?.currency ?? normalizeCurrency(raw.currency);
  const productUrl =
    provider.offers.find((offer) => offer.url)?.url ?? validUrl(raw.productUrl) ?? stores[0]?.url ?? null;

  return {
    query,
    kind,
    title,
    imageUrl,
    price,
    currency,
    productUrl,
    store: provider.bestPrice?.provider ?? (normalizeText(raw.store) || null),
    offers: merged,
    searchLinks: buildCategoryLinks(query, kind),
    providersUsed: ['ИИ', ...provider.providersUsed],
    bestPrice: computeBestPrice(merged),
    ai: true,
  };
}

export async function aiProductSearch(query: string, kind: WishKind): Promise<AiProductResult> {
  const trimmed = query.trim();
  const cacheKey = `ai-product:${kind}:${trimmed.toLowerCase()}`;
  const cached = await sharedCache.get<AiProductResult>(cacheKey);
  if (cached) return cached;

  const raw = await callAi(trimmed, kind);
  const result = raw ? await buildFromAi(trimmed, kind, raw) : await fallbackResult(trimmed, kind);

  await sharedCache.set(cacheKey, result, env.ai.cacheTtlMs);
  return result;
}

export interface AiSearchJobPayload {
  itemId: string;
  wishlistId: string;
  query: string;
  kind: WishKind;
}

export async function runAiProductSearchJob(payload: AiSearchJobPayload): Promise<void> {
  const record = await findItemRecordById(payload.itemId);
  if (!record || record.deletedAt) return;

  const needsImage = record.imageUrl === '';
  const needsPrice = record.price === null;
  const needsLink = record.link === '';
  if (!needsImage && !needsPrice && !needsLink) return;

  const result = await aiProductSearch(payload.query, payload.kind);
  const patch: ItemPatch = {};
  if (needsImage && result.imageUrl) patch.imageUrl = result.imageUrl;
  if (needsPrice && result.price !== null) {
    patch.price = result.price;
    patch.currency = result.currency;
  }
  if (needsLink && result.productUrl) patch.link = result.productUrl;
  if (Object.keys(patch).length === 0) return;

  const updated = await updateItem(payload.itemId, patch, record);
  if (!updated) return;

  emitWishlistChange({
    wishlistId: payload.wishlistId,
    actorId: record.authorId,
    reason: 'item-updated',
    detail: updated.title,
  });
}
