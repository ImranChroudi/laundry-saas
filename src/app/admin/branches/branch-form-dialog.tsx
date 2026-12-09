"use client";

import { useEffect, useTransition } from "react";
import { ExternalLink, Loader2, MapPin } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { createBranchAction, updateBranchAction } from "@/actions/branches";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Dict } from "@/lib/i18n/dictionaries";
import { mapEmbedUrl, mapLink, parseMapCoords } from "@/lib/maps";
import {
  branchFormSchema,
  type BranchFormValues,
} from "@/lib/validators/branches";

export type BranchRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  map_url: string | null;
  latitude: number | null;
  longitude: number | null;
  is_active: boolean;
  is_deleted: boolean;
  deleted_at: string | null;
  last_login: string | null;
  last_logout: string | null;
  created_at: string;
  updated_at: string;
  cash_balance: number;
  timezone: string | null;
};

export function BranchFormDialog({
  dict,
  branch,
  open,
  onOpenChange,
}: {
  dict: Dict;
  branch: BranchRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const editing = branch !== null;
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const form = useForm<BranchFormValues>({
    resolver: zodResolver(branchFormSchema(dict)),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      address: "",
      mapUrl: "",
      password: "",
      id: undefined,
      is_active: true,
    },
  });

  useEffect(() => {
    if (open) {
      form.reset(
        editing
          ? {
              id: branch.id,
              name: branch.name,
              email: branch.email,
              phone: branch.phone ?? "",
              address: branch.address ?? "",
              mapUrl: branch.map_url ?? "",
              password: "",
              is_active: branch.is_active,
            }
          : {
              name: "",
              email: "",
              phone: "",
              address: "",
              mapUrl: "",
              password: "",
              id: undefined,
              is_active: true,
            }
      );
    }
  }, [open, branch, editing, form]);

  const mapUrl = form.watch("mapUrl");
  const coords = parseMapCoords(mapUrl);

  function onSubmit(values: BranchFormValues) {
    startTransition(async () => {
      const result = editing
        ? await updateBranchAction(values)
        : await createBranchAction(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(editing ? dict.branches.updatedSuccess : dict.branches.createdSuccess);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? dict.branches.edit : dict.branches.add}
          </DialogTitle>
          <DialogDescription>{dict.branches.description}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="grid gap-4"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branches.name}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={dict.branches.namePlaceholder}
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branches.email}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      dir="ltr"
                      placeholder={dict.branches.emailPlaceholder}
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branches.phone}</FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      dir="ltr"
                      placeholder={dict.branches.phonePlaceholder}
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branches.address}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={dict.branches.addressPlaceholder}
                      autoComplete="street-address"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="mapUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{dict.branches.mapUrl}</FormLabel>
                  <FormControl>
                    <Input
                      type="url"
                      dir="ltr"
                      placeholder="https://maps.google.com/..."
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <p className="text-muted-foreground text-xs">
                    {dict.branches.mapUrlHint}
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

            {coords ? (
              <div className="grid gap-2 rounded-xl border p-3">
                <p className="text-success flex items-center gap-1.5 text-xs font-medium">
                  <MapPin className="size-3.5" />
                  {dict.branches.mapDetected}
                </p>
                <div className="overflow-hidden rounded-lg border">
                  <iframe
                    src={mapEmbedUrl(coords)}
                    title={dict.branches.mapPreview}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="h-40 w-full border-0"
                  />
                </div>
                <a
                  href={mapLink(coords)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                >
                  {dict.branches.openInMaps}
                  <ExternalLink className="size-3" />
                </a>
              </div>
            ) : mapUrl?.trim() ? (
              <p className="text-warning text-xs">{dict.branches.mapNotDetected}</p>
            ) : null}

            {!editing ? (
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{dict.branches.loginPassword}</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        dir="ltr"
                        placeholder="••••••••"
                        autoComplete="new-password"
                        {...field}
                      />
                    </FormControl>
                    <p className="text-muted-foreground text-xs">
                      {dict.branches.loginPasswordHint}
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            {editing ? (
              <FormField
                control={form.control}
                name="is_active"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <FormLabel className="text-sm font-medium">
                        {dict.branches.activeLabel}
                      </FormLabel>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        aria-label={dict.branches.activeLabel}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            ) : null}

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={pending}
              >
                {dict.branches.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                {editing ? dict.branches.save : dict.branches.create}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}