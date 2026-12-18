"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { parseBarcode } from "../lib/off/barcode";

export function BarcodeForm() {
  const router = useRouter();
  const [invalid, setInvalid] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget).get("barcode");
    const barcode = typeof input === "string" ? parseBarcode(input) : null;
    setInvalid(!barcode);
    if (barcode) startTransition(() => router.push(`/p/${barcode}`));
  }

  return (
    <form className="barcode-form" onSubmit={submit} noValidate aria-busy={pending}>
      <label htmlFor="barcode">Product barcode</label>
      <div className="barcode-controls">
        <input
          id="barcode"
          name="barcode"
          type="text"
          required
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid}
          aria-describedby={invalid ? "barcode-error" : "barcode-hint"}
          onChange={() => setInvalid(false)}
        />
        <button type="submit" disabled={pending}>{pending ? "Looking up…" : "Look up barcode"}</button>
      </div>
      {invalid ? (
        <p className="barcode-error" id="barcode-error" role="alert">Enter a barcode with 6 to 14 digits.</p>
      ) : (
        <p id="barcode-hint">Use the digits printed below the barcode.</p>
      )}
    </form>
  );
}
