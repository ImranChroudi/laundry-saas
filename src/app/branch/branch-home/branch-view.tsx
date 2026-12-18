"use client";

import { useState, type ReactNode } from "react";

import { cn } from "cn";
import type { Dict } from "@/lib/i18n/dictionaries";

import {
  readStoredActive,
  resolveCurrentlyActive,
  storeActive,
} from "./active";
import { AttendanceCard } from "./attendance-card";
import { BranchHero } from "./hero";
import { ProductsSection } from "./products-section";
import type {
  ActiveEmployee,
  BranchHomeAttendance,
  BranchHomeBranch,
  BranchHomeEmployee,
  BranchHomeProduct,
} from "./types";

/**
 * Interactive part of the branch homepage.
 *
 * Only the state that truly needs the browser lives here (remembered employee,
 * check-in/out, product sale). `quickActions` is a server-rendered slot passed
 * by the parent, so static shortcuts never enter this client bundle.
 */
export function BranchView({
  dict,
  userName,
  userEmail,
  branch,
  employees,
  todayAttendance,
  products,
  productsEnabled,
  quickActions,
}: {
  dict: Dict;
  userName: string;
  userEmail: string;
  branch: NonNullable<BranchHomeBranch>;
  employees: BranchHomeEmployee[];
  todayAttendance: BranchHomeAttendance[];
  products: BranchHomeProduct[];
  productsEnabled: boolean;
  quickActions: ReactNode;
}) {
  const [active, setActive] = useState<ActiveEmployee | null>(() =>
    readStoredActive(branch.id)
  );

  function updateActive(next: ActiveEmployee | null) {
    setActive(next);
    storeActive(branch.id, next);
  }

  const currentlyActive = resolveCurrentlyActive(
    active,
    employees,
    todayAttendance
  );
  const presentToday = todayAttendance.filter(
    (row) => !row.last_logout
  ).length;

  return (
    <>
      <BranchHero
        dict={dict}
        userName={userName}
        userEmail={userEmail}
        branch={branch}
        presentToday={presentToday}
        employeeCount={employees.length}
        currentlyActive={currentlyActive}
      />

      {quickActions}

      <div
        className={cn(
          "grid gap-5",
          productsEnabled && "lg:grid-cols-2 lg:items-start"
        )}
      >
        <AttendanceCard
          dict={dict}
          branch={branch}
          employees={employees}
          currentlyActive={currentlyActive}
          onActiveChange={updateActive}
        />
        {/* {productsEnabled ? (
          <ProductsSection
            dict={dict}
            products={products}
            canSell={!!currentlyActive}
          />
        ) : null} */}
      </div>
    </>
  );
}
