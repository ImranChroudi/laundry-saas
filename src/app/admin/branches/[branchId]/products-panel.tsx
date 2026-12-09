"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  Upload,
  TriangleAlert,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { type DefaultValues, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import {
  setProductsStoreVisibilityAction,
  softDeleteProductAction,
  updateProductAction,
  upsertProductAction,
} from "@/actions/branch-operations";
import {
  BranchSelect,
  type BranchOption,
} from "@/components/admin/branch-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { formatMoney } from "@/lib/format";
import { resizeImage } from "@/lib/image";
import { isLowStock } from "@/lib/inventory";
import { createClient } from "@/lib/supabase/client";
import type { Dict } from "@/lib/i18n/dictionaries";
import {
  productSchema,
  type ProductValues,
} from "@/lib/validators/branch-operations";
import { ConfirmDelete } from "./confirm-delete";
import { CrudPanel } from "./crud-panel";
import { RowFormDialog } from "./row-form-dialog";
import type { ProductRow } from "./types";
import { usePagedRows } from "./use-paged-rows";

const PAGE_SIZE = 8;

/** Built outside the component so render stays pure (unique upload path). */
function productPhotoPath(branchId: string, ext: string) {
  return `${branchId || "misc"}/${Date.now()}.${ext}`;
}

export function ProductsPanel({
  dict,
  branchId,
  products,
  branches,
  lowStockEnabled = true,
}: {
  dict: Dict;
  branchId?: string;
  products: ProductRow[];
  branches?: BranchOption[];
  lowStockEnabled?: boolean;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [branchFilter, setBranchFilter] = useState("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [toDelete, setToDelete] = useState<ProductRow | null>(null);
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const [visibilityPending, startVisibility] = useTransition();

  const multiBranch = !!branches && branches.length > 0;
  const branchNames = useMemo(
    () => new Map((branches ?? []).map((branch) => [branch.id, branch.name])),
    [branches],
  );
  const scoped = useMemo(
    () =>
      multiBranch && branchFilter !== "all"
        ? products.filter((p) => p.branch_id === branchFilter)
        : products,
    [products, branchFilter, multiBranch],
  );

  const rows = useMemo(
    () =>
      scoped.filter(
        (p) => !p.is_deleted && (!lowOnly || isLowStock(p.quantity))
      ),
    [scoped, lowOnly]
  );

  const { setPage, pageCount, safePage, visible } = usePagedRows(rows, PAGE_SIZE);
  useEffect(() => { setPage(1); }, [rows.length, setPage]);

  const defaultBranchId =
    branchFilter !== "all"
      ? branchFilter
      : (branchId ?? (branches?.length === 1 ? branches[0].id : ""));

  const initialValues = useMemo<DefaultValues<ProductValues>>(
    () =>
      editing
        ? {
            branch_id: editing.branch_id,
            name: editing.name,
            price: editing.price,
            quantity: editing.quantity,
            photo_url: editing.photo_url ?? "",
            show_in_store: editing.show_in_store,
          }
        : {
            branch_id: defaultBranchId,
            name: "",
            price: undefined,
            quantity: 0,
            photo_url: "",
            show_in_store: false,
          },
    [editing, defaultBranchId]
  );

  async function handleUpload(
    file: File,
    targetBranchId: string,
    onChange: (url: string) => void
  ) {
    setUploading(true);
    try {
      const blob = await resizeImage(file, 800, 0.6);
      const supabase = createClient();
      const ext = blob.type === "image/avif" ? "avif" : blob.type === "image/webp" ? "webp" : "jpg";
      const path = productPhotoPath(targetBranchId, ext);
      const { error } = await supabase.storage
        .from("product-photos")
        .upload(path, blob, { contentType: blob.type, upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("product-photos").getPublicUrl(path);
      onChange(data.publicUrl);
      toast.success(dict.branchDetail.photoUploaded);
    } catch (e) {
      console.error(e);
      toast.error(dict.branchDetail.uploadFailed);
    } finally {
      setUploading(false);
    }
  }

  function applyVisibility(ids: string[], visible: boolean) {
    if (ids.length === 0) return;
    startVisibility(async () => {
      const result = await setProductsStoreVisibilityAction({ ids, visible });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(dict.branchDetail.storeVisibilityUpdated);
      router.refresh();
    });
  }

  return (
    <>
      <CrudPanel
        dict={dict}
        toolbar={
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {multiBranch ? (
              <div className="w-full sm:w-52">
                <BranchSelect
                  value={branchFilter}
                  onChange={(value) => {
                    setBranchFilter(value);
                    setPage(1);
                  }}
                  branches={branches}
                  allLabel={dict.catalog.allBranches}
                  placeholder={dict.catalog.chooseBranch}
                />
              </div>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap items-center gap-2">
              {lowStockEnabled ? (
                <Button
                  variant={lowOnly ? "default" : "outline"}
                  onClick={() => {
                    setLowOnly((value) => !value);
                    setPage(1);
                  }}
                >
                  <TriangleAlert />
                  {dict.branchDetail.lowStockFilter}
                </Button>
              ) : null}
              <Button
                variant="outline"
                disabled={visibilityPending || rows.length === 0}
                onClick={() => applyVisibility(rows.map((p) => p.id), true)}
              >
                <Eye />
                {dict.branchDetail.showAllInStore}
              </Button>
              <Button
                variant="outline"
                disabled={visibilityPending || rows.length === 0}
                onClick={() => applyVisibility(rows.map((p) => p.id), false)}
              >
                <EyeOff />
                {dict.branchDetail.hideAllInStore}
              </Button>
              <Button
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus />
                {dict.branchDetail.addProduct ?? "Add product"}
              </Button>
            </div>
          </div>
        }
        empty={products.length === 0}
        emptyState={
          <div className="grid place-items-center gap-3 py-12 text-center">
            <p className="text-muted-foreground text-sm">
              {dict.branchDetail.productsEmpty ?? "No products"}
            </p>
          </div>
        }
        noResults={
          rows.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {dict.branchDetail.noResults}
            </p>
          ) : undefined
        }
        page={safePage}
        pageCount={pageCount}
        onPage={setPage}
      >
        <div className=" overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{dict.branchDetail.productPhoto}</TableHead>
                <TableHead>{dict.branchDetail.productName}</TableHead>
                {multiBranch ? (
                  <TableHead>{dict.catalog.branch}</TableHead>
                ) : null}
                <TableHead>{dict.branchDetail.price}</TableHead>
                <TableHead>{dict.orders.quantity}</TableHead>
                <TableHead>{dict.branchDetail.storeVisibility}</TableHead>
                <TableHead className="text-end">{dict.branches.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    {p.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.photo_url} alt={p.name} className="h-10 w-10 rounded object-cover" />
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  {multiBranch ? (
                    <TableCell className="text-muted-foreground text-sm">
                      {branchNames.get(p.branch_id) ?? "—"}
                    </TableCell>
                  ) : null}
                  <TableCell dir="ltr">{formatMoney(dict, p.price)}</TableCell>
                  <TableCell>
                    <span
                      className={
                        lowStockEnabled && isLowStock(p.quantity)
                          ? "text-destructive font-semibold"
                          : ""
                      }
                    >
                      {p.quantity}
                    </span>
                    {lowStockEnabled && isLowStock(p.quantity) ? (
                      <Badge variant="destructive" className="ms-2 gap-1">
                        <TriangleAlert className="size-3" />
                        {dict.branchDetail.lowStock}
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      disabled={visibilityPending}
                      onClick={() => applyVisibility([p.id], !p.show_in_store)}
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50"
                    >
                      {p.show_in_store ? (
                        <Eye className="text-success size-3.5" />
                      ) : (
                        <EyeOff className="text-muted-foreground size-3.5" />
                      )}
                      {p.show_in_store
                        ? dict.branchDetail.visibleInStore
                        : dict.branchDetail.hiddenFromStore}
                    </button>
                  </TableCell>
                  <TableCell className="text-end">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setEditing(p);
                        setFormOpen(true);
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setToDelete(p)}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CrudPanel>

      <RowFormDialog<ProductValues>
        dict={dict}
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? dict.branchDetail.editProduct : dict.branchDetail.addProduct}
        description=""
        submitLabel={dict.branches.save}
        success={dict.branchDetail.productSaved}
        resolver={zodResolver(productSchema(dict))}
        initialValues={initialValues}
        onSubmit={(values) =>
          editing
            ? updateProductAction({ ...values, id: editing.id })
            : upsertProductAction(values)
        }
      >
        {(form) => (
          <ProductFormFields
            form={form}
            dict={dict}
            uploading={uploading}
            branches={branches}
            editing={editing !== null}
            onUpload={(file) =>
              handleUpload(
                file,
                form.getValues("branch_id"),
                (url) => form.setValue("photo_url", url)
              )
            }
          />
        )}
      </RowFormDialog>

      <ConfirmDelete
        dict={dict}
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={dict.branchDetail.deleteProductTitle}
        description={toDelete?.name ?? ""}
        onConfirm={() => {
          const row = toDelete;
          if (!row) return Promise.resolve({ ok: false, error: "" });
          return softDeleteProductAction({ id: row.id, branch_id: row.branch_id });
        }}
        success={dict.branchDetail.productDeleted}
      />
    </>
  );
}

function ProductFormFields({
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
}): ReactNode {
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
        <label className="text-sm font-medium">{dict.branchDetail.productName}</label>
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
        <label className="text-sm font-medium">{dict.branchDetail.productPhoto}</label>
        {form.watch("photo_url") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={String(form.watch("photo_url"))}
            alt={dict.branchDetail.productPhoto}
            className="h-24 w-24 rounded-lg border object-cover"
          />
        ) : null}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm hover:bg-muted">
          <Upload className="size-4" />
          {uploading ? dict.branchDetail.uploading : dict.branchDetail.uploadPhoto}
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
        {uploading ? <span className="text-xs">{dict.branchDetail.uploading}</span> : null}
        <Input type="hidden" {...form.register("photo_url")} />
      </div>
    </>
  );
}