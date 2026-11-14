import { useEffect, useState } from "react";
import { groupsApi } from "../services/api";

/**
 * Hook per caricare e monitorare dinamicamente gli autisti con ruolo DRIVER disponibili per un gruppo e fascia oraria.
 *
 * @param {boolean} isOpen - Se la modale è aperta
 * @param {number|string|null} groupId - ID del gruppo del veicolo
 * @param {string} startTime - Data/ora inizio in formato datetime-local o ISO
 * @param {string} endTime - Data/ora fine in formato datetime-local o ISO
 * @param {number|string|null} excludeBookingId - ID eventuale prenotazione da escludere (in modifica)
 * @param {string|number|null} selectedDriverId - ID autista attualmente selezionato
 * @param {function} setSelectedDriverId - Setter per resettare l'autista se diventa non disponibile
 */
export function useAvailableDrivers({
  isOpen,
  groupId,
  startTime,
  endTime,
  excludeBookingId = null,
  selectedDriverId,
  setSelectedDriverId,
}) {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !groupId) {
      setDrivers([]);
      return;
    }

    let isMounted = true;
    setLoading(true);

    const params = {};
    if (excludeBookingId) {
      params.exclude_booking_id = excludeBookingId;
    }
    if (startTime && endTime) {
      try {
        params.start_time = new Date(startTime).toISOString();
        params.end_time = new Date(endTime).toISOString();
      } catch {
        // Ignora date parziali durante la digitazione
      }
    }

    groupsApi
      .getAvailableDrivers(groupId, params)
      .then((res) => {
        if (!isMounted) return;
        const driverList = res.data || [];
        setDrivers(driverList);

        // Se l'autista selezionato in precedenza non è più tra quelli disponibili, reimposta a "Nessuno"
        if (selectedDriverId && setSelectedDriverId) {
          const isStillAvailable = driverList.some(
            (d) => String(d.user_id) === String(selectedDriverId) && d.is_available
          );
          if (!isStillAvailable) {
            setSelectedDriverId("");
          }
        }
      })
      .catch(() => {
        if (isMounted) setDrivers([]);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, groupId, startTime, endTime, excludeBookingId]);

  return { drivers, loading };
}
