"use client";

import Link from "next/link";
import { LockKeyhole, Sparkles } from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";

export function GuestAiNotice({ featureName }: { featureName?: string }) {
  const { language } = useAppContext();

  const copy =
    language === "uz"
      ? {
          title: featureName
            ? `${featureName} — bepul hisob bilan ochiladi`
            : "EmirAI funksiyalari bepul hisob orqali ishlaydi",
          body: "Mehmon rejimida so'z qo'shish, jadval o'rganish, FSRS takrorlash va grammatika testlari to'liq ishlaydi. EmirAI tahlili, jonli suhbat va doimiy saqlash uchun bepul hisob oching — hozirgi barcha natijalaringiz o'chib ketmaydi.",
          cta: "Hisob yaratish (Ma'lumotni saqlash)",
        }
      : language === "ru"
        ? {
            title: featureName
              ? `${featureName} — доступно после создания аккаунта`
              : "Функции EmirAI открываются с бесплатным аккаунтом",
            body: "В гостевом режиме доступны словари, таблицы, FSRS-повторения и тесты. Создайте бесплатный аккаунт для работы с EmirAI и постоянного хранения — весь ваш гостевой прогресс перенесётся автоматически.",
            cta: "Создать аккаунт и сохранить данные",
          }
        : {
            title: featureName
              ? `${featureName} unlocks with a free account`
              : "EmirAI tools unlock with a free account",
            body: "In guest mode you can freely add words, study tables, run FSRS reviews, and take grammar quizzes. Create a free account for EmirAI tools and permanent sync — all your guest progress transfers automatically.",
            cta: "Create free account (Save progress)",
          };

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 border border-amber-200 shadow-2xs">
          <LockKeyhole className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <span>{copy.title}</span>
          </p>
          <p className="text-xs leading-relaxed text-amber-900/80 max-w-2xl">
            {copy.body}
          </p>
        </div>
      </div>

      <Button asChild variant="primary" size="sm" className="shrink-0">
        <Link href="/login?upgrade=guest">{copy.cta}</Link>
      </Button>
    </div>
  );
}
