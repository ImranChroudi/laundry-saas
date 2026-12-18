"use client";

import { Check, ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  createServiceCategoryAction,
  deleteServiceCategoryAction,
  renameServiceCategoryAction,
  reorderServiceCategoriesAction,
} from "@/actions/branch-operations";
import {
  BranchSelect,
  type BranchOption,
} from "@/components/admin/branch-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Dict } from "@/lib/i18n/dictionaries";
import { replaceTemplate } from "@/lib/template";

import { ConfirmDelete, type ActionResult } from "./confirm-delete";
import type { ServiceCategoryRow } from "./types";

/**
 * Category manager for the branch catalogue.
 *
 * Creating, renaming, reordering and trashing categories all happen here so
 * the service form only has to pick one. The list is branch-scoped, exactly
 * like the services it groups.
 */
export function ServiceCategoriesDialog({
  dict,
  open,
  onOpenChange,
  branchId,
  branches,
  categories,
}: {
  dict: Dict;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchId: string;
  branches?: BranchOption[];
  categories: ServiceCategoryRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [branch, setBranch] = useState(branchId);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [toDelete, setToDelete] = useState<ServiceCategoryRow | null>(null);

  const activeBranch = branch || branchId || branches?.[0]?.id || "";

  const scoped = categories
    .filter(
      (category) =>
        category.branch_id === activeBranch && !category.deleted_at
    )
    .sort(
      (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)
    );

  function run(op: () => Promise<ActionResult>, success: string) {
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

  function addCategory() {
    const name = newName.trim();
    if (!name || !activeBranch) return;
    startTransition(async () => {
      const result = await createServiceCategoryAction({
        branch_id: activeBranch,
        name,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setNewName("");
      toast.success(dict.branchDetail.categorySaved);
      router.refresh();
    });
  }

  function renameCategory(category: ServiceCategoryRow) {
    const name = (drafts[category.id] ?? category.name).trim();
    if (!name || name === category.name) return;
    startTransition(async () => {
      const result = await renameServiceCategoryAction({
        id: category.id,
        branch_id: category.branch_id,
        name,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[category.id];
        return next;
      });
      toast.success(dict.branchDetail.categorySaved);
      router.refresh();
    });
  }

  function moveCategory(category: ServiceCategoryRow, direction: -1 | 1) {
    const ids = scoped.map((row) => row.id);
    const index = ids.indexOf(category.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;

    [ids[index], ids[target]] = [ids[target], ids[index]];
    run(
      () =>
        reorderServiceCategoriesAction({
          branch_id: category.branch_id,
          ids,
        }),
      dict.branchDetail.categoryReordered
    );
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dict.branchDetail.manageCategories}</DialogTitle>
            <DialogDescription>
              {dict.branchDetail.categoriesHint}
            </DialogDescription>
          </DialogHeader>

          {branches && branches.length > 0 ? (
            <div className="grid gap-1.5">
              <Label htmlFor="category-branch">
                {dict.catalog.branch}
              </Label>
              <BranchSelect
                id="category-branch"
                value={activeBranch}
                onChange={setBranch}
                branches={branches}
                placeholder={dict.catalog.chooseBranch}
              />
            </div>
          ) : null}

          <div className="max-h-[45dvh] overflow-y-auto">
            {scoped.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                {dict.branchDetail.categoriesEmpty}
              </p>
            ) : (
              <ul className="grid gap-2">
                {scoped.map((category, index) => {
                  const value = drafts[category.id] ?? category.name;
                  const unchanged = value.trim() === category.name;
                  return (
                    <li
                      key={category.id}
                      className="flex items-center gap-2 rounded-lg border p-2"
                    >
                      <Input
                        value={value}
                        aria-label={dict.branchDetail.categoryName}
                        className="h-8 min-w-0 flex-1"
                        disabled={pending}
                        onChange={(event) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [category.id]: event.target.value,
                          }))
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            renameCategory(category);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={dict.branchDetail.saveCategoryName}
                        disabled={pending || unchanged || !value.trim()}
                        onClick={() => renameCategory(category)}
                      >
                        <Check />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={dict.branchDetail.moveUp}
                        disabled={pending || index === 0}
                        onClick={() => moveCategory(category, -1)}
                      >
                        <ChevronUp />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={dict.branchDetail.moveDown}
                        disabled={pending || index === scoped.length - 1}
                        onClick={() => moveCategory(category, 1)}
                      >
                        <ChevronDown />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={dict.branches.delete}
                        disabled={pending}
                        onClick={() => setToDelete(category)}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={newName}
              placeholder={dict.branchDetail.categoryNamePlaceholder}
              aria-label={dict.branchDetail.categoryName}
              disabled={pending}
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addCategory();
                }
              }}
            />
            <Button
              type="button"
              disabled={pending || !newName.trim() || !activeBranch}
              onClick={addCategory}
            >
              <Plus />
              {dict.branchDetail.addCategory}
            </Button>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {dict.branches.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        dict={dict}
        open={toDelete !== null}
        onOpenChange={(next) => !next && setToDelete(null)}
        title={dict.branchDetail.categoryDeleteTitle}
        description={replaceTemplate(
          dict.branchDetail.categoryDeleteDescription,
          { name: toDelete?.name ?? "" }
        )}
        onConfirm={() => {
          const row = toDelete;
          if (!row) return Promise.resolve({ ok: false, error: "" });
          return deleteServiceCategoryAction({
            id: row.id,
            branch_id: row.branch_id,
          });
        }}
        success={dict.branchDetail.categoryDeleted}
      />
    </>
  );
}
