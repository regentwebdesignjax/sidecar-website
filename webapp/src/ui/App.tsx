import {
  type MouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { supabase } from "../data/client";
import { type Budget, type State, store } from "../data/store";
import { transactionsCsv } from "../domain/csv";
import { dayOf } from "../domain/dates";
import type { RangeId } from "../domain/report";
import { Activity } from "./Activity";
import { EditBudgetPanel, FirstBudgetForm, NewBudgetPanel } from "./BudgetForms";
import { EditEnvelope, EnvelopeForm } from "./EnvelopeForm";
import { EditEntry, EntryForm } from "./EntryForm";
import { EnvelopePanel, MovePanel } from "./EnvelopePanels";
import { GroupsPanel } from "./GroupsPanel";
import { Home } from "./Home";
import { Icon } from "./icons";
import { JoinForm, JoinPanel, PeoplePanel } from "./PeoplePanel";
import { Reports } from "./Reports";
import { EditScheduled, ScheduleForm } from "./ScheduleForm";
import { Panel, type PanelRoute, type Shell, ShellContext } from "./shared";
import { AuthFrame, SignIn } from "./SignIn";
import { Upcoming } from "./Upcoming";

// This browser only: signing out here mustn't sign the phone out too.
const signOut = () => supabase.auth.signOut({ scope: "local" });

export function App() {
  /** undefined until the stored sign-in has been read. */
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    // Also hears sign-ins and sign-outs made in another tab.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (userId === undefined) return <Loading />;
  if (userId === null || recovering) return <SignIn onRecovering={setRecovering} />;
  return <SignedIn key={userId} userId={userId} />;
}

function Loading() {
  return (
    <main className="loading" role="status">
      <img src="/lockup-light.webp" alt="Loading Sidecar" className="logo" />
    </main>
  );
}

function SignedIn({ userId }: { userId: string }) {
  const state = useSyncExternalStore(store.subscribe, store.snapshot);

  useEffect(() => {
    store.start(userId);
    return () => store.stop();
  }, [userId]);

  if (state.status === "failed") {
    return (
      <AuthFrame>
        <h1>Couldn't load your budget</h1>
        <p className="muted">Nothing is lost. Check your connection and try again.</p>
        <button className="primary wide" onClick={store.tryAgain}>
          Try again
        </button>
        <button className="link" onClick={signOut}>
          Sign out
        </button>
      </AuthFrame>
    );
  }
  if (state.status === "empty") {
    return (
      <AuthFrame>
        <h1>What's in your account today?</h1>
        <p className="muted">
          This is the money Sidecar will help you divide. You can change it any time.
        </p>
        <FirstBudgetForm />
        <p className="or">or join someone's budget</p>
        <JoinForm />
        <p className="muted small">
          You're signed in{state.profile?.email ? ` as ${state.profile.email}` : ""}. Already have
          a budget in Sidecar? You probably signed up another way, so sign out and use that one.
        </p>
        <button className="link" onClick={signOut}>
          Sign out
        </button>
      </AuthFrame>
    );
  }
  if (!state.budget) return <Loading />;
  // Keyed, so nothing half-typed for one budget can be saved into another.
  return <Main key={state.budget.id} state={state} budget={state.budget} />;
}

const LOOKS = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
] as const;

const PAGES = [
  { path: "/", label: "Home", icon: "home" },
  { path: "/upcoming", label: "Upcoming", icon: "calendar" },
  { path: "/activity", label: "Activity", icon: "ledger" },
  { path: "/reports", label: "Reports", icon: "bars" },
];

/** Built here from what's on screen, so nothing is sent anywhere. */
function exportTransactions(budget: Budget) {
  const csv = transactionsCsv(budget.transactions, budget.envelopesById, budget.zone);
  // The mark at the front is what tells Excel that accents are UTF-8.
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `sidecar-transactions-${dayOf(Date.now(), budget.zone)}.csv`;
  link.click();
  // Not at once: Safari may still be reading it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function usePath(): [string, (path: string) => void] {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return [
    path,
    (next) => {
      if (next !== location.pathname) history.pushState(null, "", next);
      setPath(next);
      scrollTo(0, 0);
    },
  ];
}

function Main({ state, budget }: { state: State; budget: Budget }) {
  const [path, go] = usePath();
  /** Counts trips through the navigation, so Home pressed while funding goes back to Home. */
  const [visits, setVisits] = useState(0);
  const [range, setRange] = useState<RangeId>("period");
  const page = PAGES.find((p) => p.path === path) ?? PAGES[0]!;
  const [panel, setPanel] = useState<PanelRoute | null>(null);
  const [message, setMessage] = useState<{ text: string } | null>(null);
  const dirty = useRef(false);

  const mayLeave = useCallback(
    () => !dirty.current || window.confirm("Discard what you've typed?"),
    [],
  );
  const show = useCallback(
    (route: PanelRoute | null) => {
      if (!mayLeave()) return;
      dirty.current = false;
      setPanel(route);
    },
    [mayLeave],
  );
  const toast = useCallback((text: string) => setMessage({ text }), []);

  const profile = state.profile;
  const theme = profile?.theme ?? "light";
  // Only while a budget is open: signing in and setting up always stay light.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);
  const name =
    [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || profile?.email || "You";
  // Spread, not indexed: an emoji is two code units and must not be cut in half.
  const initial = (text: string | undefined) => [...(text ?? "")][0] ?? "";
  const initials = (
    initial(profile?.firstName) + initial(profile?.lastName) || initial(name)
  ).toUpperCase();
  const liveText = state.live ? "Synced with your phone" : "Syncs every minute";

  const shell = useMemo<Shell>(
    () => ({
      budget,
      initials,
      open: show,
      close: () => show(null),
      toast,
      setDirty: (value) => {
        dirty.current = value;
      },
    }),
    [budget, initials, show, toast],
  );

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    document.title = `${page.label} · Sidecar`;
  }, [page]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && panel) return show(null);
      const typing =
        event.target instanceof HTMLElement && event.target.closest("input, select, textarea");
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "n" && budget.canEdit && panel?.kind !== "add") {
        event.preventDefault();
        show({ kind: "add" });
      }
      if (event.key === "/") {
        const search = document.getElementById("search");
        if (search) {
          event.preventDefault();
          search.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [panel, show, budget.canEdit]);

  function visit(to: string) {
    if (!mayLeave()) return;
    dirty.current = false;
    setPanel(null);
    setVisits((n) => n + 1);
    go(to);
  }

  function follow(event: MouseEvent, to: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    visit(to);
  }

  const links = PAGES.map((p) => (
    <a
      key={p.path}
      href={p.path}
      aria-current={p === page ? "page" : undefined}
      onClick={(e) => follow(e, p.path)}
    >
      <Icon name={p.icon} />
      {p.label}
    </a>
  ));

  const budgetName =
    state.memberships.length > 1 ? (
      <select
        className="budget-name"
        aria-label="Budget"
        title="Switching here switches your iPhone app too"
        value={budget.id}
        onChange={(e) => {
          if (!mayLeave()) return;
          dirty.current = false;
          store
            .switchBudget(e.target.value)
            .catch(() => toast("Couldn't switch budgets. Try again."));
        }}
      >
        {state.memberships.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    ) : (
      <p className="budget-name">{budget.name}</p>
    );

  return (
    <ShellContext.Provider value={shell}>
      <div className={`shell ${panel ? "with-panel" : ""}`}>
        <div className="sidebar">
          <img src="/lockup-light.webp" alt="Sidecar" className="logo" />
          {budgetName}
          <nav aria-label="Main">
            {links}
          </nav>
          <button
            className="account"
            aria-label="Account and settings"
            onClick={() => show({ kind: "account" })}
          >
            <span className="avatar">{initials}</span>
            <span className="grow">
              <b>{name}</b>
              <small className={`live ${state.live ? "on" : ""}`}>{liveText}</small>
            </span>
          </button>
        </div>

        <main>
          {state.notice && (
            <div className="notice" role="alert">
              <span>{state.notice}</span>
              <button className="icon-button" onClick={store.clearNotice} aria-label="Dismiss">
                <Icon name="close" size={16} />
              </button>
            </div>
          )}
          {!budget.canEdit && (
            <p className="notice">You can view this budget but not change it.</p>
          )}
          {page.path === "/activity" ? (
            <Activity />
          ) : page.path === "/upcoming" ? (
            <Upcoming />
          ) : page.path === "/reports" ? (
            <Reports range={range} onRange={setRange} />
          ) : (
            <Home
              key={visits}
              firstName={profile?.firstName ?? null}
              onSeeAll={() => visit("/activity")}
            />
          )}
        </main>

        {panel?.kind === "add" && (
          <EntryForm key={`add-${panel.envelopeId}`} envelopeId={panel.envelopeId} />
        )}
        {panel?.kind === "edit" && (
          <EditEntry key={panel.transactionId} transactionId={panel.transactionId} />
        )}
        {panel?.kind === "move" && <MovePanel key={`move-${panel.to}`} to={panel.to} />}
        {panel?.kind === "envelope" && (
          <EnvelopePanel key={panel.envelopeId} envelopeId={panel.envelopeId} />
        )}
        {panel?.kind === "envelope-form" &&
          (panel.envelopeId ? (
            <EditEnvelope key={`edit-${panel.envelopeId}`} envelopeId={panel.envelopeId} />
          ) : (
            <EnvelopeForm key="envelope" />
          ))}
        {panel?.kind === "groups" && <GroupsPanel />}
        {panel?.kind === "schedule" &&
          (panel.scheduledId ? (
            <EditScheduled key={panel.scheduledId} scheduledId={panel.scheduledId} />
          ) : (
            <ScheduleForm key="schedule" />
          ))}
        {panel?.kind === "people" && <PeoplePanel userId={profile?.id ?? null} />}
        {panel?.kind === "join" && <JoinPanel />}
        {panel?.kind === "new-budget" && <NewBudgetPanel />}
        {panel?.kind === "edit-budget" && <EditBudgetPanel />}
        {panel?.kind === "account" && (
          <Panel title="Settings">
            <p>
              <b>{name}</b>
            </p>
            {profile?.email && profile.email !== name && <p className="muted">{profile.email}</p>}
            <h3>Appearance</h3>
            <div className="segmented" role="radiogroup" aria-label="Appearance">
              {LOOKS.map((look) => (
                <label key={look.id}>
                  <input
                    type="radio"
                    name="appearance"
                    checked={theme === look.id}
                    onChange={() =>
                      store
                        .setTheme(look.id)
                        .catch(() => toast("Couldn't save the appearance. Try again."))
                    }
                  />
                  <span>{look.label}</span>
                </label>
              ))}
            </div>
            <p className="muted look-note">Changes your iPhone app too.</p>
            <h3>Budget</h3>
            {budgetName}
            <p className={`muted live ${state.live ? "on" : ""}`} role="status">
              {liveText}
            </p>
            <div className="actions">
              {budget.canEdit && (
                <button onClick={() => show({ kind: "edit-budget" })}>
                  Name and starting balance
                </button>
              )}
              <button onClick={() => show({ kind: "people" })}>People and sharing</button>
              <button onClick={() => show({ kind: "new-budget" })}>Create a budget</button>
              <button onClick={() => show({ kind: "join" })}>Join a budget</button>
            </div>
            <h3>Export</h3>
            <p className="muted">Every transaction, as a CSV file for a spreadsheet.</p>
            <div className="actions">
              <button
                disabled={budget.transactions.length === 0}
                onClick={() => exportTransactions(budget)}
              >
                Export transactions
              </button>
            </div>
            <div className="actions sign-out">
              <button onClick={signOut}>Sign out</button>
            </div>
          </Panel>
        )}
      </div>
      <nav className="tabs phone-only" aria-label="Main">
        {links.slice(0, 2)}
        {budget.canEdit && (
          <button
            className="primary"
            aria-label="Add transaction"
            onClick={() => show({ kind: "add" })}
          >
            <Icon name="plus" size={24} />
          </button>
        )}
        {links.slice(2)}
      </nav>
      <div className="toast" role="status">
        {message && <span>{message.text}</span>}
      </div>
    </ShellContext.Provider>
  );
}
