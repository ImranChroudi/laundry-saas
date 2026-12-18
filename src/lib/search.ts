/**
 * Search normalization shared by the catalogue pickers (services, customers).
 *
 * The app ships Arabic and French copy, and staff type names with or without
 * diacritics/hamza. `normalizeSearchText` folds both languages to a comparable
 * form so "قهوة" matches "قهوه" and "Crème" matches "creme".
 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    // Latin accents + Arabic harakat/tatweel.
    .replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[ؤئ]/g, "ء")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
