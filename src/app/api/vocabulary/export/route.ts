import { NextResponse } from "next/server";
import { jsonError, requireApiUser } from "@/lib/api/route-helpers";
import { serializeVocabularyToCsv } from "@/lib/csv/vocab-csv";
import { listUserWords } from "@/lib/data/vocabulary-service";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "csv" ? "csv" : "json";

  try {
    const words = await listUserWords(auth.supabase, auth.user.id);

    if (format === "csv") {
      const csv = serializeVocabularyToCsv(words);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="memorya-vocabulary-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: "MEMORYA",
        profile: auth.profile,
        totalWords: words.length,
        words,
      },
      null,
      2,
    );

    return new NextResponse(payload, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="memorya-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to export vocabulary.",
      500,
    );
  }
}
