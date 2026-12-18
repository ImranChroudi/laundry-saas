import { Mail, Store, UserCheck, Wallet } from "lucide-react";

import { cn } from "cn";
import { formatMoney } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { ActiveEmployee, BranchHomeBranch } from "./types";

/** Hero banner — presentation only; all state is passed in by `branch-view`. */
export function BranchHero({
  dict,
  userName,
  userEmail,
  branch,
  presentToday,
  employeeCount,
  currentlyActive,
}: {
  dict: Dict;
  userName: string;
  userEmail: string;
  branch: NonNullable<BranchHomeBranch>;
  presentToday: number;
  employeeCount: number;
  currentlyActive: ActiveEmployee | null;
}) {
  const d = dict.branchHome;

  return (
    <section className="animate-fade-in-up shadow-lifted relative overflow-hidden rounded-3xl border border-white/10">
      <div className="absolute inset-0 bg-[url('/background.png')] bg-cover bg-center" />
      <div className="from-primary via-primary/90 to-primary/60 absolute inset-0 bg-gradient-to-l" />
      <div className="pointer-events-none absolute -end-16 -top-16 size-52 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-24 -start-12 size-64 rounded-full bg-white/10" />

      <div className="relative p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15 text-lg font-bold backdrop-blur">
              {(userName || userEmail || "؟").trim().slice(0, 2)}
            </span>
            <div className="min-w-0">
              <p className="text-sm text-white/70">{d.greeting}</p>
              <h1 className="font-heading truncate text-2xl font-bold">
                {userName || userEmail}
              </h1>
              <p
                dir="ltr"
                className="mt-0.5 flex items-center gap-1.5 text-start text-sm text-white/75"
              >
                <Mail className="size-3.5 shrink-0" />
                <span className="truncate">{userEmail}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium backdrop-blur">
              <span
                className={cn(
                  "size-2 rounded-full",
                  currentlyActive ? "bg-emerald-400" : "bg-white/50"
                )}
              />
              {currentlyActive ? currentlyActive.name : d.noActiveEmployee}
            </span>
            <img
              src="/logo.png"
              alt="Logo"
              className="hidden size-12 rounded-2xl sm:block"
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
            <p className="flex items-center gap-1.5 text-xs text-white/70">
              <Wallet className="size-3.5" />
              {d.cashTitle}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">
              {formatMoney(dict, branch.cash_balance ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
            <p className="flex items-center gap-1.5 text-xs text-white/70">
              <UserCheck className="size-3.5" />
              {d.presentToday}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">
              {presentToday}
              <span className="text-sm font-normal text-white/60">
                {" / "}
                {employeeCount}
              </span>
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 backdrop-blur">
            <p className="flex items-center gap-1.5 text-xs text-white/70">
              <Store className="size-3.5" />
              {d.branchLabel}
            </p>
            <p className="mt-1 truncate text-base font-semibold">
              {branch.name}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
