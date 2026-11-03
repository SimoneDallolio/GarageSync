import { useState } from "react";

import BottomNav from "../components/BottomNav";
import Home from "./Home";
import Profile from "./Profile";
import Groups from "./Groups";

// Per ora la dashboard coincide con Home: qui verranno aggiunte le altre route.
export default function Dashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("home");
  const [currentUser, setCurrentUser] = useState(user);
  const [selectedGroupId, setSelectedGroupId] = useState(null);

  const PlaceholderPage = ({ title, description }) => <main className="min-h-screen bg-garage-background px-4 pb-24 pt-7"><div className="mx-auto max-w-lg rounded-2xl bg-white p-6 shadow-sm"><h1 className="text-2xl font-bold text-garage-primary">{title}</h1><p className="mt-2 text-sm text-slate-500">{description}</p></div></main>;

  // Stato semplice per le quattro sezioni: sarà sostituibile con React Router in futuro.
  const navigateFromHome = (tab, groupId = null) => { setSelectedGroupId(groupId); setActiveTab(tab); };
  const page = activeTab === "home" ? <Home onNavigate={navigateFromHome} /> : activeTab === "profile" ? <Profile user={currentUser} onUserChange={setCurrentUser} onLogout={onLogout} /> : activeTab === "groups" ? <Groups selectedGroupId={selectedGroupId} /> : activeTab === "vehicles" ? <PlaceholderPage title="Veicoli" description="La gestione completa dei veicoli sarà disponibile qui." /> : <PlaceholderPage title="Calendario" description="Le prenotazioni saranno visualizzate qui." />;
  return <><div className="pb-20">{page}</div><BottomNav activeTab={activeTab} onChange={setActiveTab} /></>;
}
