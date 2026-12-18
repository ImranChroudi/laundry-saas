"use client";

import { ExternalLink, MapPin } from "lucide-react";
import type { UseFormReturn } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { Dict } from "@/lib/i18n/dictionaries";
import { mapEmbedUrl, mapLink, type MapCoords } from "@/lib/maps";
import type { BranchFormValues } from "@/lib/validators/branches";

/** Step 2 (create) / edit: the Google Maps link and its live preview. */
export function BranchLocationFields({
  dict,
  form,
  mapUrl,
  coords,
}: {
  dict: Dict;
  form: UseFormReturn<BranchFormValues>;
  mapUrl: string | undefined;
  coords: MapCoords | null;
}) {
  return (
    <>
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
    </>
  );
}
