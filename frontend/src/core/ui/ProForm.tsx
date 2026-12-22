import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'

/**
 * Ant Design Pro `ProForm` pattern: a form described by a field schema (sections, column spans,
 * validation rules, conditional fields), with inline errors, a submit/reset footer and a
 * `ModalForm` wrapper. Values are plain strings/booleans so the schema stays serialisable.
 */

export type FormValues = Record<string, string | boolean>
export type Rule = (value: string | boolean, values: FormValues) => string | null

export type FieldDef = {
  name: string
  label: string
  type: 'text' | 'password' | 'select' | 'switch' | 'textarea'
  required?: boolean
  options?: { label: string; value: string; hint?: string }[]
  placeholder?: string
  help?: string
  disabled?: boolean
  readOnly?: boolean
  autoComplete?: string
  /** `ltr` keeps usernames and passwords left-to-right inside an RTL page. */
  dir?: 'ltr' | 'rtl'
  colSpan?: 1 | 2
  rules?: Rule[]
  hidden?: (values: FormValues) => boolean
}

export type FormSection = { key: string; title?: string; description?: string; fields: FieldDef[] }

type Props = {
  sections: FormSection[]
  initialValues?: FormValues
  language: 'fa' | 'en'
  submitText: string
  resetText?: string
  /** Return a string to show it as a form-level error; return nothing on success. */
  onFinish: (values: FormValues) => Promise<string | void>
  onCancel?: () => void
  /** Extra content between the fields and the footer (e.g. a password-strength hint). */
  extra?: ReactNode
  danger?: boolean
}

export function validateField(field: FieldDef, values: FormValues, language: 'fa' | 'en'): string | null {
  if (field.hidden?.(values)) return null
  const value = values[field.name] ?? (field.type === 'switch' ? false : '')
  if (field.required && (value === '' || value === undefined)) return language === 'en' ? `${field.label} is required` : `${field.label} الزامی است`
  for (const rule of field.rules ?? []) {
    if (typeof value === 'string' && value === '' && !field.required) break
    const message = rule(value, values)
    if (message) return message
  }
  return null
}

export default function ProForm({ sections, initialValues = {}, language, submitText, resetText, onFinish, onCancel, extra, danger }: Props) {
  const isEn = language === 'en'
  const formId = useId()
  const [values, setValues] = useState<FormValues>(() => {
    const base: FormValues = {}
    for (const section of sections) for (const field of section.fields) base[field.name] = initialValues[field.name] ?? (field.type === 'switch' ? false : '')
    return base
  })
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const formRef = useRef<HTMLFormElement>(null)

  const allFields = sections.flatMap(section => section.fields)
  const errorFor = (field: FieldDef) => validateField(field, values, language)

  const setValue = (name: string, value: string | boolean) => setValues(current => ({ ...current, [name]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    setTouched(Object.fromEntries(allFields.map(field => [field.name, true])))
    const firstInvalid = allFields.find(field => errorFor(field))
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid.name}"]`)?.focus()
      return
    }
    setSubmitting(true)
    try {
      const visible = Object.fromEntries(allFields.filter(field => !field.hidden?.(values)).map(field => [field.name, values[field.name]]))
      const message = await onFinish(visible as FormValues)
      if (typeof message === 'string' && message) setFormError(message)
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setSubmitting(false)
    }
  }

  const reset = () => { setValues(Object.fromEntries(allFields.map(field => [field.name, initialValues[field.name] ?? (field.type === 'switch' ? false : '')]))); setTouched({}); setFormError('') }

  const renderField = (field: FieldDef) => {
    if (field.hidden?.(values)) return null
    const id = `${formId}-${field.name}`
    const message = touched[field.name] ? errorFor(field) : null
    const describedBy = [message ? `${id}-err` : '', field.help ? `${id}-help` : ''].filter(Boolean).join(' ') || undefined
    const common = {
      id, name: field.name, disabled: field.disabled, 'aria-invalid': message ? true : undefined, 'aria-describedby': describedBy,
      onBlur: () => setTouched(current => ({ ...current, [field.name]: true })),
    } as const
    let control: ReactNode
    if (field.type === 'select') {
      control = <select {...common} value={String(values[field.name] ?? '')} onChange={event => setValue(field.name, event.target.value)}>
        {!field.required && <option value="">{isEn ? 'Select…' : 'انتخاب کنید…'}</option>}
        {field.options?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    } else if (field.type === 'switch') {
      control = <label className="pf-switch"><input type="checkbox" role="switch" {...common} checked={Boolean(values[field.name])} onChange={event => setValue(field.name, event.target.checked)}/><span className="pf-switch-track" aria-hidden="true"/><span>{values[field.name] ? (isEn ? 'On' : 'روشن') : (isEn ? 'Off' : 'خاموش')}</span></label>
    } else if (field.type === 'textarea') {
      control = <textarea {...common} rows={3} value={String(values[field.name] ?? '')} placeholder={field.placeholder} onChange={event => setValue(field.name, event.target.value)}/>
    } else {
      control = <input {...common} type={field.type} value={String(values[field.name] ?? '')} placeholder={field.placeholder} readOnly={field.readOnly}
        autoComplete={field.autoComplete} dir={field.dir} onChange={event => setValue(field.name, event.target.value)}/>
    }
    return <div key={field.name} className={`pf-field${field.colSpan === 2 ? ' is-wide' : ''}${message ? ' has-error' : ''}`}>
      <label htmlFor={id}>{field.label}{field.required && <em aria-hidden="true">*</em>}</label>
      {control}
      {field.help && !message && <small id={`${id}-help`} className="pf-help">{field.help}</small>}
      {message && <small id={`${id}-err`} className="pf-error" role="alert">{message}</small>}
    </div>
  }

  return <form ref={formRef} className="pf-form" onSubmit={submit} noValidate>
    {sections.map(section => <fieldset key={section.key} className="pf-section">
      {section.title && <legend>{section.title}</legend>}
      {section.description && <p className="pf-section-desc">{section.description}</p>}
      <div className="pf-grid">{section.fields.map(renderField)}</div>
    </fieldset>)}
    {extra}
    {formError && <div className="pf-form-error" role="alert">{formError}</div>}
    <div className="pf-footer">
      {onCancel && <button type="button" className="pt-btn" onClick={onCancel} disabled={submitting}>{isEn ? 'Cancel' : 'انصراف'}</button>}
      {resetText && <button type="button" className="pt-btn" onClick={reset} disabled={submitting}>{resetText}</button>}
      <button type="submit" className={`pt-btn ${danger ? 'pt-btn-danger' : 'pt-btn-primary'}`} disabled={submitting}>{submitting ? (isEn ? 'Saving…' : 'در حال ذخیره…') : submitText}</button>
    </div>
  </form>
}

/** Ant Design Pro `ModalForm`: a dialog with focus handling, Esc to close and a scrim. */
export function Modal({ open, title, onClose, children, language, wide }: { open: boolean; title: string; onClose: () => void; children: ReactNode; language: 'fa' | 'en'; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    returnFocus.current = document.activeElement as HTMLElement | null
    const frame = window.requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea,button')?.focus())
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); return }
      if (event.key !== 'Tab' || !ref.current) return
      const focusable = Array.from(ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])'))
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey, true)
    return () => { window.cancelAnimationFrame(frame); document.removeEventListener('keydown', onKey, true); returnFocus.current?.focus?.() }
  }, [open, onClose])
  if (!open) return null
  return <div className="pm-root">
    <div className="pm-scrim" onClick={onClose} aria-hidden="true"/>
    <div className={`pm-dialog${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
      <header className="pm-head"><h2 id={titleId}>{title}</h2><button type="button" className="pt-icon" onClick={onClose} aria-label={language === 'en' ? 'Close' : 'بستن'}><X size={18}/></button></header>
      <div className="pm-body">{children}</div>
    </div>
  </div>
}
