import { useState } from "react";
import * as repo from "../data/repo";
import { dayOf, shortDay } from "../domain/dates";
import { money, signedMoney } from "../domain/money";
import { next30Days } from "../domain/schedule";
import type { ScheduledItem } from "../domain/types";
import { ErrorNote, Money, PageHead, useSave, useShell } from "./shared";

/** Scheduled paychecks and bills, and what the next 30 days bring. */
export function Upcoming() {
  const { budget, open } = useShell();
  const today = dayOf(Date.now(), budget.zone);
  const due = next30Days(budget.scheduled, today);
  const paychecks = budget.scheduled.filter((s) => s.amount > 0);
  const bills = budget.scheduled.filter((s) => s.amount < 0);

  return (
    <>
      <PageHead title="Upcoming">
        {budget.canEdit && (
          <button onClick={() => open({ kind: "schedule" })}>Schedule something</button>
        )}
      </PageHead>
      {budget.scheduled.length === 0 ? (
        <p className="muted">
          Nothing scheduled yet.
          {budget.canEdit &&
            " Add your paychecks and regular bills, and each one is recorded for you on its day."}
        </p>
      ) : (
        <>
          <section className="box outlook" aria-label="Next 30 days">
            <h2>Next 30 days</h2>
            <dl>
              <div>
                <dt>Coming in</dt>
                <dd className="pos">
                  <Money cents={due.in} />
                </dd>
              </div>
              <div>
                <dt>Going out</dt>
                <dd>
                  <Money cents={due.out} />
                </dd>
              </div>
              <div>
                <dt>Difference</dt>
                <dd>
                  <Money cents={due.in - due.out} signed />
                </dd>
              </div>
            </dl>
          </section>
          <List title="Paychecks" items={paychecks} today={today} />
          <List title="Bills" items={bills} today={today} />
        </>
      )}
    </>
  );
}

function List({ title, items, today }: { title: string; items: ScheduledItem[]; today: string }) {
  if (items.length === 0) return null;
  return (
    <section className="day">
      <div className="day-head">
        <h2>{title}</h2>
      </div>
      <ul className="ledger">
        {items.map((item) => (
          <Row key={item.id} item={item} today={today} />
        ))}
      </ul>
    </section>
  );
}

function Row({ item, today }: { item: ScheduledItem; today: string }) {
  const { budget, open, toast } = useShell();
  const { busy, error, setError, save } = useSave();
  /** The due date being confirmed; if it moves on meanwhile, the question goes away. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const asking = confirming === item.nextDate;
  const [month, dayNumber] = shortDay(item.nextDate, item.nextDate).split(" ");
  const isPaycheck = item.amount > 0;
  const count = item.split.size;
  const where = isPaycheck
    ? count === 0
      ? "Not shared out yet"
      : `Split across ${count} ${count === 1 ? "envelope" : "envelopes"}`
    : (budget.envelopesById.get(item.envelopeId ?? "")?.name ?? "No envelope");

  async function post() {
    if (await save(() => repo.postScheduled(item.id, item.nextDate))) toast(`${item.name} posted`);
    setConfirming(null);
  }

  return (
    <li>
      <div className="scheduled">
        <span className="date-tile" title={shortDay(item.nextDate, today)}>
          <small>{month}</small>
          <b>{dayNumber}</b>
        </span>
        <button
          className="entry-name"
          onClick={() => open({ kind: "schedule", scheduledId: item.id })}
        >
          <b>{item.name}</b>
          <small>
            {item.cadence} · {where}
          </small>
        </button>
        <span className={`entry-amount ${isPaycheck ? "pos" : ""}`}>
          <Money cents={item.amount} signed />
        </span>
        {budget.canEdit && (
          <button
            className="outline"
            aria-label={`Post ${item.name} now`}
            aria-expanded={asking}
            disabled={busy}
            onClick={() => {
              setError(null);
              setConfirming(asking ? null : item.nextDate);
            }}
          >
            {busy ? "Posting…" : "Post"}
          </button>
        )}
      </div>
      {asking && !busy && (
        <div className="ask" role="alertdialog" aria-label={`Post ${item.name}`}>
          <p>
            Post {item.name}, {signedMoney(item.amount)}, now instead of on{" "}
            {shortDay(item.nextDate, today)}?{" "}
            {!isPaycheck
              ? `It comes out of ${budget.envelopesById.get(item.envelopeId ?? "")?.name ?? "your total"} straight away.`
              : count > 0
                ? "It's shared across your envelopes as set up."
                : `All ${money(item.amount)} goes to unallocated.`}
          </p>
          <div className="actions">
            <button onClick={() => setConfirming(null)} autoFocus>
              Not yet
            </button>
            <button className="primary" onClick={post}>
              Post now
            </button>
          </div>
        </div>
      )}
      {error && (
        <div className="ask">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </li>
  );
}
