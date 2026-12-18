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

/** Activate / deactivate confirmation. */
export function ToggleBranchDialog({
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
  const target = !branch?.is_active;

  return (
    <AlertDialog open={branch !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{dict.branches.toggleTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {replacePlaceholders(dict.branches.toggleDescription, {
              name: branch?.name ?? "",
              action: target ? dict.branches.activate : dict.branches.deactivate,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {dict.branches.cancel}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={() => {
              if (!branch) return;
              onConfirm(branch);
            }}
          >
            {dict.branches.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
