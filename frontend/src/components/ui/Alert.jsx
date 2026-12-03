import Icon from '../Icon.jsx';

const TONES = {
  danger: { icon: 'alert', frame: 'border-danger', mark: 'text-danger', role: 'alert' },
  warn: { icon: 'alert', frame: 'border-warn', mark: 'text-warn', role: 'status' },
  ok: { icon: 'checkCircle', frame: 'border-ok', mark: 'text-ok', role: 'status' },
  info: { icon: 'info', frame: 'border-rule-2', mark: 'text-signal-ink', role: 'status' },
};

// A message in the page: an error, a warning, a success or a note. Danger alerts are announced as
// soon as they appear. action is an optional button, such as Try again.
export default function Alert({ tone = 'danger', title, children, action, className = '' }) {
  const style = TONES[tone] ?? TONES.danger;
  return (
    <div role={style.role} className={`flex min-w-0 items-start gap-3 rounded-control border bg-canvas px-3.5 py-3 text-sm ${style.frame} ${className}`}>
      <Icon name={style.icon} className={`mt-px h-[18px] w-[18px] shrink-0 ${style.mark}`} />
      <div className="min-w-0 flex-1 break-words">
        {title && <p className="font-semibold text-ink">{title}</p>}
        {children && <div className={title ? 'mt-0.5 text-ink-2' : 'font-medium text-ink'}>{children}</div>}
        {action && <div className="mt-2.5 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}
