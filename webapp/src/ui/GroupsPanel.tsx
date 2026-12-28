import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import * as repo from "../data/repo";
import { groupNameProblem, inOrder, nudge } from "../domain/groups";
import type { Envelope } from "../domain/types";
import { Icon } from "./icons";
import { ErrorNote, Panel, groupsOf, useSave, useShell } from "./shared";

type Group = ReturnType<typeof groupsOf>[number];

interface Order {
  groups: string[];
  envelopes: string[];
}

/** Which row has a form open under it. */
type Doing = { what: "rename" | "remove"; id: string } | { what: "add" } | null;

const count = (n: number) => `${n} ${n === 1 ? "envelope" : "envelopes"}`;

/**
 * Names and removals save as they're made. The order is arranged first and
 * saved once, because putting a list right takes several presses.
 */
export function GroupsPanel() {
  const { budget, toast, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  const [doing, setDoing] = useState<Doing>(null);
  const [name, setName] = useState("");
  const newId = useRef(crypto.randomUUID());
  /** Null until something is moved, so other people's changes show until then. */
  const [order, setOrder] = useState<Order | null>(null);
  /** Saved, but the budget on screen hasn't caught up, so the order stays until it has. */
  const [saved, setSaved] = useState(false);
  const arranging = order !== null && !saved;

  const groups = inOrder(groupsOf(budget), order?.groups ?? []).map((group) => ({
    ...group,
    envelopes: inOrder(group.envelopes, order?.envelopes ?? []),
  }));
  const current = {
    groups: groups.map((g) => g.id),
    envelopes: groups.flatMap((g) => g.envelopes.map((e) => e.id)),
  };

  useEffect(() => {
    if (!saved) return;
    setOrder(null);
    setSaved(false);
    // Only a freshly loaded budget ends the wait, not the save itself.
  }, [budget]);

  function arrange(next: Order | null) {
    setSaved(false);
    setOrder(next);
  }

  useEffect(() => {
    setDirty(arranging || (name !== "" && doing !== null));
    return () => setDirty(false);
  }, [arranging, name, doing, setDirty]);

  function start(next: Doing, text = "") {
    setError(null);
    setName(text);
    setDoing(next);
  }

  function moveEnvelope(group: Group, id: string, by: -1 | 1) {
    const moved = nudge(
      group.envelopes.map((e) => e.id),
      id,
      by,
    );
    arrange({
      groups: current.groups,
      envelopes: groups.flatMap((g) => (g.id === group.id ? moved : g.envelopes.map((e) => e.id))),
    });
  }

  async function submitName(event: FormEvent, group?: Group) {
    event.preventDefault();
    const wanted = name.trim();
    const problem = groupNameProblem(wanted, budget.groups, group?.id ?? newId.current);
    if (problem) return setError(problem);
    if (wanted === group?.name) return start(null);
    const ok = await save(
      () =>
        group
          ? repo.renameGroup(group.id, wanted)
          : repo.addGroup(budget.id, newId.current, wanted),
      { repeatable: true },
    );
    if (!ok) return;
    if (!group) newId.current = crypto.randomUUID();
    start(null);
    toast(group ? "Group renamed" : `${wanted} added`);
  }

  async function remove(group: Group, moveTo: string) {
    if (await save(() => repo.deleteGroup(group.id, moveTo), { repeatable: true })) {
      start(null);
      toast(`${group.name} removed`);
    }
  }

  async function saveOrder() {
    const ok = await save(
      async () => {
        await repo.reorderGroups(budget.id, current.groups);
        await repo.reorderEnvelopes(budget.id, current.envelopes);
      },
      { repeatable: true },
    );
    if (ok) {
      setSaved(true);
      toast("Order saved");
    }
  }

  const nameForm = (label: string, button: string, group?: Group) => (
    <form className="group-form" onSubmit={(e) => submitName(e, group)} noValidate>
      <input
        aria-label={label}
        placeholder="Group name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoComplete="off"
        autoFocus
      />
      <ErrorNote>{error}</ErrorNote>
      <div className="actions">
        <button type="button" onClick={() => start(null)}>
          Cancel
        </button>
        <button className="primary">{button}</button>
      </div>
    </form>
  );

  return (
    <Panel title="Groups and order">
      <p className="hint">Everyone on this budget sees the same groups, in the same order.</p>
      <fieldset disabled={busy} className="plain">
        {groups.map((group, index) => (
          <section key={group.id} className="group-edit" aria-label={group.name}>
            <div className="group-edit-head">
              <span className="grow">
                <b>{group.name}</b>
                <small>{count(group.envelopes.length)}</small>
              </span>
              <button
                className="icon-button"
                aria-label={`Rename ${group.name}`}
                onClick={() => start({ what: "rename", id: group.id }, group.name)}
              >
                <Icon name="edit" size={17} />
              </button>
              {groups.length > 1 && (
                <button
                  className="icon-button"
                  aria-label={`Remove ${group.name}`}
                  onClick={() => start({ what: "remove", id: group.id })}
                >
                  <Icon name="trash" size={17} />
                </button>
              )}
              <Arrows
                name={group.name}
                first={index === 0}
                last={index === groups.length - 1}
                onMove={(by) => arrange({ ...current, groups: nudge(current.groups, group.id, by) })}
              />
            </div>
            {doing?.what === "rename" &&
              doing.id === group.id &&
              nameForm(`New name for ${group.name}`, "Rename", group)}
            {doing?.what === "remove" && doing.id === group.id && (
              <RemoveGroup
                group={group}
                others={groups.filter((g) => g.id !== group.id)}
                onCancel={() => start(null)}
                onRemove={(moveTo) => remove(group, moveTo)}
              >
                <ErrorNote>{error}</ErrorNote>
              </RemoveGroup>
            )}
            <ul>
              {group.envelopes.map((envelope: Envelope, place) => (
                <li key={envelope.id}>
                  <Icon name={envelope.iconKey} size={17} />
                  <span className="grow">{envelope.name}</span>
                  <Arrows
                    name={envelope.name}
                    first={place === 0}
                    last={place === group.envelopes.length - 1}
                    onMove={(by) => moveEnvelope(group, envelope.id, by)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
        {doing?.what === "add" ? (
          nameForm("New group's name", "Add group")
        ) : (
          <button className="wide" onClick={() => start({ what: "add" })}>
            <Icon name="plus" size={18} />
            New group
          </button>
        )}
      </fieldset>
      {doing === null && <ErrorNote>{error}</ErrorNote>}
      {arranging && (
        <div className="save-order">
          <button onClick={() => arrange(null)} disabled={busy}>
            Undo
          </button>
          <button className="primary" onClick={saveOrder} disabled={busy}>
            {busy ? "Saving…" : "Save order"}
          </button>
        </div>
      )}
    </Panel>
  );
}

function Arrows(props: {
  name: string;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
}) {
  // aria-disabled, so the button keeps focus when the item reaches the end.
  return (
    <span className="arrows">
      <button
        className="icon-button"
        aria-label={`Move ${props.name} up`}
        aria-disabled={props.first}
        onClick={() => !props.first && props.onMove(-1)}
      >
        <Icon name="up" size={17} />
      </button>
      <button
        className="icon-button"
        aria-label={`Move ${props.name} down`}
        aria-disabled={props.last}
        onClick={() => !props.last && props.onMove(1)}
      >
        <Icon name="down" size={17} />
      </button>
    </span>
  );
}

/** Removing a group never removes envelopes, so it asks where they should go. */
function RemoveGroup(props: {
  group: Group;
  others: Group[];
  onCancel: () => void;
  onRemove: (moveTo: string) => void;
  children: ReactNode;
}) {
  const { group, others } = props;
  const [picked, setPicked] = useState(others[0]!.id);
  // The one picked may be removed by someone else while this is open.
  const moveTo = others.some((g) => g.id === picked) ? picked : others[0]!.id;
  const held = group.envelopes.length;

  return (
    <div className="group-form" role="alertdialog" aria-label={`Remove ${group.name}`}>
      {held === 0 ? (
        <p>Remove {group.name}? It has no envelopes.</p>
      ) : (
        <label className="field">
          <span>
            Remove {group.name} and move its {count(held)} to
          </span>
          <select value={moveTo} onChange={(e) => setPicked(e.target.value)}>
            {others.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {props.children}
      <div className="actions">
        <button onClick={props.onCancel} autoFocus>
          Keep it
        </button>
        <button className="danger" onClick={() => props.onRemove(moveTo)}>
          Remove group
        </button>
      </div>
    </div>
  );
}
