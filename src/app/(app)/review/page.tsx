import { redirect } from "next/navigation";
import { ReviewClient } from "@/components/study/review-client";
import {
  ensureUserProfile,
  listUserWords,
} from "@/lib/data/vocabulary-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await ensureUserProfile(supabase, user);
  const words = await listUserWords(supabase, user.id);

  return (
    <ReviewClient
      initialWords={words}
      reviewOrder={profile.review_order}
    />
  );
}
