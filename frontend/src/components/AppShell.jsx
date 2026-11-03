import { useState } from "react";
import Calendar from "../pages/Calendar";
import Groups from "../pages/Groups";
import Home from "../pages/Home";
import Profile from "../pages/Profile";
import Vehicles from "../pages/Vehicles";

const navigation = [["home", "⌂", "Home"], ["vehicles", "▣", "Veicoli"], ["calendar", "□", "Calendario"], ["groups", "◉", "Gruppi"], ["profile", "◌", "Profilo"]];

export default function AppShell({ user, onLogout }) {
  // Una semplice state machine sostituisce un router finché le pagine sono prototipi.
  const [activePage, setActivePage] = useState("home");
  const props = { user, onNavigate: setActivePage };
  const pages = { home: <Home {...props} />, vehicles: <Vehicles />, calendar: <Calendar />, groups: <Groups />, profile: <Profile user={user} onLogout={onLogout} /> };
  return <main className="min-h-screen bg-garage-background pb-24 text-slate-800"><div className="mx-auto min-h-screen w-full max-w-2xl bg-white sm:my-5 sm:min-h-[calc(100vh-2.5rem)] sm:rounded-3xl sm:shadow-auth">{pages[activePage]}</div><nav className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-2 pb-[max(.55rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur sm:mx-auto sm:mb-5 sm:max-w-2xl sm:rounded-2xl sm:border"><div className="mx-auto flex max-w-2xl justify-around">{navigation.map(([id, icon, label]) => <button key={id} type="button" onClick={() => setActivePage(id)} className={`flex min-w-14 flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-semibold ${activePage === id ? "text-garage-accent" : "text-slate-400"}`}><span className={`grid h-7 w-9 place-items-center rounded-lg text-lg ${activePage === id ? "bg-sky-50" : ""}`}>{icon}</span>{label}</button>)}</div></nav></main>;
}
