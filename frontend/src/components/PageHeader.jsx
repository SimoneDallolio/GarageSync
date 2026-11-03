// Intestazione riutilizzabile: mantiene coerente il margine superiore su telefono.
export default function PageHeader({ title, subtitle, action }) {
  return <header className="px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))]"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-garage-accent">GarageSync</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-garage-primary">{title}</h1>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>{action}</div></header>;
}
