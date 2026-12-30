import type { RealtimeChannel } from "@supabase/supabase-js";
import { type Cycle, cycles } from "../domain/cycle";
import { budgetZone } from "../domain/dates";
import type {
  Cents,
  Envelope,
  EnvelopeGroup,
  Membership,
  Profile,
  Role,
  ScheduledItem,
  Summary,
  Transaction,
  Transfer,
} from "../domain/types";
import { supabase } from "./client";
import * as repo from "./repo";

export interface Budget {
  id: string;
  name: string;
  role: Role;
  canEdit: boolean;
  zone: string;
  summary: Summary;
  envelopes: Envelope[];
  envelopesById: Map<string, Envelope>;
  cycles: Map<string, Cycle>;
  groups: EnvelopeGroup[];
  transactions: Transaction[];
  transfers: Transfer[];
  /** Soonest first. */
  scheduled: ScheduledItem[];
}

export interface State {
  /**
   * loading  nothing to show yet
   * ready    a budget is on screen
   * empty    signed in, and this account has no budget
   * failed   the first load didn't work
   */
  status: "loading" | "ready" | "empty" | "failed";
  profile: Profile | null;
  memberships: Membership[];
  budget: Budget | null;
  /** Changes from other devices are arriving by themselves. */
  live: boolean;
  /** Something the person should be told that isn't about what they just did. */
  notice: string | null;
}

const initial: State = {
  status: "loading",
  profile: null,
  memberships: [],
  budget: null,
  live: false,
  notice: null,
};

const RETRY_DELAYS = [1000, 2000, 4000];
/** One edit can touch several tables; let it land as one reload. */
const COALESCE_MS = 400;
/** How often to check for changes while live updates are down. */
const FALLBACK_MS = 60_000;

const WATCHED = [
  "transactions",
  "envelopes",
  "budgets",
  "scheduled_items",
  "budget_members",
  "budget_invites",
  "envelope_groups",
];

/**
 * The one copy of the budget the screens read, and the web counterpart of the
 * iPhone app's BudgetStore. Every change is followed by a reload rather than
 * patched in place: balances are worked out by the database, so re-reading is
 * what keeps the screen honest.
 */
class BudgetStore {
  private state = initial;
  private listeners = new Set<() => void>();
  private userId: string | null = null;
  /** Bumped by every load; one that finishes after a newer one started is dropped. */
  private generation = 0;
  private failures = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private coalesce: ReturnType<typeof setTimeout> | undefined;
  private fallback: ReturnType<typeof setInterval> | undefined;
  private budgetChannel: { id: string; channel: RealtimeChannel } | null = null;
  private memberChannel: RealtimeChannel | null = null;
  /**
   * Budgets this person has just chosen to leave, or to join or make. Kept
   * until a load shows the change, which may not be the one that followed the
   * choice.
   */
  private leaving: string | null = null;
  private arriving: { id: string; say: (name: string) => string } | null = null;
  /** The last look chosen, and the saves still on their way, sent in order. */
  private look: { theme: Profile["theme"] } | null = null;
  private lookSaves: Promise<unknown> = Promise.resolve();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.state;

  private set(next: Partial<State>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((listener) => listener());
  }

  start(userId: string) {
    if (this.userId === userId) return;
    this.stop();
    this.userId = userId;
    this.watchMembership(userId);
    document.addEventListener("visibilitychange", this.onVisible);
    window.addEventListener("online", this.reload);
    this.fallback = setInterval(() => {
      if (!this.state.live && !document.hidden) void this.load();
    }, FALLBACK_MS);
    void this.load();
  }

  /** Forgets everything, so the next account here can't be shown any of it. */
  stop() {
    this.generation += 1;
    this.failures = 0;
    this.userId = null;
    this.leaving = null;
    this.arriving = null;
    this.look = null;
    clearTimeout(this.retry);
    clearTimeout(this.coalesce);
    clearInterval(this.fallback);
    document.removeEventListener("visibilitychange", this.onVisible);
    window.removeEventListener("online", this.reload);
    if (this.budgetChannel) void supabase.removeChannel(this.budgetChannel.channel);
    if (this.memberChannel) void supabase.removeChannel(this.memberChannel);
    this.budgetChannel = null;
    this.memberChannel = null;
    this.set(initial);
  }

  /** A laptop waking up has missed whatever happened while it slept. */
  private onVisible = () => {
    if (!document.hidden) void this.load();
  };

  reload = () => void this.load();

  clearNotice = () => this.set({ notice: null });

  async load(): Promise<void> {
    const userId = this.userId;
    if (!userId) return;
    const generation = ++this.generation;
    const stale = () => generation !== this.generation;
    clearTimeout(this.retry);

    try {
      // If an expired sign-in can't be refreshed, the client still sends each
      // request, as signed out, and a signed-out request is told there is no
      // budget. So confirm the session before believing any answer.
      const { data, error } = await supabase.auth.getSession();
      if (stale()) return;
      if (error || !data.session) throw error ?? new Error("Couldn't reach your account.");

      const [budgetId, saved, memberships] = await Promise.all([
        repo.currentBudgetId(),
        repo.profile(userId),
        repo.memberships(),
      ]);
      if (stale()) return;
      // A look chosen while this was loading wins over the one it read.
      const withLook = () => saved && { ...saved, theme: this.look?.theme ?? saved.theme };

      const previous = this.state.budget;
      if (previous && !memberships.some((m) => m.id === previous.id)) {
        this.set({
          notice:
            this.leaving === previous.id
              ? `You left ${previous.name}.`
              : `You no longer have access to ${previous.name}.`,
        });
        this.leaving = null;
      }

      const membership = memberships.find((m) => m.id === budgetId);
      if (!budgetId || !membership) {
        if (memberships.length > 0) throw new Error("Couldn't load your budget.");
        this.failures = 0;
        this.watchBudget(null);
        this.set({ status: "empty", profile: withLook(), memberships, budget: null });
        return;
      }

      // Watching starts before reading, so a change made in between is heard.
      this.watchBudget(budgetId);

      const [zone, summary, envelopes, groups, transactions, transfers, scheduled] = await Promise.all([
        repo.timezone(budgetId),
        repo.summary(budgetId),
        repo.envelopes(budgetId),
        repo.groups(budgetId),
        repo.transactions(budgetId),
        repo.transfers(budgetId),
        repo.scheduled(budgetId),
      ]);
      if (stale()) return;

      this.failures = 0;
      // Applied together, so the screen never mixes two loads' numbers.
      this.set({
        status: "ready",
        profile: withLook(),
        memberships,
        budget: {
          id: budgetId,
          name: membership.name,
          role: membership.role,
          canEdit: membership.role !== "viewer",
          zone: budgetZone(zone),
          summary,
          envelopes,
          envelopesById: new Map(envelopes.map((e) => [e.id, e])),
          cycles: cycles(envelopes, transactions, transfers),
          groups,
          transactions,
          transfers,
          scheduled,
        },
      });
      if (this.arriving?.id === budgetId) {
        const notice = this.arriving.say(membership.name);
        this.arriving = null;
        this.set({ notice });
      }
    } catch {
      if (!stale()) this.loadFailed();
    }
  }

  /** What's on screen stays there; the load tries again shortly. */
  private loadFailed() {
    const delay = RETRY_DELAYS[this.failures];
    if (delay !== undefined) {
      this.failures += 1;
      this.retry = setTimeout(this.reload, delay);
      return;
    }
    this.failures = 0;
    if (this.state.budget) {
      this.set({ notice: "Couldn't refresh. These numbers may be out of date." });
    } else {
      this.set({ status: "failed" });
    }
  }

  tryAgain = () => {
    this.set({ status: "loading" });
    void this.load();
  };

  /** Shows at once. If it can't be saved it goes back, and this throws. */
  async setTheme(theme: Profile["theme"]) {
    const { profile } = this.state;
    if (!profile || theme === profile.theme) return;
    const before = profile.theme;
    const look = { theme };
    this.look = look;
    this.set({ profile: { ...profile, theme } });

    const save = this.lookSaves.then(() => repo.setTheme(profile.id, theme));
    this.lookSaves = save.catch(() => {});
    try {
      await save;
    } catch (error) {
      const now = this.state.profile;
      if (this.look === look && now?.id === profile.id) {
        this.set({ profile: { ...now, theme: before } });
      }
      throw error;
    } finally {
      if (this.look === look) {
        this.look = null;
        // Replaces any load that read the account before this was saved.
        void this.load();
      }
    }
  }

  async switchBudget(id: string) {
    await repo.setActiveBudget(id);
    await this.load();
  }

  /** Said as a notice because every panel closes when the budget changes. */
  async joinBudget(code: string) {
    const id = await repo.redeemInvite(code);
    this.arriving = { id, say: (name) => `You joined ${name}.` };
    await this.load();
  }

  /** Safe to repeat: a budget made meanwhile, here or on a phone, is shown as it is. */
  async startFirstBudget(balance: Cents) {
    if ((await repo.memberships()).length === 0) {
      const id = await repo.startFirstBudget(balance);
      this.arriving = {
        id,
        say: () =>
          balance > 0
            ? "Your budget is ready. Your money is in Unallocated: use Fund envelopes to share it out."
            : "Your budget is ready. Add your first paycheck, then share it out between your envelopes.",
      };
    }
    await this.load();
  }

  async createBudget(name: string, balance: Cents) {
    const before = new Set(this.state.memberships.map((m) => m.id));
    let id: string;
    try {
      id = await repo.createBudget(name, balance);
    } catch (error) {
      // No answer. It may have been made all the same, and trying again would
      // make a second one.
      if (!repo.isDropped(error)) throw error;
      const made = (await repo.memberships()).find((m) => !before.has(m.id) && m.name === name);
      if (!made) throw error;
      id = made.id;
    }
    this.arriving = { id, say: () => `${name} is ready.` };
    await this.load();
  }

  async leaveBudget(id: string) {
    this.leaving = id;
    try {
      await repo.leaveBudget(id);
    } catch (error) {
      this.leaving = null;
      throw error;
    }
    await this.load();
  }

  // Live updates ----------------------------------------------------------------

  private changed = () => {
    clearTimeout(this.coalesce);
    this.coalesce = setTimeout(this.reload, COALESCE_MS);
  };

  private watchBudget(id: string | null) {
    if (this.budgetChannel?.id === id) return;
    if (this.budgetChannel) void supabase.removeChannel(this.budgetChannel.channel);
    this.budgetChannel = null;
    this.set({ live: false });
    if (!id) return;

    let channel = supabase.channel(`budget:${id}`);
    for (const table of WATCHED) {
      const column = table === "budgets" ? "id" : "budget_id";
      channel = channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `${column}=eq.${id}` },
        this.changed,
      );
    }
    this.budgetChannel = { id, channel };
    let joinedBefore = false;
    channel.subscribe((status) => {
      if (this.budgetChannel?.channel !== channel) return;
      const live = status === "SUBSCRIBED";
      // Rejoining after a gap: whatever changed meanwhile was never announced.
      if (live && joinedBefore) this.changed();
      joinedBefore ||= live;
      this.set({ live });
    });
  }

  /** Follows this account, so being added to or removed from a budget shows. */
  private watchMembership(userId: string) {
    this.memberChannel = supabase
      .channel(`memberships:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "budget_members",
          filter: `user_id=eq.${userId}`,
        },
        this.changed,
      )
      .subscribe();
  }
}

export const store = new BudgetStore();
