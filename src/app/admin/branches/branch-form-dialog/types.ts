import type { Dict } from "@/lib/i18n/dictionaries";
import type { BranchFormValues } from "@/lib/validators/branches";

export type BranchRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  map_url: string | null;
  latitude: number | null;
  longitude: number | null;
  is_active: boolean;
  is_deleted: boolean;
  deleted_at: string | null;
  last_login: string | null;
  last_logout: string | null;
  created_at: string;
  updated_at: string;
  cash_balance: number;
  timezone: string | null;
};

/** Every field the create/edit form can hold. */
export type BranchField = keyof BranchFormValues;

/** Label key of one wizard step. */
export type BranchStepLabelKey = "stepIdentity" | "stepLocation" | "stepAccess";

/** One step of the create wizard: the fields it validates, and its label. */
export type BranchStep = {
  fields: BranchField[];
  labelKey: BranchStepLabelKey;
};

export type BranchFormDialogProps = {
  dict: Dict;
  branch: BranchRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a successful create (not edit), e.g. to finish onboarding. */
  onCreated?: () => void;
};
