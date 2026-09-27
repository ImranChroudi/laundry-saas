"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { BarChart3, Loader2, PieChart, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import {
  getServiceDistributionAction,
  type ServiceDistribution,
  type TimePeriod,
} from "@/actions/reports";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Dict } from "@/lib/i18n/dictionaries";

export function ServiceDistributionPage({
  dict,
  branches,
  isGlobal,
}: {
  dict: Dict;
  branches: { id: string; name: string }[];
  isGlobal: boolean;
}) {
  const r = dict.reports;

  const [period, setPeriod] = useState<TimePeriod>("this_month");
  const [branchId, setBranchId] = useState<string>(
    isGlobal ? "all" : (branches[0]?.id ?? "all")
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [appliedStart, setAppliedStart] = useState<string | undefined>();
  const [appliedEnd, setAppliedEnd] = useState<string | undefined>();

  const [distribution, setDistribution] = useState<ServiceDistribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const filters = {
      period,
      branchId,
      startDate: appliedStart,
      endDate: appliedEnd,
    };
    getServiceDistributionAction(filters).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        toast.error(result.error);
        setDistribution([]);
        setLoading(false);
        return;
      }
      setDistribution(result.data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [period, branchId, appliedStart, appliedEnd, reload]);

  function applyCustomRange() {
    if (startDate && endDate && startDate > endDate) {
      toast.error(r.startAfterEnd);
      return;
    }
    flushSync(() => {
      setAppliedStart(startDate || undefined);
      setAppliedEnd(endDate || undefined);
      setLoading(true);
    });
  }

  const totalOrders = distribution.reduce((sum, d) => sum + d.order_count, 0);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-semibold">
          {r.serviceDistribution}
        </h1>
        <p className="text-muted-foreground text-sm">{r.description}</p>
      </header>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>{r.filters}</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => {
              flushSync(() => {
                setLoading(true);
                setReload((x) => x + 1);
              });
            }}
            title={r.refresh}
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            {r.refresh}
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{r.timePeriod}</label>
              <Select
                value={period}
                onValueChange={(v) => {
                  flushSync(() => {
                    setPeriod(v as TimePeriod);
                    setLoading(true);
                  });
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{r.allTime}</SelectItem>
                  <SelectItem value="today">{r.today}</SelectItem>
                  <SelectItem value="yesterday">{r.yesterday}</SelectItem>
                  <SelectItem value="this_week">{r.thisWeek}</SelectItem>
                  <SelectItem value="this_month">{r.thisMonth}</SelectItem>
                  <SelectItem value="custom">{r.customRange}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{r.branch}</label>
              <Select
                value={branchId}
                onValueChange={(v) => {
                  flushSync(() => {
                    setBranchId(v);
                    setLoading(true);
                  });
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isGlobal ? (
                    <SelectItem value="all">{r.allBranches}</SelectItem>
                  ) : null}
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {period === "custom" ? (
              <>
                <div className="space-y-2">
                  <label className="text-sm font-medium">{r.startDate}</label>
                  <Input
                    type="date"
                    dir="ltr"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">{r.endDate}</label>
                  <Input
                    type="date"
                    dir="ltr"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
                <div className="flex items-end sm:col-span-2 lg:col-span-4">
                  <Button type="button" onClick={applyCustomRange}>
                    {r.applyRange}
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border bg-card py-20 text-muted-foreground">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-sm font-medium">{r.loading}</p>
        </div>
      ) : distribution.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title={r.noServiceData}
          description={r.noServiceData}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChart className="size-5 text-primary" />
              {r.serviceDistribution}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{r.serviceName}</TableHead>
                    <TableHead>{r.orderCount}</TableHead>
                    <TableHead className="text-end">{r.percentage}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {distribution.map((row) => (
                    <TableRow key={row.service_id}>
                      <TableCell className="font-medium">
                        {row.service_name}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {row.order_count}
                      </TableCell>
                      <TableCell className="text-end">
                        <span className="flex flex-col items-end gap-1">
                          <span className="tabular-nums text-sm">{row.percentage}%</span>
                          <span className="bg-muted h-1.5 w-32 overflow-hidden rounded-full">
                            <span
                              className="bg-primary block h-full rounded-full"
                              style={{
                                width: `${Math.min(100, row.percentage)}%`,
                              }}
                            />
                          </span>
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableRow className="bg-muted/40">
                  <TableCell className="font-semibold">{r.totalOrders}</TableCell>
                  <TableCell className="font-semibold tabular-nums">
                    {totalOrders}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}