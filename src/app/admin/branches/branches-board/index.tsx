"use client";

import { Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import {
  restoreBranchAction,
  setBranchActiveAction,
  softDeleteBranchAction,
} from "@/actions/branches";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { canOperate } from "@/lib/auth/roles";

import { BranchFormDialog } from "../branch-form-dialog";
import { BranchesCards } from "./branches-cards";
import { BranchesEmptyState } from "./branches-empty-state";
import { BranchesPagination } from "./branches-pagination";
import { BranchesTable } from "./branches-table";
import { BranchesToolbar } from "./branches-toolbar";
import { DeleteBranchDialog } from "./delete-branch-dialog";
import { ToggleBranchDialog } from "./toggle-branch-dialog";
import type { BranchesBoardProps, BranchRow, BranchRowHandlers } from "./types";
import { useBranchDateFormatter } from "./use-branch-date-format";
import { useBranchList } from "./use-branch-list";
import { useBranchMutations } from "./use-branch-mutations";

/**
 * Branches board: one toolbar, a table on wide screens (cards on narrow ones),
 * pagination, and the dialogs that edit, toggle or delete a branch.
 */
export function BranchesBoard({
  dict,
  branches,
  initialError,
  userRole,
  state,
}: BranchesBoardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pending, run } = useBranchMutations();
  const {
    q,
    setQ,
    filter,
    setFilter,
    showDeleted,
    setShowDeleted,
    setPage,
    pageCount,
    safePage,
    visible,
  } = useBranchList(branches);
  const fmtDate = useBranchDateFormatter(dict, branches);

  // Onboarding sends a fresh organization here with `?new=1`: open the
  // create-branch dialog immediately so the first branch is the next action.
  const firstBranchFlow = searchParams.get("new") === "1";

  const [formOpen, setFormOpen] = useState(firstBranchFlow);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [toDelete, setToDelete] = useState<BranchRow | null>(null);
  const [toToggle, setToToggle] = useState<BranchRow | null>(null);

  const hasBranches = branches.length > 0;

  const allowedToAddNewBranches = () => {
    if (!canOperate(userRole)) return false;

    // An organization cannot operate without a branch, so the first one is
    // always allowed regardless of plan (and for legacy orgs with no plan).
    if (branches.length === 0) return true;

    if (state.planName === "Essentielle") return branches.length < 1;
    if (state.planName === "Professionnelle") return branches.length < 3;
    if (state.planName === "Entreprise") return true;
    return false;
  };

  const handlers: BranchRowHandlers = {
    onOpen: (branch) => router.push(`/admin/branches/${branch.id}`),
    onEdit: (branch) => {
      setEditing(branch);
      setFormOpen(true);
    },
    onToggle: (branch) => setToToggle(branch),
    onDelete: (branch) => setToDelete(branch),
    onRestore: (branch) =>
      run(
        () => restoreBranchAction({ id: branch.id }),
        dict.branches.restoreSuccess
      ),
  };

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-semibold">
            {dict.branches.title}
          </h1>
          <p className="text-muted-foreground text-sm">
            {dict.branches.description}
          </p>
        </div>
        {allowedToAddNewBranches() && (
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus />
            {dict.branches.add}
          </Button>
        )}
      </div>

      <Card>
        {/* Toolbar */}
        <CardHeader className="gap-3">
          <BranchesToolbar
            dict={dict}
            q={q}
            onSearch={(value) => {
              setQ(value);
              setPage(1);
            }}
            filter={filter}
            onFilterChange={(value) => {
              setFilter(value);
              setPage(1);
            }}
            showDeleted={showDeleted}
            onShowDeletedChange={(value) => {
              setShowDeleted(value);
              setPage(1);
            }}
          />
        </CardHeader>

        <CardContent>
          {initialError ? (
            <p role="alert" className="text-destructive py-8 text-center text-sm">
              {dict.branches.genericError}
            </p>
          ) : !hasBranches ? (
            <BranchesEmptyState dict={dict} />
          ) : visible.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {dict.branches.noResults}
            </p>
          ) : (
            <>
              <BranchesTable
                dict={dict}
                branches={visible}
                fmtDate={fmtDate}
                handlers={handlers}
              />

              <BranchesCards
                dict={dict}
                branches={visible}
                fmtDate={fmtDate}
                handlers={handlers}
              />

              <BranchesPagination
                dict={dict}
                safePage={safePage}
                pageCount={pageCount}
                pending={pending}
                onPrev={() => setPage((p) => Math.max(1, p - 1))}
                onNext={() => setPage((p) => Math.min(pageCount, p + 1))}
              />
            </>
          )}
        </CardContent>
      </Card>

      <BranchFormDialog
        dict={dict}
        branch={editing}
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          // Drop the onboarding flag once the form is dismissed or submitted.
          if (!open && firstBranchFlow) router.replace("/admin/branches");
        }}
        onCreated={() => {
          if (firstBranchFlow) router.replace("/admin");
        }}
      />

      {/* Toggle confirmation */}
      <ToggleBranchDialog
        dict={dict}
        branch={toToggle}
        pending={pending}
        onClose={() => setToToggle(null)}
        onConfirm={(branch) => {
          run(
            () => setBranchActiveAction({ id: branch.id, active: !branch.is_active }),
            dict.branches.activeChanged
          );
          setToToggle(null);
        }}
      />

      {/* Soft-delete confirmation */}
      <DeleteBranchDialog
        dict={dict}
        branch={toDelete}
        pending={pending}
        onClose={() => setToDelete(null)}
        onConfirm={(branch) => {
          run(
            () => softDeleteBranchAction({ id: branch.id }),
            dict.branches.deletedSuccess
          );
          setToDelete(null);
        }}
      />
    </>
  );
}
