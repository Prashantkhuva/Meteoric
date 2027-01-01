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

export function StatusSelect({
  value,
  onChange,
  disabled,
  options,
}: StatusSelectProps) {
  return (
    <Select.Root
      value={value as string}
      onValueChange={onChange}
      disabled={disabled}
    >
      <Select.Trigger className="group inline-flex min-h-9 items-center gap-1.5 rounded-full text-a-text-muted transition-colors hover:text-a-text">
        <StatusBadge status={value} />
        <Select.Icon>
          <ChevronDown
            size={14}
            className="opacity-50 transition-opacity group-hover:opacity-100"
          />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={6}
          className="z-[9999] min-w-[160px] rounded-[20px] bg-a-overlay p-1.5 shadow-a-float"
        >
          <Select.Viewport>
            {options.map((option) => (
              <div key={option.value}>
                <Select.Item
                  value={option.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 outline-none transition-colors data-[highlighted]:bg-a-pressed-fill"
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
