import type { QuizFormat, WordBundle } from "@/types/database";

export interface QuizQuestion {
  id: string;
  wordId: string;
  word: string;
  format: QuizFormat;
  prompt: string;
  helperText?: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface MatchPair {
  wordId: string;
  word: string;
  definition: string;
}

function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const current = copy[i];
    const target = copy[j];
    if (current !== undefined && target !== undefined) {
      copy[i] = target;
      copy[j] = current;
    }
  }
  return copy;
}

export function buildUniqueOptions(
  correctValue: string,
  distractorPool: string[],
  desiredCount = 4,
  rng: () => number = Math.random,
): string[] {
  const normalizedCorrect = correctValue.trim().toLowerCase();
  const seen = new Set<string>([normalizedCorrect]);
  const distractors: string[] = [];

  for (const candidate of shuffle(distractorPool, rng)) {
    const trimmed = candidate.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    distractors.push(trimmed);
    if (distractors.length >= desiredCount - 1) break;
  }

  return shuffle([correctValue.trim(), ...distractors], rng);
}

function maskWordInSentence(sentence: string, targetWord: string): string {
  const escaped = targetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`\\b${escaped}[a-z]*\\b`, "i");
  if (regex.test(sentence)) {
    return sentence.replace(regex, "______");
  }
  return `${sentence} (Target: ______)`;
}

export function generateQuizQuestions(
  words: WordBundle[],
  format: QuizFormat,
  questionCount = 8,
  rng: () => number = Math.random,
): QuizQuestion[] {
  if (words.length === 0) return [];

  const selected = shuffle(words, rng).slice(0, Math.min(questionCount, words.length));

  return selected.map((item, idx) => {
    const allUzbek = words.map((w) => w.uzbek_translation);
    const allRussian = words.map((w) => w.russian_translation);
    const allEnglish = words.map((w) => w.word);
    const allDefinitions = words.map((w) => w.english_definition);
    const firstExample = item.examples[0]?.english_sentence ?? "";

    switch (format) {
      case "en_to_uz": {
        const options = buildUniqueOptions(item.uzbek_translation, allUzbek, 4, rng);
        return {
          id: `${item.id}-${idx}`,
          wordId: item.id,
          word: item.word,
          format,
          prompt: item.word,
          helperText: item.ipa ?? item.part_of_speech,
          options,
          correctAnswer: item.uzbek_translation,
          explanation: `${item.word} (${item.part_of_speech}) = "${item.uzbek_translation}" — ${item.english_definition}`,
        };
      }
      case "en_to_ru": {
        const options = buildUniqueOptions(item.russian_translation, allRussian, 4, rng);
        return {
          id: `${item.id}-${idx}`,
          wordId: item.id,
          word: item.word,
          format,
          prompt: item.word,
          helperText: item.ipa ?? item.part_of_speech,
          options,
          correctAnswer: item.russian_translation,
          explanation: `${item.word} (${item.part_of_speech}) = "${item.russian_translation}" — ${item.english_definition}`,
        };
      }
      case "translation_to_en": {
        const options = buildUniqueOptions(item.word, allEnglish, 4, rng);
        return {
          id: `${item.id}-${idx}`,
          wordId: item.id,
          word: item.word,
          format,
          prompt: `${item.uzbek_translation} / ${item.russian_translation}`,
          helperText: item.part_of_speech,
          options,
          correctAnswer: item.word,
          explanation: `"${item.uzbek_translation}" (${item.russian_translation}) → ${item.word}: ${item.english_definition}`,
        };
      }
      case "multiple_choice": {
        const options = buildUniqueOptions(item.english_definition, allDefinitions, 4, rng);
        return {
          id: `${item.id}-${idx}`,
          wordId: item.id,
          word: item.word,
          format,
          prompt: item.word,
          helperText: `${item.cefr_level} · ${item.part_of_speech}`,
          options,
          correctAnswer: item.english_definition,
          explanation: `${item.word}: ${item.english_definition} (${item.uzbek_translation})`,
        };
      }
      case "fill_missing_word": {
        const sentence = firstExample
          ? maskWordInSentence(firstExample, item.word)
          : `Use the word meaning "${item.english_definition}": ______`;
        const options = buildUniqueOptions(item.word, allEnglish, 4, rng);
        return {
          id: `${item.id}-${idx}`,
          wordId: item.id,
          word: item.word,
          format,
          prompt: sentence,
          helperText: `${item.uzbek_translation} · ${item.part_of_speech}`,
          options,
          correctAnswer: item.word,
          explanation: `Missing word: "${item.word}" — ${firstExample || item.english_definition}`,
        };
      }
      case "type_english": {
        return {
          id: `${item.id}-${idx}`,
          wordId: item.id,
          word: item.word,
          format,
          prompt: `${item.uzbek_translation} / ${item.russian_translation}`,
          helperText: `${item.english_definition} (${item.part_of_speech})`,
          correctAnswer: item.word,
          explanation: `Correct spelling: "${item.word}" (${item.ipa ?? item.part_of_speech}).`,
        };
      }
      case "match_definitions": {
        const options = buildUniqueOptions(item.english_definition, allDefinitions, 4, rng);
        return {
          id: `${item.id}-${idx}`,
          wordId: item.id,
          word: item.word,
          format,
          prompt: item.word,
          helperText: item.part_of_speech,
          options,
          correctAnswer: item.english_definition,
          explanation: `${item.word} matches "${item.english_definition}".`,
        };
      }
      case "context_completion": {
        const contextSentence = firstExample
          ? maskWordInSentence(firstExample, item.word)
          : `In context (${item.part_of_speech}): "${item.english_definition}" → ______`;
        return {
          id: `${item.id}-${idx}`,
          wordId: item.id,
          word: item.word,
          format,
          prompt: contextSentence,
          helperText: `Meaning: ${item.english_definition}`,
          options: buildUniqueOptions(item.word, allEnglish, 4, rng),
          correctAnswer: item.word,
          explanation: `"${item.word}" fits best: ${firstExample || item.english_definition}`,
        };
      }
    }
  });
}

export function checkQuizAnswer(userAnswer: string, correctAnswer: string): boolean {
  return userAnswer.trim().toLowerCase() === correctAnswer.trim().toLowerCase();
}
