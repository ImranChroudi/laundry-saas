/** Rows shown per page in the products table. */
export const PAGE_SIZE = 8;

/** Built outside render so the upload path stays unique and pure. */
export function productPhotoPath(branchId: string, ext: string) {
  return `${branchId || "misc"}/${Date.now()}.${ext}`;
}
