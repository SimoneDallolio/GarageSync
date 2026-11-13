import logo from "../assets/logo.png";

function HomeIcon({ active }) {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z" fill={active ? "currentColor" : "none"} />
    </svg>
  );
}

function GroupsIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="10" r="2" />
      <path strokeLinecap="round" d="M3.5 20c.8-4 3-6 5.5-6s4.7 2 5.5 6M14 16c2.9-.1 5 1.2 6.2 4" />
    </svg>
  );
}

function VehiclesIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 16 1.5-5.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 16v3h-2v-2H7v2H5v-3Z" />
      <circle cx="8" cy="16" r="1" />
      <circle cx="16" cy="16" r="1" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path strokeLinecap="round" d="M7.5 3v4M16.5 3v4M3.5 10h17" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8" r="3.5" />
      <path strokeLinecap="round" d="M4.5 21c.8-4 3.4-6 7.5-6s6.7 2 7.5 6" />
    </svg>
  );
}

const navItems = [
  { id: "home", label: "Home", Icon: HomeIcon },
  { id: "groups", label: "Gruppi", Icon: GroupsIcon },
  { id: "vehicles", label: "Veicoli", Icon: VehiclesIcon },
  { id: "calendar", label: "Calendario", Icon: CalendarIcon },
  { id: "profile", label: "Profilo", Icon: ProfileIcon },
];

export default function DesktopSidebar({ activeTab, onChange }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white shadow-xs md:flex">
      {/* Brand & Logo */}
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-6">
        <img src={logo} alt="GarageSync Logo" className="h-8 w-auto object-contain" />
        <div>
          <span className="text-base font-black tracking-tight text-garage-primary">GarageSync</span>
          <span className="block text-[11px] font-medium text-slate-400">Your shared mobility platform</span>
        </div>
      </div>

      {/* Navigazione Principale */}
      <nav className="flex-1 space-y-1.5 px-3 py-6">
        {navItems.map(({ id, label, Icon }) => {
          const active = id === activeTab;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={`flex w-full items-center gap-3.5 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                active
                  ? "bg-sky-50 text-garage-primary shadow-xs"
                  : "text-slate-600 hover:bg-slate-50 hover:text-garage-primary"
              }`}
            >
              <span className={`transition ${active ? "text-garage-accent" : "text-slate-400"}`}>
                <Icon active={active} />
              </span>
              <span>{label}</span>
              {active && (
                <span className="ml-auto h-2 w-2 rounded-full bg-garage-accent" />
              )}
            </button>
          );
        })}
      </nav>

    </aside>
  );
}
