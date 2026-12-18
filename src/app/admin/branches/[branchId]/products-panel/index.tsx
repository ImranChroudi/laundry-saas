"use client";

import { zodResolver } from "@hookform/resolvers/zod";

import {
  softDeleteProductAction,
  updateProductAction,
  upsertProductAction,
} from "@/actions/branch-operations";
import {
  productSchema,
  type ProductValues,
} from "@/lib/validators/branch-operations";

import { ConfirmDelete } from "../confirm-delete";
import { CrudPanel } from "../crud-panel";
import { RowFormDialog } from "../row-form-dialog";
import { ProductFormFields } from "./product-form-fields";
import { ProductsTable } from "./products-table";
import { ProductsToolbar } from "./products-toolbar";
import type { ProductsPanelProps } from "./types";
import { useProductsPanel } from "./use-products-panel";

export type { ProductsPanelProps } from "./types";

/**
 * Products CRUD panel, shared by the branch detail page and the admin-wide
 * catalog page. With `branches` it shows the branch column and filter.
 */
export function ProductsPanel({
  dict,
  branchId,
  products,
  branches,
  lowStockEnabled = true,
  enabledFeatures = [],
}: ProductsPanelProps) {
  const {
    formOpen,
    setFormOpen,
    branchFilter,
    changeBranchFilter,
    lowOnly,
    toggleLowOnly,
    editing,
    setEditing,
    toDelete,
    setToDelete,
    uploading,
    visibilityPending,
    multiBranch,
    branchNames,
    rows,
    visible,
    safePage,
    pageCount,
    setPage,
    initialValues,
    handleUpload,
    applyVisibility,
  } = useProductsPanel({ dict, branchId, products, branches });

  return (
    <>
      <CrudPanel
        dict={dict}
        toolbar={
          <ProductsToolbar
            dict={dict}
            branches={branches}
            multiBranch={multiBranch}
            branchFilter={branchFilter}
            onBranchFilterChange={changeBranchFilter}
            lowStockEnabled={lowStockEnabled}
            lowOnly={lowOnly}
            onToggleLowOnly={toggleLowOnly}
            enabledFeatures={enabledFeatures}
            visibilityPending={visibilityPending}
            rowsCount={rows.length}
            onShowAll={() =>
              applyVisibility(
                rows.map((p) => p.id),
                true
              )
            }
            onHideAll={() =>
              applyVisibility(
                rows.map((p) => p.id),
                false
              )
            }
            onAdd={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          />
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
        <ProductsTable
          dict={dict}
          products={visible}
          multiBranch={multiBranch}
          branchNames={branchNames}
          lowStockEnabled={lowStockEnabled}
          enabledFeatures={enabledFeatures}
          visibilityPending={visibilityPending}
          onToggleVisibility={(p) => applyVisibility([p.id], !p.show_in_store)}
          onEdit={(p) => {
            setEditing(p);
            setFormOpen(true);
          }}
          onDelete={setToDelete}
        />
      </CrudPanel>

      <RowFormDialog<ProductValues>
        dict={dict}
        open={formOpen}
        onOpenChange={setFormOpen}
        title={
          editing ? dict.branchDetail.editProduct : dict.branchDetail.addProduct
        }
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
              handleUpload(file, form.getValues("branch_id"), (url) =>
                form.setValue("photo_url", url)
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
          return softDeleteProductAction({
            id: row.id,
            branch_id: row.branch_id,
          });
        }}
        success={dict.branchDetail.productDeleted}
      />
    </>
  );
}
