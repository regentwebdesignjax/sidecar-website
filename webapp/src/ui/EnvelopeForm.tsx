import { type FormEvent, useEffect, useRef, useState } from "react";
import * as repo from "../data/repo";
import { groupNameProblem } from "../domain/groups";
import { money, parseAmount } from "../domain/money";
import { type Envelope, remaining } from "../domain/types";
import { Icon } from "./icons";
import { AmountInput, ErrorNote, Panel, groupsOf, useSave, useShell } from "./shared";

/** The icons an envelope can have, and what each one looks like. */
const ICONS = [
  ["rent", "House"],
  ["grocery", "Shopping cart"],
  ["gas", "Gas pump"],
  ["dining", "Knife and fork"],
  ["utils", "Lightning bolt"],
  ["kids", "Heart"],
  ["fund", "Star"],
  ["fun", "Glass"],
  ["other", "Envelope"],
] as const;

/** Stands for "New group…" in the picker. */
const NEW_GROUP = "new";

export function EditEnvelope({ envelopeId }: { envelopeId: string }) {
  const { budget } = useShell();
  // Held from when the panel opened, like an entry being edited.
  const [envelope] = useState(() => budget.envelopesById.get(envelopeId));
  if (!envelope) {
    return (
      <Panel title="Envelope">
        <p className="muted">This envelope no longer exists.</p>
      </Panel>
    );
  }
  return <EnvelopeForm existing={envelope} />;
}

export function EnvelopeForm({ existing }: { existing?: Envelope }) {
  const { budget, open, close, toast, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  const groups = budget.groups;

  const [name, setName] = useState(existing?.name ?? "");
  const [iconKey, setIconKey] = useState(existing?.iconKey ?? "other");
  const [groupId, setGroupId] = useState(
    // One whose group has gone shows in the first, on Home and so here.
    () =>
      groupsOf(budget).find((g) => g.envelopes.some((e) => e.id === existing?.id))?.id ??
      groups[0]?.id ??
      NEW_GROUP,
  );
  const [newGroup, setNewGroup] = useState("");
  const [raw, setRaw] = useState("");
  const [confirming, setConfirming] = useState(false);
  const newGroupId = useRef(crypto.randomUUID());

  const typed = JSON.stringify([name, iconKey, groupId, newGroup, raw]);
  const untouched = useRef(typed);
  useEffect(() => {
    setDirty(typed !== untouched.current);
    return () => setDirty(false);
  }, [typed, setDirty]);

  const amount = parseAmount(raw);
  const after = budget.summary.unallocated - amount;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title) return setError("Give it a name.");
    const isNewGroup = groupId === NEW_GROUP;
    const problem = isNewGroup && groupNameProblem(newGroup, groups, newGroupId.current);
    if (problem) return setError(problem);

    const ok = await save(
      async () => {
        const group = isNewGroup
          ? { id: newGroupId.current, name: newGroup.trim() }
          : groups.find((g) => g.id === groupId);
        if (!group) throw new Error("That group was just removed. Pick another.");
        if (isNewGroup) await repo.addGroup(budget.id, group.id, group.name);
        if (existing) {
          await repo.updateEnvelope(existing.id, { name: title, iconKey, groupId: group.id });
        } else {
          await repo.addEnvelope(budget.id, {
            name: title,
            iconKey,
            groupName: group.name,
            funded: amount,
          });
        }
      },
      { repeatable: existing !== undefined },
    );
    if (!ok) return;
    setDirty(false);
    toast(existing ? "Envelope updated" : `${title} created`);
    if (existing) open({ kind: "envelope", envelopeId: existing.id });
    else close();
  }

  async function remove() {
    if (!(await save(() => repo.deleteEnvelope(existing!.id), { repeatable: true }))) return;
    setDirty(false);
    toast(`${existing!.name} deleted`);
    close();
  }

  return (
    <Panel title={existing ? "Edit envelope" : "New envelope"}>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={busy} className="plain">
          <label className="field">
            <span>Name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              data-autofocus={!existing || undefined}
            />
          </label>
          <label className="field">
            <span>Group</span>
            <select value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              {groups
                .filter((g) => g.id !== newGroupId.current)
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              <option value={NEW_GROUP}>New group…</option>
            </select>
          </label>
          {groupId === NEW_GROUP && (
            <label className="field">
              <span>New group's name</span>
              <input
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value)}
                autoComplete="off"
              />
            </label>
          )}
          <div className="field" role="radiogroup" aria-label="Icon">
            <span>Icon</span>
            <div className="icon-choices">
              {ICONS.map(([key, label]) => (
                <label key={key} title={label}>
                  <input
                    type="radio"
                    name="icon"
                    aria-label={label}
                    checked={iconKey === key}
                    onChange={() => setIconKey(key)}
                  />
                  <span>
                    <Icon name={key} />
                  </span>
                </label>
              ))}
            </div>
          </div>
          {!existing && (
            <>
              <div className="field">
                <span>Start it with (optional)</span>
                <div>
                  <AmountInput label="Start it with" value={raw} onChange={setRaw} />
                </div>
              </div>
              <p className={`hint ${amount > 0 && after < 0 ? "neg" : ""}`}>
                {amount > 0
                  ? `Leaves ${money(after)} unallocated.`
                  : `You have ${money(after)} unallocated.`}
              </p>
            </>
          )}
        </fieldset>
        <ErrorNote>{error}</ErrorNote>
        {confirming ? (
          <div className="confirm" role="alertdialog" aria-label="Confirm delete">
            <DeleteWarning envelope={existing!} />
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
              {busy ? "Saving…" : existing ? "Save changes" : "Create envelope"}
            </button>
          </div>
        )}
      </form>
    </Panel>
  );
}

/** Says what happens to everything that points at the envelope. */
function DeleteWarning({ envelope }: { envelope: Envelope }) {
  const { budget } = useShell();
  const left = remaining(budget.envelopesById.get(envelope.id) ?? envelope);
  const entries = budget.transactions.filter((t) => t.envelopeId === envelope.id).length;
  const bills = budget.scheduled.filter((s) => s.envelopeId === envelope.id);
  const paychecks = budget.scheduled.filter((s) => s.amount > 0 && s.split.has(envelope.id));
  const names = (items: { name: string }[]) => items.map((i) => i.name).join(", ");

  return (
    <>
      <p>
        Delete {envelope.name}? This can't be undone.
        {left > 0 && ` The ${money(left)} in it goes back to unallocated.`}
      </p>
      {(entries > 0 || bills.length > 0 || paychecks.length > 0) && (
        <ul className="consequences">
          {entries > 0 && (
            <li>
              {entries === 1 ? "Its 1 entry stays" : `Its ${entries} entries stay`} in Activity,
              without an envelope.
            </li>
          )}
          {bills.length > 0 && (
            <li>Still scheduled, but with no envelope to come out of: {names(bills)}</li>
          )}
          {paychecks.length > 0 && (
            <li>It drops out of the split for: {names(paychecks)}</li>
          )}
        </ul>
      )}
    </>
  );
}
