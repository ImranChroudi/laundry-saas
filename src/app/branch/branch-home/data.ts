import "server-only";

/**
 * Branch homepage data lives in `@/services/branch-home.service`; this module
 * keeps the page-local import path (and the loader's documented contract)
 * stable.
 */
export { loadBranchHomeData } from "@/services/branch-home.service";
export type { BranchHomeData } from "@/services/branch-home.service";
