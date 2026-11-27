import { NextResponse } from "next/server";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { profileUpdateSchema } from "@/lib/validation/schemas";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    profile: auth.profile,
    email: auth.user.email ?? null,
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Validation failed.", 400, parsed.error.flatten());
  }

  const { data, error } = await auth.supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", auth.user.id)
    .select("*")
    .single();

  if (error || !data) {
    return jsonError(error?.message || "Failed to update settings.", 500);
  }

  return NextResponse.json({ profile: data });
}
