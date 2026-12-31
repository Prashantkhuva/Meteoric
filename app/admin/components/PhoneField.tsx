"use client";

import { useState } from "react";
import { COUNTRY_CODES, joinPhone, splitPhone } from "@/lib/phone";

const FIELD =
  "border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md";

/** Country code and number. The form receives one `phone` value, such as "+91 9876543210". */
export function PhoneField({
  defaultValue = "",
  onChange,
}: {
  defaultValue?: string;
  onChange: (phone: string) => void;
}) {
  const [{ code, number }, setPhone] = useState(() =>
    defaultValue ? splitPhone(defaultValue) : { code: "+91", number: "" },
  );
  // A stored number stays exactly as it is until someone edits it.
  const [value, setValue] = useState(defaultValue);

  function update(next: { code: string; number: string }) {
    setPhone(next);
    const phone = joinPhone(next.code, next.number);
    setValue(phone);
    onChange(phone);
  }

  return (
    <div>
      <label
        htmlFor="field-phone"
        className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5"
      >
        Phone
      </label>
      <input type="hidden" name="phone" value={value} />
      <div className="flex gap-2">
        <select
          aria-label="Country code"
          value={code}
          onChange={(e) => update({ code: e.target.value, number })}
          className={`${FIELD} w-36 shrink-0`}
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} {c.name}
            </option>
          ))}
          <option value="">Other country</option>
        </select>
        <input
          id="field-phone"
          type="tel"
          inputMode="tel"
          placeholder={code ? "98765 43210" : "+998 90 123 4567"}
          value={number}
          onChange={(e) => update({ code, number: e.target.value })}
          onBlur={() => {
            // A pasted "+44 ..." moves its code into the list.
            if (/^\s*(\+|00)/.test(number)) {
              const split = splitPhone(number);
              if (split.code) update(split);
            }
          }}
          className={`${FIELD} w-full min-w-0`}
        />
      </div>
    </div>
  );
}
