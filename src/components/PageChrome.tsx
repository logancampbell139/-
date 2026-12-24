import type { ReactNode } from 'react';
import { ArrowUpRight, InfoIcon } from './Icons';
import { ROLE_META, YEARS } from '../data/model';

export function PageHeader({
  code,
  english,
  title,
  summary,
  onExplain,
}: {
  code: string;
  english: string;
  title: string;
  summary?: ReactNode;
  onExplain?: () => void;
}) {
  return (
    <header className="page-header">
      <div className="page-heading">
        <div className="page-kicker">
          <span className="page-code">{code}</span>
          <span className="kicker-rule" aria-hidden="true" />
          <span>{english}</span>
        </div>
        <h1>{title}</h1>
      </div>
      {summary && <p className="page-summary">{summary}</p>}
      {onExplain ? (
        <button type="button" className="explain-link" onClick={onExplain}>
          <InfoIcon size={14} />
          详见 M5
          <ArrowUpRight size={13} />
        </button>
      ) : (
        <span className="static-note">唯一口径入口 · 静态页</span>
      )}
    </header>
  );
}

export function Panel({
  children,
  className = '',
  title,
  eyebrow,
  actions,
  footer,
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <section className={`panel ${className}`.trim()} aria-label={ariaLabel}>
      {(title || actions) && (
        <div className="panel-head">
          <div>
            {eyebrow && <p className="panel-eyebrow">{eyebrow}</p>}
            {title && <h2 className="panel-title">{title}</h2>}
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </div>
      )}
      <div className="panel-body">{children}</div>
      {footer && <div className="panel-footer">{footer}</div>}
    </section>
  );
}

export function ChartCaption({
  note,
  scope,
  action,
}: {
  note?: ReactNode;
  scope?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="chart-caption">
      <div className="caption-lines">
        {note && (
          <p>
            <span className="caption-label">图注</span>
            {note}
          </p>
        )}
        {scope && (
          <p>
            <span className="caption-label">口径</span>
            {scope}
          </p>
        )}
      </div>
      {action && <div className="caption-action">{action}</div>}
    </div>
  );
}

export function RoleLegend({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`role-legend ${compact ? 'is-compact' : ''}`} aria-label="颜色图例">
      <span className="legend-item">
        <span className="role-swatch role-swatch--provincial" aria-hidden="true" />
        {ROLE_META.provincial.label}
      </span>
      <span className="legend-item">
        <span className="role-swatch role-swatch--special" aria-hidden="true" />
        {ROLE_META.special.label}
      </span>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  className = '',
}: {
  value: T;
  options: Array<{ value: T; label: string; hint?: string }>;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      className={`segmented ${className}`.trim()}
      role="group"
      aria-label={label}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`segment ${value === option.value ? 'is-active' : ''}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          title={option.hint}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  title = '该组合无数据',
  detail,
}: {
  title?: string;
  detail?: string;
}) {
  return (
    <div className="empty-state">
      <span className="empty-mark" aria-hidden="true">
        ∅
      </span>
      <strong>{title}</strong>
      {detail && <span>{detail}</span>}
    </div>
  );
}


export function YearControl({
  value,
  onChange,
  className = '',
}: {
  value: number;
  onChange: (year: number) => void;
  className?: string;
}) {
  return (
    <label className={`year-control ${className}`.trim()}>
      <span>年份</span>
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label="选择年份"
      >
        {YEARS.map((year) => (
          <option value={year} key={year}>
            {year}
          </option>
        ))}
      </select>
    </label>
  );
}
