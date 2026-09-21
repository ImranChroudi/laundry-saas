import { z } from "zod";

import type { Dict } from "@/lib/i18n/dictionaries";
import { matriculeSchema } from "@/lib/validators/branch-account";

/**
 * Shared input for both check-in and check-out from the branch terminal:
 * the employee identifies themselves only by their 5-digit matricule.
 */
export function checkInOutSchema(dict: Dict) {
  return z.object({
    branch_id: z.string().uuid(),
    matricule: matriculeSchema(dict),
  });
}
export type CheckInOutValues = z.infer<ReturnType<typeof checkInOutSchema>>;