"use client";

import { createClient } from "@/lib/supabase/client";

const BUCKET = "product-photos";

/**
 * Browser-only storage helper for product photos.
 *
 * The upload has to happen in the browser: the resized `Blob` only exists
 * there (it comes from a `File` the user picked), so this is the one place
 * that legitimately needs the browser client.
 */
export async function uploadProductPhoto(
  path: string,
  blob: Blob
): Promise<string> {
  const supabase = createClient();

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: blob.type, upsert: true });

  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);

  return data.publicUrl;
}
