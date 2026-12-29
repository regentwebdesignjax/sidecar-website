import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import * as repo from "../data/repo";
import { unallocatedAfter } from "../domain/cycle";
import { dayLabel, dayOf, shortDay } from "../domain/dates";
import { money, parseAmount } from "../domain/money";
import { remaining } from "../domain/types";
import { Icon } from "./icons";
import {
  AmountInput,
  EnvelopeSelect,
  ErrorNote,
  Figure,
  Money,
  Panel,
  useSave,
  useShell,
} from "./shared";

export function MovePanel({ to: preselected }: { to?: string }) {
  const { budget, close, toast, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(preselected ?? budget.envelopes[0]?.id ?? null);
  const [raw, setRaw] = useState("");
  useEffect(() => {
    setDirty(raw !== "");
    return () => setDirty(false);
  }, [raw, setDirty]);

  const amount = parseAmount(raw);
  const source = from ? (budget.envelopesById.get(from) ?? null) : null;
  const target = to ? (budget.envelopesById.get(to) ?? null) : null;
  const before = budget.summary.unallocated;
  const after = unallocatedAfter(before, [{ from: source, to: target, amount }]);
  const overdrawn = source !== null && amount > 0 && remaining(source) < amount;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (amount <= 0) return setError("Enter an amount first.");
    if (from === to) return setError("Pick two different places.");
    if (await save(() => repo.transfer(from, to, amount))) {
      setDirty(false);
      toast(`Moved ${money(amount)} to ${target?.name ?? "Unallocated"}`);
      close();
    }
  }

  return (
    <Panel title="Move money">
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy} className="plain">
          <AmountInput className="big-amount" label="Amount" value={raw} onChange={setRaw} autoFocus />
          <EnvelopeSelect
            label="From"
            none={`Unallocated (${money(before)})`}
            value={from}
            onChange={setFrom}
          />
          <EnvelopeSelect
            label="To"
            none={`Unallocated (${money(before)})`}
            value={to}
            onChange={setTo}
          />
        </fieldset>
        {amount > 0 && from !== to && (
          <p className={`hint ${after < 0 && after < before ? "neg" : ""}`}>
            Leaves {money(after)} unallocated.
          </p>
        )}
        {overdrawn && (
          <p className="hint neg">
            {source.name} only has {money(remaining(source))}. This leaves it at{" "}
            {money(remaining(source) - amount)}.
          </p>
        )}
        <ErrorNote>{error}</ErrorNote>
        <div className="actions">
          <button className="primary" disabled={busy}>
            {busy ? "Moving…" : "Move funds"}
          </button>
        </div>
      </form>
    </Panel>
  );
}

interface HistoryLine {
  id: string;
  at: number;
  icon: string;
  title: string;
  detail: string;
  amount: number;
  transactionId?: string;
}

const PAGE = 50;

export function EnvelopePanel({ envelopeId }: { envelopeId: string }) {
  const { budget, open } = useShell();
  const [shown, setShown] = useState(PAGE);
  const envelope = budget.envelopesById.get(envelopeId);
  const cycle = budget.cycles.get(envelopeId);
  if (!envelope || !cycle) {
    return (
      <Panel title="Envelope">
        <p className="muted">This envelope no longer exists.</p>
      </Panel>
    );
  }

  const today = dayOf(Date.now(), budget.zone);
  const label = (at: number) => dayLabel(dayOf(at, budget.zone), today);
  const nameOf = (id: string | null) =>
    (id && budget.envelopesById.get(id)?.name) || "Unallocated";

  const history: HistoryLine[] = [];
  for (const t of budget.transactions) {
    if (t.envelopeId === envelopeId) {
      history.push({
        id: t.id,
        at: t.at,
        icon: t.amount > 0 ? "income" : envelope.iconKey,
        title: t.name,
        detail: [label(t.at), t.amount > 0 && "Refund", t.note].filter(Boolean).join(" · "),
        amount: t.amount,
        transactionId: t.id,
      });
    }
    const share = t.allocations.find((a) => a.envelopeId === envelopeId);
    if (share) {
      history.push({
        id: `funded-${t.id}`,
        at: t.at,
        icon: "income",
        title: t.name,
        detail: `Funded · ${label(t.at)}`,
        amount: share.amount,
        transactionId: t.id,
      });
    }
  }
  for (const m of budget.transfers) {
    const incoming = m.to === envelopeId;
    if (!incoming && m.from !== envelopeId) continue;
    history.push({
      id: `moved-${m.id}`,
      at: m.at,
      icon: "moved",
      title:
        m.kind === "opening"
          ? "Opening balance"
          : incoming
            ? `Moved from ${nameOf(m.from)}`
            : `Moved to ${nameOf(m.to)}`,
      detail: label(m.at),
      amount: incoming ? m.amount : -m.amount,
    });
  }
  history.sort((a, b) => b.at - a.at);

  return (
    <Panel title={envelope.name}>
      <div className="envelope-head">
        <strong>
          <Figure cents={cycle.remaining} />
        </strong>
        <span>
          left of {money(cycle.startedWith)}
          {cycle.start !== null && ` since ${shortDay(dayOf(cycle.start, budget.zone), today)}`}
        </span>
        <meter min={0} max={1} value={cycle.fraction} aria-label="Share left" />
      </div>

      {budget.canEdit && (
        <div className="actions">
          <button onClick={() => open({ kind: "move", to: envelopeId })}>Move funds</button>
          <button onClick={() => open({ kind: "add", envelopeId })}>Add transaction</button>
          <button onClick={() => open({ kind: "envelope-form", envelopeId })}>Edit</button>
        </div>
      )}

      <dl className="breakdown">
        <Cell label={cycle.start === null ? "Started" : "Carried over"}>
          <Money cents={cycle.carriedOver} />
        </Cell>
        <Cell label="Added">
          <Money cents={cycle.added} />
        </Cell>
        <Cell label="Spent">
          <Money cents={cycle.spent} />
        </Cell>
      </dl>

      <h3>Activity in this envelope</h3>
      {history.length === 0 && <p className="muted">Nothing in or out of this envelope yet.</p>}
      <ul className="history">
        {history.slice(0, shown).map((line) => {
          const body = (
            <>
              <Icon name={line.icon} size={18} />
              <span className="grow">
                <b>{line.title}</b>
                <small>{line.detail}</small>
              </span>
              <span className={line.amount > 0 ? "pos" : ""}>
                <Money cents={line.amount} signed />
              </span>
            </>
          );
          return (
            <li key={line.id}>
              {line.transactionId ? (
                <button onClick={() => open({ kind: "edit", transactionId: line.transactionId! })}>
                  {body}
                </button>
              ) : (
                <div>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {history.length > shown && (
        <button className="link" onClick={() => setShown(shown + PAGE)}>
          Show more
        </button>
      )}
    </Panel>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
