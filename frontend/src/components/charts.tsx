'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

/**
 * Two small single-series charts. One hue (brand), thin marks, rounded data ends,
 * hover tooltip, and every chart has a table view, so nothing depends on colour or a mouse.
 */
export function HBarChart({ data, format, label }: { data: { label: string; value: number; hint?: string }[]; format: (n: number) => string; label: string }) {
  const t = useTranslations('reports');
  const max = Math.max(1, ...data.map((d) => d.value));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <figure aria-label={label}>
      <ul className="space-y-2.5">
        {data.map((d, i) => (
          <li key={d.label} className="grid grid-cols-[minmax(6rem,10rem)_1fr_4.5rem] items-center gap-3 text-sm" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="truncate text-muted" title={d.label}>{d.label}</span>
            <span className="relative h-5 rounded-r bg-slate-100/70">
              <span className="absolute inset-y-0 left-0 rounded-r-[4px] bg-brand-600 transition-opacity" style={{ width: `${(d.value / max) * 100}%`, opacity: hover === null || hover === i ? 1 : 0.45 }} />
              {hover === i && d.hint && <span role="tooltip" className="absolute -top-8 left-2 z-10 rounded-md bg-ink px-2 py-1 text-xs whitespace-nowrap text-white shadow">{d.hint}</span>}
            </span>
            <span className="tabular text-right font-medium">{format(d.value)}</span>
          </li>
        ))}
      </ul>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-brand-700">{t('table')}</summary>
        <table className="mt-2 w-full">
          <tbody>{data.map((d) => <tr key={d.label} className="border-b border-line"><td className="py-1">{d.label}</td><td className="tabular py-1 text-right">{format(d.value)}</td>{d.hint && <td className="py-1 pl-3 text-muted">{d.hint}</td>}</tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

export function LineChart({ data, format, label }: { data: { x: string; y: number }[]; format: (n: number) => string; label: string }) {
  const t = useTranslations('reports');
  const [hover, setHover] = useState<number | null>(null);
  const W = 720, H = 220, P = { l: 40, r: 12, t: 12, b: 26 };
  const max = Math.max(1, ...data.map((d) => d.y)) * 1.1;
  const x = (i: number) => P.l + (i / Math.max(1, data.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b);
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.y).toFixed(1)}`).join(' ');
  const ticks = [0, 0.5, 1].map((f) => Math.round(max * f * 0.9));
  const every = Math.ceil(data.length / 8);
  return (
    <figure aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - P.l) / (W - P.l - P.r)) * (data.length - 1));
          setHover(i >= 0 && i < data.length ? i : null);
        }}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="#e8edf1" />
            <text x={P.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#52606d">{v}</text>
          </g>
        ))}
        {data.map((d, i) => i % every === 0 && <text key={d.x} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="#52606d">{d.x.slice(8, 10)}.{d.x.slice(5, 7)}.</text>)}
        <path d={path} fill="none" stroke="#0f766c" strokeWidth="2" strokeLinejoin="round" />
        {hover !== null && data[hover] && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="#94a3b8" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(data[hover].y)} r="4.5" fill="#0f766c" stroke="#fff" strokeWidth="2" />
            <g transform={`translate(${Math.min(x(hover) + 8, W - 130)},${P.t + 4})`}>
              <rect width="120" height="36" rx="6" fill="#0f1f2e" />
              <text x="8" y="15" fontSize="11" fill="#cbd5e1">{data[hover].x.split('-').reverse().join('.')}</text>
              <text x="8" y="29" fontSize="12" fontWeight="600" fill="#fff">{format(data[hover].y)}</text>
            </g>
          </g>
        )}
      </svg>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-brand-700">{t('table')}</summary>
        <table className="mt-2 w-full"><tbody>{data.map((d) => <tr key={d.x} className="border-b border-line"><td className="py-1">{d.x.split('-').reverse().join('.')}</td><td className="tabular py-1 text-right">{format(d.y)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
