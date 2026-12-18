"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Tags,
  Trash2,
  Upload,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { type DefaultValues, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { FEATURE_KEYS } from "@/lib/features";

import {
  restoreServiceAction,
  setServicesStoreVisibilityAction,
  softDeleteServiceAction,
  updateServiceAction,
  upsertServiceAction,
} from "@/actions/branch-operations";
import {
  BranchSelect,
  type BranchOption,
} from "@/components/admin/branch-select";
import {
  NEW_CATEGORY,
  NO_CATEGORY,
  ServiceCategorySelect,
} from "@/components/admin/service-category-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
import type { Dict } from "@/lib/i18n/dictionaries";
import { createClient } from "@/lib/supabase/client";
import { replaceTemplate } from "@/lib/template";
import {
  serviceSchema,
  type ServiceValues,
} from "@/lib/validators/branch-operations";

import { ConfirmDelete } from "./confirm-delete";
import { CrudPanel } from "./crud-panel";
import { RowFormDialog } from "./row-form-dialog";
import { ServiceCategoriesDialog } from "./service-categories-dialog";
import type { ServiceCategoryRow, ServiceRow } from "./types";
import { usePagedRows } from "./use-paged-rows";
import { getOrganizationFeatures } from "@/lib/features-server";
import { requireOperational } from "@/lib/auth/guard";
import { getDict } from "@/lib/i18n/get-dictionary";

const PAGE_SIZE = 8;

/** Built outside the component so render stays pure (unique upload path). */
function serviceImagePath(branchId: string, ext: string) {
  return `${branchId || "misc"}/services/${Date.now()}.${ext}`;
}

export function ServicesPanel({
  dict,
  branchId,
  services,
  categories,
  branches,
  enabledFeatures,
}: {
  dict: Dict;
  branchId?: string;
  services: ServiceRow[];
  categories: ServiceCategoryRow[];
  branches?: BranchOption[];
  enabledFeatures: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [showDeleted, setShowDeleted] = useState(false);
  const [branchFilter, setBranchFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRow | null>(null);
  const [toDelete, setToDelete] = useState<ServiceRow | null>(null);
  const [uploading, setUploading] = useState(false);

  const multiBranch = !!branches && branches.length > 0;
  const branchNames = useMemo(
    () => new Map((branches ?? []).map((branch) => [branch.id, branch.name])),
    [branches],
  );
  const categoryNames = useMemo(
    () =>
      new Map(
        categories
          .filter((category) => !category.deleted_at)
          .map((category) => [category.id, category.name]),
      ),
    [categories],
  );

  const scoped = useMemo(
    () =>
      multiBranch && branchFilter !== "all"
        ? services.filter((s) => s.branch_id === branchFilter)
        : services,
    [services, branchFilter, multiBranch],
  );

  /** Categories offered by the filter chips for the visible branch. */
  const filterCategories = useMemo(() => {
    if (multiBranch && branchFilter === "all") return [];
    return categories
      .filter(
        (category) =>
          !category.deleted_at &&
          (!multiBranch || category.branch_id === branchFilter),
      )
      .sort(
        (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
      );
  }, [categories, multiBranch, branchFilter]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const service of scoped) {
      if (service.is_deleted) continue;
      const key = service.category_id ?? NO_CATEGORY;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [scoped]);

  const scopeTotal = useMemo(
    () => scoped.filter((service) => !service.is_deleted).length,
    [scoped],
  );

  const rows = useMemo(() => {
    const filtered = scoped.filter((service) => {
      if (categoryFilter === "all") return true;
      if (categoryFilter === NO_CATEGORY) return !service.category_id;
      return service.category_id === categoryFilter;
    });
    return showDeleted ? filtered : filtered.filter((s) => !s.is_deleted);
  }, [scoped, showDeleted, categoryFilter]);

  const { setPage, pageCount, safePage, visible } = usePagedRows(
    rows,
    PAGE_SIZE,
  );

  const defaultBranchId =
    branchFilter !== "all"
      ? branchFilter
      : (branchId ?? (branches?.length === 1 ? branches[0].id : ""));

  const serviceInitialValues = useMemo<DefaultValues<ServiceValues>>(
    () =>
      editing
        ? {
            branch_id: editing.branch_id,
            name: editing.name,
            price: editing.price,
            has_serial: editing.has_serial,
            serial_number: editing.serial_number ?? "",
            image_url: editing.image_url ?? "",
            show_in_store: editing.show_in_store,
            category_id: editing.category_id ?? NO_CATEGORY,
            category_name: "",
          }
        : {
            branch_id: defaultBranchId,
            name: "",
            price: undefined,
            has_serial: false,
            serial_number: "",
            image_url: "",
            show_in_store: true,
            category_id: NO_CATEGORY,
            category_name: "",
          },
    [editing, defaultBranchId],
  );

  function run(
    op: () => Promise<{ ok: true } | { ok: false; error: string }>,
    success: string,
  ) {
    startTransition(async () => {
      const result = await op();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  function applyVisibility(ids: string[], visible: boolean) {
    if (ids.length === 0) return;
    run(
      () => setServicesStoreVisibilityAction({ ids, visible }),
      dict.branchDetail.storeVisibilityUpdated,
    );
  }

  async function handleUpload(
    file: File,
    targetBranchId: string,
    onChange: (url: string) => void,
  ) {
    setUploading(true);
    try {
      const blob = await resizeImage(file, 800, 0.6);
      const supabase = createClient();
      const ext =
        blob.type === "image/avif"
          ? "avif"
          : blob.type === "image/webp"
            ? "webp"
            : "jpg";
      const path = serviceImagePath(targetBranchId, ext);
      const { error } = await supabase.storage
        .from("service-photos")
        .upload(path, blob, { contentType: blob.type, upsert: true });
      if (error) throw error;
      const { data } = supabase.storage
        .from("service-photos")
        .getPublicUrl(path);
      onChange(data.publicUrl);
      toast.success(dict.branchDetail.photoUploaded);
    } catch (error) {
      console.error(error);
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
          <div className="grid gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                {multiBranch ? (
                  <div className="w-full sm:w-52">
                    <BranchSelect
                      value={branchFilter}
                      onChange={(value) => {
                        setBranchFilter(value);
                        setCategoryFilter("all");
                        setPage(1);
                      }}
                      branches={branches}
                      allLabel={dict.catalog.allBranches}
                      placeholder={dict.catalog.chooseBranch}
                    />
                  </div>
                ) : null}
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={showDeleted}
                    onCheckedChange={(v) => {
                      setShowDeleted(v === true);
                      setPage(1);
                    }}
                  />
                  {dict.branchDetail.showDeletedServices}
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {enabledFeatures?.includes("online_store") && (
                  <>
                    <Button
                      variant="outline"
                      disabled={pending || rows.length === 0}
                      onClick={() =>
                        applyVisibility(
                          rows.filter((s) => !s.is_deleted).map((s) => s.id),
                          true,
                        )
                      }
                    >
                      <Eye />
                      {dict.branchDetail.showAllInStore}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={pending || rows.length === 0}
                      onClick={() =>
                        applyVisibility(
                          rows.filter((s) => !s.is_deleted).map((s) => s.id),
                          false,
                        )
                      }
                    >
                      <EyeOff />
                      {dict.branchDetail.hideAllInStore}
                    </Button>
                  </>
                )}

                <Button
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus />
                  {dict.branchDetail.addService}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label={dict.branchDetail.categories}
              >
                <Button
                  size="sm"
                  variant={categoryFilter === "all" ? "default" : "outline"}
                  className="rounded-full"
                  aria-pressed={categoryFilter === "all"}
                  onClick={() => {
                    setCategoryFilter("all");
                    setPage(1);
                  }}
                >
                  {dict.common.all}
                  <span className="tabular-nums opacity-70">{scopeTotal}</span>
                </Button>
                {filterCategories.map((category) => (
                  <Button
                    key={category.id}
                    size="sm"
                    variant={
                      categoryFilter === category.id ? "default" : "outline"
                    }
                    className="rounded-full"
                    aria-pressed={categoryFilter === category.id}
                    onClick={() => {
                      setCategoryFilter(category.id);
                      setPage(1);
                    }}
                  >
                    {category.name}
                    <span className="tabular-nums opacity-70">
                      {categoryCounts.get(category.id) ?? 0}
                    </span>
                  </Button>
                ))}
                {(categoryCounts.get(NO_CATEGORY) ?? 0) > 0 ? (
                  <Button
                    size="sm"
                    variant={
                      categoryFilter === NO_CATEGORY ? "default" : "outline"
                    }
                    className="rounded-full"
                    aria-pressed={categoryFilter === NO_CATEGORY}
                    onClick={() => {
                      setCategoryFilter(NO_CATEGORY);
                      setPage(1);
                    }}
                  >
                    {dict.branchDetail.noCategory}
                    <span className="tabular-nums opacity-70">
                      {categoryCounts.get(NO_CATEGORY) ?? 0}
                    </span>
                  </Button>
                ) : null}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCategoriesOpen(true)}
              >
                <Tags />
                {dict.branchDetail.manageCategories}
              </Button>
            </div>
          </div>
        }
        empty={services?.length === 0}
        emptyState={
          <div className="grid place-items-center gap-3 py-12 text-center">
            <CheckCircle2 className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              {dict.branchDetail.servicesEmpty}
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
        disabled={pending}
      >
        {/* Desktop / tablet ≥ md: table */}
        <div className="hidden overflow-x-auto rounded-lg border md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{dict.branchDetail.serviceName}</TableHead>
                <TableHead>{dict.branchDetail.category}</TableHead>
                {multiBranch ? (
                  <TableHead>{dict.catalog.branch}</TableHead>
                ) : null}
                <TableHead>{dict.branchDetail.price}</TableHead>
                <TableHead>{dict.branchDetail.serialNumber}</TableHead>
                <TableHead>{dict.branchDetail.storeVisibility}</TableHead>
                <TableHead>{dict.branches.status}</TableHead>
                <TableHead className="text-end">
                  {dict.branches.actions}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {s.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={s.image_url}
                          alt={s.name}
                          className="size-10 rounded-lg border object-cover"
                        />
                      ) : (
                        <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-lg">
                          <CheckCircle2 className="size-4" />
                        </span>
                      )}
                      <span>{s.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {s.category_id
                      ? (categoryNames.get(s.category_id) ?? "—")
                      : dict.branchDetail.noCategory}
                  </TableCell>
                  {multiBranch ? (
                    <TableCell className="text-muted-foreground text-sm">
                      {branchNames.get(s.branch_id) ?? "—"}
                    </TableCell>
                  ) : null}
                  <TableCell className="font-medium" dir="ltr">
                    {formatMoney(dict, s.price)}
                  </TableCell>
                  <TableCell dir="ltr">
                    {s.has_serial ? (
                      <Badge variant="outline" className="font-mono">
                        {s.serial_number || "—"}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      disabled={pending || s.is_deleted}
                      onClick={() => applyVisibility([s.id], !s.show_in_store)}
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50"
                    >
                      {s.show_in_store ? (
                        <Eye className="text-success size-3.5" />
                      ) : (
                        <EyeOff className="text-muted-foreground size-3.5" />
                      )}
                      {s.show_in_store
                        ? dict.branchDetail.visibleInStore
                        : dict.branchDetail.hiddenFromStore}
                    </button>
                  </TableCell>
                  <TableCell>
                    {s.is_deleted ? (
                      <Badge variant="destructive">
                        {dict.branches.deleted}
                      </Badge>
                    ) : (
                      <Badge variant="default">{dict.branches.active}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-end">
                    <ServiceRowActions
                      dict={dict}
                      service={s}
                      onEdit={() => {
                        setEditing(s);
                        setFormOpen(true);
                      }}
                      onDelete={() => setToDelete(s)}
                      onRestore={() =>
                        run(
                          () =>
                            restoreServiceAction({
                              id: s.id,
                              branch_id: s.branch_id,
                            }),
                          dict.branchDetail.serviceRestored,
                        )
                      }
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Mobile / tablet < md: cards */}
        <div className="grid gap-3 md:hidden">
          {visible.map((s) => (
            <div key={s.id} className="rounded-lg border p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {s.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={s.image_url}
                      alt={s.name}
                      className="size-10 rounded-lg border object-cover"
                    />
                  ) : null}
                  <span className="truncate font-medium">{s.name}</span>
                </div>
                {s.is_deleted ? (
                  <Badge variant="destructive">{dict.branches.deleted}</Badge>
                ) : (
                  <Badge variant="default">{dict.branches.active}</Badge>
                )}
              </div>
              <div className="mt-2">
                <button
                  type="button"
                  disabled={pending || s.is_deleted}
                  onClick={() => applyVisibility([s.id], !s.show_in_store)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium disabled:opacity-50"
                >
                  {s.show_in_store ? (
                    <Eye className="text-success size-3.5" />
                  ) : (
                    <EyeOff className="text-muted-foreground size-3.5" />
                  )}
                  {s.show_in_store
                    ? dict.branchDetail.visibleInStore
                    : dict.branchDetail.hiddenFromStore}
                </button>
              </div>
              {multiBranch ? (
                <p className="text-muted-foreground mt-1 text-xs">
                  {dict.catalog.branch}: {branchNames.get(s.branch_id) ?? "—"}
                </p>
              ) : null}
              <dl className="text-muted-foreground mt-2 grid gap-1 text-sm">
                <div className="flex items-center gap-2">
                  <dt>{dict.branchDetail.category}</dt>
                  <dd className="ms-0 font-medium">
                    {s.category_id
                      ? (categoryNames.get(s.category_id) ?? "—")
                      : dict.branchDetail.noCategory}
                  </dd>
                </div>
                <div className="flex items-center gap-2">
                  <dd className="ms-0 font-medium" dir="ltr">
                    {formatMoney(dict, s.price)}
                  </dd>
                </div>
                {s.has_serial ? (
                  <div dir="ltr" className="font-mono text-xs">
                    {s.serial_number || "—"}
                  </div>
                ) : null}
              </dl>
              <div className="mt-3 flex justify-end">
                <ServiceRowActions
                  dict={dict}
                  service={s}
                  onEdit={() => {
                    setEditing(s);
                    setFormOpen(true);
                  }}
                  onDelete={() => setToDelete(s)}
                  onRestore={() =>
                    run(
                      () =>
                        restoreServiceAction({
                          id: s.id,
                          branch_id: s.branch_id,
                        }),
                      dict.branchDetail.serviceRestored,
                    )
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </CrudPanel>

      <RowFormDialog<ServiceValues>
        dict={dict}
        open={formOpen}
        onOpenChange={setFormOpen}
        title={
          editing ? dict.branchDetail.editService : dict.branchDetail.addService
        }
        description={dict.branchDetail.servicesEmpty}
        submitLabel={editing ? dict.branches.save : dict.branches.create}
        success={dict.branchDetail.serviceSaved}
        resolver={zodResolver(serviceSchema(dict))}
        initialValues={serviceInitialValues}
        onSubmit={(values) =>
          editing
            ? updateServiceAction({ ...values, id: editing.id })
            : upsertServiceAction(values)
        }
      >
        {(form) => (
          <ServiceFormFields
            form={form}
            dict={dict}
            branches={branches}
            categories={categories}
            editing={editing !== null}
            uploading={uploading}
            enabledFeatures={enabledFeatures}
            onUpload={(file) =>
              handleUpload(file, form.getValues("branch_id"), (url) =>
                form.setValue("image_url", url, { shouldDirty: true }),
              )
            }
          />
        )}
      </RowFormDialog>

      <ServiceCategoriesDialog
        dict={dict}
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        branchId={
          defaultBranchId || branches?.[0]?.id || services[0]?.branch_id || ""
        }
        branches={branches}
        categories={categories}
      />

      <ConfirmDelete
        dict={dict}
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={dict.branchDetail.deleteServiceTitle}
        description={replaceTemplate(
          dict.branchDetail.deleteServiceDescription,
          {
            name: toDelete?.name ?? "",
          },
        )}
        onConfirm={() => {
          const row = toDelete;
          if (!row) return Promise.resolve({ ok: false, error: "" });
          return softDeleteServiceAction({
            id: row.id,
            branch_id: row.branch_id,
          });
        }}
        success={dict.branchDetail.serviceDeleted}
      />
    </>
  );
}

function ServiceRowActions({
  dict,
  service,
  onEdit,
  onDelete,
  onRestore,
}: {
  dict: Dict;
  service: ServiceRow;
  onEdit: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={dict.branches.actions}>
          {service.is_deleted ? (
            <RotateCcw />
          ) : (
            <span className="text-muted-foreground text-sm">•••</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{service.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {service.is_deleted ? (
          <DropdownMenuItem onClick={onRestore}>
            <RotateCcw />
            {dict.branchDetail.restoreService}
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onClick={onEdit}>
              <Pencil />
              {dict.branchDetail.editService}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2 />
              {dict.branches.delete}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ServiceFormFields({
  form,
  dict,
  branches,
  categories,
  editing,
  uploading,
  onUpload,
  enabledFeatures,
}: {
  form: UseFormReturn<ServiceValues>;
  dict: Dict;
  branches?: BranchOption[];
  categories: ServiceCategoryRow[];
  editing: boolean;
  uploading: boolean;
  onUpload: (file: File) => void;
  enabledFeatures?: string[];
}): ReactNode {
  const hasSerial = form.watch("has_serial");
  const imageUrl = form.watch("image_url");
  const selectedBranchId = form.watch("branch_id");
  const categoryId = form.watch("category_id") ?? NO_CATEGORY;
  const branchCategories = categories
    .filter(
      (category) =>
        !category.deleted_at && category.branch_id === selectedBranchId,
    )
    .sort(
      (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
    );

  return (
    <>
      {branches ? (
        <FormField
          control={form.control}
          name="branch_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.catalog.branch}</FormLabel>
              <FormControl>
                <BranchSelect
                  value={field.value}
                  onChange={(value) => {
                    field.onChange(value);
                    // Categories are branch-scoped: a category picked for the
                    // previous branch must not survive the switch.
                    const current = form.getValues("category_id");
                    const stillValid =
                      !current ||
                      current === NO_CATEGORY ||
                      current === NEW_CATEGORY ||
                      categories.some(
                        (category) =>
                          category.id === current &&
                          category.branch_id === value,
                      );
                    if (!stillValid) {
                      form.setValue("category_id", NO_CATEGORY, {
                        shouldDirty: true,
                      });
                    }
                  }}
                  branches={branches}
                  placeholder={dict.catalog.chooseBranch}
                  disabled={editing}
                />
              </FormControl>
              {branches.length === 0 ? (
                <p className="text-muted-foreground text-xs">
                  {dict.branches.noBranches}
                </p>
              ) : null}
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}

      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branchDetail.serviceName}</FormLabel>
            <FormControl>
              <Input
                placeholder={dict.branchDetail.serviceNamePlaceholder}
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="category_id"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branchDetail.category}</FormLabel>
            <FormControl>
              <ServiceCategorySelect
                value={field.value ?? NO_CATEGORY}
                onChange={(value) => {
                  field.onChange(value);
                  if (value !== NEW_CATEGORY) {
                    form.setValue("category_name", "");
                  }
                }}
                categories={branchCategories}
                placeholder={dict.branchDetail.categoryPlaceholder}
                noneLabel={dict.branchDetail.noCategory}
                newLabel={dict.branchDetail.newCategory}
                disabled={!selectedBranchId}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {categoryId === NEW_CATEGORY ? (
        <FormField
          control={form.control}
          name="category_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.branchDetail.categoryName}</FormLabel>
              <FormControl>
                <Input
                  placeholder={dict.branchDetail.categoryNamePlaceholder}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}

      <FormField
        control={form.control}
        name="price"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{dict.branchDetail.price}</FormLabel>
            <FormControl>
              <Input
                type="number"
                step="0.01"
                min="0"
                dir="ltr"
                placeholder="0.00"
                value={field.value ?? ""}
                onChange={(e) =>
                  field.onChange(
                    e.target.value === "" ? undefined : Number(e.target.value),
                  )
                }
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid gap-2">
        <label className="text-sm font-medium">
          {dict.branchDetail.servicePhoto}
        </label>
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={String(imageUrl)}
            alt={dict.branchDetail.servicePhoto}
            className="h-24 w-24 rounded-lg border object-cover"
          />
        ) : null}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm hover:bg-muted">
          <Upload className="size-4" />
          {uploading
            ? dict.branchDetail.uploading
            : dict.branchDetail.uploadServicePhoto}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUpload(file);
            }}
          />
        </label>
        <Input type="hidden" {...form.register("image_url")} />
      </div>

      {enabledFeatures?.includes("online_store") && (
        <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium">
              {dict.branchDetail.showInStore}
            </p>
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
      )}

      <FormField
        control={form.control}
        name="has_serial"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
            <FormLabel className="text-sm font-medium">
              {dict.branchDetail.hasSerial}
            </FormLabel>
            <FormControl>
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                aria-label={dict.branchDetail.hasSerial}
              />
            </FormControl>
          </FormItem>
        )}
      />

      {hasSerial ? (
        <FormField
          control={form.control}
          name="serial_number"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{dict.branchDetail.serialNumber}</FormLabel>
              <FormControl>
                <Input
                  dir="ltr"
                  placeholder={dict.branchDetail.serialNumberPlaceholder}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
    </>
  );
}
