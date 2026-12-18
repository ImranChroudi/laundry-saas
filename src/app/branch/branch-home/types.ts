import type { Dict } from "@/lib/i18n/dictionaries";

/** Employee assigned to the signed-in employee's branch. */
export type BranchHomeEmployee = {
  id: string;
  matricule: string;
  name: string;
  is_active: boolean;
};

/** Branch of the signed-in user (null when no branch is assigned). */
export type BranchHomeBranch = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  cash_balance?: number;
  is_active: boolean;
} | null;

/** One attendance row for the branch's local date. */
export type BranchHomeAttendance = {
  id: string;
  employee_id: string;
  first_login: string;
  last_logout: string | null;
};

/** Sellable product of the branch. */
export type BranchHomeProduct = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  photo_url: string | null;
};

/** Employee remembered on this device after a check-in. */
export type ActiveEmployee = {
  matricule: string;
  name: string;
};

export type BranchHomeProps = {
  dict: Dict;
  userName: string;
  userEmail: string;
  branch: BranchHomeBranch;
  employees: BranchHomeEmployee[];
  todayAttendance: BranchHomeAttendance[];
  products: BranchHomeProduct[];
  features?: string[];
};
