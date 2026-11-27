import { redirect } from "next/navigation";
import { WelcomeView } from "@/components/welcome/welcome-view";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (hasServerSupabaseEnv()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        redirect("/dashboard");
      }
    } catch {
      // Fall through to public welcome page if session check fails
    }
  }

  return <WelcomeView isAuthenticated={false} />;
}
