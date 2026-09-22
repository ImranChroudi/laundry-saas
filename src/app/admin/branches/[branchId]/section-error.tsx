"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";

/**
 * Per-operation error card with a retry button. Technical details are only
 * logged server-side (page.tsx) — never shown to the user.
 */
export function SectionError({
  message,
  retryLabel,
}: {
  message: string;
  retryLabel: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid place-items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-10 text-center">
      <TriangleAlert className="text-destructive size-8" />
      <p className="text-sm text-foreground">{message}</p>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        <RefreshCw className={pending ? "animate-spin" : undefined} />
        {retryLabel}
      </Button>
    </div>
  );
}