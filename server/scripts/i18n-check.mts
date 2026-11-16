/// <reference types="node" />
import { ru } from '../../client/src/i18n/ru';
import { en } from '../../client/src/i18n/en';

function flatten(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  );
}

const ruKeys = new Set(flatten(ru));
const enKeys = new Set(flatten(en));

const missingInEn = [...ruKeys].filter((key) => !enKeys.has(key)).sort();
const missingInRu = [...enKeys].filter((key) => !ruKeys.has(key)).sort();

if (missingInEn.length === 0 && missingInRu.length === 0) {
  console.log(`i18n OK: ${ruKeys.size} ключей совпадают в ru и en`);
  process.exit(0);
}

if (missingInEn.length > 0) console.error(`Отсутствуют в en (${missingInEn.length}): ${missingInEn.join(', ')}`);
if (missingInRu.length > 0) console.error(`Отсутствуют в ru (${missingInRu.length}): ${missingInRu.join(', ')}`);
process.exit(1);
