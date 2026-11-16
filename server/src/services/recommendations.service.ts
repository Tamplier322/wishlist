import { findWishlistsByUser } from '../repositories/wishlist.repository';
import { findItemsByWishlist } from '../repositories/item.repository';
import { WISH_KINDS, type WishKind } from '../types/domain';
import { cached } from './cache';

const RECOMMENDATIONS_TTL_MS = 10 * 60 * 1000;
export const RECOMMENDATIONS_TAG = 'recommendations';

export interface Recommendations {
  kind: WishKind;
  basedOn: number;
  suggestions: string[];
}

const CATALOG: Record<WishKind, string[]> = {
  game: ['Игровая консоль', 'Подписка на год', 'Наушники для игр', 'Игровое кресло'],
  skin: ['Подарочная карта', 'Ключ для игры', 'Внутриигровая валюта', 'Скин для героя'],
  book: ['Бумажный бестселлер', 'Электронная книга', 'Аудиокнига', 'Сборник автора'],
  app: ['Годовая подписка', 'Премиум-план', 'Набор для творчества', 'Курс онлайн'],
  tech: ['Беспроводные наушники', 'Механическая клавиатура', 'Умные часы', 'Портативная колонка'],
  other: ['Подарочный сертификат', 'Настольная игра', 'Тёплый плед', 'Набор для хобби'],
};

export async function recommendForUser(userId: string): Promise<Recommendations> {
  return cached(
    `recommendations:${userId}`,
    RECOMMENDATIONS_TTL_MS,
    () => computeRecommendations(userId),
    [RECOMMENDATIONS_TAG],
  );
}

async function computeRecommendations(userId: string): Promise<Recommendations> {
  const wishlists = await findWishlistsByUser(userId);
  const itemGroups = await Promise.all(wishlists.map((wishlist) => findItemsByWishlist(wishlist.id)));
  const items = itemGroups.flat();

  const counts = new Map<WishKind, number>();
  const existing = new Set<string>();
  for (const item of items) {
    if (WISH_KINDS.includes(item.kind)) {
      counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
    }
    existing.add(item.title.trim().toLowerCase());
  }

  const topKind =
    [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? 'tech';

  const suggestions = CATALOG[topKind]
    .filter((title) => !existing.has(title.toLowerCase()))
    .slice(0, 8);

  return { kind: topKind, basedOn: items.length, suggestions };
}
