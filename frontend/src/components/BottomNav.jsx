function HomeIcon({ active }) {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z" fill={active ? "currentColor" : "none"} /></svg>;
}

function GroupsIcon() {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="8" r="3" /><circle cx="17" cy="10" r="2" /><path strokeLinecap="round" d="M3.5 20c.8-4 3-6 5.5-6s4.7 2 5.5 6M14 16c2.9-.1 5 1.2 6.2 4" /></svg>;
}

function VehiclesIcon() {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="m5 16 1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16v3h-2v-2H7v2H5v-3Z" /><circle cx="8" cy="16" r="1" /><circle cx="16" cy="16" r="1" /></svg>;
}

function CalendarIcon() {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path strokeLinecap="round" d="M7.5 3v4M16.5 3v4M3.5 10h17" /></svg>;
}

function ProfileIcon() {
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="3.5" /><path strokeLinecap="round" d="M4.5 21c.8-4 3.4-6 7.5-6s6.7 2 7.5 6" /></svg>;
}

const items = [
  { id: "home", label: "Home", Icon: HomeIcon },
  { id: "groups", label: "Gruppi", Icon: GroupsIcon },
  { id: "vehicles", label: "Veicoli", Icon: VehiclesIcon },
  { id: "calendar", label: "Calendario", Icon: CalendarIcon },
  { id: "profile", label: "Profilo", Icon: ProfileIcon },
];

// Barra mobile: visibile solo su schermi < 768px (md:hidden).
export default function BottomNav({ activeTab, onChange }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 shadow-[0_-8px_24px_rgba(14,52,67,0.08)] backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-md justify-around px-3 pb-[max(.65rem,env(safe-area-inset-bottom))] pt-2">
        {items.map(({ id, label, Icon }) => {
          const active = id === activeTab;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={`flex min-w-14 flex-col items-center gap-1 rounded-xl py-1 text-[11px] font-semibold transition ${
                active ? "text-garage-primary" : "text-slate-400"
              }`}
            >
              <span className={`grid h-8 w-10 place-items-center rounded-lg ${active ? "bg-[#E6F2F5] text-garage-accent" : ""}`}>
                <Icon />
              </span>
              {label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
