/**
 * Dev helper: seed realistic test orders for one branch.
 *
 *   npm run seed-orders -- --count=100
 *   npm run seed-orders -- --branch="Main" --count=100
 *   npm run seed-orders -- --clean        # remove what this script created
 *   npm run seed-orders -- --dry-run      # print the plan, write nothing
 *
 * Everything it creates is tagged so it can be removed cleanly:
 *   - orders are attributed to the employee "Seed Bot" (matricule SEED)
 *   - customers are named "Test Customer N" with phones 06000000NN
 * Cash balances are NOT touched (no paid_at cash sync, no cash log rows).
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.
 * This writes directly to the configured database — point it at dev, not prod.
 */
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { WebSocket as NodeWebSocket } from "undici";

import type { Database } from "../src/types/database";

const SEED_EMPLOYEE_NAME = "Seed Bot";
const SEED_EMPLOYEE_MATRICULE = "SEED";
const SEED_CUSTOMER_NAME = "Test Customer";
const SEED_PHONE_PREFIX = "06000000";
const SEED_CUSTOMERS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

type Args = {
  branch?: string;
  count: number;
  clean: boolean;
  dryRun: boolean;
};

function loadLocalEnv(file = ".env.local"): void {
  try {
    if (typeof process.loadEnvFile === "function") {
      process.loadEnvFile(resolve(file));
      return;
    }
  } catch {
    // fall through to the manual parser
  }
  try {
    const content = readFileSync(resolve(file), "utf8");
    for (const line of content.split("\n")) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)?\s*$/);
      if (!m) continue;
      const value = (m[2] ?? "").trim().replace(/^(['"])(.*)\1$/, "$2");
      if (process.env[m[1]] === undefined) process.env[m[1]] = value;
    }
  } catch {
    // No .env.local — environment variables must be exported instead.
  }
}

function parseArgs(argv: string[]): Args {
  const args: Args = { count: 100, clean: false, dryRun: false };
  for (const raw of argv) {
    const [key, value] = raw.split("=", 2);
    switch (key) {
      case "--branch":
        args.branch = value;
        break;
      case "--count":
        args.count = Math.max(1, Math.min(1000, Number(value) || 100));
        break;
      case "--clean":
        args.clean = true;
        break;
      case "--dry-run":
        args.dryRun = true;
        break;
      default:
        break;
    }
  }
  return args;
}

function createScriptClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in the environment."
    );
  }
  return createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    // Realtime is unused here, but createClient() still builds a Realtime
    // client, and Node 20 has no global WebSocket. Hand it undici's.
    // (The DOM type definitions of undici and @supabase/realtime-js differ
    // slightly; the runtime shapes are compatible.)
    realtime: { transport: NodeWebSocket as unknown as never },
  });
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function seedPhone(index: number): string {
  return `${SEED_PHONE_PREFIX}${String(index).padStart(2, "0")}`;
}

function nameFor(index: number): string {
  return `${SEED_CUSTOMER_NAME} ${index}`;
}

async function resolveBranch(
  supabase: SupabaseClient<Database>,
  wanted?: string
) {
  const base = supabase
    .from("branches")
    .select("id, name, organization_id")
    .is("deleted_at", null)
    .order("created_at", { ascending: true });

  if (wanted) {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        wanted
      );
    const { data, error } = isUuid
      ? await base.eq("id", wanted)
      : await base.ilike("name", `%${wanted}%`);
    if (error) throw error;
    const list = data ?? [];
    if (list.length !== 1) {
      throw new Error(
        list.length === 0
          ? `No branch matches "${wanted}".`
          : `"${wanted}" matches ${list.length} branches; pass the exact id.`
      );
    }
    return list[0];
  }

  const { data, error } = await base;
  if (error) throw error;
  const list = data ?? [];
  if (list.length === 0) throw new Error("No branches found.");
  if (list.length > 1) {
    throw new Error(
      `Several branches exist; pass one with --branch=<id|name>:\n` +
        list.map((b) => `  ${b.id}  ${b.name}`).join("\n")
    );
  }
  return list[0];
}

async function ensureSeedEmployee(
  supabase: SupabaseClient<Database>,
  branchId: string
): Promise<string> {
  const { data: existing, error } = await supabase
    .from("employees")
    .select("id")
    .eq("branch_id", branchId)
    .eq("matricule", SEED_EMPLOYEE_MATRICULE)
    .maybeSingle();
  if (error) throw error;
  if (existing) return existing.id;

  const { data: created, error: createError } = await supabase
    .from("employees")
    .insert({
      branch_id: branchId,
      name: SEED_EMPLOYEE_NAME,
      matricule: SEED_EMPLOYEE_MATRICULE,
    })
    .select("id")
    .single();
  if (createError || !created) {
    throw createError ?? new Error("Could not create the seed employee.");
  }
  console.log(`[info] created employee "${SEED_EMPLOYEE_NAME}".`);
  return created.id;
}

async function ensureServices(
  supabase: SupabaseClient<Database>,
  branchId: string
) {
  const select = () =>
    supabase
      .from("services")
      .select("id, name, price")
      .eq("branch_id", branchId)
      .eq("is_deleted", false)
      .order("name");

  let { data, error } = await select();
  if (error) throw error;
  if (data && data.length > 0) return data;

  const { error: createError } = await supabase.from("services").insert([
    { branch_id: branchId, name: "غسيل عادي", price: 20 },
    { branch_id: branchId, name: "غسيل وكوي", price: 35 },
    { branch_id: branchId, name: "تنظيف جاف", price: 50 },
  ]);
  if (createError) throw createError;
  ({ data, error } = await select());
  if (error) throw error;
  console.log(`[info] created ${data?.length ?? 0} services for the branch.`);
  return data ?? [];
}

async function ensureCustomers(supabase: SupabaseClient<Database>, branchId: string) {
  const phones = Array.from({ length: SEED_CUSTOMERS }, (_, i) => seedPhone(i + 1));
  const { data: existing, error } = await supabase
    .from("customers")
    .select("id, name, phone")
    .eq("branch_id", branchId)
    .in("phone", phones);
  if (error) throw error;

  const byPhone = new Map((existing ?? []).map((c) => [c.phone, c]));
  const missing = phones
    .map((phone, i) => ({ phone, name: nameFor(i + 1) }))
    .filter((c) => !byPhone.has(c.phone));

  if (missing.length > 0) {
    const { data: created, error: createError } = await supabase
      .from("customers")
      .insert(missing.map((c) => ({ branch_id: branchId, name: c.name, phone: c.phone })))
      .select("id, name, phone");
    if (createError) throw createError;
    for (const c of created ?? []) byPhone.set(c.phone, c);
    console.log(`[info] created ${created?.length ?? 0} test customers.`);
  }

  return phones
    .map((phone) => byPhone.get(phone))
    .filter((c): c is { id: string; name: string; phone: string | null } => !!c);
}

function buildOrder(index: number, services: { id: string; name: string; price: number }[]) {
  const status = pick([
    "pending",
    "pending",
    "ready",
    "ready",
    "ready",
    "completed",
    "cancelled",
  ] as const);
  const daysAgo = randomInt(0, 74);
  const createdAt = new Date(
    Date.now() - daysAgo * DAY_MS - randomInt(0, 23) * 60 * 60 * 1000
  );
  const delivery = Math.random() < 0.25;
  const deliveryPrice = delivery ? randomInt(2, 6) * 5 : 0;
  const paid = status === "completed" ? true : Math.random() < 0.6;
  const pickupAt =
    Math.random() < 0.5
      ? new Date(createdAt.getTime() + randomInt(1, 5) * DAY_MS).toISOString()
      : null;
  const old = daysAgo > 30;
  const warnedAt =
    old && Math.random() < 0.4
      ? new Date(createdAt.getTime() + 31 * DAY_MS).toISOString()
      : null;

  const items = Array.from({ length: randomInt(1, 3) }, () => {
    const service = pick(services);
    return {
      service_id: service.id,
      service_name: service.name,
      unit_price: Number(service.price),
      quantity: randomInt(1, 3),
    };
  });

  const subtotal = items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
  const totalPrice = Math.round((subtotal + deliveryPrice) * 100) / 100;

  return {
    index,
    order: {
      status,
      paid,
      paid_at: paid ? createdAt.toISOString() : null,
      payment_method: pick(["cash", "card", "other"]),
      delivery,
      delivery_price: deliveryPrice,
      delivery_address: delivery ? `حي النور، زنقة ${randomInt(1, 60)}` : null,
      pickup_address: delivery ? `شارع محمد الخامس، رقم ${randomInt(1, 200)}` : null,
      pickup_at: pickupAt,
      subtotal,
      total_price: totalPrice,
      created_at: createdAt.toISOString(),
      updated_at: createdAt.toISOString(),
      completed_at: status === "completed" ? createdAt.toISOString() : null,
      customer_warned_at: warnedAt,
      source: "walk_in",
    },
    items,
  };
}

async function clean(
  supabase: SupabaseClient<Database>,
  branch: { id: string; name: string }
) {
  const { data: employee } = await supabase
    .from("employees")
    .select("id")
    .eq("branch_id", branch.id)
    .eq("matricule", SEED_EMPLOYEE_MATRICULE)
    .maybeSingle();

  let removedOrders = 0;
  if (employee) {
    const { data: orders, error } = await supabase
      .from("orders")
      .select("id")
      .eq("branch_id", branch.id)
      .eq("employee_id", employee.id);
    if (error) throw error;

    const ids = (orders ?? []).map((o) => o.id);
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500);
      const { error: itemsError } = await supabase
        .from("order_items")
        .delete()
        .in("order_id", chunk);
      if (itemsError) throw itemsError;
      const { error: ordersError } = await supabase
        .from("orders")
        .delete()
        .in("id", chunk);
      if (ordersError) throw ordersError;
    }
    removedOrders = ids.length;

    const { error: employeeError } = await supabase
      .from("employees")
      .delete()
      .eq("id", employee.id);
    if (employeeError) throw employeeError;
  }

  const phones = Array.from({ length: SEED_CUSTOMERS }, (_, i) => seedPhone(i + 1));
  const { data: customers, error: customersError } = await supabase
    .from("customers")
    .select("id")
    .eq("branch_id", branch.id)
    .in("phone", phones);
  if (customersError) throw customersError;

  let removedCustomers = 0;
  for (const customer of customers ?? []) {
    const { count } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", customer.id);
    if ((count ?? 0) === 0) {
      const { error } = await supabase
        .from("customers")
        .delete()
        .eq("id", customer.id);
      if (!error) removedCustomers += 1;
    }
  }

  console.log(
    `[clean] removed ${removedOrders} seeded orders and ${removedCustomers} test customers from "${branch.name}".`
  );
}

// Continue from the highest known number so a crashed run never collides.
async function resolveLastOrderNumber(
  supabase: SupabaseClient<Database>,
  branchId: string
): Promise<number> {
  const [{ data: counter }, { data: lastOrder }] = await Promise.all([
    supabase
      .from("branch_order_counters")
      .select("current_order_number")
      .eq("branch_id", branchId)
      .maybeSingle(),
    supabase
      .from("orders")
      .select("order_number")
      .eq("branch_id", branchId)
      .order("order_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  return Math.max(
    Number(counter?.current_order_number ?? 0),
    Number(lastOrder?.order_number ?? 0)
  );
}

async function seed(
  supabase: SupabaseClient<Database>,
  branch: { id: string; name: string },
  args: Args
) {
  const lastNumber = await resolveLastOrderNumber(supabase, branch.id);

  if (args.dryRun) {
    console.log(
      `[dry-run] would create ${args.count} orders on "${branch.name}" (numbers ${lastNumber + 1}..${lastNumber + args.count}). Nothing written.`
    );
    return;
  }

  const employeeId = await ensureSeedEmployee(supabase, branch.id);
  const services = await ensureServices(supabase, branch.id);
  const customers = await ensureCustomers(supabase, branch.id);
  if (customers.length === 0) throw new Error("No customers to attach orders to.");

  let number = lastNumber;
  let created = 0;
  for (let i = 0; i < args.count; i += 1) {
    const customer = customers[i % customers.length];
    const { order, items } = buildOrder(i, services);
    number += 1;

    const { data: inserted, error } = await supabase
      .from("orders")
      .insert({
        ...order,
        branch_id: branch.id,
        order_number: number,
        customer_id: customer.id,
        employee_id: employeeId,
      })
      .select("id")
      .single();
    if (error || !inserted) {
      throw new Error(
        `Order ${number} failed after ${created} inserted: ${error?.message ?? "unknown error"}. ` +
          `Re-run to continue from ${number + 1} (--count=${args.count - created}).`
      );
    }

    const { error: itemsError } = await supabase.from("order_items").insert(
      items.map((item) => ({ ...item, order_id: inserted.id }))
    );
    if (itemsError) {
      // Keep the dataset consistent rather than leaving a headerless order.
      await supabase.from("orders").delete().eq("id", inserted.id);
      throw itemsError;
    }

    created += 1;
    if (created % 10 === 0 || created === args.count) {
      process.stdout.write(`\r[seed] ${created}/${args.count} orders…`);
    }
  }
  process.stdout.write("\n");

  const { error: counterError } = await supabase
    .from("branch_order_counters")
    .upsert(
      { branch_id: branch.id, current_order_number: number },
      { onConflict: "branch_id" }
    );
  if (counterError) {
    console.warn(
      `[warn] could not update the order counter (${counterError.message}); next app order may reuse a number.`
    );
  }

  console.log(
    `[ok] created ${created} test orders on "${branch.name}" (#${number - created + 1}..#${number}).`
  );
  console.log(`[hint] remove them with: npm run seed-orders -- --clean`);
}

async function main() {
  loadLocalEnv();
  const args = parseArgs(process.argv.slice(2));
  const supabase = createScriptClient();
  const branch = await resolveBranch(supabase, args.branch);

  console.log(`[info] branch: ${branch.name} (${branch.id})`);
  if (args.clean) {
    await clean(supabase, branch);
    return;
  }
  await seed(supabase, branch, args);
}

main().catch((error) => {
  console.error("[failed]", error instanceof Error ? error.message : error);
  process.exit(1);
});
