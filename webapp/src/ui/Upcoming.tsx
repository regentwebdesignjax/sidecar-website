import { useState } from "react";
import * as repo from "../data/repo";
import { type Day, addDays, dayOf, shortDay, weekday } from "../domain/dates";
import { money, shortMoney, signedMoney } from "../domain/money";
import {
  type Occurrence,
  type Step,
  agenda,
  horizon,
  next30Days,
  occurrences,
  outlook,
} from "../domain/schedule";
import { Icon } from "./icons";
import { ErrorNote, Figure, Money, Page, useSave, useShell } from "./shared";

/** Scheduled paychecks and bills, and what the next 30 days bring. */
export function Upcoming() {
  const { budget, open } = useShell();
  const today = dayOf(Date.now(), budget.zone);
  const due = occurrences(budget.scheduled, today);
  const paychecks = due.filter((o) => o.item.amount > 0).length;
  const bills = due.length - paychecks;

  return (
    <Page
      title="Upcoming"
      sub={
        due.length > 0 &&
        `${[counted(paychecks, "paycheck"), counted(bills, "bill")].filter(Boolean).join(" and ")} in the next 30 days`
      }
      actions={
        budget.canEdit && (
          <button onClick={() => open({ kind: "schedule" })}>Schedule something</button>
        )
      }
    >
      {budget.scheduled.length === 0 ? (
        <p className="muted">
          Nothing scheduled yet.
          {budget.canEdit &&
            " Add your paychecks and regular bills, and each one is recorded for you on its day."}
        </p>
      ) : (
        <>
          <Outlook today={today} />
          {agenda(budget.scheduled, today).map((group) => (
            <section className="day" key={group.title}>
              <div className="day-head">
                <h2>{group.title}</h2>
                {group.from !== null && (
                  <span>
                    {group.from === group.to
                      ? shortDay(group.from, group.from)
                      : `${shortDay(group.from, group.from)} to ${shortDay(group.to, group.to)}`}
                  </span>
                )}
              </div>
              <ul className="ledger">
                {group.due.map((o) => (
                  <Row
                    key={`${o.item.id} ${o.day}`}
                    due={o}
                    today={today}
                    soon={group.from !== null}
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </Page>
  );
}

const counted = (count: number, what: string) =>
  count > 0 && `${count} ${what}${count === 1 ? "" : "s"}`;

/** Across the chart, in percent. */
const across = (offset: number) => (offset / 30) * 100;
/** Room under the line for the lowest day's label, in percent. */
const FOOT = 16;
/** Payday labels closer together than this would run into each other. */
const LABEL_GAP = 20;

/** The money on hand, day by day, if only what's scheduled happens. */
function Outlook({ today }: { today: Day }) {
  const { budget } = useShell();
  const [picked, setPicked] = useState<number | null>(null);
  const start = budget.summary.balance;
  const steps = outlook(start, budget.scheduled, today);
  const total = next30Days(budget.scheduled, today);
  const end = horizon(today);

  const levels = [start, ...steps.map((s) => s.balance)];
  const bottom = Math.min(0, ...levels);
  const height = Math.max(0, ...levels) - bottom || 1;
  const down = (balance: number) => (1 - (balance - bottom) / height) * (100 - FOOT);

  const line = steps.reduce(
    (path, s) => `${path} H${across(s.offset)} V${down(s.balance)}`,
    `M0 ${down(start)}`,
  );
  const lowest = steps.reduce<Step | null>(
    (low, s) => (s.balance < (low?.balance ?? start) ? s : low),
    null,
  );
  let labelled = -LABEL_GAP;
  const paydays = steps.filter((s) => {
    if (s.paid === 0 || across(s.offset) - labelled < LABEL_GAP) return false;
    labelled = across(s.offset);
    return true;
  });

  const at = (offset: number) => steps.findLast((s) => s.offset <= offset)?.balance ?? start;
  /** Past the middle, a label hangs to the left so it stays in the card. */
  const place = (offset: number, balance: number) => ({
    className: across(offset) > 66 ? "left-of" : "",
    style: { left: `${across(offset)}%`, top: `${down(balance)}%` },
  });
  const ending = at(30);

  return (
    <section className="box outlook" aria-label="Next 30 days">
      <div className="report-head">
        <div>
          <h2>On hand by {shortDay(end, end)}, if nothing else is spent</h2>
          <p className="hero-total">
            <Figure cents={ending} />
          </p>
        </div>
        <dl>
          <div>
            <dt>Coming in</dt>
            <dd className="pos">
              <Money cents={total.in} />
            </dd>
          </div>
          <div>
            <dt>Going out</dt>
            <dd>
              <Money cents={total.out} />
            </dd>
          </div>
        </dl>
      </div>
      <div
        className={`plot ${picked !== null ? "picking" : ""}`}
        role="img"
        aria-label={`Line chart of the money on hand. It starts at ${money(start)}${
          lowest ? `, is lowest at ${money(lowest.balance)} on ${shortDay(lowest.day, lowest.day)}` : ""
        } and ends at ${money(ending)}. Everything behind it is listed next.`}
        onPointerMove={(e) => {
          const { left, width } = e.currentTarget.getBoundingClientRect();
          setPicked(Math.round(Math.min(1, Math.max(0, (e.clientX - left) / width)) * 30));
        }}
        onPointerLeave={() => setPicked(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <linearGradient id="outlook-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" />
            <stop offset="1" />
          </linearGradient>
          <path d={`${line} H100 V100 H0Z`} fill="url(#outlook-fill)" />
          {bottom < 0 && <path className="zero" d={`M0 ${down(0)} H100`} />}
          <path className="line" d={`${line} H100`} />
        </svg>
        {steps.map((s) => (
          <span
            key={s.day}
            className={`dot ${s.paid > 0 ? "payday" : ""}`}
            style={place(s.offset, s.balance).style}
          />
        ))}
        {paydays.map((s) => {
          const { className, style } = place(s.offset, s.balance);
          return (
            <span key={s.day} className={`mark above ${className}`} style={style}>
              <b>Payday</b> +{shortMoney(s.paid)}
            </span>
          );
        })}
        {lowest && (
          <span
            className={`mark below ${place(lowest.offset, 0).className}`}
            style={place(lowest.offset, lowest.balance).style}
          >
            <b className={lowest.balance < 0 ? "neg" : ""}>{money(lowest.balance)}</b> lowest
          </span>
        )}
        {picked !== null && (
          <>
            <span className="crosshair" style={{ left: `${across(picked)}%` }} />
            <span className={`tip ${place(picked, 0).className}`} style={{ left: `${across(picked)}%` }}>
              <b>{money(at(picked))}</b>{" "}
              {picked === 0 ? "today" : shortDay(addDays(today, picked), addDays(today, picked))}
            </span>
          </>
        )}
      </div>
      <div className="ticks" aria-hidden="true">
        {[0, 5, 10, 15, 20, 25, 30].map((offset) => (
          <span key={offset} style={{ left: `${across(offset)}%` }}>
            {offset === 0 ? "Today" : shortDay(addDays(today, offset), addDays(today, offset))}
          </span>
        ))}
      </div>
    </section>
  );
}

function Row({
  due: { item, day, next },
  today,
  soon,
}: {
  due: Occurrence;
  today: Day;
  /** This week or next, when the day's name says more than the month. */
  soon: boolean;
}) {
  const { budget, open, toast } = useShell();
  const { busy, error, setError, save } = useSave();
  /** The due date being confirmed; if it moves on meanwhile, the question goes away. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const asking = confirming === item.nextDate;
  const [month, dayNumber] = shortDay(day, day).split(" ");
  const isPaycheck = item.amount > 0;
  const count = item.split.size;
  const envelope = budget.envelopesById.get(item.envelopeId ?? "");
  const where = isPaycheck
    ? count === 0
      ? "Not shared out yet"
      : `Split across ${count} ${count === 1 ? "envelope" : "envelopes"}`
    : (envelope?.name ?? "No envelope");

  async function post() {
    if (await save(() => repo.postScheduled(item.id, item.nextDate))) toast(`${item.name} posted`);
    setConfirming(null);
  }

  return (
    <li>
      <div className="scheduled">
        <span className="date-tile" title={shortDay(day, today)}>
          <small>{soon ? weekday(day, "short") : month}</small>
          <b>{dayNumber}</b>
        </span>
        <span className={`icon-tile ${isPaycheck ? "income" : ""}`}>
          <Icon name={isPaycheck ? "income" : (envelope?.iconKey ?? "other")} size={18} />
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
        {/* A repeat can't be posted until the one before it has been. */}
        {budget.canEdit && next && (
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
