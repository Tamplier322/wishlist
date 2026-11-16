# Развёртывание: preview-окружения и blue-green

Документ описывает процесс безопасной выкатки изменений и проверки на проде.

## Ветки и окружения

| Окружение | Ветка | Назначение |
| --- | --- | --- |
| Production | `master` | Публичный прод `https://wishlist-xre9.onrender.com` |
| Preview | любая feature-ветка / PR | Изолированная копия для приёмки |

## Preview-окружения

Render создаёт preview-сервис для каждого Pull Request. Для preview-окружений задайте
отдельные значения переменных, чтобы не задевать продовые данные:

- `NODE_ENV=development`
- `DB_FILE=data/preview.db` (изолированная SQLite) либо отдельный Firebase-проект
- `CORS_ORIGINS=https://<preview-host>`
- `ENABLE_TEST_SEED=1` — включает `POST /api/test/seed` для наполнения демо-данными

Шаги:

1. Откройте PR — Render поднимает preview-URL.
2. Прогоните e2e против preview: `PLAYWRIGHT_BASE_URL=<preview-url> npx playwright test`.
3. Проверьте `GET /api/health` — поле `commit` должно совпадать с HEAD ветки.

## Blue-green выкатка

Поскольку Render переключает трафик на новый инстанс только после успешного старта,
blue-green достигается за счёт health-check-гейта:

1. `GET /api/health` — процесс жив (`status: ok`), возвращает `commit` и `database`.
2. `GET /api/readyz` — БД доступна (запрос с таймаутом 3 с). Если 503 — Render не
   переключает трафик, старая версия продолжает обслуживать запросы.
3. Только после готовности `readyz` трафик переводится на «зелёный» инстанс.

Так как приложение stateless (сессии в JWT + refresh-cookie, общий Firestore),
переключение не требует миграций на лету. Схема SQLite мигрирует идемпотентно при
старте (`applyMigrations`), Firestore — без схемы.

## Откат

1. В Render выберите предыдущий успешный деплой → **Redeploy**.
2. Убедитесь, что `GET /api/health` вернул прежний `commit`.
3. Если инцидент связан с фича-флагом — отключите его через переменные
   (`FEATURE_RECOMMENDATIONS=0`, `FEATURE_IDEMPOTENCY=0`, …) без перевыкатки.

## Контрольный список релиза

- [ ] `npm run lint`, `npm run build`, `npm run contracts:check`, `npm test` — зелёные.
- [ ] `cd client && npx playwright test` — зелёные.
- [ ] `cd server && npm run pact:verify` и `npm run i18n:check` — зелёные.
- [ ] Один коммит на ветке (`git commit --amend`), запушен `--force-with-lease`.
- [ ] `GET /api/health` на проде возвращает нужный `commit`.
