/// <reference types="node" />
import { COLLECTIONS, firestore, initFirebase } from '../src/config/firebase';

const REQUIRED: readonly string[] = ['users', 'wishlists', 'items'];

interface CollectionReport {
  collection: string;
  readable: boolean;
  documents: number;
  required: boolean;
}

async function countCollection(name: string): Promise<number> {
  const db = firestore();
  const aggregate = await db.collection(name).count().get();
  return aggregate.data().count;
}

async function main(): Promise<void> {
  initFirebase();
  const names = Object.values(COLLECTIONS);
  const report: CollectionReport[] = [];
  let failures = 0;

  for (const name of names) {
    try {
      const documents = await countCollection(name);
      report.push({ collection: name, readable: true, documents, required: REQUIRED.includes(name) });
    } catch (error) {
      failures += 1;
      report.push({ collection: name, readable: false, documents: 0, required: REQUIRED.includes(name) });
      console.error(`✗ ${name}: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  const missingRequired = report.filter((entry) => entry.required && !entry.readable);
  console.log(JSON.stringify({ checkedAt: new Date().toISOString(), report }, null, 2));

  if (failures > 0) {
    console.error(`Проверка восстановления не пройдена: недоступно коллекций ${failures}`);
    process.exit(1);
  }
  if (missingRequired.length > 0) {
    console.error(`Критичные коллекции недоступны: ${missingRequired.map((e) => e.collection).join(', ')}`);
    process.exit(1);
  }

  console.log(`Проверка восстановления пройдена: доступно коллекций ${report.length}`);
}

main().catch((error) => {
  console.error('verify-backup: фатальная ошибка', error);
  process.exit(1);
});
