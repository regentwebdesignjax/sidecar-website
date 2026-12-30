import { type FormEvent, type ReactNode, useState } from "react";
import { supabase } from "../data/client";
import * as repo from "../data/repo";
import { passwordProblem } from "../domain/password";
import { PocketFace } from "./art";
import { ErrorNote } from "./shared";

const APP_STORE = "https://apps.apple.com/app/sidecar-budgeting-made-simple/id6802113235";
const PROVIDER_NAMES: Record<string, string> = { apple: "Apple", google: "Google" };

/** Made-up envelopes, only there to show what Sidecar is. */
const SAMPLES = [
  { icon: "grocery", name: "Groceries", amount: "$227.60", of: "$600", fraction: 0.38 },
  { icon: "fund", name: "Emergency Fund", amount: "$600.00", of: "$600", fraction: 1 },
  { icon: "kids", name: "Kids", amount: "$86.00", of: "$120", fraction: 0.72 },
];

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-cover">
        <img
          sizes="(max-width: 900px) 100vw, 1300px"
          srcSet="/couple-green-1200.webp 1200w, /couple-green-1800.webp 1800w, /couple-green-2600.webp 2600w"
          src="/couple-green-1200.webp"
          alt=""
          className="auth-photo"
        />
        <img src="/lockup-light.webp" alt="Sidecar" className="logo" />
        <div className="fan" aria-hidden="true">
          {SAMPLES.map((s) => (
            <div className="pocket fine" key={s.icon}>
              <PocketFace
                {...s}
                id={s.icon}
                level="fine"
                over=""
                note={`of ${s.of}`}
              />
            </div>
          ))}
        </div>
        <p className="auth-line">Every dollar in an envelope, on your phone and on the web.</p>
      </div>
      <main className="auth-card">{children}</main>
    </div>
  );
}

/** Supabase hands back a refused Apple or Google sign-in in the address. */
function redirectError(): string | null {
  const params = new URLSearchParams(location.search || location.hash.slice(1));
  if (!params.has("error")) return null;
  history.replaceState(null, "", "/");
  return params.get("error") === "access_denied"
    ? "Sign-in was cancelled."
    : "That sign-in didn't work. Try again.";
}

export function SignIn({ onRecovering }: { onRecovering: (recovering: boolean) => void }) {
  const [mode, setMode] = useState<"sign-in" | "forgot" | "reset">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  /** The code only works once, so a rejected new password mustn't spend it twice. */
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(redirectError);

  async function run(event: FormEvent | null, work: () => Promise<string | null>) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setError(await work());
    } catch {
      setError("Couldn't reach Sidecar. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const withProvider = (provider: "apple" | "google") =>
    run(null, async () => {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${location.origin}/` },
      });
      return error?.message ?? null;
    });

  const signIn = (event: FormEvent) =>
    run(event, async () => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (!error) return null;
      if (error.code !== "invalid_credentials") return error.message;
      // Say so when the account signs in another way: a second, empty account
      // is the worst way to find out.
      const providers = await repo.accountProviders(email.trim());
      const others = (providers ?? []).filter((p) => p !== "email");
      if (others.length > 0 && !providers!.includes("email")) {
        const names = others.map((p) => PROVIDER_NAMES[p] ?? p).join(" or ");
        return `This account signs in with ${names}. Use that button instead.`;
      }
      return "That email and password don't match.";
    });

  const sendCode = (event: FormEvent) =>
    run(event, async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) return error.message;
      setPassword("");
      setMode("reset");
      return null;
    });

  const reset = (event: FormEvent) =>
    run(event, async () => {
      const problem = passwordProblem(password);
      if (problem) return problem;
      if (!verified) {
        // A right code signs the person in at once. Hold the budget back until
        // the new password is set.
        onRecovering(true);
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: code.trim(),
          type: "recovery",
        });
        if (error) {
          onRecovering(false);
          return "That code didn't work. Check it, or send a new one.";
        }
        setVerified(true);
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return error.message;
      onRecovering(false);
      return null;
    });

  const emailField = (
    <label className="field">
      <span>Email</span>
      <input
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
    </label>
  );

  if (mode === "reset") {
    return (
      <AuthFrame>
        <h1>Choose a new password</h1>
        <p className="muted">
          If {email.trim()} has an account, a code is on its way there.
        </p>
        <form onSubmit={reset}>
          <label className="field">
            <span>Code from the email</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              disabled={verified}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <label className="field">
            <span>New password</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <ErrorNote>{error}</ErrorNote>
          <button className="primary wide" disabled={busy}>
            Save and sign in
          </button>
        </form>
        {!verified && (
          <button className="link" onClick={() => setMode("forgot")}>
            Send a new code
          </button>
        )}
      </AuthFrame>
    );
  }

  if (mode === "forgot") {
    return (
      <AuthFrame>
        <h1>Forgot your password?</h1>
        <p className="muted">We'll email you a code to set a new one.</p>
        <form onSubmit={sendCode}>
          {emailField}
          <ErrorNote>{error}</ErrorNote>
          <button className="primary wide" disabled={busy}>
            Send code
          </button>
        </form>
        <button className="link" onClick={() => setMode("sign-in")}>
          Back to sign in
        </button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame>
      <h1>Sign in to your budget</h1>
      <p className="muted">Use the same sign-in as your iPhone app.</p>
      <div className="providers">
        <button className="apple" onClick={() => withProvider("apple")} disabled={busy}>
          <svg width="16" height="18" viewBox="0 0 814 1000" fill="currentColor" aria-hidden="true">
            <path d="M788 341c-6 4-108 62-108 190 0 148 130 200 134 202-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-165-40c-77 0-104 41-167 41s-106-57-156-127C43 791 0 666 0 547c0-190 124-291 245-291 65 0 119 43 159 43 39 0 99-45 173-45 28 0 129 2 196 97zM554 159c31-37 53-88 53-139 0-7-1-14-2-20-50 2-110 34-146 76-28 32-55 83-55 135 0 8 1 16 2 18 3 1 8 1 13 1 45 0 102-30 135-71z" />
          </svg>
          Continue with Apple
        </button>
        <button className="google" onClick={() => withProvider("google")} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z" />
            <path fill="#4285F4" d="M47 24.500c0-1.600-.2-3.100-.4-4.500H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 32 47 24.500z" />
            <path fill="#FBBC05" d="M10.500 28.600A14.500 14.500 0 0 1 9.800 24c0-1.600.3-3.100.8-4.600l-8-6.200A24 24 0 0 0 0 24c0 3.900.9 7.500 2.600 10.800z" />
            <path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" />
          </svg>
          Continue with Google
        </button>
      </div>
      <p className="or">or</p>
      <form onSubmit={signIn}>
        {emailField}
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <ErrorNote>{error}</ErrorNote>
        <button className="primary wide" disabled={busy}>
          Sign in
        </button>
      </form>
      <button
        className="link"
        onClick={() => {
          setError(null);
          setMode("forgot");
        }}
      >
        Forgot password?
      </button>
      <p className="muted small">
        New to Sidecar? <a href={APP_STORE}>Get the iPhone app</a> to create your account.
      </p>
    </AuthFrame>
  );
}
