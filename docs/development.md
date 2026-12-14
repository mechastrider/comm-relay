# Разработка CommRelay

**Язык / Language:** [Русский](development.md) · [English](development.en.md)

В этом документе собраны команды для локальной разработки, сборки desktop-приложения и подготовки релиза. Пользовательская установка и подключение к OBS описаны в [README](../README.md).

## Требования

- **Go 1.27.5+** — версия зафиксирована в [`go.mod`](../go.mod).
- **Node.js 24+** — нужен для сборки React-админки и frontend-проверок; установленному приложению Node не нужен.
- [Task](https://taskfile.dev/) — рекомендуется для полного dev-цикла.
- [Wails v2](https://wails.io/) — нужен только для сборки desktop-приложения.

Статика админки, OBS dock и overlay встроена в бинарник. При локальной разработке её можно подменить файлами из `web/`.

Админка находится в `web/admin/src/` (React, TypeScript, hash-router). `npm run build` создаёт `web/admin/dist/`; **выполняйте его до прямой сборки Go**. Результат встраивается в бинарник, исходники и тесты не раздаются. Режим `-web ./web` также читает собранную админку из `dist/`; после правок нужна повторная сборка. OBS overlay/dock остаются статическими HTML/CSS/JS. `wails build`, Task и CI собирают frontend автоматически.

Playwright запускает отдельный Go-сервер с временными config/SQLite для каждого теста. Пользовательские данные не затрагиваются. Распределение рисков между unit/e2e, браузерная матрица и правила визуальных эталонов описаны в [стратегии e2e](e2e-testing.md). Для disk mode: `COMM_RELAY_E2E_DISK=1 npm run test:e2e`. Отчёт: `playwright-report/index.html`.

## Основные проверки

Команда `npm run typecheck` запускает TypeScript 7 через npm-псевдоним `typescript-compiler`. Пакет `typescript` остаётся на версии 6 для совместимости с `typescript-eslint` 8.75.

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
go mod download
go build ./...
go test ./... -race
npx playwright install --with-deps chromium webkit
npm run test:e2e -- --project=chromium --project=webkit
```

Линтер Go как в CI:

```bash
go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0
golangci-lint run ./...
```

## Dev-сервер с live reload

Установите инструменты и запустите dev-стек:

```bash
task tools:install
task web:dev
```

`task web:dev` сначала собирает админку, затем запускает Go-сервер через Air и Vite с React Fast Refresh; интерфейс доступен по адресу `http://127.0.0.1:17878`. Рабочие данные лежат в `var/data/`. После остановки CommRelay в пустой каталог можно скопировать данные desktop-установки (`config.json`, базу и `overlay-assets`), выполните:

```bash
task data:sync
```

## Headless-сервер

Для backend, админки и overlay можно запустить сервер без desktop-оболочки:

```bash
go run ./cmd/comm-relay-server -web ./web
```

По умолчанию сервер слушает `127.0.0.1:17877` и создаёт `comm-relay.db` в рабочем каталоге.

| Флаг | Назначение |
|------|------------|
| `-web ./web` | Подменить встроенную статику файлами из репозитория |
| `-data-dir путь` | Каталог профиля. Для проверки другой ветки используйте отдельную копию. |
| `-secrets-dir путь` | Каталог секретов вне профиля с доступом только для службы. Имена файлов: llm-api-key, tts-api-key, proxy-password, youtube-client-secret, youtube-refresh-token. Для OAuth службе нужна запись. |
| `-secret-env llm-api-key=TEST_KEY` | Назначить переменную статическому ключу. В настройках провайдера привяжите ключ к сохранённому адресу. |
| `-config путь` | Использовать другой `config.json` |
| `-addr 127.0.0.1:порт` | Переопределить адрес из конфига |
| `-debug` | Включить подробные логи |

Сборка headless-бинарника:

| Система | Сборка | Запуск |
|---------|--------|--------|
| Windows | `go build -o comm-relay.exe ./cmd/comm-relay-server` | `.\comm-relay.exe -web .\web` |
| Linux / macOS | `go build -o comm-relay ./cmd/comm-relay-server` | `./comm-relay -web ./web` |

## Desktop-сборка (Wails)

Установите Wails CLI:

```bash
go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.2
```

Соберите приложение из корня репозитория:

```bash
cd cmd/comm-relay-desktop
wails build
```

Готовый бинарник появится в `cmd/comm-relay-desktop/build/bin/`.

### Windows

- Нужны **Go 1.27.5+** и **WebView2** (в Windows 11 обычно уже установлен).
- Дополнительные SDK для Wails не нужны.
- Проверка окружения: `wails doctor`.

### Linux

Для сборки desktop-приложения в Ubuntu, Debian или Linux Mint:

```bash
sudo apt update
sudo apt install build-essential pkg-config \
  libgtk-3-dev libwebkit2gtk-4.1-dev libayatana-appindicator3-dev
```

Если `libwebkit2gtk-4.1-dev` недоступен, установите эквивалент **WebKitGTK 4.1** из репозитория дистрибутива.

Источник **Browser** и **Custom Browser Docks** есть не во всех пакетах OBS из стандартных репозиториев. Для проверки overlay и dock используйте OBS из [официального PPA](https://obsproject.com/kb/linux-installation) или Flatpak с Flathub. На Wayland док-панели могут быть недоступны — при необходимости используйте сессию X11.

### macOS

- Нужны **Go 1.27.5+** и **Xcode Command Line Tools** (`xcode-select --install`).
- Сборка под текущую машину: `wails build`.
- Универсальная сборка как в CI: `wails build -platform darwin/universal`.
- Неподписанную локальную сборку открывайте через **Open** в контекстном меню Finder или из терминала.

## Основные URL

| URL | Назначение |
|-----|------------|
| `http://127.0.0.1:17877/` | Админка |
| `http://127.0.0.1:17877/dock/messages` | Журнал сообщений в OBS |
| `http://127.0.0.1:17877/overlay` | OBS Browser Source: чат |
| `http://127.0.0.1:17877/overlay/leaderboard` | OBS Browser Source: лидерборд |
| `http://127.0.0.1:17877/overlay/alert` | OBS Browser Source: баннеры и звук |
| `http://127.0.0.1:17877/health` | Health check |
| `ws://127.0.0.1:17877/ws` | WebSocket с событиями |

Архитектура и правила репозитория описаны в [`AGENTS.md`](../AGENTS.md), продуктовый контекст — в [`concept.md`](concept.md), следующий горизонт — в [`roadmap.md`](roadmap.md).

## Релизы

Workflow [`.github/workflows/release.yml`](../.github/workflows/release.yml) проверяет проект и собирает desktop-архивы для Windows, macOS и Linux при публикации тега `v*.*.*` или ручном запуске.

Перед релизом добавьте пользовательские изменения в `## [Unreleased]` файла [`CHANGELOG.md`](../CHANGELOG.md). При публикации workflow:

1. проверит, что в `[Unreleased]` есть записи;
2. перенесёт их в секцию версии с датой;
3. создаст пустую секцию `[Unreleased]`;
4. закоммитит обновлённый changelog в `main`;
5. использует текст секции версии для GitHub Release.

Пример:

```bash
git tag v0.6.0
git push origin v0.6.0
```

Если секция версии уже существует, workflow не дублирует её.
