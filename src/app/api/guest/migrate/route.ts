import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { GUEST_COOKIE_NAME, verifyGuestToken } from "@/lib/auth/guest";
import {
  clearGuestCookieOnResponse,
  deleteGuestSnapshotFromDb,
  loadGuestSnapshotFromDb,
  sanitizeGuestSnapshot,
} from "@/lib/auth/guest-server";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import {
  createUserDictionary,
  createWordsBatchForUser,
} from "@/lib/data/vocabulary-service";
import { readGrammarProgressFromUser } from "@/lib/grammar/progress";
import type {
  GrammarTopicProgress,
  SourceDictionary,
  WordBundle,
  WordSourceType,
} from "@/types/database";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const cookieStore = await cookies();
  const guestToken = await verifyGuestToken(
    cookieStore.get(GUEST_COOKIE_NAME)?.value,
  );

  let rawBody: Record<string, unknown> = {};
  try {
    rawBody = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  } catch {
    rawBody = {};
  }

  let guestDictionaries: SourceDictionary[] = Array.isArray(rawBody.dictionaries)
    ? (rawBody.dictionaries as SourceDictionary[])
    : [];
  let guestWords: WordBundle[] = Array.isArray(rawBody.words)
    ? (rawBody.words as WordBundle[])
    : [];
  let guestGrammar: Record<string, GrammarTopicProgress> =
    rawBody.grammarProgress &&
    typeof rawBody.grammarProgress === "object" &&
    !Array.isArray(rawBody.grammarProgress)
      ? (rawBody.grammarProgress as Record<string, GrammarTopicProgress>)
      : {};

  if (guestToken && guestWords.length === 0 && guestDictionaries.length === 0) {
    const dbLoad = await loadGuestSnapshotFromDb(auth.supabase, guestToken);
    if (dbLoad.status === "ok") {
      const sanitized = sanitizeGuestSnapshot(dbLoad.snapshot, guestToken.id);
      guestDictionaries = sanitized.dictionaries;
      guestWords = sanitized.words;
      guestGrammar = sanitized.grammarProgress;
    }
  }

  let migratedDictionaries = 0;
  let migratedWords = 0;
  let mergedGrammarTopics = 0;

  try {
    // 1. Recreate custom source dictionaries and map old guest IDs -> permanent IDs
    const dictIdMap = new Map<string, string>();
    for (const dict of guestDictionaries.slice(0, 50)) {
      if (!dict || typeof dict.title !== "string" || !dict.title.trim()) continue;
      const created = await createUserDictionary(auth.supabase, auth.user.id, {
        title: dict.title.trim(),
        sourceType: (dict.source_type as WordSourceType) || "user",
        cefrLevel: dict.cefr_level ?? null,
      });
      dictIdMap.set(dict.id, created.id);
      migratedDictionaries += 1;
    }

    // 2. Group guest words by (source_type, mapped unit_id) and import cleanly
    const grouped = new Map<string, { sourceType: WordSourceType; unitId: string | null; items: WordBundle[] }>();
    for (const w of guestWords.slice(0, 1500)) {
      if (!w || typeof w.word !== "string" || !w.word.trim()) continue;
      const sourceType: WordSourceType = w.source_type || "user";
      const mappedUnitId = w.unit_id ? dictIdMap.get(w.unit_id) ?? null : null;
      const key = `${sourceType}::${mappedUnitId ?? ""}`;
      const existingGroup = grouped.get(key);
      if (existingGroup) {
        existingGroup.items.push(w);
      } else {
        grouped.set(key, { sourceType, unitId: mappedUnitId, items: [w] });
      }
    }

    for (const group of grouped.values()) {
      const res = await createWordsBatchForUser(
        auth.supabase,
        auth.user.id,
        group.items.map((item) => ({
          word: item.word,
          lemma: item.lemma || item.word,
          ipa: item.ipa ?? null,
          partOfSpeech: item.part_of_speech || "noun",
          cefrLevel: item.cefr_level || "B1",
          englishDefinition: item.english_definition || item.word,
          uzbekTranslation: item.uzbek_translation || item.word,
          russianTranslation: item.russian_translation || item.word,
          usageNotes: item.usage_notes ?? null,
          commonMistakes: item.common_mistakes ?? null,
          exampleSentence: item.examples?.[0]?.english_sentence,
          exampleUzbek: item.examples?.[0]?.uzbek_translation,
          exampleRussian: item.examples?.[0]?.russian_translation,
        })),
        {
          sourceType: group.sourceType,
          unitId: group.unitId,
        },
      );
      migratedWords += res.savedWords.length;
    }

    // 3. Merge guest grammar progress into permanent user metadata
    const existingGrammar = readGrammarProgressFromUser(auth.user);
    const mergedGrammar: Record<string, GrammarTopicProgress> = { ...existingGrammar };
    for (const [slug, guestItem] of Object.entries(guestGrammar)) {
      if (!guestItem || typeof guestItem !== "object") continue;
      const prev = mergedGrammar[slug];
      if (!prev) {
        mergedGrammar[slug] = guestItem;
        mergedGrammarTopics += 1;
      } else {
        mergedGrammar[slug] = {
          ...prev,
          completed: prev.completed || Boolean(guestItem.completed),
          bestScorePct: Math.max(prev.bestScorePct, Number(guestItem.bestScorePct ?? 0)),
          attempts: prev.attempts + Number(guestItem.attempts ?? 0),
          lastPracticedAt:
            String(guestItem.lastPracticedAt ?? "") > prev.lastPracticedAt
              ? String(guestItem.lastPracticedAt)
              : prev.lastPracticedAt,
        };
        mergedGrammarTopics += 1;
      }
    }

    if (Object.keys(guestGrammar).length > 0) {
      await auth.supabase.auth.updateUser({
        data: { grammar_progress: mergedGrammar },
      });
    }

    // 4. Clean up remote guest workspace row and clear cookie
    if (guestToken) {
      await deleteGuestSnapshotFromDb(auth.supabase, guestToken);
    }

    const response = NextResponse.json({
      ok: true,
      migratedDictionaries,
      migratedWords,
      mergedGrammarTopics,
    });
    clearGuestCookieOnResponse(response);
    return response;
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to migrate guest progress.",
      500,
    );
  }
}
