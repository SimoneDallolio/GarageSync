import { useEffect, useState } from "react";

import BottomNav from "../components/BottomNav";
import DesktopSidebar from "../components/DesktopSidebar";
import { useAuth } from "../context/AuthContext";
import Calendar from "./Calendar";
import Groups from "./Groups";
import Home from "./Home";
import Profile from "./Profile";
import Vehicles from "./Vehicles";

export default function Dashboard() {
  const { refreshUser } = useAuth();                            //memorizza l'utente autenticato
  const [activeTab, setActiveTab] = useState("home");           //memorizza quale sezione stai guardando
  const [selectedGroupId, setSelectedGroupId] = useState(null); //memorizza il gruppo selezionato

  // Serve a mantenere allineati i permessi dell'utente in tempo reale
  useEffect(() => {
    refreshUser();
  }, [activeTab, refreshUser]);

  // Funzione per navigare tra le schede e selezionare un gruppo specifico, se necessario
  const navigateFromHome = (tab, groupId = null) => {
    setSelectedGroupId(groupId);
    setActiveTab(tab);
  };

  //operatore ternario a cascata
  const page =
    activeTab === "home" ? (
      <Home onNavigate={navigateFromHome} /> 
    ) : activeTab === "profile" ? (
      <Profile /> 
    ) : activeTab === "groups" ? (
      <Groups selectedGroupId={selectedGroupId} />
    ) : activeTab === "vehicles" ? (
      <Vehicles /> 
    ) : (
      <Calendar onNavigate={navigateFromHome} />
    );

  return (
    <div className="min-h-screen bg-[#F2F2F2]">
      {/* Sidebar fissa visibile solo su schermi Tablet/Desktop (>= 768px) */}
      <DesktopSidebar activeTab={activeTab} onChange={setActiveTab} />

      {/* Header Mobile visibile solo su schermi piccoli (< 768px) */}
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-[#133544] bg-garage-primary px-4 shadow-sm md:hidden">
        <img src="/logo.png" alt="GarageSync Logo" className="h-11 w-11 shrink-0 object-contain" />
        <div>
          <span className="text-base font-black tracking-tight text-white">GarageSync</span>
          <span className="block text-[11px] font-medium text-white/65">Your shared mobility platform</span>
        </div>
      </header>

      {/* Contenuto Principale con margine sinistro su schermi md: */}
      <div className={`pb-20 md:pb-0 md:pl-64 ${activeTab === "calendar" ? "lg:h-screen lg:overflow-hidden" : ""}`}>  {/*eccezione per il calendario, blocca altezza all'intera schermata */}
        <div className={`w-full p-4 sm:p-6 ${activeTab === "calendar" ? "lg:h-full lg:flex lg:flex-col lg:p-6" : ""}`}>  
          {page}
        </div>
      </div>

      {/* Barra mobile inferiore visibile solo su schermi piccoli (< 768px) */}
      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
    </div>
  );
}
