import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { BranchRow } from "./types";
import { replacePlaceholders } from "./utils";

/** Soft-delete confirmation. */
export function DeleteBranchDialog({
  dict,
  branch,
  pending,
  onClose,
  onConfirm,
}: {
  dict: Dict;
  branch: BranchRow | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: (branch: BranchRow) => void;
}) {
  return (
    <AlertDialog open={branch !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {replacePlaceholders(dict.branches.deleteTitle, {
              name: branch?.name ?? "",
            })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {dict.branches.deleteDescription}
            <br />
            <span className="text-muted-foreground text-xs">
              {dict.branches.deleteHint}
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {dict.branches.cancel}
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={() => {
              if (!branch) return;
              onConfirm(branch);
            }}
          >
            {dict.branches.deleteConfirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
