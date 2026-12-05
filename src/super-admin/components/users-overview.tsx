import { Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { UserOverview } from "../types";

function roleLabel(dict: Dict, role: string): string {
  switch (role) {
    case "super_admin":
      return dict.userManagement.superAdminLabel;
    case "branch_employee":
      return dict.userManagement.branchEmployeeLabel;
    case "accountant":
      return dict.userManagement.accountantLabel;
    default:
      return dict.userManagement.adminLabel;
  }
}

function roleVariant(
  role: string
): "default" | "secondary" | "info" | "outline" {
  switch (role) {
    case "super_admin":
      return "default";
    case "admin":
      return "info";
    case "accountant":
      return "secondary";
    default:
      return "outline";
  }
}

export function UsersOverview({
  dict,
  users,
}: {
  dict: Dict;
  users: UserOverview[];
}) {
  const dateFmt = new Intl.DateTimeFormat(dict.branches.dateLocale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-5" />
            {dict.userManagement.usersOverviewTitle}
          </CardTitle>
          <p className="text-muted-foreground mt-1 text-sm">
            {dict.userManagement.usersOverviewDescription}
          </p>
        </div>
        <Badge variant="secondary">{users.length}</Badge>
      </CardHeader>
      <CardContent>
        {users.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-sm">
            {dict.userManagement.empty}
          </p>
        ) : (
          <div className="max-h-[30rem] overflow-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{dict.userManagement.name}</TableHead>
                  <TableHead>{dict.userManagement.email}</TableHead>
                  <TableHead>{dict.userManagement.role}</TableHead>
                  <TableHead>{dict.userManagement.organization}</TableHead>
                  <TableHead>{dict.userManagement.branch}</TableHead>
                  <TableHead>{dict.userManagement.status}</TableHead>
                  <TableHead>{dict.userManagement.registeredAt}</TableHead>
                  <TableHead>{dict.userManagement.lastLoginAt}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">
                      {user.fullName}
                    </TableCell>
                    <TableCell dir="ltr" className="text-start text-sm">
                      {user.email ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={roleVariant(user.role)}>
                        {roleLabel(dict, user.role)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {user.organizationName}
                    </TableCell>
                    <TableCell className="text-sm">
                      {user.branchName ?? (
                        <span className="text-muted-foreground italic">
                          {dict.userManagement.noBranch}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={user.isActive ? "success" : "destructive"}
                      >
                        {user.isActive
                          ? dict.userManagement.active
                          : dict.userManagement.inactive}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {dateFmt.format(new Date(user.createdAt))}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {user.lastLoginAt
                        ? dateFmt.format(new Date(user.lastLoginAt))
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
