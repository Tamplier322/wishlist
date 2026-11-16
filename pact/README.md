# Consumer-driven контракты (Pact)

Каталог содержит контракт `wishlist-api.pact.json`, описывающий ожидания клиента
(`wishlist-client`) от API (`wishlist-api`). Контракт — это consumer-driven спецификация:
клиент фиксирует форму ответов, а провайдер обязан их соблюдать.

## Проверка

Провайдерская верификация выполняется без внешних сервисов: каждое взаимодействие,
у которого задано поле `metadata.contract`, проверяется соответствующей zod-схемой из
[`server/src/utils/contracts.ts`](../server/src/utils/contracts.ts).

```bash
cd server && npm run pact:verify
```

Скрипт [`server/scripts/verify-pact.mts`](../server/scripts/verify-pact.mts) читает контракт,
берёт `response.body` каждого взаимодействия и прогоняет его через схему. Если схема
перестанет соответствовать зафиксированному контракту — проверка падает.

## Добавление нового контракта

1. Добавьте взаимодействие в `wishlist-api.pact.json` с полями `request`/`response` и
   `metadata.contract`, указывающим на имя схемы (`wishItem`, `wishlist`, `offersResult`, …).
2. Убедитесь, что схема существует в `server/src/utils/contracts.ts`.
3. Запустите `npm run pact:verify`.

Контракт версионируется вместе с кодом и проверяется в CI на каждом пуше.
