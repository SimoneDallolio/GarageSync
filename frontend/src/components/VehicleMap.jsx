import { useEffect } from "react";
import { divIcon } from "leaflet";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

const DEFAULT_CENTER = [41.9028, 12.4964];

const vehicleMarkerIcon = divIcon({
  className: "garage-vehicle-marker",
  html: '<span aria-hidden="true">⌖</span>',
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

function hasCoordinates(latitude, longitude) {
  return latitude !== null
    && latitude !== undefined
    && longitude !== null
    && longitude !== undefined
    && Number.isFinite(Number(latitude))
    && Number.isFinite(Number(longitude));
}

function MapViewport({ position, zoom }) {
  const map = useMap();

  // MapContainer applica `center` solo al primo render: questa sincronizza
  // la vista quando l'utente salva una nuova posizione del veicolo.
  useEffect(() => {
    map.setView(position, zoom);
  }, [map, position, zoom]);
  return null;
}

function MapClickHandler({ onLocationSelect }) {
  useMapEvents({
    click(event) {
      onLocationSelect({
        latitude: event.latlng.lat,
        longitude: event.latlng.lng,
      });
    },
  });
  return null;
}

function MapTiles() {
  return (
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    />
  );
}

/**
 * Mostra la posizione registrata di un veicolo o un fallback se non esiste.
 * Il componente non effettua chiamate API: riceve coordinate e label dal padre.
 */
export default function VehicleMap({
  latitude,
  longitude,
  locationName,
  licensePlate,
  height = "h-52",
}) {
  if (!hasCoordinates(latitude, longitude)) {
    return (
      <div className={`grid ${height} place-items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 text-center text-sm text-slate-500`}>
        Nessuna posizione registrata per questo veicolo
      </div>
    );
  }

  const position = [Number(latitude), Number(longitude)];
  return (
    <div className={`relative z-0 ${height} overflow-hidden rounded-2xl border border-slate-200`}>
      <MapContainer center={position} className="h-full w-full" scrollWheelZoom={false} zoom={15}>
        <MapViewport position={position} zoom={15} />
        <MapTiles />
        <Marker icon={vehicleMarkerIcon} position={position}>
          <Popup>{locationName || licensePlate || "Posizione del veicolo"}</Popup>
        </Marker>
      </MapContainer>
    </div>
  );
}

/**
 * Variante opzionale per i form di modifica: un tap sulla mappa restituisce
 * le coordinate selezionate al componente padre, che potrà salvarle via API.
 */
export function VehicleLocationPicker({
  latitude,
  longitude,
  onLocationSelect,
  height = "h-48",
}) {
  const hasSavedPosition = hasCoordinates(latitude, longitude);
  const position = hasSavedPosition
    ? [Number(latitude), Number(longitude)]
    : DEFAULT_CENTER;

  return (
    <div className={`relative z-0 ${height} overflow-hidden rounded-2xl border border-slate-200`}>
      <MapContainer center={position} className="h-full w-full" scrollWheelZoom={false} zoom={hasSavedPosition ? 15 : 6}>
        <MapViewport position={position} zoom={hasSavedPosition ? 15 : 6} />
        <MapTiles />
        <MapClickHandler onLocationSelect={onLocationSelect} />
        {hasSavedPosition && <Marker icon={vehicleMarkerIcon} position={position} />}
      </MapContainer>
    </div>
  );
}
