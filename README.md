# MEMORYA — Learn. Remember. Evolve.

**MEMORYA** is a personal, mobile-first AI-powered English vocabulary learning platform built with Next.js App Router, TypeScript, Tailwind CSS, Supabase (PostgreSQL + Auth + RLS), Google Gemini (`@google/genai`), `ts-fsrs` spaced repetition, IndexedDB offline persistence, and iPhone PWA support.

---

## Core Capabilities

- **Modern Academic UI & Uzbek-first Experience**: Warm alabaster aesthetic (`Newsreader`, `Plus Jakarta Sans`, `JetBrains Mono`), default **Uzbek** interface with live **English** and **Russian** switching, iPhone bottom navigation with safe-area support and ≥ 44px touch targets.
- **Vocabulary Management**: Manual entry for words & phrases, search and multi-axis filters (CEFR A1–C2, Source, Learning Status), duplicate detection, edit & delete with confirmation, detailed lexicon cards, and CSV import/export (including `book_number` and `unit_number` for user-supplied 4000 Essential English Words datasets).
- **Gemini AI Word Analyzer (Preview & Approve)**: Analyzes any English word or phrase server-side into structured JSON validated by Zod (IPA, POS, CEFR + confidence calibration, English definition, Uzbek & Russian translations, 3 trilingual examples, word family, synonyms, antonyms, collocations, usage notes, common mistakes, and polysemous senses). **Never auto-saves without explicit user approval.**
- **AI Vocabulary Discovery**: Suggests tailored next words grounded in your known/learning/weak vocabulary while excluding words already in your library. Supports Accept, Save for Later, and Reject.
- **Learning & FSRS Spaced Repetition**: Resumable learning sessions (default 50 words/day target, chunkable into 10/15/25/50), plus FSRS-6 review scheduling (`Again`, `Hard`, `Good`, `Easy`) with real interval previews.
- **8-Format Quiz Engine**: `en_to_uz`, `en_to_ru`, `translation_to_en`, `multiple_choice`, `fill_missing_word`, `type_english`, `match_definitions`, and `context_completion` — all feeding directly into FSRS review logs and daily statistics.
- **Analytics & Real Progress Tracking**: Daily/weekly/monthly charts, cumulative vocabulary growth, CEFR mastery breakdown, quiz accuracy, weakest vocabulary groups, and review history — strictly computed from real database records (no mock metrics).
- **Offline PWA Mode**: Installable on iPhone via Safari *Add to Home Screen*, caches the app shell via `/sw.js`, stores downloaded vocabulary and pending reviews/quizzes/sessions in IndexedDB, preserves offline AI input drafts, and deduplicates sync retries with idempotency UUID keys.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, `src/proxy.ts`) + React 19 + TypeScript (strict mode)
- **Styling**: Tailwind CSS v4 + Radix Dialog + CVA + Lucide Icons
- **Database & Auth**: Supabase PostgreSQL + `@supabase/ssr` + Row Level Security
- **AI**: Google Gemini API (`@google/genai`) + Zod v4 structured output validation
- **Spaced Repetition**: `ts-fsrs` (FSRS-6)
- **Charts**: Recharts
- **Offline**: `idb` (IndexedDB) + Service Worker + Web App Manifest
- **Testing**: Vitest

---

## 1. Local Installation

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable | Visibility | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase Project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Your Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Supabase service role key (never prefix with `NEXT_PUBLIC_`) |
| `GEMINI_API_KEY` | **Server-only** | Google AI Studio API key |
| `GEMINI_MODEL` | **Server-only** | Gemini model ID (default: `gemini-3.5-flash-lite`) |
| `GEMINI_TTS_MODEL` | **Server-only** | Optional Gemini native TTS model (default: `gemini-2.5-flash-preview-tts`) |
| `NEXT_PUBLIC_SITE_URL` | Public | `http://localhost:3000` locally or your production Vercel URL |

Run locally:

```bash
npm run dev
```

Run quality checks & tests:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## 2. Supabase Setup & Migrations

1. Create a new project in [Supabase](https://supabase.com/dashboard).
2. Run the SQL migrations in order via the **Supabase SQL Editor** (or `supabase db push` with the Supabase CLI):
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_seed_cefr_levels.sql`
3. Verify **Authentication → Providers → Email** is enabled.
4. **Lock down to single-owner private use**:
   - Sign up once on `/login` using the **Owner Setup** tab (or create your user inside Supabase Authentication → Users).
   - Then in Supabase Dashboard → **Authentication → Sign In / Providers**, disable **"Allow new users to sign up"** so nobody else can create accounts.
   - All 13 tables in `public` enforce Row Level Security scoped strictly to `auth.uid()`.
5. Under **Authentication → URL Configuration**, add your local and production callback URLs:
   - `http://localhost:3000/auth/callback`
   - `https://<your-vercel-domain>/auth/callback`
6. **Optional — Enable Google & Apple Sign-In**:
   - In Supabase Dashboard → **Authentication → Providers**, enable **Google** (Google Cloud OAuth Web Client ID/Secret) and/or **Apple** (Apple Developer Services ID & Secret Key).
   - Register `https://<your-project-ref>.supabase.co/auth/v1/callback` as the Authorized Redirect URI in both Google Cloud Console and Apple Developer Portal.

---

## 3. Google Gemini API Setup

1. Visit [Google AI Studio](https://aistudio.google.com/apikey) and generate an API key.
2. Add `GEMINI_API_KEY` to `.env.local` (and Vercel Environment Variables).
3. Optionally configure `GEMINI_MODEL` (defaults to `gemini-3.8-flash`; supports `gemini-4-hydrogen`, `gemini-3.5-flash-lite`, `gemini-4-neon`, etc.).
4. The key is read exclusively inside server-side API routes (`/api/ai/analyze` and `/api/ai/recommendations`) and is never sent to the browser.

---

## 4. Vercel Deployment

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Add all environment variables from `.env.example` in **Vercel → Project Settings → Environment Variables** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `NEXT_PUBLIC_SITE_URL`).
4. Deploy (`next build`).
5. Update Supabase **Authentication → URL Configuration → Site URL** and **Redirect URLs** with your Vercel HTTPS domain.

---

## 5. iPhone Installation (PWA)

1. Open your deployed HTTPS MEMORYA URL in **Safari** on iPhone.
2. Tap the **Share** icon (`Share` button at the bottom bar).
3. Scroll and tap **Add to Home Screen** (*Ekran boshiga qo'shish*).
4. Launch MEMORYA from the Home Screen icon — it opens in standalone mode with safe-area padding, bottom navigation, and offline vocabulary/review access.
