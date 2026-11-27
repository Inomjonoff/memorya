import { redirect } from "next/navigation";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";

export default async function HomePage() {
  if (!hasServerSupabaseEnv()) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  redirect("/login");
}
