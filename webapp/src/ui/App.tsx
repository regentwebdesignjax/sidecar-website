import {
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { supabase } from "../data/client";
import { type Budget, type State, store } from "../data/store";
import { Activity } from "./Activity";
import { EditEntry, EntryForm } from "./EntryForm";
import { EnvelopePanel, MovePanel } from "./EnvelopePanels";
import { Home } from "./Home";
import { Icon } from "./icons";
import { type PanelRoute, type Shell, ShellContext } from "./shared";
import { AuthFrame, SignIn } from "./SignIn";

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
      <img src="/lockup-dark.webp" alt="Loading Sidecar" className="logo on-light" />
      <img src="/lockup-light.webp" alt="" className="logo on-dark" />
    </main>
  );
}

function SignedIn({ userId }: { userId: string }) {
  const state = useSyncExternalStore(store.subscribe, store.snapshot);

  useEffect(() => {
    store.start(userId);
    return () => store.stop();
  }, [userId]);

  const theme = state.profile?.theme ?? "light";
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme]);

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
        <h1>There's no budget on this account</h1>
        <p className="muted">
          You're signed in{state.profile?.email ? ` as ${state.profile.email}` : ""}. If you
          already use Sidecar, you probably signed up another way: sign out, then use the same
          option as your iPhone app.
        </p>
        <p className="muted">New here? Set up your budget in the iPhone app first.</p>
        <button className="primary wide" onClick={signOut}>
          Sign out and try another way
        </button>
      </AuthFrame>
    );
  }
  if (!state.budget) return <Loading />;
  // Keyed, so nothing half-typed for one budget can be saved into another.
  return <Main key={state.budget.id} state={state} budget={state.budget} />;
}

const PAGES = [
  { path: "/", label: "Home", icon: "home" },
  { path: "/activity", label: "Activity", icon: "ledger" },
];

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

  const shell = useMemo<Shell>(
    () => ({
      budget,
      open: show,
      close: () => show(null),
      toast,
      setDirty: (value) => {
        dirty.current = value;
      },
    }),
    [budget, show, toast],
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

  function follow(event: MouseEvent, to: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (!mayLeave()) return;
    dirty.current = false;
    setPanel(null);
    go(to);
  }

  const profile = state.profile;
  const fullName = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");

  return (
    <ShellContext.Provider value={shell}>
      <div className={`shell ${panel ? "with-panel" : ""}`}>
        <div className="sidebar">
          <img src="/lockup-dark.webp" alt="Sidecar" className="logo on-light" />
          <img src="/lockup-light.webp" alt="Sidecar" className="logo on-dark" />
          {state.memberships.length > 1 ? (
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
          )}
          <nav aria-label="Main">
            {PAGES.map((p) => (
              <a
                key={p.path}
                href={p.path}
                aria-current={p === page ? "page" : undefined}
                onClick={(e) => follow(e, p.path)}
              >
                <Icon name={p.icon} />
                {p.label}
              </a>
            ))}
          </nav>
          {budget.canEdit && (
            <button
              className="primary add"
              aria-label="Add transaction"
              onClick={() => show({ kind: "add" })}
            >
              <Icon name="plus" size={18} />
              <span>
                Add<span className="rest"> transaction</span>
              </span>
              <kbd aria-hidden="true">N</kbd>
            </button>
          )}
          <div className="sidebar-foot">
            <p className="aside">Upcoming, paychecks and reports are in the iPhone app for now.</p>
            <p className={`live ${state.live ? "on" : ""}`} role="status">
              {state.live ? "Live with your phone" : "Checking for changes every minute"}
            </p>
            <p className="who">{fullName || profile?.email}</p>
            <button className="link" onClick={() => mayLeave() && signOut()}>
              Sign out
            </button>
          </div>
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
          {page.path === "/activity" ? <Activity /> : <Home />}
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
      </div>
      <div className="toast" role="status">
        {message && <span>{message.text}</span>}
      </div>
    </ShellContext.Provider>
  );
}
