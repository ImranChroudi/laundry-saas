"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  useTransition,
  type Dispatch,
  type SetStateAction,
} from "react";
import { type DefaultValues } from "react-hook-form";
import { toast } from "sonner";

import { setProductsStoreVisibilityAction } from "@/actions/branch-operations";
import type { BranchOption } from "@/components/admin/branch-select";
import { resizeImage } from "@/lib/image";
import { isLowStock } from "@/lib/inventory";
import { uploadProductPhoto } from "@/services/product-photos.client";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { ProductValues } from "@/lib/validators/branch-operations";

import type { ProductRow } from "../types";
import { usePagedRows } from "../use-paged-rows";
import { PAGE_SIZE, productPhotoPath } from "./constants";

/**
 * Products panel state: search/filter inputs, the branch scope, pagination,
 * the photo upload and the store-visibility toggle.
 */
export function useProductsPanel({
  dict,
  branchId,
  products,
  branches,
}: {
  dict: Dict;
  branchId?: string;
  products: ProductRow[];
  branches?: BranchOption[];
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
    [branches]
  );
  const scoped = useMemo(
    () =>
      multiBranch && branchFilter !== "all"
        ? products.filter((p) => p.branch_id === branchFilter)
        : products,
    [products, branchFilter, multiBranch]
  );

  const rows = useMemo(
    () =>
      scoped.filter(
        (p) => !p.is_deleted && (!lowOnly || isLowStock(p.quantity))
      ),
    [scoped, lowOnly]
  );

  const { setPage, pageCount, safePage, visible } = usePagedRows(
    rows,
    PAGE_SIZE
  );
  useEffect(() => {
    setPage(1);
  }, [rows.length, setPage]);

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
      const ext =
        blob.type === "image/avif"
          ? "avif"
          : blob.type === "image/webp"
            ? "webp"
            : "jpg";
      const path = productPhotoPath(targetBranchId, ext);
      const publicUrl = await uploadProductPhoto(path, blob);
      onChange(publicUrl);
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

  const changeBranchFilter: Dispatch<SetStateAction<string>> = (value) => {
    setBranchFilter(value);
    setPage(1);
  };

  const toggleLowOnly = () => {
    setLowOnly((value) => !value);
    setPage(1);
  };

  return {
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
  };
}
