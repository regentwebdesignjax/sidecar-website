import { useMemo, useState } from "react";
import * as repo from "../data/repo";
import { store } from "../data/store";
import { dayLabel, dayOf } from "../domain/dates";
import { type Direction, type Entry, envelopeLabel, ledgerDays } from "../domain/ledger";
import { money } from "../domain/money";
import { kindOf } from "../domain/types";
import { Icon } from "./icons";
import { EnvelopeSelect, Money, useShell } from "./shared";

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
    <>
      <div className="section-head">
        <h1>Activity</h1>
      </div>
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
          label="Envelope"
          none="All envelopes"
          value={envelopeId}
          onChange={setEnvelopeId}
        />
      </div>
      <p className="muted result-count" role="status">
        {filtered &&
          (count === 0
            ? "Nothing matches."
            : `${count} ${count === 1 ? "entry" : "entries"}, ${money(total)} in total`)}
        {!filtered && count === 0 && "Nothing here yet."}
      </p>

      {visible.length > 0 && (
        <table className="ledger">
          <thead>
            <tr>
              <th scope="col">Merchant</th>
              <th scope="col">Envelope</th>
              <th scope="col" className="right">
                Amount
              </th>
            </tr>
          </thead>
          {visible.map((d) => (
            <tbody key={d.day}>
              <tr className="day">
                <th scope="rowgroup" colSpan={2}>
                  {dayLabel(d.day, today)}
                </th>
                <td className="right">Balance {money(d.balance)}</td>
              </tr>
              {d.entries.map((entry) => (
                <Row key={entry.id} entry={entry} />
              ))}
            </tbody>
          ))}
        </table>
      )}
      {visible.length < days.length && (
        <button className="more" onClick={() => setLimit(limit + PAGE)}>
          Show earlier entries
        </button>
      )}
    </>
  );
}

function Row({ entry }: { entry: Entry }) {
  const { budget, open, toast } = useShell();
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const first = entry.parts[0]!;
  const split = entry.parts.length > 1;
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
    <>
      <tr>
        <td>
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
            {first.note && <small>{first.note}</small>}
          </button>
        </td>
        <td>
          {shares.length > 0 ? (
            <button
              className="link"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {split ? "Split across" : "Funded"} {shares.length}{" "}
              {shares.length === 1 ? "envelope" : "envelopes"}
              <Icon name={expanded ? "up" : "down"} size={14} />
            </button>
          ) : kindOf(first) === "income" ? (
            <span className="muted">Income</span>
          ) : budget.canEdit ? (
            <EnvelopeSelect
              hideLabel
              label={`Envelope for ${entry.name}`}
              value={first.envelopeId}
              onChange={recategorise}
              disabled={saving}
            />
          ) : (
            envelopeLabel(first, budget.envelopesById)
          )}
        </td>
        <td className={`right ${entry.total > 0 ? "pos" : ""}`}>
          <Money cents={entry.total} signed />
        </td>
      </tr>
      {expanded &&
        shares.map((s) => (
          <tr className="share" key={s.id}>
            <td />
            <td>{s.name}</td>
            <td className="right">
              <Money cents={s.amount} />
            </td>
          </tr>
        ))}
      {expanded && unassigned > 0 && (
        <tr className="share">
          <td />
          <td>Stayed unallocated</td>
          <td className="right">
            <Money cents={unassigned} />
          </td>
        </tr>
      )}
    </>
  );
}
