# AI-Powered Cattle Shorts App (CSV-Driven MVP)

This repository contains a runnable MVP with:
- `backend/`: Node.js + Express + Prisma + PostgreSQL + OpenAI-based CSV ingestion
- `mobile/`: Expo React Native app (TypeScript, Zustand, React Navigation, Reanimated, Expo Speech)

## 1) Backend Setup

### Prerequisites
- Node.js 20+
- PostgreSQL running locally or remotely

### Install
```bash
cd backend
npm install
```

### Environment
Create `backend/.env` from `backend/.env.example`:
```env
OPENAI_API_KEY=your_key
OPENAI_MODEL=gpt-4.1-mini
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/cattle_shorts
PORT=4000
CSV_FILE_PATH=/Users/anjali/Downloads/New_Query_2026_02_08_12_15am (1) (1).csv
AUTO_SEED=true
```

The ingestion service will also try these fallback paths automatically:
- `/mnt/data/New_Query_2026_02_08_12_15am (1) (1).csv`
- `/Users/anjali/Downloads/New_Query_2026_02_08_12_15am (1) (1).csv`

### Prisma
```bash
npm run prisma:generate
npm run prisma:push
```

### Run server
```bash
npm run dev
```

On startup, if `Problem` table is empty and `AUTO_SEED=true`, CSV ingestion runs automatically.

### Manual ingestion
```bash
npm run ingest -- --file="/Users/anjali/Downloads/New_Query_2026_02_08_12_15am (1) (1).csv"
```

Or trigger via API:
```bash
curl -X POST http://localhost:4000/admin/ingest \
  -H "Content-Type: application/json" \
  -d '{"filePath":"/Users/anjali/Downloads/New_Query_2026_02_08_12_15am (1) (1).csv"}'
```

### Backend APIs
- `GET /health`
- `GET /problems?page=1&limit=10&category=General&search=fever`
- `GET /problems/:id`
- `POST /problems/:id/like`
- `GET /search?q=milk`
- `POST /admin/ingest`

## 2) Mobile Setup

### Install
```bash
cd mobile
npm install
```

### Environment
Create `mobile/.env` from `mobile/.env.example`:
```env
EXPO_PUBLIC_API_URL=http://localhost:4000
```

If you run Android emulator, use:
```env
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000
```

### Run app
```bash
npm run start
```

## CSV Ingestion Behavior

The ingestion pipeline (`backend/src/services/csvIngestion.ts`) does the following:
- Reads and parses CSV rows
- Detects columns dynamically using aliases
- Validates required mapped fields with Zod
- Skips malformed rows with row-level logging
- Generates Hindi script JSON through OpenAI
- Retries AI up to 2 retries after failure (3 attempts total)
- Validates model output schema before saving
- Stores `Problem`, `Media`, and `Engagement`
- Prevents duplicates by a deterministic `sourceHash`
- Processes valid rows in batches of 5

## Audio Behavior (Mobile)

- Uses `expo-speech`
- Plays script sections in order (Hook -> Closing)
- Hindi voice selection when available
- Playback speed set to `0.9`
- Highlight active section while narration is playing

## Analytics Event Structure

Prepared events in backend/mobile services:
- `problem_viewed`
- `audio_played`
- `liked`
- `searched`

## Project Structure

```text
backend/
  prisma/
  src/
    controllers/
    routes/
    services/
    scripts/
    utils/

mobile/
  src/
    components/
    navigation/
    screens/
    services/
    store/
```
