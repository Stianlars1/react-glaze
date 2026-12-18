"use client";

import * as Select from "@radix-ui/react-select";
import { CheckIcon, ChevronIcon } from "../playground/icons";

interface Props {
  id?: string;
  "aria-label"?: string;
  value: string;
  options: readonly (readonly [value: string, label: string])[];
  onValueChange: (value: string) => void;
}

export function StudioSelect({
  id,
  value,
  options,
  onValueChange,
  "aria-label": label,
}: Props) {
  return (
    <Select.Root value={value} onValueChange={onValueChange}>
      <Select.Trigger id={id} className="studio-select" aria-label={label}>
        <Select.Value />
        <Select.Icon>
          <ChevronIcon />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="studio-list"
          position="popper"
          align="end"
          sideOffset={6}
          collisionPadding={12}
        >
          <Select.ScrollUpButton className="studio-list-scroll">
            <ChevronIcon up />
          </Select.ScrollUpButton>
          <Select.Viewport className="studio-list-viewport">
            {options.map(([key, text]) => (
              <Select.Item className="studio-option" key={key} value={key}>
                <Select.ItemText>{text}</Select.ItemText>
                <Select.ItemIndicator>
                  <CheckIcon />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="studio-list-scroll">
            <ChevronIcon />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
