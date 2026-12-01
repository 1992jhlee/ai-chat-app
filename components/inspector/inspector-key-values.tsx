import { Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { KeyValuePair } from "@/lib/inspector-types"

type KeyValueFieldsProps = {
  label: string
  addLabel: string
  rows: KeyValuePair[]
  onChange: (rows: KeyValuePair[]) => void
  keyPlaceholder: string
  valuePlaceholder: string
}

export function KeyValueFields({
  label,
  addLabel,
  rows,
  onChange,
  keyPlaceholder,
  valuePlaceholder,
}: KeyValueFieldsProps) {
  function update(id: string, patch: Partial<KeyValuePair>) {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  function add() {
    onChange([...rows, { id: crypto.randomUUID(), key: "", value: "" }])
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        <Button type="button" variant="outline" size="sm" onClick={add}>
          <Plus aria-hidden="true" />
          {addLabel}
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">추가된 항목이 없습니다.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <li key={row.id} className="flex items-center gap-2">
              <Input
                value={row.key}
                placeholder={keyPlaceholder}
                aria-label={`${label} 키 ${index + 1}`}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => update(row.id, { key: event.target.value })}
              />
              <Input
                value={row.value}
                placeholder={valuePlaceholder}
                aria-label={`${label} 값 ${index + 1}`}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) =>
                  update(row.id, { value: event.target.value })
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${label} 항목 ${index + 1} 삭제`}
                onClick={() => onChange(rows.filter((item) => item.id !== row.id))}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
