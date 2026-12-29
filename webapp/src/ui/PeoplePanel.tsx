import { type FormEvent, useEffect, useState } from "react";
import * as repo from "../data/repo";
import { store } from "../data/store";
import type { Person, Role } from "../domain/types";
import { ErrorNote, Panel, useSave, useShell } from "./shared";

const ROLE_NAMES: Record<Role, string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "View only",
};

type Member = Extract<Person, { pending: false }>;

/** Which row has its options open: a member's id or an invite's address. */
const keyOf = (person: Person) => (person.pending ? person.email : person.id);

export function PeoplePanel({ userId }: { userId: string | null }) {
  const { budget, toast } = useShell();
  const { busy, error, setError, save } = useSave();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  // Each reload brings a new budget object, and every change here, or on
  // someone else's device, causes one.
  useEffect(() => {
    let current = true;
    repo.people(budget.id).then(
      (list) => {
        if (!current) return;
        setPeople(list);
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [budget]);

  function toggle(key: string | null) {
    setError(null);
    setLeaving(false);
    setOpen(key);
  }

  async function act(work: () => Promise<unknown>, done: string) {
    const ok = await save(
      async () => {
        await work();
      },
      { repeatable: true },
    );
    if (!ok) return;
    toggle(null);
    toast(done);
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast("Code copied");
    } catch {
      toast("Couldn't copy. Select the code instead.");
    }
  }

  return (
    <Panel title="People and sharing">
      <p className="hint">Everyone here sees the same envelopes and activity.</p>
      {failed && (
        <ErrorNote>
          {people ? "This list may be out of date." : "Couldn't load who has access."}
        </ErrorNote>
      )}
      {!people && !failed && (
        <p className="muted" role="status">
          Loading
        </p>
      )}
      <fieldset disabled={busy} className="plain">
        <ul className="rows people">
          {people?.map((person) => {
            const key = keyOf(person);
            const you = !person.pending && person.id === userId;
            const title = person.pending ? person.email : person.name || "No name yet";
            const manageable = person.pending
              ? budget.canEdit
              : budget.role === "owner" && person.role !== "owner";
            return (
              <li key={key}>
                <div className="person">
                  <span className="grow">
                    <b>
                      {title}
                      {you && " (you)"}
                    </b>
                    <small>
                      {person.pending && "Invited · "}
                      {ROLE_NAMES[person.role]}
                      {!person.pending && person.email !== title && ` · ${person.email}`}
                    </small>
                  </span>
                  {manageable && (
                    <button
                      className="outline"
                      aria-expanded={open === key}
                      aria-label={`${person.pending ? "Cancel invite for" : "Change"} ${title}`}
                      onClick={() => toggle(open === key ? null : key)}
                    >
                      {person.pending ? "Cancel" : "Change"}
                    </button>
                  )}
                </div>
                {person.pending && person.code && (
                  <p className="invite-code">
                    <span>
                      Code <b>{person.code}</b>
                    </span>
                    <button
                      className="link"
                      aria-label={`Copy the code for ${title}`}
                      onClick={() => copy(person.code!)}
                    >
                      Copy
                    </button>
                  </p>
                )}
                {open === key && person.pending && (
                  <Question
                    text={`${title} won't be able to use this code.`}
                    error={error}
                    confirm="Cancel invite"
                    keep="Keep it"
                    onConfirm={() =>
                      act(() => repo.cancelInvite(budget.id, person.email), "Invite cancelled")
                    }
                    onKeep={() => toggle(null)}
                  />
                )}
                {open === key && !person.pending && (
                  <MemberOptions
                    person={person}
                    name={title}
                    error={error}
                    onRole={(role) =>
                      act(
                        () => repo.setRole(budget.id, person.id, role),
                        `${title}: ${ROLE_NAMES[role].toLowerCase()}`,
                      )
                    }
                    onRemove={() =>
                      act(() => repo.removePerson(budget.id, person.id), `${title} removed`)
                    }
                    onClose={() => toggle(null)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>
      {budget.canEdit ? (
        <InviteForm />
      ) : (
        <p className="hint">You can view this budget. Ask an owner or editor to invite someone.</p>
      )}
      {budget.role !== "owner" && (
        <div className="confirm leave">
          {leaving ? (
            <Question
              text={`You'll lose access to ${budget.name}. Anything you added stays, and you can be invited back.`}
              error={error}
              confirm="Leave budget"
              keep="Stay"
              busy={busy}
              onConfirm={() => save(() => store.leaveBudget(budget.id), { repeatable: true })}
              onKeep={() => setLeaving(false)}
            />
          ) : (
            <button
              className="quiet-danger"
              onClick={() => {
                toggle(null);
                setLeaving(true);
              }}
            >
              Leave this budget
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}

function Question(props: {
  text: string;
  error: string | null;
  confirm: string;
  keep: string;
  busy?: boolean;
  onConfirm: () => void;
  onKeep: () => void;
}) {
  return (
    <div className="person-options">
      <p>{props.text}</p>
      <ErrorNote>{props.error}</ErrorNote>
      <div className="actions">
        <button onClick={props.onKeep} disabled={props.busy}>
          {props.keep}
        </button>
        <button className="danger" onClick={props.onConfirm} disabled={props.busy}>
          {props.confirm}
        </button>
      </div>
    </div>
  );
}

function MemberOptions(props: {
  person: Member;
  name: string;
  error: string | null;
  onRole: (role: Role) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { person, name } = props;
  const [role, setRole] = useState<Role>(person.role);
  const [removing, setRemoving] = useState(false);

  if (removing) {
    return (
      <Question
        text={`${name} loses access straight away, on every device. Anything they added stays in the budget.`}
        error={props.error}
        confirm="Remove"
        keep="Keep them"
        onConfirm={props.onRemove}
        onKeep={props.onClose}
      />
    );
  }
  return (
    <div className="person-options">
      <label className="field">
        <span>Access for {name}</span>
        <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
          <option value="editor">{ROLE_NAMES.editor}</option>
          <option value="viewer">{ROLE_NAMES.viewer}</option>
          <option value="owner">{ROLE_NAMES.owner}</option>
        </select>
      </label>
      {role === "owner" && (
        <p className="hint">
          An owner can change anyone's access, remove people and delete the budget. You won't be
          able to change or remove them here afterwards.
        </p>
      )}
      <ErrorNote>{props.error}</ErrorNote>
      <div className="actions">
        <button className="quiet-danger" onClick={() => setRemoving(true)}>
          Remove
        </button>
        <button
          className="primary"
          disabled={role === person.role}
          onClick={() => props.onRole(role)}
        >
          Save access
        </button>
      </div>
    </div>
  );
}

function InviteForm() {
  const { budget, toast, setDirty } = useShell();
  const { busy, error, setError, save } = useSave();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("editor");
  /** Who has to be given their code by hand, because no email went out. */
  const [unsent, setUnsent] = useState<string | null>(null);

  useEffect(() => {
    setDirty(email.trim() !== "");
    return () => setDirty(false);
  }, [email, setDirty]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) return setError("Enter their email address.");
    setUnsent(null);
    let result: repo.InviteResult | undefined;
    const ok = await save(
      async () => {
        result = await repo.invite(budget.id, address, role);
      },
      { repeatable: true },
    );
    if (!ok || !result) return;
    setEmail("");
    if (result.outcome === "already_member") return toast("They already have access");
    if (!result.emailed) setUnsent(address);
    toast(result.emailed ? `Invite emailed to ${address}` : "Invite saved");
  }

  return (
    <form onSubmit={submit} noValidate>
      <h3>Invite someone</h3>
      <fieldset disabled={busy} className="plain">
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <div className="segmented invite-role" role="radiogroup" aria-label="Access">
          {(["editor", "viewer"] as const).map((r) => (
            <label key={r}>
              <input
                type="radio"
                name="invite-role"
                checked={role === r}
                onChange={() => setRole(r)}
              />
              <span>{ROLE_NAMES[r]}</span>
            </label>
          ))}
        </div>
        <ErrorNote>{error}</ErrorNote>
        <button className="primary wide">{busy ? "Sending" : "Send invite"}</button>
      </fieldset>
      {unsent && (
        <p className="hint neg" role="status">
          We couldn't confirm an email went to {unsent}. The invite is saved, so give them the code
          above yourself.
        </p>
      )}
      <p className="hint after">
        They get a code by email, good for 30 days. They enter it under Join a budget, in Account
        here or Settings on the iPhone. Someone new needs to create their account in the iPhone app
        first.
      </p>
    </form>
  );
}

/** Used in the panel, and by someone signed in without any budget. */
export function JoinForm() {
  const { busy, error, setError, save } = useSave();
  const [code, setCode] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!cleaned) return setError("Enter your invite code.");
    void save(() => store.joinBudget(cleaned), { repeatable: true });
  }

  return (
    <form onSubmit={submit} noValidate>
      <label className="field">
        <span>Invite code</span>
        <input
          className="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABCD2345"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <button className="primary wide" disabled={busy}>
        {busy ? "Joining" : "Join budget"}
      </button>
    </form>
  );
}

export function JoinPanel() {
  return (
    <Panel title="Join a budget">
      <p className="hint">Enter the code from your invite email.</p>
      <JoinForm />
      <p className="hint after">
        You'll switch to the shared budget straight away, here and on your iPhone. Your own budget
        stays as it is, and you can switch back from the budget name.
      </p>
    </Panel>
  );
}
