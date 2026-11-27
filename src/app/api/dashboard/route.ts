import { NextResponse } from "next/server";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { getDashboardAndAnalytics } from "@/lib/data/vocabulary-service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const data = await getDashboardAndAnalytics(
      auth.supabase,
      auth.user.id,
      auth.profile,
    );
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to compute dashboard metrics.",
      500,
    );
  }
}
