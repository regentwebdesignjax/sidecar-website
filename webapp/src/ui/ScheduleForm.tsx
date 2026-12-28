import { type FormEvent, useEffect, useRef, useState } from "react";
import * as repo from "../data/repo";
import { addDays, dayOf } from "../domain/dates";
import { amountText, editAmount, money, parseAmount } from "../domain/money";
import { CADENCES, cadenceOf, previewSplit } from "../domain/schedule";
import type { ScheduledItem, SplitRule } from "../domain/types";
import { AmountInput, EnvelopeSelect, ErrorNote, Panel, sections, useSave, useShell } from "./shared";

/** A share as it's being typed. */
interface Share {
  kind: SplitRule["kind"];
  raw: string;
}

const NO_SHARE: Share = { kind: "fixed", raw: "" };

const shareOf = (rule: SplitRule): Share =>
  rule.kind === "fixed"
    ? { kind: "fixed", raw: amountText(rule.amount) }
    : { kind: "percent", raw: String(rule.percent) };

function ruleOf({ kind, raw }: Share): SplitRule | null {
  if (kind === "fixed") {
    const amount = parseAmount(raw);
    return amount > 0 ? { kind, amount } : null;
  }
  const percent = Number(raw);
  return percent > 0 ? { kind, percent } : null;
}

const sameShare = (a: Share, b: Share) => JSON.stringify(ruleOf(a)) === JSON.stringify(ruleOf(b));

export function EditScheduled({ scheduledId }: { scheduledId: string }) {
  const { budget } = useShell();
  // Held from when the panel opened, like an entry being edited.
  const [item] = useState(() => budget.scheduled.find((s) => s.id === scheduledId));
  if (!item) {
    return (
      <Panel title="Scheduled">
        <p className="muted">This is no longer on the schedule.</p>
      </Panel>
    );
  }
  return <ScheduleForm existing={item} />;
}

export function ScheduleForm({ existing }: { existing?: ScheduledItem }) {
  const { budget, close, toast, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  const today = dayOf(Date.now(), budget.zone);

  const [isPaycheck, setIsPaycheck] = useState(existing ? existing.amount > 0 : false);
  const [name, setName] = useState(existing?.name ?? "");
  const [raw, setRaw] = useState(existing ? amountText(Math.abs(existing.amount)) : "");
  const [envelopeId, setEnvelopeId] = useState(existing?.envelopeId ?? null);
  const [cadence, setCadence] = useState(cadenceOf(existing?.cadence ?? "Monthly"));
  const [originalDay] = useState(existing?.nextDate ?? addDays(today, 1));
  const [day, setDay] = useState(originalDay);
  const [savedShares] = useState(
    () => new Map([...(existing?.split ?? [])].map(([id, rule]) => [id, shareOf(rule)])),
  );
  const [shares, setShares] = useState<ReadonlyMap<string, Share>>(savedShares);
  const [confirming, setConfirming] = useState(false);
  const newId = useRef(crypto.randomUUID());
  const readOnly = !budget.canEdit;

  const amount = parseAmount(raw);
  const rules = new Map<string, SplitRule>();
  for (const [id, share] of shares) {
    const rule = ruleOf(share);
    if (rule) rules.set(id, rule);
  }
  const preview = previewSplit(amount, rules);

  const typed = JSON.stringify([isPaycheck, name, raw, envelopeId, cadence, day, [...shares]]);
  const untouched = useRef(typed);
  useEffect(() => {
    setDirty(typed !== untouched.current);
    return () => setDirty(false);
  }, [typed, setDirty]);

  const changeShare = (id: string, share: Share) =>
    setShares((all) => new Map(all).set(id, share));

  const done = (message: string) => {
    setDirty(false);
    toast(message);
    close();
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title) return setError("Give it a name.");
    if (amount <= 0) return setError("Enter an amount first.");
    if (!isPaycheck && envelopeId === null) return setError("Pick an envelope.");
    if (!day) return setError("Pick a date.");
    if (day < today && !(existing && day === originalDay)) {
      return setError("Pick today or a later date.");
    }
    if (isPaycheck && [...rules.values()].some((r) => r.kind === "percent" && r.percent > 100)) {
      return setError("A percentage can't be more than 100.");
    }

    const id = existing?.id ?? newId.current;
    const fields: repo.ScheduleFields = {
      envelopeId,
      name: title,
      amount: isPaycheck ? amount : -amount,
      cadence,
    };
    const ok = await save(
      async () => {
        if (!existing) await repo.addScheduled(budget.id, id, { ...fields, nextDate: day });
        else {
          await repo.updateScheduled(id, day === originalDay ? fields : { ...fields, nextDate: day });
        }
        if (!isPaycheck) return;
        for (const [envelope, share] of shares) {
          // An envelope deleted while the form was open took its share with it.
          if (sameShare(share, savedShares.get(envelope) ?? NO_SHARE)) continue;
          await repo.setSplitRule(id, envelope, ruleOf(share));
        }
      },
      { repeatable: true },
    );
    if (ok) done(existing ? "Schedule updated" : `${title} scheduled`);
  }

  async function remove() {
    if (await save(() => repo.deleteScheduled(existing!.id), { repeatable: true })) {
      done("Removed from schedule");
    }
  }

  const what = isPaycheck ? "paycheck" : "bill";

  return (
    <Panel title={readOnly ? "Scheduled" : existing ? `Edit ${what}` : "Schedule something"}>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={readOnly || busy} className="plain">
          <div className="segmented" role="radiogroup" aria-label="Bill or paycheck">
            {[false, true].map((value) => (
              <label key={String(value)}>
                <input
                  type="radio"
                  name="direction"
                  checked={isPaycheck === value}
                  onChange={() => setIsPaycheck(value)}
                />
                <span>{value ? "Paycheck" : "Bill"}</span>
              </label>
            ))}
          </div>
          <AmountInput
            className={`big-amount ${isPaycheck ? "pos" : ""}`}
            label="Amount"
            value={raw}
            onChange={setRaw}
            autoFocus={!existing}
          />
          <label className="field">
            <span>What is it?</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </label>
          {!isPaycheck && (
            <EnvelopeSelect label="Comes out of" value={envelopeId} onChange={setEnvelopeId} />
          )}
          <div className="pair">
            <label className="field">
              <span>How often</span>
              <select value={cadence} onChange={(e) => setCadence(cadenceOf(e.target.value))}>
                {CADENCES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Next due</span>
              <input
                type="date"
                value={day}
                min={originalDay < today ? originalDay : today}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
          </div>
          <p className="hint">It's recorded automatically on that day.</p>

          {isPaycheck && budget.envelopes.length > 0 && (
            <div className="shares-form" role="group" aria-labelledby="where-it-lands">
              <h3 id="where-it-lands">Where it lands</h3>
              <p className="hint">
                Set amounts come out first. Percentages then share what's left, so a bigger or
                smaller payday still divides sensibly.
              </p>
              {sections(budget).map((section) => (
                <div key={section.id}>
                  <h4>{section.name}</h4>
                  {section.envelopes.map((e) => (
                    <ShareRow
                      key={e.id}
                      name={e.name}
                      share={shares.get(e.id) ?? NO_SHARE}
                      gets={preview.shares.get(e.id) ?? 0}
                      onChange={(share) => changeShare(e.id, share)}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
        </fieldset>

        {isPaycheck && amount > 0 && budget.envelopes.length > 0 && (
          <div className="left-over" role="status">
            <span>{preview.unassigned > 0 ? "Stays unallocated" : "Fully assigned"}</span>
            <strong className="num">{money(preview.unassigned)}</strong>
            {preview.scaledDown && (
              <small>
                {preview.scaledDown === "fixed"
                  ? "The set amounts add up to more than the paycheck, so each is scaled down."
                  : "The percentages add up to more than 100, so each is scaled down."}
              </small>
            )}
          </div>
        )}

        <ErrorNote>{error}</ErrorNote>
        {readOnly ? (
          <p className="hint">You can view this budget but not change it.</p>
        ) : confirming ? (
          <div className="confirm" role="alertdialog" aria-label="Confirm delete">
            <p>
              Stop {existing!.name}? It won't be recorded from now on. Entries it already added stay
              in Activity.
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
            {existing && (
              <button type="button" className="quiet-danger" onClick={() => setConfirming(true)}>
                Delete
              </button>
            )}
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : existing ? "Save changes" : "Add to schedule"}
            </button>
          </div>
        )}
      </form>
    </Panel>
  );
}

function ShareRow(props: {
  name: string;
  share: Share;
  gets: number;
  onChange: (share: Share) => void;
}) {
  const { name, share, gets, onChange } = props;
  return (
    <div className="share-row">
      <span className="grow">
        <b>{name}</b>
        {gets > 0 && <small className="pos num">gets {money(gets)}</small>}
      </span>
      <input
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        aria-label={`Share for ${name}`}
        value={share.raw}
        onChange={(e) => onChange({ ...share, raw: editAmount(share.raw, e.target.value) })}
      />
      <select
        aria-label={`Dollars or percent for ${name}`}
        value={share.kind}
        // The number goes too: 30 dollars and 30 percent aren't the same wish.
        onChange={(e) => onChange({ kind: e.target.value as Share["kind"], raw: "" })}
      >
        <option value="fixed">$</option>
        <option value="percent">%</option>
      </select>
    </div>
  );
}
