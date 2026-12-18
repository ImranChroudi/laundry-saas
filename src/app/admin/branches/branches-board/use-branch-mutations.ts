"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

/**
 * Runs a branch action inside a transition, toasts the outcome and refreshes
 * the server data.
 */
export function useBranchMutations() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(
    op: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string
  ) {
    startTransition(async () => {
      const result = await op();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  return { pending, run };
}
