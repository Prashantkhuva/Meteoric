"use client";

import type { ChangeEventHandler, ReactNode } from "react";

export const inputClass =
  "w-full resize-none rounded-a-md border border-transparent bg-a-input-fill px-4 py-3 text-[15px] text-a-text placeholder-a-text-faint transition-colors focus:border-a-accent outline-none disabled:opacity-40";

/** A field that is only a line, for the full-page forms. */
export const lineClass =
  "w-full min-w-0 border-b border-a-border bg-transparent py-2 text-lg text-a-text outline-none transition-colors placeholder:text-a-text-faint focus:border-a-accent [color-scheme:dark] [&>option]:bg-a-overlay";

export function Labelled({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="text-sm text-a-text-muted">{label}</span>
      {children}
    </label>
  );
}

type FormFieldInputProps = {
  id: string;
  name: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className: string;
  value?: string | number;
  onChange?: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  defaultValue?: string | number;
};

interface FormFieldProps {
  label?: string;
  name: string;
  type?: string;
  placeholder?: string;
  defaultValue?: string | number;
  value?: string | number;
  onChange?: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  required?: boolean;
  disabled?: boolean;
  rows?: number;
}

export function FormField({
  label,
  name,
  type = "text",
  placeholder,
  defaultValue,
  value,
  onChange,
  required,
  disabled,
  rows,
}: FormFieldProps) {
  const inputId = `field-${name}`;
  const inputProps: FormFieldInputProps = {
    id: inputId,
    name,
    required,
    disabled,
    placeholder,
    className: inputClass,
  };
  if (value !== undefined) {
    inputProps.value = value;
    inputProps.onChange = onChange;
  } else {
    inputProps.defaultValue = defaultValue;
  }
  return (
    <div>
      <label
        htmlFor={inputId}
        className="block mb-1.5 text-sm text-a-text-muted"
      >
        {label}
        {required && <span className="text-a-red-text ml-0.5">*</span>}
      </label>
      {type === "textarea" ? (
        <textarea {...inputProps} rows={rows || 3} />
      ) : (
        <input {...inputProps} type={type} />
      )}
    </div>
  );
}
