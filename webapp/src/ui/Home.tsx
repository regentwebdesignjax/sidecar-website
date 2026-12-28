import { type CSSProperties, type FormEvent, useEffect, useMemo, useState } from "react";
import * as repo from "../data/repo";
import { unallocatedAfter } from "../domain/cycle";
import { dayLabel, dayOf } from "../domain/dates";
import { type Entry, entriesFrom, spentThisMonth } from "../domain/ledger";
import { money, parseAmount, shortMoney } from "../domain/money";
import { levelOf, moneySplit, needsALook } from "../domain/overview";
import { type Envelope, remaining } from "../domain/types";
import { Icon } from "./icons";
import {
  AmountInput,
  ErrorNote,
  Money,
  PageHead,
  describeEntry,
  sections,
  useSave,
  useShell,
} from "./shared";

export function Home({
  firstName,
  onSeeAll,
}: {
  firstName: string | null;
  onSeeAll: () => void;
}) {
  const { budget, open } = useShell();
  const [funding, setFunding] = useState(false);

  if (funding && budget.canEdit) return <FundEnvelopes onDone={() => setFunding(false)} />;

  return (
    <>
      <PageHead title={greeting(firstName)}>
        {budget.canEdit && budget.envelopes.length > 0 && (
          <>
            <button onClick={() => open({ kind: "move" })}>Move funds</button>
            <button onClick={() => setFunding(true)}>Fund envelopes</button>
          </>
        )}
      </PageHead>
      <Totals />
      <div className="overview">
        <NeedsALook />
        <div className="groups">
          {budget.envelopes.length === 0 && (
            <p className="muted">
              No envelopes yet.
              {budget.canEdit && " Make one for each thing you set money aside for."}
            </p>
          )}
          {budget.envelopes.length > 0 &&
            sections(budget).map((section) => <Section key={section.id} section={section} />)}
          {budget.canEdit && (
            <div className="actions manage">
              <button onClick={() => open({ kind: "envelope-form" })}>
                <Icon name="plus" size={18} />
                New envelope
              </button>
              <button onClick={() => open({ kind: "groups" })}>Groups and order</button>
            </div>
          )}
        </div>
        <Latest onSeeAll={onSeeAll} />
      </div>
    </>
  );
}

function greeting(name: string | null) {
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return name ? `${hello}, ${name}` : hello;
}

/** The total on hand, and which groups are holding it. */
function Totals() {
  const { budget } = useShell();
  const { balance, unallocated } = budget.summary;
  const slices = moneySplit(sections(budget), unallocated).map((slice, index, all) => ({
    ...slice,
    // Unallocated keeps the last shade however many groups there are.
    shade: `shade-${index === all.length - 1 ? 4 : index + 1}`,
  }));

  return (
    <section className="hero" aria-label="Totals">
      <div>
        <h2>Total on hand</h2>
        <p className="hero-total">
          <Money cents={balance} />
        </p>
        <p className="hero-note">
          <Money cents={spentThisMonth(budget.transactions, budget.zone, Date.now())} /> spent this
          month
        </p>
      </div>
      <div className="split">
        <div className="split-bar" aria-hidden="true">
          {slices
            .filter((s) => s.amount > 0)
            .map((s) => (
              <span
                key={s.id}
                className={s.shade}
                style={{ flexGrow: s.amount }}
                title={`${s.name}: ${money(s.amount)}`}
              />
            ))}
        </div>
        <dl>
          {slices.map((s) => (
            <div key={s.id} className={s.shade}>
              <dt>{s.name}</dt>
              <dd>
                <Money cents={s.amount} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Section({ section }: { section: { id: string; name: string; envelopes: Envelope[] } }) {
  const key = `sidecar.group.${section.id}`;
  const [expanded, setExpanded] = useState(() => localStorage.getItem(key) !== "false");
  const count = section.envelopes.length;

  return (
    <section className="group" style={{ "--count": count } as CSSProperties}>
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
            {count} {count === 1 ? "envelope" : "envelopes"}
          </small>
          <Icon name={expanded ? "up" : "down"} size={16} />
        </button>
      </h2>
      {expanded && (
        <div className="pockets">
          {section.envelopes.map((e) => (
            <Pocket key={e.id} envelope={e} />
          ))}
        </div>
      )}
    </section>
  );
}

/** Where the slip's top edge sits: full just under the card's top, empty behind the notch. */
const SLIP_FULL = 14;
const SLIP_EMPTY = 102;

/** An envelope with a slip of paper in it that sinks as the money is spent. */
function Pocket({ envelope }: { envelope: Envelope }) {
  const { budget, open } = useShell();
  const cycle = budget.cycles.get(envelope.id)!;
  const level = levelOf(cycle);
  const of = shortMoney(cycle.startedWith);

  return (
    <button
      className={`pocket ${level}`}
      onClick={() => open({ kind: "envelope", envelopeId: envelope.id })}
    >
      {level !== "over" && (
        <span
          className="slip"
          style={{ top: SLIP_FULL + (1 - cycle.fraction) * (SLIP_EMPTY - SLIP_FULL) }}
        >
          {cycle.fraction > 0.25 && `${Math.round(cycle.fraction * 100)}%`}
        </span>
      )}
      <svg viewBox="0 0 200 108" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0 0 L84 25 Q100 30 116 25 L200 0 V108 H0 Z"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="pocket-text">
        <span className="pocket-name">
          <Icon name={envelope.iconKey} size={16} />
          <span>{envelope.name}</span>
        </span>
        <span className="pocket-amount">
          <Money cents={cycle.remaining} />
        </span>
        <small className="num">
          {level === "over" ? (
            <b>Over</b>
          ) : level === "low" ? (
            <>
              <b>Low</b>, of {of}
            </>
          ) : (
            `of ${of}`
          )}
        </small>
      </span>
    </button>
  );
}

const LOOK_LIMIT = 4;

function NeedsALook() {
  const { budget, open } = useShell();
  const all = needsALook(budget.envelopes, budget.cycles);
  if (all.length === 0) return null;

  return (
    <section className="box look">
      <h2>Needs a look</h2>
      <ul className="rows">
        {all.slice(0, LOOK_LIMIT).map(({ envelope, cycle, level }) => (
          <li key={envelope.id}>
            <span className="grow">
              <b>{envelope.name}</b>
              <small className={level === "over" ? "neg num" : "num"}>
                {level === "over"
                  ? `${money(-cycle.remaining)} over`
                  : `${money(cycle.remaining)} left of ${shortMoney(cycle.startedWith)}`}
              </small>
            </span>
            {budget.canEdit && (
              <button
                className="outline"
                aria-label={`${level === "over" ? "Cover" : "Top up"} ${envelope.name}`}
                onClick={() => open({ kind: "move", to: envelope.id })}
              >
                {level === "over" ? "Cover it" : "Top up"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {all.length > LOOK_LIMIT && (
        <p className="muted small">And {all.length - LOOK_LIMIT} more.</p>
      )}
    </section>
  );
}

const LATEST = 4;

function Latest({ onSeeAll }: { onSeeAll: () => void }) {
  const { budget, open } = useShell();
  const latest = useMemo(
    () => entriesFrom(budget.transactions).slice(0, LATEST),
    [budget.transactions],
  );
  const today = dayOf(Date.now(), budget.zone);
  const days = new Map<string, Entry[]>();
  for (const entry of latest) {
    const day = dayOf(entry.at, budget.zone);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }

  return (
    <section className="box latest">
      <div className="box-head">
        <h2>Latest</h2>
        {latest.length > 0 && (
          <button className="link" onClick={onSeeAll}>
            See all
          </button>
        )}
      </div>
      {latest.length === 0 && <p className="muted">Nothing here yet.</p>}
      {[...days].map(([day, entries]) => (
        <div key={day}>
          <h3>{dayLabel(day, today)}</h3>
          <ul className="rows">
            {entries.map((entry) => {
              const { icon, label } = describeEntry(entry, budget);
              return (
                <li key={entry.id}>
                  <button
                    className="row"
                    onClick={() => open({ kind: "edit", transactionId: entry.parts[0]!.id })}
                  >
                    <span className="icon-tile">
                      <Icon name={icon} size={18} />
                    </span>
                    <span className="grow">
                      <b>{entry.name}</b>
                      <small>{label}</small>
                    </span>
                    <span className={entry.total > 0 ? "pos" : ""}>
                      <Money cents={entry.total} signed />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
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
          <section key={section.id}>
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
