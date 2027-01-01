import { useMemo, useState } from "react";
import { dayOf, shortDay } from "../domain/dates";
import { type Entry, search } from "../domain/ledger";
import { money, shortMoney } from "../domain/money";
import {
  type Bucket,
  RANGES,
  type RangeId,
  type Report,
  checkIn,
  isLookBack,
  lookBacks,
  report,
} from "../domain/report";
import { Icon } from "./icons";
import { Figure, Money, Page, describeEntry, useShell } from "./shared";

export function Reports({
  range: chosen,
  onRange,
}: {
  range: RangeId;
  onRange: (range: RangeId) => void;
}) {
  const { budget } = useShell();
  const [query, setQuery] = useState("");
  /** A search starts over the whole two years, and leaves the report's own range alone. */
  const [searchRange, setSearchRange] = useState<RangeId>("24m");
  const searching = query.trim() !== "";
  const past = useMemo(
    () => lookBacks(budget.transactions, budget.zone, Date.now()),
    [budget],
  );

  const wanted = searching ? searchRange : chosen;
  // Switching budgets can leave a month chosen that this one doesn't have.
  const range =
    wanted.includes(":") && ![...past.months, ...past.years].some(({ id }) => id === wanted)
      ? "12m"
      : wanted;
  const choose = searching ? setSearchRange : onRange;

  const found = useMemo(
    () => (searching ? search(query, budget.transactions, budget.envelopesById) : null),
    [budget, query, searching],
  );
  const r = useMemo(
    () =>
      report(
        range,
        budget.transactions,
        budget.zone,
        Date.now(),
        found?.flatMap((entry) => entry.parts),
      ),
    [budget, range, found],
  );

  return (
    <Page title="Reports" sub={r.title}>
      <div className="look-back">
        <label className="search">
          <Icon name="search" size={18} />
          <input
            id="search"
            type="search"
            placeholder="Search expenses by merchant or amount"
            aria-label="Search expenses by merchant, note, envelope or amount, over the last 2 years"
            value={query}
            onChange={(e) => {
              if (e.target.value.trim() === "") setSearchRange("24m");
              setQuery(e.target.value);
            }}
          />
        </label>
        <select
          aria-label="Look back"
          value={isLookBack(range) ? range : ""}
          onChange={(e) => choose(e.target.value as RangeId)}
        >
          <option value="" disabled>
            Look back
          </option>
          <option value="12m">Last 12 months</option>
          <option value="24m">Last 2 years</option>
          {past.years.length > 0 && (
            <optgroup label="Years">
              {past.years.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
          )}
          {past.months.length > 0 && (
            <optgroup label="Months">
              {past.months.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
      <div className="ranges segmented" role="radiogroup" aria-label="Range">
        {RANGES.map(({ id, label }) => (
          <label key={id}>
            <input type="radio" name="range" checked={range === id} onChange={() => choose(id)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {range === "period" && r.range !== "period" && (
        <p className="hint">
          Pay periods start once a scheduled paycheck has been shared into your envelopes. Showing
          this month until then.
        </p>
      )}
      {r.recordsStart && (
        <p className="hint">
          This budget's first entry is from{" "}
          {shortDay(r.recordsStart, dayOf(Date.now(), budget.zone))}, so there is nothing before it.
        </p>
      )}
      <div className={`report ${found ? "found" : ""}`}>
        <section className="box">
          <div className="report-head">
            <div>
              <h2>{found ? "Spent on what matches" : "Spent"}</h2>
              <p className="hero-total">
                <Figure cents={r.spent} />
              </p>
            </div>
            {r.delta !== null && (
              <p className="right">
                <b className={r.delta > 0 ? "neg" : "pos"}>
                  {r.delta > 0 && "+"}
                  {r.delta}%
                </b>
                <small>{r.comparison}</small>
              </p>
            )}
          </div>
          <Bars key={r.range} buckets={r.buckets} />
        </section>
        {found ? (
          <Found key={`${query}|${range}`} entries={found} report={r} />
        ) : (
          <>
            <section className="hero kept">
              <h2>
                {r.net < 0
                  ? "Spent beyond what came in"
                  : range.includes(":")
                    ? "Kept"
                    : "Kept so far"}
              </h2>
              <p className="hero-total">
                <Figure cents={Math.abs(r.net)} />
              </p>
              <dl>
                <div>
                  <dt>Money in</dt>
                  <dd>
                    <Money cents={r.income} />
                  </dd>
                </div>
                <div>
                  <dt>Spent</dt>
                  <dd>
                    <Money cents={-r.spent} />
                  </dd>
                </div>
              </dl>
            </section>
            {r.range === "period" ? <CheckIn /> : <WhereItWent breakdown={r.breakdown} />}
          </>
        )}
      </div>
    </Page>
  );
}

const PAGE = 100;

/** The entries a search turned up in the window, newest first. */
function Found({ entries, report }: { entries: Entry[]; report: Report }) {
  const { budget, open } = useShell();
  const [limit, setLimit] = useState(PAGE);
  const today = dayOf(Date.now(), budget.zone);
  const list = entries.filter((e) => e.at >= report.start && e.at < report.end);

  return (
    <section>
      <p className="muted result-count" role="status">
        {list.length === 0
          ? "Nothing matches in this range."
          : `${list.length} ${list.length === 1 ? "entry" : "entries"}`}
        {report.income > 0 && `, with ${money(report.income)} coming in`}
      </p>
      {list.length > 0 && (
        <ul className="ledger">
          {list.slice(0, limit).map((entry) => {
            const { icon, label } = describeEntry(entry, budget);
            const first = entry.parts[0]!;
            return (
              <li key={entry.id}>
                <div className="entry">
                  <Tile icon={icon} />
                  <button
                    className="entry-name"
                    onClick={() => open({ kind: "edit", transactionId: first.id })}
                  >
                    <b>{entry.name}</b>
                    <small>
                      {[shortDay(dayOf(entry.at, budget.zone), today), first.note]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </button>
                  <span className="entry-envelope">
                    <span className="muted">{label}</span>
                  </span>
                  <span className={`entry-amount ${entry.total > 0 ? "pos" : ""}`}>
                    <Money cents={entry.total} signed />
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > limit && (
        <button className="more" onClick={() => setLimit(limit + PAGE)}>
          Show earlier entries
        </button>
      )}
    </section>
  );
}

/** One bar at a time carries its figure: the one pointed at, otherwise the tallest. */
function Bars({ buckets }: { buckets: Bucket[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const most = Math.max(...buckets.map((b) => b.amount));
  const tallest = buckets.findIndex((b) => b.amount === most);
  const shown = picked !== null && picked < buckets.length ? picked : most > 0 ? tallest : null;

  /** Which way the figure hangs, so it stays inside the card. */
  const side = (index: number) => {
    if (index < buckets.length / 3) return "first";
    return index >= (buckets.length * 2) / 3 ? "last" : "";
  };

  return (
    <>
      <div
        className={`columns ${buckets.length > 8 ? "many" : ""}`}
        role="img"
        aria-label={
          most > 0
            ? `Bar chart. The most was ${money(most)}, ${buckets[tallest]!.title}. Every figure is in the table that follows.`
            : "Bar chart with no spending."
        }
        onPointerLeave={() => setPicked(null)}
      >
        {buckets.map((bucket, index) => (
          <div
            key={index}
            className={`column ${bucket.current ? "now" : ""} ${index === tallest ? "most" : ""}`}
            onPointerEnter={() => setPicked(index)}
            onPointerDown={() => setPicked(index)}
          >
            <div className="track">
              <span
                className="fill"
                style={{ height: `${most > 0 ? (bucket.amount / most) * 100 : 0}%` }}
              />
            </div>
            {shown === index && (
              <span className={`tip ${side(index)}`}>
                <b>{money(bucket.amount)}</b> {bucket.title}
              </span>
            )}
            <small>{bucket.label}</small>
          </div>
        ))}
      </div>
      <details className="figures">
        <summary>Show the figures</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Spent</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((bucket, index) => (
              <tr key={index}>
                <th scope="row">{bucket.title}</th>
                <td className="num">{money(bucket.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function CheckIn() {
  const { budget, open } = useShell();
  const rows = checkIn(budget.envelopes, budget.cycles);
  return (
    <section className="box">
      <h2>Envelopes this pay period</h2>
      {rows.length === 0 && <p className="muted">No envelopes have money in them yet.</p>}
      <ul className="rows spent">
        {rows.map(({ envelope, cycle }) => {
          const over = cycle.remaining < 0;
          return (
            <li key={envelope.id} className={over ? "over" : ""}>
              <Tile icon={envelope.iconKey} />
              <button
                className="link"
                onClick={() => open({ kind: "envelope", envelopeId: envelope.id })}
              >
                {envelope.name}
              </button>
              <span className="num">
                <b>{money(cycle.spent)}</b> of {shortMoney(cycle.startedWith)}
              </span>
              <Meter share={cycle.startedWith > 0 ? cycle.spent / cycle.startedWith : 1} />
              <small className="num">
                {over ? `${money(-cycle.remaining)} over` : `${money(cycle.remaining)} left`}
              </small>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function WhereItWent({
  breakdown,
}: {
  breakdown: { envelopeId: string | null; spent: number }[];
}) {
  const { budget, open } = useShell();
  const total = breakdown.reduce((sum, e) => sum + e.spent, 0);
  return (
    <section className="box">
      <h2>Where it went</h2>
      {breakdown.length === 0 && <p className="muted">No spending in this range.</p>}
      <ul className="rows spent">
        {breakdown.map(({ envelopeId, spent }) => {
          const envelope = envelopeId === null ? null : budget.envelopesById.get(envelopeId);
          const percent = Math.round((spent / total) * 100);
          return (
            <li key={envelopeId ?? "none"}>
              <Tile icon={envelope?.iconKey ?? "other"} />
              {envelope ? (
                <button
                  className="link"
                  onClick={() => open({ kind: "envelope", envelopeId: envelope.id })}
                >
                  {envelope.name}
                </button>
              ) : (
                <span>{envelopeId === null ? "No envelope" : "Deleted envelope"}</span>
              )}
              <b className="num">{money(spent)}</b>
              <Meter share={spent / total} />
              <small className="num">{percent < 1 ? "<1" : percent}%</small>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Tile({ icon }: { icon: string }) {
  return (
    <span className="icon-tile">
      <Icon name={icon} size={18} />
    </span>
  );
}

function Meter({ share }: { share: number }) {
  return (
    <span className="meter">
      {share > 0 && (
        <span className="bar" style={{ width: `${Math.min(1, share) * 100}%` }} />
      )}
    </span>
  );
}
