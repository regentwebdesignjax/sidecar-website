import { type FormEvent, useEffect, useState } from "react";
import * as repo from "../data/repo";
import { store } from "../data/store";
import { amountText, parseAmount } from "../domain/money";
import { AmountInput, ErrorNote, Panel, useSave, useShell } from "./shared";

/** The database keeps this many characters of a budget's name. */
const NAME_LENGTH = 60;
const PRESETS = [500, 1500, 3000];

function StartingBalance(props: { raw: string; onChange: (raw: string) => void }) {
  return (
    <>
      <AmountInput
        className="big-amount"
        label="Starting balance"
        value={props.raw}
        onChange={props.onChange}
      />
      <div className="presets">
        {PRESETS.map((amount) => (
          <button
            type="button"
            className="pill"
            key={amount}
            onClick={() => props.onChange(String(amount))}
          >
            ${amount.toLocaleString("en-US")}
          </button>
        ))}
      </div>
    </>
  );
}

/** For an account with no budget yet: the last step of setting one up. */
export function FirstBudgetForm() {
  const { busy, error, save } = useSave();
  const [raw, setRaw] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    void save(() => store.startFirstBudget(parseAmount(raw)), { repeatable: true });
  }

  return (
    <form onSubmit={submit} noValidate>
      <StartingBalance raw={raw} onChange={setRaw} />
      <ErrorNote>{error}</ErrorNote>
      <button className="primary wide" disabled={busy}>
        {busy ? "Setting up" : "Start budgeting"}
      </button>
    </form>
  );
}

export function NewBudgetPanel() {
  const { close, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  const [name, setName] = useState("");
  const [raw, setRaw] = useState("");

  useEffect(() => {
    setDirty(name.trim() !== "" || raw !== "");
    return () => setDirty(false);
  }, [name, raw, setDirty]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError("Give the budget a name.");
    if (!(await save(() => store.createBudget(trimmed, parseAmount(raw))))) return;
    // The new budget usually replaces this whole screen. If it's slow to load,
    // the form mustn't stay up and be sent again.
    setDirty(false);
    close();
  }

  return (
    <Panel title="Create a budget">
      <p className="hint">
        Your own budget, separate from any you share. You'll switch to it straight away, here and
        on your iPhone.
      </p>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy} className="plain">
          <label className="field">
            <span>Name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Personal"
              maxLength={NAME_LENGTH}
              autoComplete="off"
              data-autofocus
            />
          </label>
          <div className="field">
            <span>Starting balance</span>
            <div>
              <StartingBalance raw={raw} onChange={setRaw} />
            </div>
          </div>
        </fieldset>
        <ErrorNote>{error}</ErrorNote>
        <div className="actions">
          <button className="primary" disabled={busy}>
            {busy ? "Creating" : "Create budget"}
          </button>
        </div>
      </form>
    </Panel>
  );
}

export function EditBudgetPanel() {
  const { budget, close, toast, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  /** As they were when this opened, so only what's changed here is saved. */
  const [before] = useState({
    name: budget.name,
    raw: amountText(budget.summary.startingBalance),
  });
  const [name, setName] = useState(before.name);
  const [raw, setRaw] = useState(before.raw);
  const renamed = name.trim() !== before.name;
  const rebalanced = raw !== before.raw;

  useEffect(() => {
    setDirty(renamed || rebalanced);
    return () => setDirty(false);
  }, [renamed, rebalanced, setDirty]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Give the budget a name.");
    if (renamed || rebalanced) {
      const ok = await save(
        () =>
          repo.updateBudget(budget.id, {
            ...(renamed && { name: name.trim() }),
            ...(rebalanced && { startingBalance: parseAmount(raw) }),
          }),
        { repeatable: true },
      );
      if (!ok) return;
      toast("Budget updated");
    }
    setDirty(false);
    close();
  }

  return (
    <Panel title="Name and starting balance">
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy} className="plain">
          <label className="field">
            <span>Name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={NAME_LENGTH}
              autoComplete="off"
            />
          </label>
          <div className="field">
            <span>Starting balance</span>
            <div>
              <AmountInput
                className="big-amount"
                label="Starting balance"
                value={raw}
                onChange={setRaw}
              />
            </div>
          </div>
        </fieldset>
        <p className="hint">
          What you had before the first entry in Activity. Changing it changes your total and
          Unallocated by the same amount.
        </p>
        <ErrorNote>{error}</ErrorNote>
        <div className="actions">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </Panel>
  );
}
