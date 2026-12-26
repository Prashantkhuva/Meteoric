"use client";

import type { ChangeEventHandler } from "react";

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

export function FormField({ label, name, type = "text", placeholder, defaultValue, value, onChange, required, disabled, rows }: FormFieldProps) {
  const inputId = `field-${name}`;
  const inputProps: FormFieldInputProps = {
    id: inputId,
    name,
    required,
    disabled,
    placeholder,
    className: "w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none resize-none disabled:opacity-30 rounded-a-md",
  };
  if (value !== undefined) {
    inputProps.value = value;
    inputProps.onChange = onChange;
  } else {
    inputProps.defaultValue = defaultValue;
  }
  return (
    <div>
      <label htmlFor={inputId} className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5">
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
