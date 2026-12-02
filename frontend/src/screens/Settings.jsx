import { useEffect, useState } from 'react'
import { api } from '../api'
import { Button, Card, Helper, Input, Label, PageTitle, Select } from '../ui'

// Rows are built from the backend's JSON schema, so a new AgentSettings field shows up here unchanged.
// A row saves as soon as it changes: a select on pick, a number on blur or Enter.
function SettingRow({ name, spec, value, onSave, last }) {
  const [draft, setDraft] = useState(String(value))
  const [error, setError] = useState(null)
  useEffect(() => { setDraft(String(value)); setError(null) }, [value])

  const save = async (next) => {
    if (String(next) === String(value)) return
    try {
      await onSave(name, next)
      setError(null)
    } catch (e) {
      setError(e.message)
    }
  }

  const id = `setting-${name}`
  const control = spec.enum ? (
    <Select id={id} value={value} options={spec.enum.map((v) => [v, v])} onChange={save} />
  ) : (
    <Input
      id={id}
      type="number"
      min={spec.minimum}
      max={spec.maximum}
      value={draft}
      invalid={!!error}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => save(Number(draft))}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
    />
  )

  return (
    <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', padding: '16px 20px', borderBottom: last ? 'none' : '1px solid var(--line-soft)' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Label htmlFor={id}>{spec.title}</Label>
        <Helper>{spec.description}</Helper>
        {String(value) !== String(spec.default) && <Helper>Default: {String(spec.default)}</Helper>}
      </div>
      <div style={{ width: 180, flex: '0 0 auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {control}
        {spec.minimum !== undefined && !error && <Helper>{spec.minimum} to {spec.maximum}</Helper>}
        {error && <Helper tone="bad">{error}</Helper>}
      </div>
    </div>
  )
}

export default function Settings() {
  const [state, setState] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [resetting, setResetting] = useState(false)

  useEffect(() => { api.settings().then(setState, (e) => setLoadError(e.message)) }, [])

  const save = async (name, value) => setState(await api.patchSettings({ [name]: value }))

  const reset = async () => {
    setResetting(true)
    try {
      setState(await api.resetSettings())
    } finally {
      setResetting(false)
    }
  }

  const entries = state ? Object.entries(state.schema.properties) : []

  return (
    <>
      <PageTitle aside={state && <Button variant="secondary" size="sm" busy={resetting} onClick={reset}>Reset to defaults</Button>}>
        Settings
      </PageTitle>
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 32px' }}>
        <div style={{ maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Helper>Changes apply from the next question and are kept in the database.</Helper>
          {loadError && <Helper tone="bad">Could not load settings: {loadError}</Helper>}
          {state && (
            <Card>
              {entries.map(([name, spec], i) => (
                <SettingRow key={name} name={name} spec={spec} value={state.values[name]} onSave={save} last={i === entries.length - 1} />
              ))}
            </Card>
          )}
        </div>
      </div>
    </>
  )
}
