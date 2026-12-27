import { type FormEvent, useEffect, useRef, useState } from "react";
import * as repo from "../data/repo";
import { dayOf, occurredAtFor } from "../domain/dates";
import { amountText, money, parseAmount, signedMoney } from "../domain/money";
import { type EntryKind, type Transaction, kindOf, remaining } from "../domain/types";
import { Icon } from "./icons";
import { AmountInput, EnvelopeSelect, ErrorNote, Panel, useSave, useShell } from "./shared";

interface Part {
  key: number;
  envelopeId: string | null;
  raw: string;
}

const KINDS: { id: EntryKind; label: string; prompt: string }[] = [
  { id: "expense", label: "Expense", prompt: "Where did you spend it?" },
  { id: "refund", label: "Refund", prompt: "Who refunded you?" },
  { id: "income", label: "Income", prompt: "Who paid you?" },
];

/** Opens an entry for editing; a split opens whole, whichever part was picked. */
export function EditEntry({ transactionId }: { transactionId: string }) {
  const { budget } = useShell();
  // Held from when the panel opened, so a change arriving from another device
  // can't rewrite the form under someone's hands.
  const [parts] = useState(() => {
    const picked = budget.transactions.find((t) => t.id === transactionId);
    if (!picked?.groupId) return picked ? [picked] : [];
    return budget.transactions.filter((t) => t.groupId === picked.groupId);
  });
  if (parts.length === 0) {
    return (
      <Panel title="Entry">
        <p className="muted">This entry no longer exists.</p>
      </Panel>
    );
  }
  return <EntryForm existing={parts} />;
}

export function EntryForm({
  existing,
  envelopeId: preselected,
}: {
  existing?: Transaction[];
  envelopeId?: string;
}) {
  const { budget, close, toast, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  const first = existing?.[0];
  const editingSplit = (existing?.length ?? 0) > 1;
  const today = dayOf(Date.now(), budget.zone);
  const originalDay = first ? dayOf(first.at, budget.zone) : today;
  const originalTotal = existing?.reduce((sum, t) => sum + Math.abs(t.amount), 0) ?? 0;

  const [kind, setKind] = useState<EntryKind>(first ? kindOf(first) : "expense");
  const [raw, setRaw] = useState(first ? amountText(Math.abs(first.amount)) : "");
  const [name, setName] = useState(first?.name ?? "");
  const [note, setNote] = useState(first?.note ?? "");
  const [day, setDay] = useState(originalDay);
  // An expense whose envelope was deleted keeps having none until someone
  // picks one; a default here would quietly move it on any other edit.
  const [envelopeId, setEnvelopeId] = useState<string | null>(
    first ? first.envelopeId : (preselected ?? null),
  );
  const [splitting, setSplitting] = useState(editingSplit);
  const nextKey = useRef(existing?.length ?? 0);
  const [parts, setParts] = useState<Part[]>(
    editingSplit
      ? existing!.map((t, key) => ({
          key,
          envelopeId: t.envelopeId,
          raw: amountText(Math.abs(t.amount)),
        }))
      : [],
  );
  const [confirming, setConfirming] = useState(false);
  const newId = useRef(crypto.randomUUID());

  const prompt = KINDS.find((k) => k.id === kind)!.prompt;
  /**
   * A posted paycheck's shares were worked out from its amount and aren't
   * redone by an edit, so the amount is fixed.
   */
  const funded = first?.allocations.length ?? 0;
  const splitTotal = parts.reduce((sum, p) => sum + parseAmount(p.raw), 0);
  const envelope = envelopeId ? budget.envelopesById.get(envelopeId) : undefined;
  const readOnly = !budget.canEdit;

  const typed = JSON.stringify([kind, raw, name, note, day, envelopeId, parts]);
  const untouched = useRef(typed);
  useEffect(() => {
    setDirty(typed !== untouched.current);
    return () => setDirty(false);
  }, [typed, setDirty]);

  const addPart = (envelope: string | null = null, amount = "") =>
    setParts((all) => [...all, { key: nextKey.current++, envelopeId: envelope, raw: amount }]);
  const changePart = (key: number, change: Partial<Part>) =>
    setParts((all) => all.map((p) => (p.key === key ? { ...p, ...change } : p)));

  function toggleSplit() {
    if (!splitting && parts.length === 0) {
      // What's already typed becomes the first part.
      addPart(envelopeId, raw);
      addPart();
    }
    setSplitting(!splitting);
  }

  const done = (message: string) => {
    setDirty(false);
    toast(message);
    close();
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const merchant = name.trim();
    const occurredAt =
      first && day === originalDay
        ? first.occurredAt
        : occurredAtFor(day, budget.zone, Date.now());
    if (!day) return setError("Pick a date.");

    if (splitting) {
      const filled = parts.filter((p) => parseAmount(p.raw) > 0);
      if (filled.length === 0) return setError("Give at least one envelope an amount.");
      // A part that had no envelope when the split opened may stay that way.
      const orphans = existing?.filter((t) => t.envelopeId === null).length ?? 0;
      if (filled.filter((p) => p.envelopeId === null).length > orphans) {
        return setError("Pick an envelope for every amount.");
      }
      if (!merchant) return setError("Add where you spent it.");
      const fields: repo.SplitFields = {
        name: merchant,
        note: note.trim() || null,
        parts: filled.map((p) => ({ envelopeId: p.envelopeId, amount: parseAmount(p.raw) })),
        occurredAt,
      };
      const ok = await save(
        () =>
          editingSplit
            ? repo.replaceSplit(first!.groupId!, fields)
            : repo.addSplit(budget.id, fields),
        { repeatable: editingSplit },
      );
      if (ok) done(editingSplit ? "Split updated" : `Split across ${filled.length} envelopes`);
      return;
    }

    const amount = parseAmount(raw);
    if (!funded && amount <= 0) return setError("Enter an amount first.");
    if (kind !== "income" && envelopeId === null && !first) {
      return setError("Pick an envelope first.");
    }
    const fallback =
      first?.name ?? (kind === "expense" ? (envelope?.name ?? "Expense") : kind === "refund" ? "Refund" : "Income");
    const fields: repo.EntryFields = {
      envelopeId: kind === "income" ? null : envelopeId,
      name: merchant || fallback,
      note: note.trim() || null,
      amount: funded ? first!.amount : kind === "expense" ? -amount : amount,
      occurredAt,
    };
    const ok = await save(
      () =>
        first
          ? repo.updateTransaction(first.id, fields)
          : repo.addTransaction(budget.id, newId.current, fields),
      { repeatable: true },
    );
    if (!ok) return;
    if (first) done("Entry updated");
    else if (kind === "income") done("Income added to unallocated");
    else done(kind === "refund" ? `Refund added back to ${envelope?.name}` : `Logged to ${envelope?.name}`);
  }

  async function remove() {
    const ok = await save(
      () => (editingSplit ? repo.deleteSplit(first!.groupId!) : repo.deleteTransaction(first!.id)),
      { repeatable: true },
    );
    if (ok) done(editingSplit ? "Purchase deleted" : "Entry deleted");
  }

  const title = readOnly
    ? "Entry"
    : editingSplit
      ? "Edit split"
      : first
        ? `Edit ${kind}`
        : "Add transaction";

  return (
    <Panel title={title}>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={readOnly || busy} className="plain">
          {!first && (
            <div className="segmented" role="radiogroup" aria-label="Kind of entry">
              {KINDS.map((k) => (
                <label key={k.id}>
                  <input
                    type="radio"
                    name="kind"
                    checked={kind === k.id}
                    onChange={() => {
                      setKind(k.id);
                      if (k.id !== "expense") setSplitting(false);
                    }}
                  />
                  <span>{k.label}</span>
                </label>
              ))}
            </div>
          )}

          {splitting ? (
            <div className="big-amount" aria-live="polite">
              {money(splitTotal)}
            </div>
          ) : funded ? (
            <div className="big-amount pos">{money(first!.amount)}</div>
          ) : (
            <AmountInput
              className={`big-amount ${kind === "expense" ? "" : "pos"}`}
              label="Amount"
              value={raw}
              onChange={setRaw}
              autoFocus
            />
          )}
          {funded > 0 && !readOnly && (
            <p className="hint">
              This paycheck has already funded your envelopes, so its amount can't change here. To
              correct it, delete it and add it again.
            </p>
          )}
          {editingSplit && splitTotal !== originalTotal && (
            <p className="hint neg">
              Was {money(originalTotal)}: {money(Math.abs(splitTotal - originalTotal))}{" "}
              {splitTotal < originalTotal ? "less" : "more"} than before.
            </p>
          )}

          <label className="field">
            <span>{prompt}</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              data-autofocus={splitting || undefined}
            />
          </label>

          {splitting ? (
            <div className="field" role="group" aria-label="Split between">
              <span>Split between</span>
              {parts.map((part, index) => (
                <div className="split-row" key={part.key}>
                  <EnvelopeSelect
                    hideLabel
                    label={`Envelope ${index + 1}`}
                    value={part.envelopeId}
                    onChange={(id) => changePart(part.key, { envelopeId: id })}
                  />
                  <AmountInput
                    label={`Amount ${index + 1}`}
                    value={part.raw}
                    onChange={(value) => changePart(part.key, { raw: value })}
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove envelope ${index + 1}`}
                    disabled={parts.length === 1}
                    onClick={() => setParts((all) => all.filter((p) => p.key !== part.key))}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              ))}
              <button type="button" className="link" onClick={() => addPart()}>
                Add envelope
              </button>
            </div>
          ) : kind === "income" ? (
            <p className="hint">Income lands in unallocated, ready to give to envelopes.</p>
          ) : (
            <EnvelopeSelect
              label={kind === "refund" ? "Put it back into" : "Take it from"}
              value={envelopeId}
              onChange={setEnvelopeId}
            />
          )}
          {!first && kind === "refund" && envelope && (
            <p className="hint">
              {envelope.name}: {money(remaining(envelope))} now,{" "}
              {money(remaining(envelope) + parseAmount(raw))} after.
            </p>
          )}
          {!first && kind === "expense" && (
            <button type="button" className="link" onClick={toggleSplit}>
              {splitting ? "Just one envelope" : "Split across envelopes"}
            </button>
          )}

          <label className="field">
            <span>When</span>
            <input
              type="date"
              value={day}
              max={originalDay > today ? originalDay : today}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Note (optional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} autoComplete="off" />
          </label>
        </fieldset>

        {funded > 0 && (
          <div className="shares">
            <h3>Where it went</h3>
            {first!.allocations.map((a) => (
              <p key={a.envelopeId}>
                <span>{budget.envelopesById.get(a.envelopeId)?.name ?? "Deleted envelope"}</span>
                <span className="num">{money(a.amount)}</span>
              </p>
            ))}
          </div>
        )}

        <ErrorNote>{error}</ErrorNote>
        {readOnly ? (
          <p className="hint">You can view this budget but not change it.</p>
        ) : confirming ? (
          <div className="confirm" role="alertdialog" aria-label="Confirm delete">
            <p>
              Delete {first!.name}, {signedMoney(existing!.reduce((sum, t) => sum + t.amount, 0))}?{" "}
              {editingSplit
                ? "Every part comes out of every envelope it was split across."
                : funded
                  ? "Its funding comes back out of the envelopes it filled."
                  : "This can't be undone."}
            </p>
            <div className="actions">
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} autoFocus>
                Keep it
              </button>
              <button type="button" className="danger" onClick={remove} disabled={busy}>
                Delete
              </button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {first && (
              <button type="button" className="quiet-danger" onClick={() => setConfirming(true)}>
                Delete
              </button>
            )}
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : first ? "Save changes" : splitting ? "Log split expense" : kind === "expense" ? "Log expense" : kind === "refund" ? "Log refund" : "Add income"}
            </button>
          </div>
        )}
      </form>
    </Panel>
  );
}
