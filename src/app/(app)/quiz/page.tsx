import { redirect } from "next/navigation";
import { QuizClient } from "@/components/quiz/quiz-client";
import { listUserWords } from "@/lib/data/vocabulary-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function QuizPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const words = await listUserWords(supabase, user.id);

  return <QuizClient initialWords={words} />;
}
