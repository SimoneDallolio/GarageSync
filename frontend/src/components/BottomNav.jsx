function HomeIcon({ active }) {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z" fill={active ? "currentColor" : "none"} /></svg>;
}

function ProfileIcon({ active }) {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="3.5" fill={active ? "currentColor" : "none"} /><path strokeLinecap="round" d="M4.5 21c.8-4 3.4-6 7.5-6s6.7 2 7.5 6" /></svg>;
}

const items = [{ id: "home", label: "Home", Icon: HomeIcon }, { id: "profile", label: "Profilo", Icon: ProfileIcon }];

// Barra mobile: il contenitore interno mantiene la stessa larghezza del contenuto dell'app.
export default function BottomNav({ activeTab, onChange }) {
  return <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 shadow-[0_-8px_24px_rgba(15,58,76,0.08)] backdrop-blur"><div className="mx-auto flex max-w-md justify-around px-8 pb-[max(.65rem,env(safe-area-inset-bottom))] pt-2">{items.map(({ id, label, Icon }) => { const active = id === activeTab; return <button key={id} type="button" onClick={() => onChange(id)} className={`flex min-w-20 flex-col items-center gap-1 rounded-xl py-1 text-xs font-semibold transition ${active ? "text-garage-primary" : "text-slate-400"}`}><span className={`grid h-8 w-10 place-items-center rounded-lg ${active ? "bg-sky-50" : ""}`}><Icon active={active} /></span>{label}</button>; })}</div></nav>;
}
