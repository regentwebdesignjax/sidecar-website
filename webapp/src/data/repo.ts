import { fromCents, toCents } from "../domain/money";
import { FunctionsFetchError, FunctionsHttpError } from "@supabase/supabase-js";
import type {
  Cents,
  Envelope,
  EnvelopeGroup,
  Membership,
  Person,
  Profile,
  Role,
  ScheduledItem,
  SplitRule,
  Summary,
  Transaction,
  Transfer,
} from "../domain/types";
import { supabase } from "./client";

/**
 * Every call the web app makes to the database, matching the iPhone app's
 * BudgetRepository: plain table writes where one statement is enough, and the
 * same stored procedures where several rows move together.
 */

interface Failure {
  message: string;
  code?: string;
}

export class RequestError extends Error {
  code: string | undefined;
  constructor({ message, code }: Failure) {
    super(message);
    this.code = code;
  }
}

/** The request never got an answer, so a write may or may not have landed. */
export const isDropped = (error: unknown) =>
  error instanceof RequestError && !error.code && /fetch|network|load failed/i.test(error.message);

function unwrap<T>({ data, error }: { data: T; error: Failure | null }): NonNullable<T> {
  if (error) throw new RequestError(error);
  return data as NonNullable<T>;
}

/** The API returns at most 1,000 rows and says nothing when it stops short. */
const PAGE = 1000;

async function allPages<Row>(
  page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: Failure | null }>,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const batch = unwrap(await page(rows.length, rows.length + PAGE - 1));
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

/**
 * Row level security doesn't reject an update or delete it won't allow; it
 * matches nothing and succeeds. Asking for the touched rows back turns that
 * into an error someone can see.
 */
function requireChange(result: { data: unknown[] | null; error: Failure | null }) {
  if (unwrap(result).length === 0) {
    throw new RequestError({
      message: "That didn't save. It may have been deleted, or your access to this budget changed.",
    });
  }
}

// Reads -----------------------------------------------------------------------

export async function currentBudgetId(): Promise<string | null> {
  const { data, error } = await supabase.rpc("current_budget_id");
  if (error) throw new RequestError(error);
  return data ?? null;
}

export async function memberships(): Promise<Membership[]> {
  const rows = unwrap(
    await supabase.from("my_budgets").select("id, name, role").order("joined_at"),
  );
  return rows.map((r) => ({ id: r.id, name: r.name, role: r.role as Role }));
}

export async function profile(userId: string): Promise<Profile | null> {
  const rows = unwrap(
    await supabase
      .from("profiles")
      .select("id, first_name, last_name, email, theme")
      .eq("id", userId)
      .limit(1),
  );
  const row = rows[0];
  return row
    ? {
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        email: row.email,
        theme: row.theme === "dark" ? "dark" : "light",
      }
    : null;
}

/** The look is saved on the account, so the iPhone app follows it too. */
export async function setTheme(userId: string, theme: Profile["theme"]) {
  requireChange(await supabase.from("profiles").update({ theme }).eq("id", userId).select("id"));
}

export async function timezone(budgetId: string): Promise<string | null> {
  const rows = unwrap(
    await supabase.from("budgets").select("timezone").eq("id", budgetId).limit(1),
  );
  return rows[0]?.timezone ?? null;
}

export async function summary(budgetId: string): Promise<Summary> {
  const rows = unwrap(
    await supabase
      .from("budget_summary")
      .select("balance, unallocated, starting_balance")
      .eq("budget_id", budgetId)
      .limit(1),
  );
  const row = rows[0];
  if (!row) throw new RequestError({ message: "This budget couldn't be read." });
  return {
    balance: toCents(row.balance),
    unallocated: toCents(row.unallocated),
    startingBalance: toCents(row.starting_balance),
  };
}

export async function envelopes(budgetId: string): Promise<Envelope[]> {
  const rows = unwrap(
    await supabase
      .from("envelope_balances")
      .select("id, name, icon_key, funded, spent, group_id")
      .eq("budget_id", budgetId)
      .order("sort_order"),
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    iconKey: r.icon_key,
    funded: toCents(r.funded),
    spent: toCents(r.spent),
    groupId: r.group_id,
  }));
}

export async function groups(budgetId: string): Promise<EnvelopeGroup[]> {
  return unwrap(
    await supabase
      .from("envelope_groups")
      .select("id, name")
      .eq("budget_id", budgetId)
      .order("sort_order")
      .order("created_at"),
  );
}

export async function transactions(budgetId: string): Promise<Transaction[]> {
  const rows = await allPages((from, to) =>
    supabase
      .from("transactions")
      .select(
        "id, envelope_id, name, note, amount, occurred_at, group_id, auto_posted, income_allocations(envelope_id, amount)",
      )
      .eq("budget_id", budgetId)
      .order("occurred_at", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return rows.map((r) => ({
    id: r.id,
    envelopeId: r.envelope_id,
    name: r.name,
    note: r.note,
    amount: toCents(r.amount),
    occurredAt: r.occurred_at,
    at: Date.parse(r.occurred_at),
    groupId: r.group_id,
    autoPosted: r.auto_posted ?? false,
    allocations: (r.income_allocations ?? [])
      .map((a: { envelope_id: string; amount: number }) => ({
        envelopeId: a.envelope_id,
        amount: toCents(a.amount),
      }))
      .sort((a: { amount: Cents }, b: { amount: Cents }) => b.amount - a.amount),
  }));
}

export async function transfers(budgetId: string): Promise<Transfer[]> {
  const rows = await allPages((from, to) =>
    supabase
      .from("envelope_transfers")
      .select("id, from_envelope, to_envelope, amount, created_at, kind")
      .eq("budget_id", budgetId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return rows.map((r) => ({
    id: r.id,
    from: r.from_envelope,
    to: r.to_envelope,
    amount: toCents(r.amount),
    at: Date.parse(r.created_at),
    kind: r.kind === "opening" ? "opening" : "move",
  }));
}

export async function scheduled(budgetId: string): Promise<ScheduledItem[]> {
  const rows = unwrap(
    await supabase
      .from("scheduled_items")
      .select("*, scheduled_splits(envelope_id, amount, kind, percent)")
      .eq("budget_id", budgetId)
      .order("next_date")
      .order("created_at"),
  );
  return rows.map((r) => ({
    id: r.id,
    envelopeId: r.envelope_id,
    name: r.name,
    amount: toCents(r.amount),
    cadence: r.cadence,
    nextDate: r.next_date,
    anchorDay: r.anchor_day ?? Number(r.next_date.slice(8)),
    split: new Map<string, SplitRule>(
      (r.scheduled_splits ?? []).map(
        (s: { envelope_id: string; kind: string; amount: number; percent: number }) => [
          s.envelope_id,
          s.kind === "percent"
            ? { kind: "percent", percent: Number(s.percent) }
            : { kind: "fixed", amount: toCents(s.amount) },
        ],
      ),
    ),
  }));
}

// Writes ----------------------------------------------------------------------

export interface EntryFields {
  envelopeId: string | null;
  name: string;
  note: string | null;
  /** Signed. */
  amount: Cents;
  occurredAt: string;
}

const row = (f: EntryFields) => ({
  envelope_id: f.envelopeId,
  name: f.name,
  note: f.note,
  amount: fromCents(f.amount),
  occurred_at: f.occurredAt,
});

/**
 * The id is made by the form and kept across retries, so pressing Save again
 * after a dropped connection can't log the same purchase twice. If the first
 * attempt did land, the second updates it to what the form says now.
 */
export async function addTransaction(budgetId: string, id: string, fields: EntryFields) {
  const { error } = await supabase
    .from("transactions")
    .insert({ id, budget_id: budgetId, ...row(fields) });
  if (error?.code === "23505") return updateTransaction(id, fields);
  if (error) throw new RequestError(error);
}

export async function updateTransaction(id: string, fields: EntryFields) {
  requireChange(await supabase.from("transactions").update(row(fields)).eq("id", id).select("id"));
}

export async function deleteTransaction(id: string) {
  requireChange(await supabase.from("transactions").delete().eq("id", id).select("id"));
}

export interface SplitFields {
  name: string;
  note: string | null;
  /** Positive amounts; the database stores them as money out. */
  parts: { envelopeId: string | null; amount: Cents }[];
  occurredAt: string;
}

const splitArgs = (f: SplitFields) => ({
  p_name: f.name,
  p_parts: f.parts.map((p) => ({ envelope_id: p.envelopeId, amount: fromCents(p.amount) })),
  p_occurred_at: f.occurredAt,
  p_note: f.note,
});

async function call(name: string, args: Record<string, unknown>) {
  const { error } = await supabase.rpc(name, args);
  if (error) throw new RequestError(error);
}

export const addSplit = (budgetId: string, fields: SplitFields) =>
  call("create_split_transaction", { p_budget: budgetId, ...splitArgs(fields) });

/** Swaps every part in one step, keeping the purchase's id. */
export const replaceSplit = (groupId: string, fields: SplitFields) =>
  call("replace_split_transaction", { p_group: groupId, ...splitArgs(fields) });

export async function deleteSplit(groupId: string) {
  // Straight to the table rather than delete_transaction_group, which can't
  // say when it deleted nothing.
  requireChange(
    await supabase.from("transactions").delete().eq("group_id", groupId).select("id"),
  );
}

/** Null on either side means unallocated. */
export const transfer = (from: string | null, to: string | null, amount: Cents) =>
  call("transfer_funds", { p_from: from, p_to: to, p_amount: fromCents(amount) });

/** The sort order that puts a new row after the others. */
async function lastPlace(table: "envelopes" | "envelope_groups", budgetId: string) {
  const rows = unwrap(
    await supabase
      .from(table)
      .select("sort_order")
      .eq("budget_id", budgetId)
      .order("sort_order", { ascending: false })
      .limit(1),
  );
  return (rows[0]?.sort_order ?? -1) + 1;
}

/**
 * Through the database's own function, so that an opening amount is recorded
 * as coming out of unallocated. It takes the group's name, not its id.
 */
export async function addEnvelope(
  budgetId: string,
  fields: { name: string; iconKey: string; groupName: string; funded: Cents },
) {
  await call("create_envelope", {
    p_budget: budgetId,
    p_name: fields.name,
    p_icon: fields.iconKey,
    p_funded: fromCents(fields.funded),
    p_sort: await lastPlace("envelopes", budgetId),
    p_group: fields.groupName,
  });
}

export async function updateEnvelope(
  id: string,
  fields: { name: string; iconKey: string; groupId: string },
) {
  requireChange(
    await supabase
      .from("envelopes")
      .update({ name: fields.name, icon_key: fields.iconKey, group_id: fields.groupId })
      .eq("id", id)
      .select("id"),
  );
}

export async function deleteEnvelope(id: string) {
  requireChange(await supabase.from("envelopes").delete().eq("id", id).select("id"));
}

/** Safe to repeat with the same id, which then only sets the name. */
export async function addGroup(budgetId: string, id: string, name: string) {
  const { error } = await supabase.from("envelope_groups").insert({
    id,
    budget_id: budgetId,
    name,
    sort_order: await lastPlace("envelope_groups", budgetId),
  });
  if (error?.code === "23505" && error.message.includes("envelope_groups_pkey")) {
    return renameGroup(id, name);
  }
  if (error) throw groupError(error, name);
}

export async function renameGroup(id: string, name: string) {
  const result = await supabase.from("envelope_groups").update({ name }).eq("id", id).select("id");
  if (result.error) throw groupError(result.error, name);
  requireChange(result);
}

/** Someone else can take a name between it being checked here and saved. */
const groupError = (error: { message: string; code?: string }, name: string) =>
  new RequestError(
    error.code === "23505" ? { message: `There's already a group called ${name}.` } : error,
  );

/** The envelopes move first, so a failure in between leaves only an empty group. */
export async function deleteGroup(id: string, moveEnvelopesTo: string) {
  const { error } = await supabase
    .from("envelopes")
    .update({ group_id: moveEnvelopesTo })
    .eq("group_id", id);
  if (error) throw new RequestError(error);
  requireChange(await supabase.from("envelope_groups").delete().eq("id", id).select("id"));
}

export const reorderGroups = (budgetId: string, ids: string[]) =>
  call("reorder_envelope_groups", { p_budget: budgetId, p_ids: ids });

export const reorderEnvelopes = (budgetId: string, ids: string[]) =>
  call("reorder_envelopes", { p_budget: budgetId, p_ids: ids });

export interface ScheduleFields {
  /** Ignored for income, which lands in unallocated and is shared out from there. */
  envelopeId: string | null;
  name: string;
  /** Signed. */
  amount: Cents;
  cadence: string;
  /**
   * Left out when it wasn't changed. The item may have posted since the form
   * opened, and writing the old date back would make it post again.
   */
  nextDate?: string;
}

const scheduleRow = (f: ScheduleFields) => ({
  envelope_id: f.amount > 0 ? null : f.envelopeId,
  name: f.name,
  amount: fromCents(f.amount),
  cadence: f.cadence,
  ...(f.nextDate && { next_date: f.nextDate }),
});

/** Safe to repeat, the same way as addTransaction. */
export async function addScheduled(
  budgetId: string,
  id: string,
  fields: ScheduleFields & { nextDate: string },
) {
  const { error } = await supabase
    .from("scheduled_items")
    .insert({ id, budget_id: budgetId, ...scheduleRow(fields) });
  if (error?.code === "23505") return updateScheduled(id, fields);
  if (error) throw new RequestError(error);
}

export async function updateScheduled(id: string, fields: ScheduleFields) {
  requireChange(
    await supabase.from("scheduled_items").update(scheduleRow(fields)).eq("id", id).select("id"),
  );
}

export async function deleteScheduled(id: string) {
  requireChange(await supabase.from("scheduled_items").delete().eq("id", id).select("id"));
}

/** Null takes the envelope out of the split. */
export const setSplitRule = (scheduledId: string, envelopeId: string, rule: SplitRule | null) =>
  call("set_split_rule", {
    p_scheduled: scheduledId,
    p_envelope: envelopeId,
    p_kind: rule?.kind ?? "fixed",
    p_amount: rule?.kind === "fixed" ? fromCents(rule.amount) : 0,
    p_percent: rule?.kind === "percent" ? rule.percent : 0,
  });

/**
 * Records an item now and moves it to its next date. Posting always takes
 * whichever date is next, so this first checks that it's still the one the
 * person agreed to: a phone or the hourly job may have got there already.
 */
export async function postScheduled(id: string, expectedDate: string) {
  const rows = unwrap(await supabase.from("scheduled_items").select("next_date").eq("id", id));
  if (rows[0]?.next_date !== expectedDate) {
    throw new RequestError({
      message: rows[0]
        ? "This already posted, or its date changed. Check the new date before posting."
        : "This is no longer on the schedule.",
    });
  }
  await call("post_scheduled", { p_id: id });
}

export const setActiveBudget = (budgetId: string) =>
  call("set_active_budget", { p_budget: budgetId });

/**
 * The first budget on an account, with the envelopes to start from. If the
 * account has a budget by now, this sets that one's starting balance instead,
 * so check first.
 */
export async function startFirstBudget(balance: Cents): Promise<string> {
  return unwrap(
    await supabase.rpc("bootstrap_budget", {
      // The name came with the account; these only fill gaps.
      p_first: "",
      p_last: "",
      p_email: "",
      p_balance: fromCents(balance),
      p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  );
}

/** Another budget, which also becomes the one being shown. */
export async function createBudget(name: string, balance: Cents): Promise<string> {
  return unwrap(
    await supabase.rpc("create_budget", { p_name: name, p_balance: fromCents(balance) }),
  );
}

/** Only what's given changes. */
export async function updateBudget(
  budgetId: string,
  { name, startingBalance }: { name?: string; startingBalance?: Cents },
) {
  requireChange(
    await supabase
      .from("budgets")
      .update({
        ...(name !== undefined && { name }),
        ...(startingBalance !== undefined && { starting_balance: fromCents(startingBalance) }),
      })
      .eq("id", budgetId)
      .select("id"),
  );
}

// Sharing ---------------------------------------------------------------------

/** Members in the order they joined, then invites. */
export async function people(budgetId: string): Promise<Person[]> {
  const rows: {
    person_id: string | null;
    role: string;
    name: string | null;
    email: string | null;
    pending: boolean;
    code: string | null;
  }[] = unwrap(await supabase.rpc("budget_people", { p_budget: budgetId }));
  return rows.map((r) => {
    const email = r.email ?? "";
    const role = r.role as Role;
    return r.pending || r.person_id === null
      ? { pending: true, email, role, code: r.code }
      : { pending: false, id: r.person_id, name: r.name?.trim() || email, email, role };
  });
}

export interface InviteResult {
  outcome: "invited" | "already_member";
  /** Only true when the email service accepted it. */
  emailed: boolean;
}

/**
 * The function runs invite_to_budget as this person, then sends the email.
 * Inviting an address again replaces its code, so when the answer is lost this
 * looks for the invite before making another: the first code may already be in
 * someone's inbox.
 */
export async function invite(budgetId: string, address: string, role: Role): Promise<InviteResult> {
  const email = address.trim().toLowerCase();
  const pendingCode = async () => {
    const found = (await people(budgetId)).find((p) => p.pending && p.email === email);
    return found?.pending ? found.code : null;
  };
  const before = await pendingCode();

  const { data, error } = await supabase.functions.invoke("invite-to-budget", {
    body: { budget_id: budgetId, email, role },
  });
  if (!error && data?.outcome) return { outcome: data.outcome, emailed: data.emailed === true };

  if (error instanceof FunctionsHttpError && error.context.status !== 404) {
    const body = await error.context.json().catch(() => null);
    throw new RequestError({ message: body?.error ?? "The invite didn't send. Try again." });
  }
  if (error instanceof FunctionsFetchError) {
    const after = await pendingCode();
    if (after !== null && after !== before) return { outcome: "invited", emailed: false };
  }
  // The function can't be reached, but the invite and its code don't need it.
  const outcome = unwrap(
    await supabase.rpc("invite_to_budget", { p_budget: budgetId, p_email: email, p_role: role }),
  );
  return { outcome, emailed: false };
}

export async function cancelInvite(budgetId: string, email: string) {
  requireChange(
    await supabase
      .from("budget_invites")
      .delete()
      .eq("budget_id", budgetId)
      .eq("email", email)
      .select("id"),
  );
}

export const setRole = (budgetId: string, userId: string, role: Role) =>
  call("set_member_role", { p_budget: budgetId, p_user: userId, p_role: role });

export async function removePerson(budgetId: string, userId: string) {
  requireChange(
    await supabase
      .from("budget_members")
      .delete()
      .eq("budget_id", budgetId)
      .eq("user_id", userId)
      .select("user_id"),
  );
}

/** Joins the budget the code belongs to and makes it the one being shown. */
export async function redeemInvite(code: string): Promise<string> {
  return unwrap(await supabase.rpc("redeem_invite", { p_token: code }));
}

export const leaveBudget = (budgetId: string) => call("leave_budget", { p_budget: budgetId });

/** How an address already signs in: "email", "google", "apple". Null when unknown. */
export async function accountProviders(email: string): Promise<string[] | null> {
  const { data } = await supabase.rpc("account_providers", { p_email: email });
  return Array.isArray(data) && data.length > 0 ? data : null;
}
