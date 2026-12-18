"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { parseBarcode } from "../lib/off/barcode";

export function PackLookupForm({ query = "", compact = false }: { query?: string; compact?: boolean }) {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    const barcode = parseBarcode(input);
    if (!barcode && (/^\d+$/.test(input) || input.length < 2)) {
      setError(input && /^\d+$/.test(input)
        ? "Enter a barcode with 6 to 14 digits."
        : "Enter a barcode or a product name.");
      return;
    }
    setError("");
    startTransition(() => router.push(barcode ? `/p/${barcode}` : `/search?q=${encodeURIComponent(input)}`));
  }

  return (
    <form className={compact ? "barcode-form lookup-compact" : "barcode-form"} action="/search"
      onSubmit={submit} noValidate aria-busy={pending}>
      <label htmlFor={id} className={compact ? "visually-hidden" : undefined}>Barcode or product name</label>
      <div className="barcode-controls">
        <input id={id} name="q" type="text" defaultValue={query} maxLength={80} required
          placeholder={compact ? "Barcode or product name" : undefined} autoComplete="off" spellCheck={false}
          aria-invalid={Boolean(error)} aria-describedby={error || !compact ? `${id}-help` : undefined}
          onChange={() => error && setError("")} />
        <button type="submit" disabled={pending}>{pending ? "Looking up…" : "Look up"}</button>
      </div>
      {error ? <p className="barcode-error" id={`${id}-help`} role="alert">{error}</p>
        : !compact && <p id={`${id}-help`}>Type the digits printed below the barcode, or a product name.</p>}
    </form>
  );
}
