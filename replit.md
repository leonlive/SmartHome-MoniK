# Алисия — Умен Домашен Асистент

## Общ преглед

Пълен прототип на умен домашен асистент **Алисия** на български език, съвместим с Tuya устройства. Работи в онлайн режим (Tuya Cloud API) и офлайн/локален режим (директна LAN комуникация без интернет).

## Стек

- **Monorepo**: pnpm workspaces
- **Node.js**: 24
- **Package manager**: pnpm
- **TypeScript**: 5.9
- **Frontend**: React + Vite + TailwindCSS + shadcn/ui + framer-motion
- **Backend**: Express 5 API сървър
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod
- **API codegen**: Orval (от OpenAPI спецификация)
- **Tuya**: Локален протокол v3.3 (AES-128 криптиране) + Cloud API ready

## Структура

```text
artifacts/
├── alicia-bg/          # React frontend (Алисия UI)
│   ├── src/pages/      # Dashboard, Devices, Automations, Assistant, Settings
│   └── public/images/  # Алисия аватар и фон
├── api-server/         # Express API сървър
│   └── src/
│       ├── routes/     # devices, automations, settings, voice, health
│       └── lib/        # tuya-local.ts, voice-parser.ts
├── mockup-sandbox/     # Canvas прототипиране
lib/
├── api-spec/           # OpenAPI 3.1 спецификация (openapi.yaml)
├── api-client-react/   # React Query hooks (генерирани)
├── api-zod/            # Zod схеми (генерирани)
└── db/                 # Drizzle schema: devices, automations, settings
scripts/
└── src/seed-alicia.ts  # Demo данни
```

## Функционалност

### 1. Dashboard (Начало)
- Статистики: брой устройства, автоматизации, мрежов статус
- Бързи контроли за устройствата
- Достъп до Алисия Асистент

### 2. Устройства
Поддържани типове Tuya устройства:
- `switch` — ключове
- `relay` — релета
- `light` — крушки/лампи  
- `rgb_light` — RGB светлини
- `dimmer` — диммери
- `socket` — контакти
- `curtain` — завеси/щори
- `thermostat` — термостати
- `temperature_sensor` — сензор температура/влажност
- `motion_sensor` — сензор движение
- `door_sensor` — сензор врата
- `smoke_detector` — пожарен детектор
- `fan` — вентилатори
- `ir_remote` — IR дистанционни

### 3. Автоматизации
CRUD правила с:
- Тригери: по час, при смяна на устройство, изгрев/залез
- Условия: сравнение на стойности
- Действия: команди към устройства с optional забавяне

### 4. Алисия Асистент
- Текстов чат интерфейс
- Гласов вход (Web Speech API)
- Парсване на команди на БЪЛГАРСКИ
- Примери: "включи светлините в хола", "изключи всичко в спалнята"

### 5. Настройки
- Tuya Cloud API ключове (Client ID/Secret, регион)
- Мрежов режим: Автоматичен / Строго Локален / Само Облак
- Локална мрежа subnet
- Конфигурация на асистента

## Tuya Local Protocol

Директна локална комуникация:
- TCP порт 6668
- AES-128 ECB криптиране с MD5 ключ
- Протокол v3.3
- Без интернет — само локална мрежа

За всяко устройство се задават: `localIp`, `localKey`, `tuyaDeviceId`

## API Endpoints

```
GET  /api/devices              — Списък устройства
POST /api/devices              — Добавяне
GET  /api/devices/:id          — Детайли
PUT  /api/devices/:id          — Обновяване
DEL  /api/devices/:id          — Изтриване
POST /api/devices/:id/command  — Изпращане на команда
GET  /api/devices/:id/status   — Статус (с Tuya Local polling)

GET  /api/automations          — Списък
POST /api/automations          — Създаване
PUT  /api/automations/:id      — Обновяване
DEL  /api/automations/:id      — Изтриване

GET  /api/settings             — Настройки
PUT  /api/settings             — Запазване

POST /api/voice-command        — Обработка на команда на БГ
```

## Команди

```bash
# Dev сървъри
pnpm --filter @workspace/alicia-bg run dev
pnpm --filter @workspace/api-server run dev

# Database
pnpm --filter @workspace/db run push

# Codegen (след промяна на openapi.yaml)
pnpm --filter @workspace/api-spec run codegen

# Seed demo данни
pnpm --filter @workspace/scripts run seed-alicia
```
