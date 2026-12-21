"use client";

import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useState } from "react";

/** Astryx inputs hold their value in state. These wrappers give a server-rendered form a named field with a starting value. */
export function FormText({ name, label, defaultValue = "", type = "text", maxLength }: { name: string; label: string; defaultValue?: string; type?: "text" | "url" | "tel" | "password"; maxLength?: number }) {
  const [value, setValue] = useState(defaultValue);
  return <TextInput label={label} htmlName={name} type={type} size="sm" value={value} onChange={(next) => setValue(maxLength ? next.slice(0, maxLength) : next)} />;
}

export function FormNumber({ name, label, defaultValue = 0, step = 1 }: { name: string; label: string; defaultValue?: number; step?: number }) {
  const [value, setValue] = useState<number | null>(defaultValue);
  return <NumberInput label={label} htmlName={name} size="sm" min={0} step={step} value={value} onChange={setValue} />;
}

export function FormTextArea({ name, label, defaultValue = "", rows = 4, placeholder, isLabelHidden = true }: { name: string; label: string; defaultValue?: string; rows?: number; placeholder?: string; isLabelHidden?: boolean }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <>
      <TextArea label={label} isLabelHidden={isLabelHidden} rows={rows} placeholder={placeholder} value={value} onChange={setValue} />
      <input type="hidden" name={name} value={value} />
    </>
  );
}

export function FormCheck({ name, label }: { name: string; label: string }) {
  const [value, setValue] = useState(false);
  return <CheckboxInput label={label} htmlName={name} size="sm" value={value} onChange={setValue} />;
}
