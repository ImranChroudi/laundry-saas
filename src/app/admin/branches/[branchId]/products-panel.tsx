"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { type DefaultValues, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import {
  restoreProductAction,
  softDeleteProductAction,
  updateProductAction,
  upsertProductAction,
} from "@/actions/branch-operations";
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
import { formatMoney } from "@/lib/format";
import { resizeImage } from "@/lib/image";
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

export function ProductsPanel({
  // debug
  dict,
  branchId,
  products,
}: {
  dict: Dict;
  branchId: string;
  products: ProductRow[];
}) {

  console.log("products panel", products);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [toDelete, setToDelete] = useState<ProductRow | null>(null);
  const [uploading, setUploading] = useState(false);

  const rows = useMemo(
    () => products.filter((p) => !p.is_deleted),
    [products]
  );

  const { setPage, pageCount, safePage, visible } = usePagedRows(rows, PAGE_SIZE);
  useEffect(() => { setPage(1); }, [products.length, setPage]);

  const initialValues = useMemo<DefaultValues<ProductValues>>(
    () =>
      editing
        ? {
            branch_id: branchId,
            name: editing.name,
            price: editing.price,
            quantity: editing.quantity,
            photo_url: editing.photo_url ?? "",
          }
        : {
            branch_id: branchId,
            name: "",
            price: undefined,
            quantity: 0,
            photo_url: "",
          },
    [editing, branchId]
  );

  async function handleUpload(file: File, onChange: (url: string) => void) {
    setUploading(true);
    try {
      const blob = await resizeImage(file, 800, 0.6);
      const supabase = createClient();
      const ext = blob.type === "image/avif" ? "avif" : blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${branchId}/${Date.now()}.${ext}`;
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

  return (
    <>
      <CrudPanel
        dict={dict}
        toolbar={
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus />
            {dict.branchDetail.addProduct ?? "Add product"}
          </Button>
        }
        empty={products.length === 0}
        emptyState={
          <div className="grid place-items-center gap-3 py-12 text-center">
            <p className="text-muted-foreground text-sm">
              {dict.branchDetail.productsEmpty ?? "No products"}
            </p>
          </div>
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
                <TableHead>{dict.branchDetail.price}</TableHead>
                <TableHead>{dict.orders.quantity}</TableHead>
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
                  <TableCell dir="ltr">{formatMoney(dict, p.price)}</TableCell>
                  <TableCell>{p.quantity}</TableCell>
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
            onUpload={(file) =>
              handleUpload(file, (url) => form.setValue("photo_url", url))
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
          return softDeleteProductAction({ id: row.id, branch_id: branchId });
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
}: {
  form: UseFormReturn<ProductValues>;
  dict: Dict;
  uploading: boolean;
  onUpload: (file: File) => void;
}): ReactNode {
  return (
    <>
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