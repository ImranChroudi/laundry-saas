"use client";

import { useMemo } from "react";

import { CalendarClock, ClipboardCheck, LogIn, LogOut, UserCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatTime } from "@/lib/format";
import type { Dict } from "@/lib/i18n/dictionaries";

import type { AttendancePunchRow, AttendanceRow } from "./types";

export function AttendancePanel({
  dict,
  today,
  yesterday,
  punches,
  punchesError,
}: {
  dict: Dict;
  today: AttendanceRow[];
  yesterday: AttendanceRow[];
  punches: AttendancePunchRow[];
  punchesError: boolean;
}) {
  const presentNow = today.filter((row) => !row.last_logout).length;
  const d = dict.branchDetail;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="size-4" />
            {d.tabAttendance}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">{d.attendanceDescription}</p>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <MiniStat
              icon={<UserCheck className="size-4" />}
              label={d.attendancePresentNow}
              value={String(presentNow)}
            />
            <MiniStat
              icon={<LogIn className="size-4" />}
              label={d.attendanceTodayCount}
              value={String(today.length)}
            />
            <MiniStat
              icon={<CalendarClock className="size-4" />}
              label={d.attendanceYesterdayCount}
              value={String(yesterday.length)}
            />
          </div>
        </CardContent>
      </Card>

      <AttendanceDaySection
        dict={dict}
        title={d.attendanceTodayTitle}
        rows={today}
        showStatus
      />
      <AttendanceDaySection
        dict={dict}
        title={dict.branchDetail.attendanceYesterdayTitle}
        rows={yesterday}
        showStatus={false}
      />

      {punchesError ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{d.attendancePunchLog}</CardTitle>
          </CardHeader>
          <CardContent>
            <SectionMessage message={d.attendancePunchLogError} />
          </CardContent>
        </Card>
      ) : (
        <PunchLogCard dict={dict} punches={punches} />
      )}
    </div>
  );
}

function SectionMessage({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="text-destructive grid min-h-24 place-items-center text-center text-sm"
    >
      {message}
    </p>
  );
}

function PunchLogCard({
  dict,
  punches,
}: {
  dict: Dict;
  punches: AttendancePunchRow[];
}) {
  const d = dict.branchDetail;

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(dict.branches.dateLocale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [dict.branches.dateLocale]
  );

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{d.attendancePunchLog}</CardTitle>
      </CardHeader>
      <CardContent>
        {punches.length === 0 ? (
          <div className="grid place-items-center gap-2 py-8 text-center">
            <LogIn className="text-muted-foreground size-7" />
            <p className="text-muted-foreground text-sm">{d.attendancePunchesEmpty}</p>
          </div>
        ) : (
          <div className="grid gap-2">
            {punches.map((punch) => (
              <div
                key={punch.id}
                className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {punch.punch_type === "in" ? (
                    <LogIn className="text-emerald-600 size-4 shrink-0" />
                  ) : (
                    <LogOut className="text-destructive size-4 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {punch.employee?.name ?? "—"}
                    </p>
                    <p className="text-muted-foreground text-xs" dir="ltr">
                      #{punch.employee?.matricule ?? "—"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="text-muted-foreground text-xs tabular-nums" dir="ltr">
                    {dateFmt.format(new Date(punch.punched_at))}
                  </span>
                  <Badge
                    variant={punch.punch_type === "in" ? "default" : "secondary"}
                  >
                    {punch.punch_type === "in"
                      ? d.attendancePunchInStatus
                      : d.attendancePunchOutStatus}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MiniStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1 text-xl font-bold tabular-nums" dir="ltr">
        {value}
      </p>
    </div>
  );
}

function AttendanceDaySection({
  dict,
  title,
  rows,
  showStatus,
}: {
  dict: Dict;
  title: string;
  rows: AttendanceRow[];
  showStatus: boolean;
}) {
  const d = dict.branchDetail;

  if (rows.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid place-items-center gap-2 py-8 text-center">
            <ClipboardCheck className="text-muted-foreground size-7" />
            <p className="text-muted-foreground text-sm">{d.attendanceNoData}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Desktop / tablet ≥ md: table */}
        <div className="hidden overflow-x-auto rounded-lg border md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{d.attendanceEmployeeColumn}</TableHead>
                <TableHead>{d.attendanceMatriculeColumn}</TableHead>
                <TableHead>{d.attendanceFirstLoginColumn}</TableHead>
                <TableHead>{d.attendanceLastLogoutColumn}</TableHead>
                {showStatus ? (
                  <TableHead className="text-end">{d.attendanceStatusColumn}</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">
                    {row.employee?.name ?? "—"}
                  </TableCell>
                  <TableCell className="tabular-nums tracking-wider" dir="ltr">
                    {row.employee?.matricule ?? "—"}
                  </TableCell>
                  <TableCell className="tabular-nums" dir="ltr">
                    {formatTime(dict, row.first_login)}
                  </TableCell>
                  <TableCell className="tabular-nums" dir="ltr">
                    {formatTime(dict, row.last_logout)}
                  </TableCell>
                  {showStatus ? (
                    <TableCell className="text-end">
                      {row.last_logout ? (
                        <Badge variant="secondary">{d.attendanceCheckedOutStatus}</Badge>
                      ) : (
                        <Badge variant="default">{d.attendancePresentStatus}</Badge>
                      )}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Mobile / tablet < md: cards */}
        <div className="grid gap-2.5 md:hidden">
          {rows.map((row) => (
            <div key={row.id} className="rounded-lg border p-3.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{row.employee?.name ?? "—"}</span>
                {showStatus ? (
                  row.last_logout ? (
                    <Badge variant="secondary">{d.attendanceCheckedOutStatus}</Badge>
                  ) : (
                    <Badge variant="default">{d.attendancePresentStatus}</Badge>
                  )
                ) : null}
              </div>
              <div className="text-muted-foreground mt-1 text-xs" dir="ltr">
                #{row.employee?.matricule ?? "—"}
              </div>
              <div className="mt-2 flex items-center gap-4 text-sm">
                <span className="flex items-center gap-1">
                  <LogIn className="text-muted-foreground size-3.5" />
                  {formatTime(dict, row.first_login)}
                </span>
                <span className="flex items-center gap-1">
                  <LogOut className="text-muted-foreground size-3.5" />
                  {formatTime(dict, row.last_logout)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}