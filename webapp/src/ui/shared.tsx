import {
  type CSSProperties,
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { isDropped } from "../data/repo";
import { type Budget, store } from "../data/store";
import { type Entry, envelopeLabel } from "../domain/ledger";
import { editAmount, money, signedMoney } from "../domain/money";
import { type Cents, kindOf, remaining } from "../domain/types";
import { Rosette } from "./art";
import { Icon } from "./icons";

/** What the side panel is showing. */
export type PanelRoute =
  | { kind: "add"; envelopeId?: string }
  | { kind: "edit"; transactionId: string }
  | { kind: "move"; to?: string }
  | { kind: "envelope"; envelopeId: string }
  | { kind: "envelope-form"; envelopeId?: string }
  | { kind: "groups" }
  | { kind: "schedule"; scheduledId?: string }
  | { kind: "people" }
  | { kind: "join" }
  | { kind: "account" };

export interface Shell {
  budget: Budget;
  /** Shown on the account button. */
  initials: string;
  open: (route: PanelRoute) => void;
  close: () => void;
  toast: (message: string) => void;
  /** A form with something typed in it, so it isn't thrown away by accident. */
  setDirty: (dirty: boolean) => void;
}

export const ShellContext = createContext<Shell | null>(null);

export function useShell(): Shell {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("useShell outside the app shell");
  return shell;
}

export function Money({ cents, signed }: { cents: Cents; signed?: boolean }) {
  return <span className="num">{signed ? signedMoney(cents) : money(cents)}</span>;
}

/**
 * The one large figure on a page. The cents step back, and when the amount
 * changes each digit rolls to its new place.
 */
export function Figure({ cents }: { cents: Cents }) {
  const text = money(cents);
  const dot = text.length - 3;
  // Keyed from the right, so the ones stay the ones when a digit is gained.
  const roll = (part: string, from: number) =>
    [...part].map((ch, i) => {
      const key = text.length - from - i;
      return ch >= "0" && ch <= "9" ? (
        <span key={key} className="digit" style={{ "--digit": ch } as CSSProperties}>
          {ch}
        </span>
      ) : (
        <span key={key}>{ch}</span>
      );
    });
  return (
    <span className={`figure num ${text.length > 11 ? "long" : ""}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {roll(text.slice(0, dot), 0)}
        <span className="cents">{roll(text.slice(dot), dot)}</span>
      </span>
    </span>
  );
}

export function AmountInput(props: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  return (
    <span className={`amount ${props.className ?? ""}`}>
      <span aria-hidden="true">$</span>
      <input
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        aria-label={props.label}
        aria-invalid={props.invalid || undefined}
        data-autofocus={props.autoFocus || undefined}
        value={props.value}
        onChange={(e) => props.onChange(editAmount(props.value, e.target.value))}
      />
    </span>
  );
}

/**
 * A page: its title, a line on where things stand, what can be done there, and
 * the sheet of paper the rest sits on. Phones keep the account up here too, and
 * show the actions at the top of the sheet.
 */
export function Page(props: {
  title: string;
  sub?: string | false | null;
  actions?: ReactNode;
  /** Sits with the title on a phone's green, and on the sheet anywhere wider. */
  hero?: ReactNode;
  children: ReactNode;
}) {
  const { budget, initials, open } = useShell();
  return (
    <>
      <div className="page-top">
        <Rosette className="phone-only" />
        <header className="page-head">
          <div className="grow">
            <h1>{props.title}</h1>
            {props.sub && <p>{props.sub}</p>}
          </div>
          <button
            className="avatar phone-only"
            aria-label="Account"
            onClick={() => open({ kind: "account" })}
          >
            {initials}
          </button>
          {(props.actions || budget.canEdit) && (
            <div className="actions">
              {props.actions}
              {budget.canEdit && (
                <button className="primary add" onClick={() => open({ kind: "add" })}>
                  <Icon name="plus" size={18} />
                  Add transaction
                  <kbd aria-hidden="true">N</kbd>
                </button>
              )}
            </div>
          )}
        </header>
        {props.hero}
      </div>
      <div className="sheet">
        {props.actions && <div className="sheet-actions phone-only">{props.actions}</div>}
        {props.children}
      </div>
    </>
  );
}

/** The icon and envelope names that stand for a whole entry. */
export function describeEntry(entry: Entry, budget: Budget): { icon: string; label: string } {
  const first = entry.parts[0]!;
  if (kindOf(first) === "income") return { icon: "income", label: "Income" };
  const names = [...new Set(entry.parts.map((p) => envelopeLabel(p, budget.envelopesById)))];
  return {
    icon: budget.envelopesById.get(first.envelopeId ?? "")?.iconKey ?? "other",
    label: names.length > 2 ? `${names.length} envelopes` : names.join(" + "),
  };
}

/** Envelopes by group, each with what's left in it. */
export function EnvelopeSelect(props: {
  value: string | null;
  onChange: (id: string | null) => void;
  label: string;
  /** What "no envelope" is called here, when it can be chosen at all. */
  none?: string;
  hideLabel?: boolean;
  /** Names only, for where the balances would be noise. */
  namesOnly?: boolean;
  disabled?: boolean;
}) {
  const { budget } = useShell();
  const select = (
    <select
      aria-label={props.hideLabel ? props.label : undefined}
      value={props.value ?? ""}
      disabled={props.disabled}
      onChange={(e) => props.onChange(e.target.value || null)}
    >
      {(props.none || props.value === null) && (
        <option value="" disabled={!props.none}>
          {props.none ?? "Pick an envelope"}
        </option>
      )}
      {sections(budget).map((section) => (
        <optgroup key={section.id} label={section.name}>
          {section.envelopes.map((e) => (
            <option key={e.id} value={e.id}>
              {props.namesOnly ? e.name : `${e.name} (${money(remaining(e))})`}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
  if (props.hideLabel) return select;
  return (
    <label className="field">
      <span>{props.label}</span>
      {select}
    </label>
  );
}

/**
 * The budget's groups in order, each with its envelopes. One whose group has
 * gone shows in the first, as on the phone, rather than nowhere.
 */
export function groupsOf(budget: Budget) {
  const known = new Set(budget.groups.map((g) => g.id));
  return budget.groups.map((group, index) => ({
    ...group,
    envelopes: budget.envelopes.filter(
      (e) =>
        e.groupId === group.id || (index === 0 && (e.groupId === null || !known.has(e.groupId))),
    ),
  }));
}

/** The groups worth showing: those with envelopes in them. */
export function sections(budget: Budget) {
  if (budget.groups.length === 0) {
    return [{ id: "all", name: "Envelopes", envelopes: budget.envelopes }];
  }
  return groupsOf(budget).filter((section) => section.envelopes.length > 0);
}

/**
 * Runs a write: one at a time, with a failure kept beside the button that
 * caused it. `repeatable` says that trying again can't do the thing twice.
 */
export function useSave() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  async function save(
    work: () => Promise<void>,
    { repeatable = false }: { repeatable?: boolean } = {},
  ): Promise<boolean> {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (e) {
      setError(
        !isDropped(e)
          ? e instanceof Error
            ? e.message
            : "That didn't save."
          : repeatable
            ? "The connection dropped. Check you're online and try again."
            : "The connection dropped, so this may or may not have saved. Check your numbers before trying again.",
      );
      return false;
    } finally {
      running.current = false;
      setBusy(false);
      void store.load();
    }
  }

  return { busy, error, setError, save };
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return children ? (
    <p className="error" role="alert">
      {children}
    </p>
  ) : null;
}

/** The side panel's frame: takes focus when it opens, gives it back after. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  const { close } = useShell();
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const before = document.activeElement;
    const panel = ref.current!;
    (panel.querySelector<HTMLElement>("[data-autofocus]") ?? panel).focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  return (
    <>
      <div className="scrim" onClick={close} />
      <aside className="panel" ref={ref} tabIndex={-1} role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </header>
        {children}
      </aside>
    </>
  );
}
