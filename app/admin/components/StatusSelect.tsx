"use client";

import * as Select from "@radix-ui/react-select";
import { ChevronDown, Check } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

interface StatusSelectProps {
  value?: string | null;
  onChange?: (value: string) => void;
  disabled?: boolean;
  options: { value: string; label?: string }[];
}

export function StatusSelect({ value, onChange, disabled, options }: StatusSelectProps) {
  return (
    <Select.Root value={value as string} onValueChange={onChange} disabled={disabled}>
      <Select.Trigger className="inline-flex items-center gap-1.5 text-xs font-medium text-a-text-muted hover:text-a-text transition-colors outline-none group">
        <StatusBadge status={value} />
        <Select.Icon>
          <ChevronDown size={10} className="opacity-30 group-hover:opacity-60 transition-opacity" />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={6}
          className="z-[9999] min-w-[160px] border border-a-border bg-a-card py-1.5 shadow-a-float rounded-a-md"
        >
          <Select.Viewport>
            {options.map((option, i) => (
              <div key={option.value}>
                {i > 0 && <div className="mx-3 my-1 h-px bg-a-pressed-fill" />}
                <Select.Item
                  value={option.value}
                  className="flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium transition-colors hover:bg-a-overlay text-a-text-muted radix-highlighted:bg-a-overlay outline-none data-[highlighted]:bg-a-overlay data-[state=checked]:text-a-text"
                >
                  <Select.ItemText>
                    <StatusBadge status={option.value} />
                  </Select.ItemText>
                  {value === option.value && (
                    <span className="ml-auto text-a-accent">
                      <Check size={13} />
                    </span>
                  )}
                </Select.Item>
              </div>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
