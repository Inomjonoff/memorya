"use client";

import React, { useState } from "react";
import { Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useAppContext } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { guestCreateWordsBatch } from "@/lib/auth/guest-client";
import { CSV_TEMPLATE_SAMPLE, parseVocabularyCsv } from "@/lib/csv/vocab-csv";
import type { SourceDictionary, WordSourceType } from "@/types/database";

export function CsvImportPanel({
  dictionaries = [],
  onImported,
}: {
  dictionaries?: SourceDictionary[];
  onImported: () => void;
}) {
  const { dict, isOnline, isGuest, profile } = useAppContext();
  const [sourceType, setSourceType] = useState<WordSourceType>("essential_4000");
  const [unitId, setUnitId] = useState("");
  const [fileName, setFileName] = useState("vocabulary.csv");
  const [csvText, setCsvText] = useState("");
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultSummary, setResultSummary] = useState<{
    insertedRows: number;
    skippedDuplicates: number;
    errorRows: number;
    errors: Array<{ row: number; word?: string; reason: string }>;
  } | null>(null);

  function handleDownloadTemplate() {
    const blob = new Blob([CSV_TEMPLATE_SAMPLE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "memorya-csv-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setCsvText(text);
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!csvText.trim() || (!isOnline && !isGuest)) return;
    setImporting(true);
    setErrorMsg(null);
    setResultSummary(null);

    try {
      if (isGuest) {
        const parsedCsv = parseVocabularyCsv(
          csvText,
          sourceType,
          profile?.default_cefr_level ?? "B1",
        );
        if (parsedCsv.validRows.length === 0) {
          setErrorMsg("No valid rows found in CSV.");
          return;
        }
        const batchRes = await guestCreateWordsBatch(
          parsedCsv.validRows.map((row) => ({
            word: row.data.word,
            lemma: row.data.word,
            ipa: row.data.ipa ?? null,
            part_of_speech: row.data.part_of_speech,
            cefr_level: row.data.cefr_level,
            english_definition: row.data.english_definition,
            uzbek_translation: row.data.uzbek_translation,
            russian_translation: row.data.russian_translation,
            examples: row.data.example_en
              ? [
                  {
                    english_sentence: row.data.example_en,
                    uzbek_translation: row.data.example_uz ?? "",
                    russian_translation: row.data.example_ru ?? "",
                  },
                ]
              : [],
          })),
          {
            sourceType,
            unitId: unitId || null,
            profile,
          },
        );
        setResultSummary({
          insertedRows: batchRes.savedCount,
          skippedDuplicates: batchRes.skippedDuplicates,
          errorRows: parsedCsv.errors.length,
          errors: parsedCsv.errors,
        });
        onImported();
        return;
      }

      const res = await fetch("/api/vocabulary/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName,
          csvText,
          defaultSource: sourceType,
          unitId: unitId || null,
        }),
      });
      const payload = (await res.json()) as {
        insertedRows?: number;
        skippedDuplicates?: number;
        errorRows?: number;
        errors?: Array<{ row: number; word?: string; reason: string }>;
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(payload.error || "CSV import failed.");
        return;
      }

      setResultSummary({
        insertedRows: payload.insertedRows ?? 0,
        skippedDuplicates: payload.skippedDuplicates ?? 0,
        errorRows: payload.errorRows ?? 0,
        errors: payload.errors ?? [],
      });
      onImported();
    } catch {
      setErrorMsg("Network error while importing CSV.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-[#1f6e6c]" />
              <span>{dict.vocabulary.importCsv}</span>
            </CardTitle>
            <CardDescription>
              Import your own CEFR A1–C2 or licensed 4000 Essential English Words CSV dataset (book_number, unit_number supported).
            </CardDescription>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleDownloadTemplate}>
            <Download className="h-4 w-4" />
            <span>CSV Template</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <form onSubmit={(e) => void handleImport(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Default dataset source
              </label>
              <Select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as WordSourceType)}
              >
                <option value="essential_4000">{dict.vocabulary.sources.essential_4000}</option>
                <option value="cefr">{dict.vocabulary.sources.cefr}</option>
                <option value="user">{dict.vocabulary.sources.user}</option>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]" htmlFor="csvFileInput">
                Select CSV file
              </label>
              <input
                id="csvFileInput"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => void handleFileSelect(e)}
                className="block w-full min-h-11 rounded-xl border border-[#d3cab9] bg-white px-3 py-2 text-sm text-[#142130] file:mr-3 file:rounded-lg file:border-0 file:bg-[#f2efe8] file:px-3 file:py-1 file:text-xs file:font-medium"
              />
            </div>
          </div>

          {dictionaries.length > 0 && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#556372]">
                Target source dictionary (optional)
              </label>
              <Select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
              >
                <option value="">— Use CSV unit columns / default —</option>
                {dictionaries.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({d.word_count})
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#556372]">
              Or paste CSV content
            </label>
            <Textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="word,part_of_speech,cefr_level,english_definition,uzbek_translation,russian_translation..."
              className="font-mono text-xs"
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#ebc2bf] bg-[#fae9e8] p-3 text-xs text-[#8f2e29]">
              {errorMsg}
            </div>
          )}

          {resultSummary && (
            <div className="rounded-xl border border-[#bfe0dd] bg-[#e6f2f1] p-3.5 text-xs text-[#134a49] space-y-1.5">
              <p className="font-semibold">
                Import completed: {resultSummary.insertedRows} added ·{" "}
                {resultSummary.skippedDuplicates} duplicates skipped ·{" "}
                {resultSummary.errorRows} errors
              </p>
              {resultSummary.errors.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[#8f2e29]">
                  {resultSummary.errors.slice(0, 6).map((err, i) => (
                    <li key={i}>
                      Row {err.row} ({err.word ?? "—"}): {err.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={(!isOnline && !isGuest) || importing || !csvText.trim()}
          >
            {importing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Importing...</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                <span>{dict.vocabulary.importCsv}</span>
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
