/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ZodTypeAny } from 'zod';
import {
  authResultContract,
  categoryContract,
  eventContract,
  offersResultContract,
  trashItemContract,
  userContract,
  wishItemContract,
  wishlistContentContract,
  wishlistContract,
} from '../src/utils/contracts';

interface PactInteraction {
  description: string;
  metadata?: { contract?: string };
  response?: { status?: number; body?: unknown };
}

interface PactFile {
  consumer: { name: string };
  provider: { name: string };
  interactions: PactInteraction[];
}

const CONTRACTS: Record<string, ZodTypeAny> = {
  wishItem: wishItemContract,
  trashItem: trashItemContract,
  wishlist: wishlistContract,
  wishlistContent: wishlistContentContract,
  event: eventContract,
  category: categoryContract,
  offersResult: offersResultContract,
  authResult: authResultContract,
  user: userContract,
};

const here = dirname(fileURLToPath(import.meta.url));
const pactPath = resolve(here, '../../pact/wishlist-api.pact.json');

function main(): void {
  const pact = JSON.parse(readFileSync(pactPath, 'utf8')) as PactFile;
  let failures = 0;

  for (const interaction of pact.interactions) {
    const contractName = interaction.metadata?.contract;
    if (!contractName) {
      console.log(`• ${interaction.description}: пропущено (нет metadata.contract)`);
      continue;
    }
    const schema = CONTRACTS[contractName];
    if (!schema) {
      failures += 1;
      console.error(`✗ ${interaction.description}: неизвестный контракт "${contractName}"`);
      continue;
    }
    const result = schema.safeParse(interaction.response?.body);
    if (result.success) {
      console.log(`✓ ${interaction.description} (${contractName})`);
    } else {
      failures += 1;
      console.error(`✗ ${interaction.description} (${contractName}): ${result.error.message}`);
    }
  }

  if (failures > 0) {
    console.error(`Pact-проверка не пройдена: ошибок ${failures}`);
    process.exit(1);
  }
  console.log(`Pact-проверка пройдена: взаимодействий ${pact.interactions.length}`);
}

main();
