/**
 * Database type tree generated from the Postgres schema (Supabase).
 *
 * This is a TEMPORARY placeholder so the project type-checks before Phase 2.
 * Once the real schema exists, run:
 *   npx supabase gen types typescript --local > src/types/database.ts
 * (or the equivalent for your remote project) to overwrite this file.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
