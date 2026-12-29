import { useMemo, useState } from "react";
import { money, shortMoney } from "../domain/money";
import { type Bucket, RANGES, type RangeId, checkIn, report } from "../domain/report";
import { Rosette } from "./art";
import { Icon } from "./icons";
import { Figure, Money, Page, useShell } from "./shared";

export function Reports({
  range,
  onRange,
}: {
  range: RangeId;
  onRange: (range: RangeId) => void;
}) {
  const { budget } = useShell();
  const r = useMemo(
    () => report(range, budget.transactions, budget.zone, Date.now()),
    [budget, range],
  );

  return (
    <Page title="Reports" sub={r.title}>
      <div className="ranges segmented" role="radiogroup" aria-label="Range">
        {RANGES.map(({ id, label }) => (
          <label key={id}>
            <input type="radio" name="range" checked={range === id} onChange={() => onRange(id)} />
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
      <div className="report">
        <section className="box">
          <div className="report-head">
            <div>
              <h2>Spent</h2>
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
        <section className="hero kept">
          <Rosette />
          <h2>{r.net < 0 ? "Spent beyond what came in" : "Kept so far"}</h2>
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
      </div>
    </Page>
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
