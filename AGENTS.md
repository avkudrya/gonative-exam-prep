> **Temporary files and session cleanup**
>
> - Create one named, project-specific temporary directory per task with `mktemp -d`. Track the exact paths you create and reuse the directory for retries. Avoid duplicating `node_modules`, `vendor`, or large datasets when existing copies suffice.
> - Before the final response, save requested outputs, required evidence, and rollback copies in the project's appropriate durable locations. Stop disposable processes you started for the task and remove its verified disposable files. Use scoped cleanup with `trap` or `finally` where practical. Before removing a Git worktree with `git worktree remove`, check for uncommitted changes, local-only commits, and shared Git objects.
> - At session start, check known temporary paths from interrupted tasks for this project. Remove only exact paths whose ownership, inactivity, and disposability you can verify. Preserve backups, unique work, and files used by other sessions. Record any paths you keep and why in the handoff. Keep `/private/tmp` and `$TMPDIR` cleanup scoped to verified paths.

# GoNative Exam Prep — правила для агентов

Этот файл загружается в каждый запрос: здесь только правила работы, не превращайте его в лог прогонов.
Статус и решения — в [PLAN.md](PLAN.md) (обновляйте строку фазы и «Ближайшие шаги»). Записи о прогонах, деплоях
и стоимости — в конец [docs/journal.md](docs/journal.md); подробности — в документ пункта (`docs/phase-*/`).
Журнал целиком не читайте: ищите в нём нужное через `grep`.

## Что это

AI-платформа подготовки к языковым экзаменам; первый экзамен — IELTS, первая
функция — IELTS Writing Checker. ТЗ: [docs/SPEC.md](docs/SPEC.md) (источник
требований, не редактировать). Мастер-план: [PLAN.md](PLAN.md).

## Где что живёт

- **Этот репозиторий:** сайт (`web/`, Next.js 16, en/ru), общие TS-контракты
  (`packages/exam-domain/`), манифесты и отчёты бенчмарков (`benchmarks/`), документы (`docs/`).
- **Бэкенд:** модуль `Exam` в MultiAdmin (`/Users/avkudrya/Documents/Projects/My/MultiVerse/MultiAdmin`):
  `app/Services/Exam/*`, таблицы `ex_*`, API `api/exam/*` ([ADR-001](docs/decisions/ADR-001-backend-and-hosting.md)).
  Там же общий движок `Edu` (AI-клиенты, учёт стоимости, банк заданий) и словари GoNative.
  Перед любой работой в MultiAdmin прочитайте его `AGENTS.md`, особенно раздел «Database safety».
- **Соседние продукты** (только чтение, пока задача прямо не требует иного):
  - Worksheet Generator: `/Users/avkudrya/Documents/Projects/My/WEB-APPS/worksheet-generator` —
    образец конвенций (структура репо, BFF-авторизация, Paddle, квоты, бенчмарки).
  - GoNative web: `/Users/avkudrya/Documents/Projects/My/apps/v2/gonativeweb`;
    mobile: `/Users/avkudrya/Documents/Projects/My/apps/v2/gonative`.
- **Mnemonic не аудируем** (ТЗ §3.3). Его грамматика доступна через банк Edu, импортированный WG.
  Прямая зависимость от Mnemonic — только после отдельного архитектурного решения владельца.

## Жёсткие правила

1. **Где пишем.** Свой код — этот репозиторий и модуль `Exam` в MultiAdmin (`app/Services/Exam/*`, таблицы `ex_*`,
   `api/exam/*`). Общий `Edu` и данные банка (например, объяснения к заданиям) меняем, только когда этого прямо требует
   задача, и только защищёнными пакетами. WG, GoNative (web, mobile) и остальной MultiAdmin только читаем. Если задача
   требует там изменений, сначала согласуйте их с владельцем. Gate Фазы 0 пройден 2026-11-23 (решение в PLAN.md).
2. **Платные AI-вызовы** — только внутри раунда, который одобрил владелец: цель, протокол (модели, что
   отправляем, объём) и лимит в долларах на весь раунд ([ADR-004](docs/decisions/ADR-004-approval-points.md)).
   Внутри лимита шаги (пилот, прогон, добор, проверка другой моделью) идут без отдельного «да»: каждый
   заморожен манифестом, худший случай зарезервирован, отправка одна, без повторов. Выход за лимит, другая
   модель, протокол или объём — новое «да». Фактическую стоимость записывайте в [docs/journal.md](docs/journal.md).
3. **Баллы.** Число попадает в интерфейс только через `presentEstimate` из `@gonative/exam-domain`:
   до калибровки — широкий ориентировочный диапазон с подписью «ориентировочно». Никогда не называйте
   оценку официальной ([ADR-003](docs/decisions/ADR-003-score-claims.md)).
4. **Эссе пользователей — личные данные:** не логировать текст, не класть в бенчмарки и примеры,
   не отправлять в обучение моделей.
5. **Git — источник истины.** Коммит и push работы по задачам (этот репозиторий и модуль `Exam` MultiAdmin,
   там — по явным путям) — постоянное разрешение ([ADR-004](docs/decisions/ADR-004-approval-points.md)).
   Push MultiAdmin с миграцией, изменения на сервере и в production-конфигурации — только по явному «да»;
   деплой и бэкапы делает владелец. Запись в production — по «да» на токен предпросмотра или по условной
   фразе «применяй, если совпадёт» (ADR-004, п. 4). Секреты не коммитить.
6. **Материалы экзаменов.** Не копировать официальные задания и ответы в репозиторий без
   подтверждённой лицензии (см. [benchmarks/README.md](benchmarks/README.md)).
7. **Миграции и БД MultiAdmin — чрезвычайная осторожность.** 2026-08-18 одна команда агента снесла почти
   все таблицы production-БД, спас только снимок VPS. Поэтому:
   - **Запрещено всегда, на любой БД:**
     - `migrate:fresh`, `migrate:refresh`, `migrate:reset`, `migrate:rollback`, `db:wipe`;
     - `migrate` без `--path`;
     - `DROP`, `TRUNCATE`, массовый `DELETE`/`UPDATE` без условия;
     - любая запись через `mysql_production` или `DB_REMOTE_*`.

     Если кажется, что без такой команды не обойтись, — остановиться и спросить владельца.
   - **Перед любой командой artisan, которая трогает БД:**
     - убедиться, что вы в настоящей копии MultiAdmin (`/Users/avkudrya/Documents/Projects/My/MultiVerse/MultiAdmin`),
       а не в клоне;
     - проверить цель в `.env`: `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_DATABASE=multi`,
       `DB_USERNAME=multiadmin_local` (локальная sandbox);
     - читать только эти ключи через `grep`, пароли и `DB_REMOTE_*` не выводить.
   - **В локальном `.env` стоит `APP_ENV=production`.** Флаг `--force` снимает единственное подтверждение,
     поэтому ставить его только после проверки цели.
   - **Своя миграция:**
     - только добавочная: новые таблицы `ex_*`; `down()` удаляет только их; существующие таблицы и строки
       не меняет;
     - применяется только по точному пути: сначала
       `migrate --path=database/migrations/<файл>.php --pretend --force`, в SQL проверить, что там только
       `create table`/`alter table` своих таблиц, и только потом тот же вызов без `--pretend`.
   - **В production миграции попадают только через Git и штатный деплой,** после явного «да» владельца
     в текущей задаче и с бэкапом затрагиваемых таблиц. Руками на сервере — никогда.
   - **Тесты — только на SQLite в памяти,** по одному набору за вызов. Полный `phpunit` не запускать:
     `tests/Feature/Auth/*` и `tests/Feature/ProfileTest` делают `RefreshDatabase` (= `migrate:fresh`)
     на локальной MySQL. Новые тесты обязаны сами переключать соединение на SQLite.

## Команды

Node 24 (`.nvmrc`); скрипты сами выбирают его через `scripts/with-node24.sh`.

```bash
npm install
npm run typecheck      # пакеты
npm test               # тесты packages/exam-domain
npm run typecheck:web
npm run lint
npm run build
npm run check          # всё вышеперечисленное
npm run dev            # http://127.0.0.1:3302
```

## Конвенции

- Документы, план и ADR — на русском; код, комментарии и идентификаторы — на английском.
- Офсеты в тексте эссе — кодовые точки Unicode нормализованного текста (`packages/exam-domain/src/text.ts`),
  одинаково в PHP и TS.
- Конфигурация экзаменов не содержит допущений IELTS: шкалы, агрегации и критерии — данные
  (`packages/exam-domain/src/exam-config.ts`). Новый экзамен — новая конфигурация, не новый код.
- Факты об экзаменах в конфигурации имеют статус `draft`, пока не сверены с официальными источниками.
  Проверенные конфигурации — `packages/exam-domain/catalog/*.json`; меняются только вместе с документом
  проверки (`docs/phase-0/D1-*`) и тестом `catalog.test.ts`.
- Дословный текст официальных дескрипторов и образцов IELTS не вставлять в промпты, интерфейс и репозиторий
  без разрешения IELTS Partners (D1, «Правовой момент»). Руководство по оценке пишем своими словами.
