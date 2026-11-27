"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="mx-auto max-w-lg border-[#ebc2bf]">
      <CardContent className="p-6 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fae9e8] text-[#b4433d]">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h2 className="font-serif text-2xl font-semibold text-[#142130]">
            Something went wrong
          </h2>
          <p className="text-sm text-[#556372]">
            {error.message || "Unable to load this section right now."}
          </p>
        </div>
        <div className="flex justify-center gap-2.5">
          <Button type="button" variant="primary" onClick={reset}>
            <RotateCcw className="h-4 w-4" />
            <span>Retry</span>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Dashboard</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
