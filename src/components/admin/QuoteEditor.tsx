"use client";

import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatMoney, type QuoteLineItem } from "@/lib/domain";
import { OpForm } from "./OpForm";

type Row = { label: string; dollars: number | null };

/** Editable quote lines. Amounts are typed in dollars and stored in cents. */
export function QuoteEditor({ requestId, initial, locked }: { requestId: string; initial: QuoteLineItem[]; locked: boolean }) {
  const [rows, setRows] = useState<Row[]>(
    initial.length > 0 ? initial.map((item) => ({ label: item.label, dollars: item.amountCents / 100 })) : [{ label: "", dollars: null }],
  );

  const lineItems: QuoteLineItem[] = rows
    .filter((row) => row.label.trim())
    .map((row) => ({ label: row.label.trim(), amountCents: Math.round((row.dollars ?? 0) * 100) }));
  const total = lineItems.reduce((sum, item) => sum + item.amountCents, 0);
  const update = (index: number, patch: Partial<Row>) => setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <VStack gap={2}>
      {rows.map((row, index) => (
        <div key={index} className="grid grid-cols-[minmax(0,1fr)_96px_auto] items-end gap-2">
          <TextInput label={`${index + 1}번 항목 이름`} isLabelHidden size="sm" value={row.label} isDisabled={locked} onChange={(value) => update(index, { label: value.slice(0, 120) })} />
          <NumberInput label={`${index + 1}번 항목 금액 (US 달러)`} isLabelHidden size="sm" min={0} step={0.01} value={row.dollars} isDisabled={locked} onChange={(value) => update(index, { dollars: value })} />
          <IconButton
            label={`${index + 1}번 항목 삭제`}
            size="sm"
            variant="ghost"
            icon={<Trash2 size={16} />}
            isDisabled={locked || rows.length === 1}
            onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
          />
        </div>
      ))}
      <HStack hAlign="between" vAlign="center" gap={2}>
        <Button label="항목 추가" size="sm" variant="ghost" icon={<Plus size={16} />} isDisabled={locked || rows.length >= 12} onClick={() => setRows((current) => [...current, { label: "", dollars: null }])} />
        <Text weight="semibold" hasTabularNumbers>
          합계 {formatMoney(total)}
        </Text>
      </HStack>
      {!locked && <OpForm intent="setQuote" hidden={{ requestId, lineItems: JSON.stringify(lineItems) }} label="견적 저장" />}
    </VStack>
  );
}
