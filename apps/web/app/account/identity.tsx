"use client";
import { useState, useEffect } from "react";
export function Identity() {
  const [status, set] = useState<{ email: string | null; enabled: boolean }>(),
    [email, mail] = useState(""),
    [code, proof] = useState(""),
    [sent, step] = useState(false),
    [message, msg] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    fetch("/account/identity")
      .then((r) => r.json())
      .then(set)
      .catch(() => msg("Account service is unavailable."));
  }, []);
  async function send(action: string, body: object) {
    lock(true);
    msg("");
    try {
      if (
        action === "request" &&
        !(await fetch("/account/start", { method: "POST" })).ok
      )
        throw Error("Could not open your wallet.");
      const r = await fetch("/account/" + action, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok)
        throw Error(
          r.status === 409
            ? "This guest wallet contains activity. Link it to a new email, or sign in to the existing account on another browser."
            : r.status === 429
              ? "Wait a minute before requesting another code."
              : r.status === 401
                ? "Code expired or invalid. Request a new one."
                : "Account service unavailable. Try again.",
        );
      if (action === "request") {
        step(true);
        msg("Check your email. The code is valid for ten minutes.");
      } else window.location.reload();
    } catch (e) {
      msg((e as Error).message);
    } finally {
      lock(false);
    }
  }
  if (!status?.enabled && !status?.email)
    return message ? <p role="status">{message}</p> : null;
  return (
    <section>
      <h2>Your account</h2>
      {status.email ? (
        <>
          <p>{status.email}</p>
          <button
            disabled={busy}
            onClick={() => void send("logout", { all: false })}
          >
            Sign out here
          </button>{" "}
          <button
            disabled={busy}
            onClick={() => void send("logout", { all: true })}
          >
            Sign out on all devices
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(
              sent ? "verify" : "request",
              sent ? { code: code.trim() } : { email: email.trim() },
            );
          }}
        >
          <p>
            Use your email to keep your coins and unlocked episodes across
            devices.
          </p>
          {sent ? (
            <label>
              Email code
              <input
                value={code}
                onChange={(e) => proof(e.target.value)}
                required
                maxLength={32}
                autoComplete="one-time-code"
              />
            </label>
          ) : (
            <label>
              Email address
              <input
                type="email"
                value={email}
                onChange={(e) => mail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>
          )}
          <button disabled={busy}>
            {sent ? "Verify code" : "Email me a sign-in code"}
          </button>
          {sent && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                step(false);
                proof("");
              }}
            >
              Request another code
            </button>
          )}
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
