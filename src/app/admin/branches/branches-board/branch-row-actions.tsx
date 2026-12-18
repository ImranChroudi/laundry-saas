"use client";

import {
  Banknote,
  Eye,
  Pencil,
  Power,
  RotateCcw,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { adjustCashAction } from "@/actions/branch-operations";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { BranchRow } from "./types";

/** Per-row `•••` menu: details, edit, activate/deactivate, cash, delete. */
export function BranchRowActions({
  dict,
  branch,
  onEdit,
  onToggle,
  onDelete,
  onRestore,
}: {
  dict: Dict;
  branch: BranchRow;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  const [cashOpen, setCashOpen] = useState(false);
  const [cashAmount, setCashAmount] = useState("");
  const [cashNote, setCashNote] = useState("");
  const [cashSubtract, setCashSubtract] = useState(false);
  const [cashPending, setCashPending] = useState(false);
  const router = useRouter();

  const handleAdjustCash = async () => {
    const amount = Number(cashAmount);
    if (!amount || amount <= 0) {
      toast.error("Invalid amount");
      return;
    }
    setCashPending(true);
    const result = await adjustCashAction({
      branch_id: branch.id,
      amount,
      subtract: cashSubtract,
      note: cashNote || undefined,
    });
    setCashPending(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Cash adjusted successfully");
    setCashOpen(false);
    setCashAmount("");
    setCashNote("");
    setCashSubtract(false);
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={dict.branches.actions}>
          {branch.is_deleted ? (
            <RotateCcw />
          ) : (
            <span className="text-muted-foreground text-sm">•••</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{branch.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/admin/branches/${branch.id}`}>
            <Eye />
            {dict.common.details}
          </Link>
        </DropdownMenuItem>
        {branch.is_deleted ? (
          <DropdownMenuItem onClick={onRestore}>
            <RotateCcw />
            {dict.branches.restore}
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              {dict.branches.edit}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onToggle}>
              <Power />
              {branch.is_active
                ? dict.branches.deactivate
                : dict.branches.activate}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setCashOpen(true)}>
              <Banknote />
              {dict.branchDetail.adjustCash}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2 />
              {dict.branches.delete}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
