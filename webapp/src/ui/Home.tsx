import { type FormEvent, useEffect, useState } from "react";
import * as repo from "../data/repo";
import { unallocatedAfter } from "../domain/cycle";
import { spentThisMonth } from "../domain/ledger";
import { money, parseAmount } from "../domain/money";
import { type Envelope, remaining } from "../domain/types";
import { Icon } from "./icons";
import { AmountInput, ErrorNote, Money, sections, useSave, useShell } from "./shared";

export function Home() {
  const { budget, open } = useShell();
  const [funding, setFunding] = useState(false);

  return (
    <>
      <section className="hero" aria-label="Totals">
        <div>
          <h2>Total on hand</h2>
          <p className="hero-total">
            <Money cents={budget.summary.balance} />
          </p>
        </div>
        <div className="tile">
          <h2>Unallocated</h2>
          <p>
            <Money cents={budget.summary.unallocated} />
          </p>
        </div>
        <div className="tile">
          <h2>Spent this month</h2>
          <p>
            <Money cents={spentThisMonth(budget.transactions, budget.zone, Date.now())} />
          </p>
        </div>
      </section>

      {funding && budget.canEdit ? (
        <FundEnvelopes onDone={() => setFunding(false)} />
      ) : (
        <>
          <div className="section-head">
            <h1>Envelopes</h1>
            {budget.canEdit && budget.envelopes.length > 0 && (
              <div className="actions">
                <button onClick={() => open({ kind: "move" })}>Move funds</button>
                <button onClick={() => setFunding(true)}>Fund envelopes</button>
              </div>
            )}
          </div>
          {budget.envelopes.length === 0 && (
            <p className="muted">No envelopes yet. Create your first one in the iPhone app.</p>
          )}
          {sections(budget).map((section) => (
            <Section key={section.id} section={section} />
          ))}
        </>
      )}
    </>
  );
}

function Section({ section }: { section: { id: string; name: string; envelopes: Envelope[] } }) {
  const { budget, open } = useShell();
  const key = `sidecar.group.${section.id}`;
  // As on the phone: a group called Bills starts closed, the rest open.
  const [expanded, setExpanded] = useState(
    () => (localStorage.getItem(key) ?? String(section.name.toLowerCase() !== "bills")) === "true",
  );
  const left = section.envelopes.reduce((sum, e) => sum + remaining(e), 0);

  return (
    <section className="group">
      <h2>
        <button
          aria-expanded={expanded}
          onClick={() => {
            localStorage.setItem(key, String(!expanded));
            setExpanded(!expanded);
          }}
        >
          <span>{section.name}</span>
          <small>
            {section.envelopes.length} · {money(left)} left
          </small>
          <Icon name={expanded ? "up" : "down"} size={16} />
        </button>
      </h2>
      {expanded && (
        <div className="cards">
          {section.envelopes.map((e) => {
            const cycle = budget.cycles.get(e.id)!;
            return (
              <button
                key={e.id}
                className="card"
                onClick={() => open({ kind: "envelope", envelopeId: e.id })}
              >
                <span className="card-fill" style={{ height: `${cycle.fraction * 100}%` }} />
                <span className="card-flap" />
                <span className="card-top">
                  <Icon name={e.iconKey} />
                  <small>{Math.round(cycle.fraction * 100)}%</small>
                </span>
                <span className="card-name">{e.name}</span>
                <span className={`card-amount ${remaining(e) < 0 ? "neg" : ""}`}>
                  <Money cents={remaining(e)} />
                </span>
                <small>left of {money(cycle.startedWith)}</small>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/**
 * Payday in one pass: an amount beside every envelope, with what's still
 * unallocated always in view.
 */
function FundEnvelopes({ onDone }: { onDone: () => void }) {
  const { budget, toast, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  const moves = budget.envelopes
    .map((to) => ({ from: null, to, amount: parseAmount(amounts[to.id] ?? "") }))
    .filter((move) => move.amount > 0);
  const total = moves.reduce((sum, move) => sum + move.amount, 0);
  // While saving, the budget reloads underneath as moves land; the figure
  // would count them twice, so it holds until the save is over.
  const after = unallocatedAfter(budget.summary.unallocated, moves);

  useEffect(() => {
    setDirty(total > 0);
    return () => setDirty(false);
  }, [total, setDirty]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (moves.length === 0) return setError("Give at least one envelope an amount.");
    // One move per envelope: there's no single call that makes them all. Each
    // is cleared as it lands, so if one fails, what's left in the boxes is
    // exactly what still needs doing.
    const ok = await save(async () => {
      for (const { to, amount } of moves) {
        await repo.transfer(null, to.id, amount);
        setAmounts((all) => ({ ...all, [to.id]: "" }));
      }
    });
    if (ok) {
      toast(`Moved ${money(total)} into ${moves.length} envelope${moves.length === 1 ? "" : "s"}`);
      onDone();
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="fund-bar">
        <div>
          <h1>Fund envelopes</h1>
          <p className={after < 0 ? "neg" : ""} aria-live="polite">
            {busy ? "Moving money…" : <><Money cents={after} /> left to give</>}
          </p>
        </div>
        <div className="actions">
          <button type="button" onClick={onDone} disabled={busy}>
            Cancel
          </button>
          <button className="primary" disabled={busy || moves.length === 0}>
            {moves.length === 0 ? "Move funds" : `Move ${money(total)}`}
          </button>
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
      <fieldset disabled={busy} className="plain">
        {sections(budget).map((section) => (
          <section key={section.id} className="group">
            <h2 className="fund-group">{section.name}</h2>
            {section.envelopes.map((e) => (
              <div className="fund-row" key={e.id}>
                <Icon name={e.iconKey} />
                <span className="grow">{e.name}</span>
                <span className={remaining(e) < 0 ? "neg" : "muted"}>
                  <Money cents={remaining(e)} />
                </span>
                <AmountInput
                  label={`Add to ${e.name}`}
                  value={amounts[e.id] ?? ""}
                  onChange={(value) => setAmounts((all) => ({ ...all, [e.id]: value }))}
                />
              </div>
            ))}
          </section>
        ))}
      </fieldset>
    </form>
  );
}
