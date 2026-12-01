import { useState, type ReactNode } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  buildArguments,
  initialArgumentValues,
  previewTemplate,
} from "@/lib/inspector-arguments"
import type {
  InspectorArgumentForm,
  InspectorField,
} from "@/lib/inspector-types"

type ArgumentFormProps = {
  formId: string
  form: InspectorArgumentForm
  disabled: boolean
  onSubmit: (value: string) => void
}

export function ArgumentForm({
  formId,
  form,
  disabled,
  onSubmit,
}: ArgumentFormProps) {
  const [values, setValues] = useState(() => initialArgumentValues(form))
  const [errors, setErrors] = useState<Record<string, string>>({})

  function update(name: string, value: string) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => {
      if (!current[name]) return current
      const next = { ...current }
      delete next[name]
      return next
    })
  }

  return (
    <form
      id={formId}
      onSubmit={(event) => {
        event.preventDefault()
        const built = buildArguments(form, values)
        if (!built.ok) {
          setErrors(built.errors)
          return
        }
        setErrors({})
        onSubmit(built.value)
      }}
    >
      <FormBody
        formId={formId}
        form={form}
        values={values}
        errors={errors}
        disabled={disabled}
        onChange={update}
      />
    </form>
  )
}

function FormBody({
  formId,
  form,
  values,
  errors,
  disabled,
  onChange,
}: {
  formId: string
  form: InspectorArgumentForm
  values: Record<string, string>
  errors: Record<string, string>
  disabled: boolean
  onChange: (name: string, value: string) => void
}) {
  if (form.mode === "none") {
    return <p className="text-sm text-muted-foreground">인수가 없습니다.</p>
  }

  if (form.mode === "uri") {
    return (
      <FieldBlock
        id={`${formId}-uri`}
        label="URI"
        description=""
        required={false}
        error={errors.uri}
      >
        <Input
          id={`${formId}-uri`}
          value={values.uri ?? ""}
          disabled={disabled}
          spellCheck={false}
          aria-invalid={Boolean(errors.uri)}
          className="font-mono"
          onChange={(event) => onChange("uri", event.target.value)}
        />
      </FieldBlock>
    )
  }

  if (form.mode === "json") {
    return (
      <FieldBlock
        id={`${formId}-json`}
        label="인수"
        description="JSON 객체로 입력하세요."
        required={false}
        error={errors.json}
      >
        <Textarea
          id={`${formId}-json`}
          value={values.json ?? ""}
          disabled={disabled}
          spellCheck={false}
          aria-invalid={Boolean(errors.json)}
          placeholder={'{\n  "text": ""\n}'}
          className="min-h-28 font-mono"
          onChange={(event) => onChange("json", event.target.value)}
        />
      </FieldBlock>
    )
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-medium">
        {form.template ? "값" : "인수"}
      </legend>
      {form.template ? (
        <p className="text-xs text-muted-foreground">
          주소 형식{" "}
          <span className="font-mono">{form.template}</span>
        </p>
      ) : null}
      {form.fields.map((field) => (
        <ArgumentField
          key={field.name}
          formId={formId}
          field={field}
          value={values[field.name] ?? ""}
          error={errors[field.name]}
          disabled={disabled}
          onChange={onChange}
        />
      ))}
      {form.template ? (
        <p className="truncate font-mono text-xs text-muted-foreground">
          {previewTemplate(form.template, values)}
        </p>
      ) : null}
    </fieldset>
  )
}

function ArgumentField({
  formId,
  field,
  value,
  error,
  disabled,
  onChange,
}: {
  formId: string
  field: InspectorField
  value: string
  error: string | undefined
  disabled: boolean
  onChange: (name: string, value: string) => void
}) {
  const id = `${formId}-${field.name}`
  if (field.kind === "boolean") {
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <Checkbox
            id={id}
            checked={value === "true"}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            onCheckedChange={(checked) =>
              onChange(field.name, checked ? "true" : "false")
            }
          />
          <Label htmlFor={id}>{field.label}</Label>
          {field.required ? <RequiredMark /> : null}
        </div>
        <FieldHelp id={id} description={field.description} error={error} />
      </div>
    )
  }

  return (
    <FieldBlock
      id={id}
      label={field.label}
      description={fieldHelp(field)}
      required={field.required}
      error={error}
    >
      <FieldControl
        id={id}
        field={field}
        value={value}
        invalid={Boolean(error)}
        disabled={disabled}
        onChange={onChange}
      />
    </FieldBlock>
  )
}

function FieldControl({
  id,
  field,
  value,
  invalid,
  disabled,
  onChange,
}: {
  id: string
  field: InspectorField
  value: string
  invalid: boolean
  disabled: boolean
  onChange: (name: string, value: string) => void
}) {
  if (field.kind === "enum") {
    return (
      <Select
        value={value || null}
        disabled={disabled}
        onValueChange={(next) => {
          if (typeof next === "string") onChange(field.name, next)
        }}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
          <SelectValue>
            {(current: string | null) => current || "선택하세요"}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {(field.options ?? []).map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  if (field.kind === "list" || field.kind === "json") {
    return (
      <Textarea
        id={id}
        value={value}
        spellCheck={false}
        aria-invalid={invalid}
        disabled={disabled}
        placeholder={field.kind === "list" ? "한 줄에 하나씩" : "{\n  \n}"}
        className="min-h-20 font-mono"
        onChange={(event) => onChange(field.name, event.target.value)}
      />
    )
  }

  return (
    <Input
      id={id}
      value={value}
      spellCheck={false}
      aria-invalid={invalid}
      disabled={disabled}
      inputMode={
        field.kind === "integer"
          ? "numeric"
          : field.kind === "number"
            ? "decimal"
            : undefined
      }
      onChange={(event) => onChange(field.name, event.target.value)}
    />
  )
}

function FieldBlock({
  id,
  label,
  description,
  required,
  error,
  children,
}: {
  id: string
  label: string
  description: string
  required: boolean
  error: string | undefined
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <Label htmlFor={id}>{label}</Label>
        {required ? <RequiredMark /> : null}
      </div>
      {children}
      <FieldHelp id={id} description={description} error={error} />
    </div>
  )
}

function FieldHelp({
  id,
  description,
  error,
}: {
  id: string
  description: string
  error: string | undefined
}) {
  if (!description && !error) return null
  return (
    <>
      {description ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </>
  )
}

function RequiredMark() {
  return <span className="text-xs font-medium text-destructive">필수</span>
}

function fieldHelp(field: InspectorField) {
  if (field.kind === "list") {
    return field.description
      ? `${field.description} 한 줄에 하나씩 입력하세요.`
      : "한 줄에 하나씩 입력하세요."
  }
  if (field.kind === "json") {
    return field.description
      ? `${field.description} JSON으로 입력하세요.`
      : "JSON으로 입력하세요."
  }
  return field.description
}
