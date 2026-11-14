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
  const { refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState("home");
  const [selectedGroupId, setSelectedGroupId] = useState(null);

  // Al cambio di vista (tab), rinfresca lo stato dell'utente corrente (es. permessi can_create_groups)
  useEffect(() => {
    refreshUser();
  }, [activeTab, refreshUser]);

  const navigateFromHome = (tab, groupId = null) => {
    setSelectedGroupId(groupId);
    setActiveTab(tab);
  };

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
    <div className="min-h-screen bg-garage-background">
      {/* Sidebar fissa visibile solo su schermi Tablet/Desktop (>= 768px) */}
      <DesktopSidebar activeTab={activeTab} onChange={setActiveTab} />

      {/* Contenuto Principale con margine sinistro su schermi md: */}
      <div className="pb-20 md:pb-10 md:pl-64">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
          {page}
        </div>
      </div>

      {/* Barra mobile inferiore visibile solo su schermi piccoli (< 768px) */}
      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
    </div>
  );
}
