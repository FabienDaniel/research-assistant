// Primitive layer. Screens compose these instead of styling controls inline.
// Every primitive takes `style` for layout only. Colours, fonts and radii come from theme.css.

const cx = (...names) => names.filter(Boolean).join(' ')

const BTN_SIZE = {
  md: { height: 36, fontSize: 'var(--t-13-5)', padding: '0 18px' },
  sm: { height: 30, fontSize: 'var(--t-13)', padding: '0 14px' },
}

const BTN_LOOK = {
  primary: {
    rest: { background: 'var(--btn-primary-bg)', color: 'var(--btn-primary-ink)', border: '1px solid transparent' },
    off: { background: 'var(--btn-primary-disabled-bg)', color: 'var(--btn-primary-disabled-ink)', border: '1px solid transparent' },
  },
  secondary: {
    rest: { background: 'var(--btn-secondary-bg)', color: 'var(--btn-secondary-ink)', border: '1px solid var(--btn-secondary-border)' },
    off: { background: 'var(--btn-secondary-bg)', color: 'var(--muted)', border: '1px solid var(--line)' },
  },
  ghost: {
    rest: { background: 'transparent', color: 'var(--btn-ghost-ink)', border: '1px solid transparent' },
    off: { background: 'transparent', color: 'var(--muted)', border: '1px solid transparent' },
  },
}

export function Button({ variant = 'primary', size = 'md', type = 'button', disabled, busy, onClick, title, children, style }) {
  const off = !!(disabled || busy)
  const look = BTN_LOOK[variant]
  return (
    <button
      type={type}
      title={title}
      disabled={off}
      aria-busy={busy || undefined}
      onClick={onClick}
      className={cx(!off && `ra-btn-${variant}`)}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, flex: '0 0 auto',
        borderRadius: 'var(--radius-control)', fontFamily: 'var(--font-body)', fontWeight: 500,
        whiteSpace: 'nowrap', cursor: off ? 'default' : 'pointer',
        ...BTN_SIZE[size], ...(off ? look.off : look.rest), ...style,
      }}
    >
      {busy && <Spinner size={13} />}
      {children}
    </button>
  )
}

export function IconButton({ label, onClick, children, style }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="ra-btn-ghost"
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30,
        borderRadius: 'var(--radius-field)', color: 'var(--btn-ghost-ink)', cursor: 'pointer', ...style,
      }}
    >
      {children}
    </button>
  )
}

const FIELD = {
  width: '100%', background: 'var(--input-bg)', color: 'var(--input-ink)',
  border: '1px solid var(--input-border)', borderRadius: 'var(--radius-field)',
  fontFamily: 'var(--font-body)', fontSize: 'var(--t-13-5)',
}

export function Input({ invalid, style, ...props }) {
  return <input className="ra-field" aria-invalid={invalid || undefined} style={{ ...FIELD, height: 34, padding: '0 10px', ...style }} {...props} />
}

export function Textarea({ invalid, style, ...props }) {
  return (
    <textarea
      className="ra-field"
      aria-invalid={invalid || undefined}
      style={{ ...FIELD, padding: '9px 12px', lineHeight: '20px', resize: 'none', ...style }}
      {...props}
    />
  )
}

// options: [[value, label], ...]
export function Select({ value, options, onChange, style, ...props }) {
  return (
    <select
      className="ra-field"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ ...FIELD, height: 34, padding: '0 8px', cursor: 'pointer', ...style }}
      {...props}
    >
      {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
    </select>
  )
}

export function Card({ children, style }) {
  return (
    <div style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: 'var(--radius-card)', ...style }}>
      {children}
    </div>
  )
}

const TAG_TONE = {
  neutral: { background: 'var(--surface-2)', color: 'var(--text-2)' },
  accent: { background: 'var(--accent-soft)', color: 'var(--accent)' },
  warn: { background: 'var(--warn-soft)', color: 'var(--warn)' },
  bad: { background: 'var(--bad-soft)', color: 'var(--bad)' },
}

export function Tag({ tone = 'neutral', children, style }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, height: 20, padding: '0 8px',
      borderRadius: 'var(--radius-round)', fontSize: 'var(--t-12)', fontWeight: 500, lineHeight: '20px',
      whiteSpace: 'nowrap', ...TAG_TONE[tone], ...style,
    }}>
      {children}
    </span>
  )
}

export function Spinner({ size = 16, style }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      style={{
        display: 'inline-block', width: size, height: size, flex: '0 0 auto',
        border: '2px solid currentColor', borderRightColor: 'transparent', borderRadius: '50%',
        opacity: 0.7, animation: 'ra-spin .8s linear infinite', ...style,
      }}
    />
  )
}

export function Label({ htmlFor, children, style }) {
  return <label htmlFor={htmlFor} style={{ fontSize: 'var(--t-13-5)', fontWeight: 500, color: 'var(--text)', ...style }}>{children}</label>
}

export function Helper({ tone, children, style }) {
  return <div style={{ fontSize: 'var(--t-12-5)', lineHeight: '18px', color: tone === 'bad' ? 'var(--bad)' : 'var(--muted)', ...style }}>{children}</div>
}

export function Mono({ children, style }) {
  return <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--t-12)', ...style }}>{children}</span>
}

export function PageTitle({ children, aside }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '22px 32px 16px', borderBottom: '1px solid var(--line-soft)' }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--t-22)', fontWeight: 400, lineHeight: '28px', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {children}
      </h1>
      {aside}
    </div>
  )
}
