import { useMemo, useState } from "react";
import * as repo from "../data/repo";
import { store } from "../data/store";
import { type Day, dayLabel, dayOf, instantOn, shortDay } from "../domain/dates";
import { type Direction, type Entry, envelopeLabel, ledgerDays } from "../domain/ledger";
import { money } from "../domain/money";
import { lastPayday, spendingSince } from "../domain/overview";
import { kindOf } from "../domain/types";
import { Icon } from "./icons";
import { EnvelopeSelect, Money, Page, describeEntry, useShell } from "./shared";

const DIRECTIONS: { id: Direction; label: string }[] = [
  { id: "all", label: "Everything" },
  { id: "out", label: "Money out" },
  { id: "in", label: "Money in" },
];

/** Days are shown whole, so this is where the list pauses rather than an exact count. */
const PAGE = 150;

export function Activity() {
  const { budget } = useShell();
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<Direction>("all");
  const [envelopeId, setEnvelopeId] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const days = useMemo(
    () =>
      ledgerDays(
        budget.transactions,
        budget.summary.balance,
        budget.envelopesById,
        { direction, envelopeId, query },
        budget.zone,
      ),
    [budget, direction, envelopeId, query],
  );

  const today = dayOf(Date.now(), budget.zone);
  const count = days.reduce((sum, d) => sum + d.entries.length, 0);
  const total = days.reduce((sum, d) => sum + d.entries.reduce((s, e) => s + e.total, 0), 0);
  const filtered = query.trim() !== "" || direction !== "all" || envelopeId !== null;

  let room = limit;
  const visible = days.filter((d) => {
    if (room <= 0) return false;
    room -= d.entries.length;
    return true;
  });

  return (
    <Page title="Activity" sub={`Everything in and out of ${budget.name}`}>
      <div className="filters">
        <label className="search">
          <Icon name="search" size={18} />
          <input
            id="search"
            type="search"
            placeholder="Search merchant, note, envelope or amount"
            aria-label="Search activity"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="segmented" role="radiogroup" aria-label="Show">
          {DIRECTIONS.map((d) => (
            <label key={d.id}>
              <input
                type="radio"
                name="direction"
                checked={direction === d.id}
                onChange={() => setDirection(d.id)}
              />
              <span>{d.label}</span>
            </label>
          ))}
        </div>
        <EnvelopeSelect
          hideLabel
          namesOnly
          label="Envelope"
          none="All envelopes"
          value={envelopeId}
          onChange={setEnvelopeId}
        />
      </div>
      <div className="activity">
        <div>
          <p className="muted result-count" role="status">
            {filtered &&
              (count === 0
                ? "Nothing matches."
                : `${count} ${count === 1 ? "entry" : "entries"}, ${money(total)} in total`)}
            {!filtered && count === 0 && "Nothing here yet."}
          </p>
          {visible.map((d) => (
            <section className="day" key={d.day}>
              <div className="day-head">
                <h2>{dayLabel(d.day, today)}</h2>
                <span className="num">Balance {money(d.balance)}</span>
              </div>
              <ul className="ledger">
                {d.entries.map((entry) => (
                  <Row key={entry.id} entry={entry} />
                ))}
              </ul>
            </section>
          ))}
          {visible.length < days.length && (
            <button className="more" onClick={() => setLimit(limit + PAGE)}>
              Show earlier entries
            </button>
          )}
        </div>
        <SpendingRail today={today} />
      </div>
    </Page>
  );
}

const BARS = 6;

/** Spending since the last payday, or this month when no paycheck has funded an envelope. */
function SpendingRail({ today }: { today: Day }) {
  const { budget } = useShell();
  const { payday, spending } = useMemo(() => {
    const payday = lastPayday(budget.transactions);
    const since = payday ?? instantOn(`${today.slice(0, 7)}-01`, 0, budget.zone);
    return { payday, spending: spendingSince(budget.transactions, since) };
  }, [budget, today]);
  const top = spending.byEnvelope.slice(0, BARS);

  return (
    <aside className="rail" aria-label="Spending">
      <section className="box">
        <div className="box-head">
          <h2>{payday === null ? "This month" : "Since payday"}</h2>
          {payday !== null && <small>{shortDay(dayOf(payday, budget.zone), today)}</small>}
        </div>
        <dl className="sums">
          <dt>Money out</dt>
          <dd>
            <Money cents={spending.out} />
          </dd>
          <dt>Refunds</dt>
          <dd className={spending.refunds > 0 ? "pos" : ""}>
            <Money cents={spending.refunds} signed />
          </dd>
          <dt>Net spent</dt>
          <dd>
            <Money cents={spending.out - spending.refunds} />
          </dd>
        </dl>
      </section>
      {top.length > 0 && (
        <section className="box">
          <h2>Where it went</h2>
          <ul className="bars">
            {top.map(({ envelopeId, spent }) => (
              <li key={envelopeId ?? "none"}>
                <span>
                  {envelopeId === null
                    ? "No envelope"
                    : (budget.envelopesById.get(envelopeId)?.name ?? "Deleted envelope")}
                </span>
                <Money cents={spent} />
                <span className="bar" style={{ width: `${(spent / top[0]!.spent) * 100}%` }} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

function Row({ entry }: { entry: Entry }) {
  const { budget, open, toast } = useShell();
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const first = entry.parts[0]!;
  const split = entry.parts.length > 1;
  const { icon, label } = describeEntry(entry, budget);
  const refund = entry.total > 0 && kindOf(first) !== "income";
  const sub = [refund && "Refund", first.note].filter(Boolean).join(" · ");
  const shares = split
    ? entry.parts.map((p) => ({
        id: p.id,
        name: envelopeLabel(p, budget.envelopesById),
        amount: p.amount,
      }))
    : first.allocations.map((a) => ({
        id: a.envelopeId,
        name: budget.envelopesById.get(a.envelopeId)?.name ?? "Deleted envelope",
        amount: a.amount,
      }));
  const unassigned = split ? 0 : entry.total - shares.reduce((sum, s) => sum + s.amount, 0);

  async function recategorise(envelopeId: string | null) {
    if (!envelopeId || saving) return;
    setSaving(true);
    try {
      await repo.updateTransaction(first.id, { ...first, envelopeId });
      toast(`Moved to ${budget.envelopesById.get(envelopeId)?.name}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't save.");
    } finally {
      await store.load();
      setSaving(false);
    }
  }

  return (
    <li>
      <div className="entry">
        <span className="icon-tile">
          <Icon name={icon} size={18} />
        </span>
        <button
          className="entry-name"
          onClick={() => open({ kind: "edit", transactionId: first.id })}
        >
          <b>{entry.name}</b>
          {first.autoPosted && (
            <span title="Posted automatically" role="img" aria-label="Posted automatically">
              <Icon name="clock" size={13} />
            </span>
          )}
          {sub && <small>{sub}</small>}
        </button>
        <span className="entry-envelope">
          {shares.length > 0 ? (
            <button className="pill" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              <span>
                {split
                  ? label
                  : `Funded ${shares.length} ${shares.length === 1 ? "envelope" : "envelopes"}`}
              </span>
              <Icon name={expanded ? "up" : "down"} size={14} />
            </button>
          ) : kindOf(first) === "income" || !budget.canEdit ? (
            <span className="muted">{label}</span>
          ) : (
            <span className="pill">
              <EnvelopeSelect
                hideLabel
                namesOnly
                label={`Envelope for ${entry.name}`}
                value={first.envelopeId}
                onChange={recategorise}
                disabled={saving}
              />
              <Icon name="down" size={14} />
            </span>
          )}
        </span>
        <span className={`entry-amount ${entry.total > 0 ? "pos" : ""}`}>
          <Money cents={entry.total} signed />
        </span>
      </div>
      {expanded && (
        <ul className="shares">
          {shares.map((s) => (
            <li key={s.id}>
              <span>{s.name}</span>
              <Money cents={s.amount} />
            </li>
          ))}
          {unassigned > 0 && (
            <li>
              <span>Stayed unallocated</span>
              <Money cents={unassigned} />
            </li>
          )}
        </ul>
      )}
    </li>
  );
}
