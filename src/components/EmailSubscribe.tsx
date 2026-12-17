import { useState, type FormEvent } from "react";
import { SECTION_GAP } from "@/lib/layout";

export default function EmailSubscribe() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Please try again later.");
      setDone(true);
      setEmail("");
      setMessage("Check your inbox to confirm your subscription.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={SECTION_GAP} aria-labelledby="email-subscribe-heading">
      <div className="section-rule">
        <h2 className="section-title">By email</h2>
      </div>

      <div className="layout mt-8 gap-y-8">
        <div className="layout-main">
          <p id="email-subscribe-heading" className="display text-h3">
            The statement, every morning
          </p>
          <p className="mt-3 max-w-[36rem] text-ink-2">
            One email at about 08:00 GST with the day&apos;s statement. Tap where you stand to
            answer. Unsubscribe any time.
          </p>
        </div>

        <div className="layout-aside gap-0 lg:self-end">
          {!done && (
            <form onSubmit={subscribe} className="flex flex-wrap gap-2">
              <label htmlFor="subscribe-email" className="sr-only">
                Email address
              </label>
              <input
                id="subscribe-email"
                type="email"
                required
                autoComplete="email"
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Email address"
                className="field h-11 min-w-0 flex-1 px-4"
              />
              <button type="submit" disabled={busy} className="btn btn-primary">
                {busy ? "Sending…" : "Subscribe"}
              </button>
            </form>
          )}
          {message && (
            <p role="status" className="mt-3 text-ink-2">
              {message}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
