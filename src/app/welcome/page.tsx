import { WelcomeView } from "@/components/welcome/welcome-view";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function WelcomePage() {
  let isAuthenticated = false;

  if (hasServerSupabaseEnv()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      isAuthenticated = Boolean(user);
    } catch {
      isAuthenticated = false;
    }
  }

  return <WelcomeView isAuthenticated={isAuthenticated} />;
}
