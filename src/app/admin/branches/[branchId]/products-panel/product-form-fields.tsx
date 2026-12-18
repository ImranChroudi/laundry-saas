"use client";

import { Upload } from "lucide-react";
import type { UseFormReturn } from "react-hook-form";

import {
  BranchSelect,
  type BranchOption,
} from "@/components/admin/branch-select";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { ProductValues } from "@/lib/validators/branch-operations";

/** Fields of the product create/edit dialog. */
export function ProductFormFields({
  form,
  dict,
  uploading,
  onUpload,
  branches,
  editing,
}: {
  form: UseFormReturn<ProductValues>;
  dict: Dict;
  uploading: boolean;
  onUpload: (file: File) => void;
  branches?: BranchOption[];
  editing: boolean;
}) {
  return (
    <>
      {branches ? (
        <div className="grid gap-2">
          <label className="text-sm font-medium">{dict.catalog.branch}</label>
          <BranchSelect
            value={form.watch("branch_id") ?? ""}
            onChange={(value) =>
              form.setValue("branch_id", value, { shouldValidate: true })
            }
            branches={branches}
            placeholder={dict.catalog.chooseBranch}
            disabled={editing}
          />
          {branches.length === 0 ? (
            <p className="text-muted-foreground text-xs">
              {dict.branches.noBranches}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-2">
        <label className="text-sm font-medium">
          {dict.branchDetail.productName}
        </label>
        <Input {...form.register("name")} />
      </div>
      <div className="grid gap-2">
        <label className="text-sm font-medium">{dict.branchDetail.price}</label>
        <Input
          type="number"
          step="0.01"
          {...form.register("price", { valueAsNumber: true })}
        />
      </div>
      <div className="grid gap-2">
        <label className="text-sm font-medium">{dict.orders.quantity}</label>
        <Input
          type="number"
          {...form.register("quantity", { valueAsNumber: true })}
        />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <div className="space-y-0.5">
          <p className="text-sm font-medium">{dict.branchDetail.showInStore}</p>
          <p className="text-muted-foreground text-xs">
            {dict.branchDetail.showInStoreHint}
          </p>
        </div>
        <Switch
          checked={form.watch("show_in_store")}
          onCheckedChange={(checked) =>
            form.setValue("show_in_store", checked, { shouldDirty: true })
          }
          aria-label={dict.branchDetail.showInStore}
        />
      </div>
      <div className="grid gap-2">
        <label className="text-sm font-medium">
          {dict.branchDetail.productPhoto}
        </label>
        {form.watch("photo_url") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={String(form.watch("photo_url"))}
            alt={dict.branchDetail.productPhoto}
            className="h-24 w-24 rounded-lg border object-cover"
          />
        ) : null}
        <label className="hover:bg-muted inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm">
          <Upload className="size-4" />
          {uploading
            ? dict.branchDetail.uploading
            : dict.branchDetail.uploadPhoto}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
            }}
          />
        </label>
        {uploading ? (
          <span className="text-xs">{dict.branchDetail.uploading}</span>
        ) : null}
        <Input type="hidden" {...form.register("photo_url")} />
      </div>
    </>
  );
}
