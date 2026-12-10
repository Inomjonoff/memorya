"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Mic,
  PhoneCall,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  Wand2,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Badge, CefrBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GuestAiNotice } from "@/components/ui/guest-ai-notice";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { SpeakButton } from "@/components/ui/speak-button";
import type { CefrLevelCode, InterfaceLanguage } from "@/types/database";

type InstructorMode =
  | "daily_roleplay"
  | "ielts_speaking"
  | "grammar_coach"
  | "vocab_trainer";

interface RubricScores {
  fluency: number;
  lexical: number;
  grammar: number;
  clarity: number;
}

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  quickTip?: string;
  correctedSentence?: string;
  upgradedPhrases?: string[];
  rubricScores?: RubricScores;
}

const CEFR_LEVELS: CefrLevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

const COPY: Record<
  InterfaceLanguage,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    voiceStageTitle: string;
    voiceStageDesc: string;
    voiceSoonBadge: string;
    voiceButtonLabel: string;
    voiceSoonToast: string;
    modes: Record<InstructorMode, { label: string; starter: string; greeting: string }>;
    scenarios: string[];
    placeholder: string;
    sendBtn: string;
    newChatBtn: string;
    rubricTitle: string;
    rubricSubtitle: string;
    rubricLabels: {
      fluency: string;
      lexical: string;
      grammar: string;
      clarity: string;
    };
    correctionLabel: string;
    tipLabel: string;
    upgradeLabel: string;
    quickLinksTitle: string;
    grammarLink: string;
    vocabLink: string;
  }
> = {
  uz: {
    eyebrow: "GoPrep uslubidagi jonli AI instruktor",
    title: "EmirAI Live — Shaxsiy Nutq va Grammatika Ustozingiz",
    subtitle:
      "Ingliz tilida jonli yozishib mashq qiling, xatolaringizga tezkor tuzatish oling va har bir javobni Neural ovozda tinglang.",
    voiceStageTitle: "Real-Time Ovozli Qo'ng'iroq (EmirAI Voice Live)",
    voiceStageDesc:
      "Mikrofon orqali to'g'ridan-to'g'ri jonli suhbatlashish xonasi hozir tayyorlanmoqda. Hozircha matn orqali suhbatlashing va EmirAI ovozli javoblarini eshiting!",
    voiceSoonBadge: "Tez orada",
    voiceButtonLabel: "Ovozli suhbatni boshlash",
    voiceSoonToast:
      "Real-time mikrofon qo'ng'irog'i tez orada qo'shiladi! Hozircha matn chat orqali mashq qilib, javoblarni audio tugma bilan tinglashingiz mumkin.",
    modes: {
      daily_roleplay: {
        label: "Kundalik suhbat",
        starter: "Hi! I'd like to practice ordering coffee and asking for directions.",
        greeting:
          "Salom! I'm EmirAI, your speaking partner. What everyday situation shall we practice today — ordering at a café, a job interview, or travel?",
      },
      ielts_speaking: {
        label: "IELTS Speaking",
        starter: "Let's simulate IELTS Speaking Part 1 about hometown and daily habits.",
        greeting:
          "Welcome to your IELTS Speaking room! Let's start with Part 1: Could you tell me a little about the city or town where you live now?",
      },
      grammar_coach: {
        label: "Grammatika ustozi",
        starter: "Can you check my conditionals: If I will have time, I visit Samarkand.",
        greeting:
          "Ready to sharpen your grammar! Write 1–2 sentences using any tense, conditional, or countable/uncountable noun — I'll spot and explain any slips.",
      },
      vocab_trainer: {
        label: "Lug'at amaliyoti",
        starter: "Give me 3 B2 collocations and challenge me to use them in sentences.",
        greeting:
          "Let's turn passive vocabulary into active speech! Tell me about your day or a movie you watched, and I'll suggest richer natural phrases.",
      },
    },
    scenarios: [
      "Job Interview",
      "IELTS Part 2 Cue Card",
      "Airport & Hotel Check-in",
      "Countable vs Uncountable Check",
    ],
    placeholder: "Ingliz tilida yozing (Enter bilan yuboring)...",
    sendBtn: "Yuborish",
    newChatBtn: "Yangi suhbat",
    rubricTitle: "Jonli baholash mezonlari",
    rubricSubtitle: "Har bir javobingizdan keyin 4 ta ko'rsatkich yangilanadi.",
    rubricLabels: {
      fluency: "Ravonlik va bog'liqlik",
      lexical: "So'z boyligi",
      grammar: "Grammatik aniqlik",
      clarity: "Fikr ravshanligi",
    },
    correctionLabel: "Tabiiyroq variant",
    tipLabel: "EmirAI maslahati",
    upgradeLabel: "Foydali iboralar",
    quickLinksTitle: "Parallel mashg'ulotlar",
    grammarLink: "A1–C2 Grammatika rejasi →",
    vocabLink: "Lug'at va Jadvallar →",
  },
  en: {
    eyebrow: "GoPrep-Style Interactive AI Tutor",
    title: "EmirAI Live — Conversational & Speaking Coach",
    subtitle:
      "Practice authentic English dialogues, get instant sentence upgrades and CEFR-calibrated feedback, and listen to every reply in Neural voice.",
    voiceStageTitle: "Real-Time Voice Call (EmirAI Voice Live)",
    voiceStageDesc:
      "Dedicated low-latency microphone & live audio tutor stage. Voice streaming launches here soon — meanwhile, chat live and play Neural TTS replies!",
    voiceSoonBadge: "Coming soon",
    voiceButtonLabel: "Start Live Voice Call",
    voiceSoonToast:
      "Real-time voice streaming via microphone is coming soon. Meanwhile, use the live chat box below and tap the speaker icon to hear EmirAI!",
    modes: {
      daily_roleplay: {
        label: "Daily Roleplay",
        starter: "Hi! Let's roleplay checking into a hotel after a long flight.",
        greeting:
          "Hi! I'm EmirAI Live, your English conversation coach. Which scenario would you like to roleplay first today?",
      },
      ielts_speaking: {
        label: "IELTS Speaking",
        starter: "Let's practice IELTS Speaking Part 3 about technology in education.",
        greeting:
          "Welcome to IELTS Speaking Coaching! Let's begin Part 1: What kind of work or study keeps you busiest right now?",
      },
      grammar_coach: {
        label: "Grammar Coach",
        starter: "Could you check my sentence: Although the rain, we went walking.",
        greeting:
          "Let's polish your grammar in context! Write a few sentences using any tense, conditional, or inversion and I'll give instant coaching.",
      },
      vocab_trainer: {
        label: "Vocab Drill",
        starter: "Challenge me to use three C1 expressions about productivity.",
        greeting:
          "Let's activate your vocabulary! Write a short paragraph on any topic and I'll suggest natural collocations to elevate it.",
      },
    },
    scenarios: [
      "Job Interview",
      "IELTS Part 2 Cue Card",
      "Airport & Hotel Check-in",
      "Countable vs Uncountable Check",
    ],
    placeholder: "Type in English to chat with EmirAI Live...",
    sendBtn: "Send",
    newChatBtn: "New Chat",
    rubricTitle: "Live Speaking & Writing Rubric",
    rubricSubtitle: "Updated automatically on every reply.",
    rubricLabels: {
      fluency: "Fluency & Coherence",
      lexical: "Lexical Resource",
      grammar: "Grammatical Range",
      clarity: "Natural Clarity",
    },
    correctionLabel: "Natural Upgrade",
    tipLabel: "Instructor Tip",
    upgradeLabel: "Phrases to Borrow",
    quickLinksTitle: "Quick Practice Links",
    grammarLink: "A1–C2 Grammar Plan →",
    vocabLink: "Vocabulary & Tables →",
  },
  ru: {
    eyebrow: "Интерактивный AI-наставник в стиле GoPrep",
    title: "EmirAI Live — Живой тренер по речи и грамматике",
    subtitle:
      "Тренируйте живой английский в диалогах, получайте моментальную правку ошибок и озвучивайте каждый ответ нейросетью.",
    voiceStageTitle: "Голосовой звонок в реальном времени (EmirAI Voice)",
    voiceStageDesc:
      "Комната для живого голосового диалога через микрофон уже подготовлена и скоро заработает. Пока общайтесь в чате и слушайте озвучку EmirAI!",
    voiceSoonBadge: "Скоро",
    voiceButtonLabel: "Начать голосовой звонок",
    voiceSoonToast:
      "Голосовой режим с микрофоном скоро появится! Сейчас тренируйтесь в живом чате ниже и слушайте ответы через кнопку звука.",
    modes: {
      daily_roleplay: {
        label: "Бытовой диалог",
        starter: "Hi! Let's practice booking a table at a restaurant for three people.",
        greeting:
          "Привет! Я EmirAI Live. Какую жизненную ситуацию разыграем сегодня — кафе, собеседование или поездку?",
      },
      ielts_speaking: {
        label: "IELTS Speaking",
        starter: "Let's simulate IELTS Speaking Part 1 about reading habits.",
        greeting:
          "Добро пожаловать на тренировку IELTS Speaking! Начнём с 1-й части: расскажите немного о своём городе или учёбе.",
      },
      grammar_coach: {
        label: "Грамматика",
        starter: "Check my grammar: I am living in Tashkent since three years.",
        greeting:
          "Давайте отточим грамматику в диалоге! Напишите пару предложений, а я подскажу точные правки и формулы.",
      },
      vocab_trainer: {
        label: "Активная лексика",
        starter: "Give me 3 B2 collocations to use about learning languages.",
        greeting:
          "Переведём слова из пассива в актив! Напишите короткий ответ на любую тему, а я предложу более естественные выражения.",
      },
    },
    scenarios: [
      "Job Interview",
      "IELTS Part 2 Cue Card",
      "Airport & Hotel Check-in",
      "Countable vs Uncountable Check",
    ],
    placeholder: "Напишите на английском для диалога с EmirAI...",
    sendBtn: "Отправить",
    newChatBtn: "Новый диалог",
    rubricTitle: "Критерии оценки речи",
    rubricSubtitle: "Обновляются после каждого вашего сообщения.",
    rubricLabels: {
      fluency: "Беглость и связность",
      lexical: "Словарный запас",
      grammar: "Грамматическая точность",
      clarity: "Ясность и естественность",
    },
    correctionLabel: "Более естественный вариант",
    tipLabel: "Совет EmirAI",
    upgradeLabel: "Полезные выражения",
    quickLinksTitle: "Быстрые переходы",
    grammarLink: "Уроки грамматики A1–C2 →",
    vocabLink: "Словарь и таблицы →",
  },
};

export function LiveInstructorClient() {
  const { language, profile, isOnline, isGuest } = useAppContext();
  const copy = COPY[language];

  const [mode, setMode] = useState<InstructorMode>("daily_roleplay");
  const [cefrLevel, setCefrLevel] = useState<CefrLevelCode>(
    profile?.default_cefr_level ?? "B1",
  );
  const [scenario, setScenario] = useState<string>("");
  const [messages, setMessages] = useState<ChatTurn[]>(() => [
    {
      id: "welcome-0",
      role: "assistant",
      content: COPY[language].modes.daily_roleplay.greeting,
    },
  ]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceToast, setVoiceToast] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const latestRubric: RubricScores = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.rubricScores) return messages[i]!.rubricScores!;
    }
    return { fluency: 72, lexical: 70, grammar: 74, clarity: 75 };
  }, [messages]);

  function resetSession(nextMode: InstructorMode) {
    setMode(nextMode);
    setErrorMsg(null);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: "assistant",
        content: copy.modes[nextMode].greeting,
      },
    ]);
  }

  async function sendTurn(textOverride?: string) {
    const clean = (textOverride ?? draft).trim();
    if (!clean || !isOnline || isGuest || sending) return;

    const userTurn: ChatTurn = {
      id: `user-${Date.now()}`,
      role: "user",
      content: clean,
    };

    const nextHistory = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userTurn]);
    if (!textOverride) setDraft("");
    setSending(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/ai/instructor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          cefrLevel,
          uiLanguage: language,
          scenario: scenario || undefined,
          userMessage: clean,
          history: nextHistory,
        }),
      });

      const payload = (await res.json()) as {
        reply?: string;
        quickTip?: string;
        correctedSentence?: string;
        upgradedPhrases?: string[];
        rubricScores?: RubricScores;
        error?: string;
      };

      if (!res.ok || !payload.reply) {
        setErrorMsg(payload.error || "EmirAI Live could not reply.");
        return;
      }

      const aiTurn: ChatTurn = {
        id: `ai-${Date.now()}`,
        role: "assistant",
        content: payload.reply,
        quickTip: payload.quickTip,
        correctedSentence: payload.correctedSentence,
        upgradedPhrases: payload.upgradedPhrases,
        rubricScores: payload.rubricScores,
      };

      setMessages((prev) => [...prev, aiTurn]);
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: "smooth",
        });
      });
    } catch {
      setErrorMsg("Network error while reaching EmirAI Live.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Page Hero */}
      <section className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600">
            <Sparkles className="h-4 w-4" />
            <span>{copy.eyebrow}</span>
          </p>
          <h1 className="font-serif text-3xl font-semibold text-slate-900">
            {copy.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{copy.subtitle}</p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => resetSession(mode)}
        >
          <RotateCcw className="h-4 w-4" />
          <span>{copy.newChatBtn}</span>
        </Button>
      </section>

      {/* GoPrep Live Voice Room Placeholder Stage */}
      {isGuest && <GuestAiNotice featureName="EmirAI Live" />}
      <Card className="border-indigo-200 bg-gradient-to-r from-indigo-50 via-indigo-50 to-slate-50">
        <CardContent className="p-4 sm:p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xs">
              <PhoneCall className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-sm sm:text-base text-slate-900">
                  {copy.voiceStageTitle}
                </h2>
                <Badge variant="ochre">{copy.voiceSoonBadge}</Badge>
                <Badge variant="teal">
                  <Volume2 className="mr-1 h-3 w-3" />
                  EmirAI HD TTS
                </Badge>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 max-w-2xl">
                {copy.voiceStageDesc}
              </p>
              {voiceToast && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                  {copy.voiceSoonToast}
                </p>
              )}
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            className="shrink-0"
            onClick={() => setVoiceToast((prev) => !prev)}
          >
            <Mic className="h-4 w-4 text-indigo-600" />
            <span>{copy.voiceButtonLabel}</span>
          </Button>
        </CardContent>
      </Card>

      {/* Controls: Mode Tabs & CEFR Band */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1 sm:grid-cols-4">
          {(Object.keys(copy.modes) as InstructorMode[]).map((mKey) => (
            <button
              key={mKey}
              type="button"
              onClick={() => resetSession(mKey)}
              className={`min-h-10 rounded-xl px-3 text-xs font-medium transition-colors cursor-pointer ${
                mode === mKey
                  ? "bg-white text-indigo-700 shadow-xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {copy.modes[mKey].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CEFR_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setCefrLevel(lvl)}
              className={`min-h-9 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                cefrLevel === lvl
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Workspace: Live Chat + 4-Criteria Rubric */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Live Chat Window */}
        <Card className="lg:col-span-8 flex flex-col">
          <CardHeader className="border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="h-4 w-4 text-indigo-600" />
                <span>{copy.modes[mode].label}</span>
                <CefrBadge level={cefrLevel} />
              </CardTitle>
              <div className="flex flex-wrap gap-1.5">
                {copy.scenarios.map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setScenario(scenario === sc ? "" : sc)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      scenario === sc
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            <div
              ref={scrollRef}
              className="max-h-[460px] space-y-3 overflow-y-auto pr-1"
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1.5 ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-900"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p>{msg.content}</p>
                      {msg.role === "assistant" && (
                        <SpeakButton text={msg.content} className="shrink-0" />
                      )}
                    </div>
                  </div>

                  {msg.role === "assistant" &&
                    (msg.correctedSentence ||
                      msg.quickTip ||
                      (msg.upgradedPhrases && msg.upgradedPhrases.length > 0)) && (
                      <div className="max-w-[88%] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs space-y-1.5">
                        {msg.correctedSentence && (
                          <p className="text-emerald-700">
                            <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                            <span className="font-semibold">
                              {copy.correctionLabel}:{" "}
                            </span>
                            {msg.correctedSentence}
                          </p>
                        )}
                        {msg.quickTip && (
                          <p className="text-slate-600">
                            <Wand2 className="mr-1 inline h-3.5 w-3.5 text-amber-600" />
                            <span className="font-semibold text-slate-900">
                              {copy.tipLabel}:{" "}
                            </span>
                            {msg.quickTip}
                          </p>
                        )}
                        {msg.upgradedPhrases && msg.upgradedPhrases.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-[11px] font-semibold text-indigo-600">
                              {copy.upgradeLabel}:
                            </span>
                            {msg.upgradedPhrases.map((phrase) => (
                              <Badge key={phrase} variant="teal">
                                {phrase}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                </div>
              ))}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Bot className="h-4 w-4 text-indigo-600 animate-pulse" />
                  <span>EmirAI Live...</span>
                </div>
              )}
            </div>

            {/* Quick starter prompt chip */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void sendTurn(copy.modes[mode].starter)}
                disabled={sending || !isOnline}
                className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
              >
                + {copy.modes[mode].starter}
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendTurn();
              }}
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <Textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendTurn();
                  }
                }}
                placeholder={copy.placeholder}
                className="flex-1"
              />
              <Button
                type="submit"
                variant="primary"
                disabled={!isOnline || sending || !draft.trim()}
                className="shrink-0 sm:h-12"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{copy.sendBtn}</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Right: 4-Criteria Rubric & Quick Links */}
        <div className="lg:col-span-4 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{copy.rubricTitle}</CardTitle>
              <CardDescription className="text-xs">
                {copy.rubricSubtitle}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              {(
                [
                  ["fluency", copy.rubricLabels.fluency],
                  ["lexical", copy.rubricLabels.lexical],
                  ["grammar", copy.rubricLabels.grammar],
                  ["clarity", copy.rubricLabels.clarity],
                ] as const
              ).map(([key, label]) => {
                const value = latestRubric[key];
                return (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-900">{label}</span>
                      <span className="font-mono font-semibold text-indigo-600">
                        {value}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                        style={{ width: `${value}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">{copy.quickLinksTitle}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Link
                href="/grammar"
                className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:border-indigo-600"
              >
                {copy.grammarLink}
              </Link>
              <Link
                href="/vocabulary?tab=tables"
                className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:border-indigo-600"
              >
                {copy.vocabLink}
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
