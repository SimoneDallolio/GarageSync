import { Bike, Car, Truck } from "lucide-react"; //imoporta le icone dei veicoli da lucide-react

/// Configurazione dei tipi di veicolo con etichetta, icona e classe badge
export const VEHICLE_TYPE_CONFIG = {
  auto: {
    label: "Auto",
    icon: Car,
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  furgone: {
    label: "Furgone",
    icon: Truck,
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  biciclo: {
    label: "Biciclo",
    icon: Bike,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

// Componente per visualizzare l'icona del tipo di veicolo con etichetta e badge
export default function VehicleTypeIcon({
  type = "auto",
  className = "h-5 w-5",
  title,
}) {
  const normalizedType = (type || "auto").toLowerCase();
  const config = VEHICLE_TYPE_CONFIG[normalizedType] || VEHICLE_TYPE_CONFIG.auto;
  const IconComponent = config.icon;
  const displayTitle = title || config.label;

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center"
      title={displayTitle}
      aria-label={displayTitle}
    >
      <IconComponent className={className} />
    </span>
  );
}
