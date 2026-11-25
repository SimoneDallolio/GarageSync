import { useMemo } from "react";
import { useAuth } from "../context/AuthContext";

/**
 * Hook centralizzato per verificare ruoli e permessi RBAC sia a livello globale che di singolo gruppo o prenotazione.
 *
 * Ruoli supportati: ADMIN, MEMBER, DRIVER
 */
export function useGroupPermissions(groups = []) {
  const { user } = useAuth();

  // Mappa dei gruppi per accesso rapido tramite ID
  const groupsById = useMemo(() => {
    return new Map((groups || []).map((g) => [g.id, g]));
  }, [groups]);

  // Se l'utente ha il flag can_create_groups a false (es. profilo driver globale)
  const canCreateGroups = user?.can_create_groups !== false;

  // Ruolo dell'utente in un determinato gruppo
  const getRoleInGroup = (groupId) => {
    if (!groupId) return null;
    const group = groupsById.get(Number(groupId));
    const membership = group?.members?.find((m) => m.user_id === user?.id);
    return membership?.role?.toUpperCase() || null;
  };

  const isAdminInGroup = (groupId) => getRoleInGroup(groupId) === "ADMIN";
  const isMemberInGroup = (groupId) => getRoleInGroup(groupId) === "MEMBER";
  const isDriverInGroup = (groupId) => getRoleInGroup(groupId) === "DRIVER";

  // Verifica se l'utente ha SOLO ruoli DRIVER su tutti i gruppi e nessun veicolo personale
  const isGlobalDriver = useMemo(() => {
    if (!canCreateGroups) return true;
    if (!groups || groups.length === 0) return false;
    const roles = groups
      .map((g) => g.members?.find((m) => m.user_id === user?.id)?.role?.toUpperCase())
      .filter(Boolean);
    return roles.length > 0 && roles.every((r) => r === "DRIVER");
  }, [canCreateGroups, groups, user?.id]);

  // Verifica se l'utente è ADMIN in almeno un gruppo
  const hasAdminGroups = useMemo(() => {
    if (!groups) return false;
    return groups.some((g) =>
      g.members?.some((m) => m.user_id === user?.id && m.role?.toUpperCase() === "ADMIN")
    );
  }, [groups, user?.id]);

  /**
   * Valuta se l'utente ha il permesso di modificare o cancellare una prenotazione.
   * Regole:
   * - DRIVER nel gruppo: mai permesso (false)
   * - ADMIN nel gruppo: permesso su QUALSIASI prenotazione del gruppo (true)
   * - MEMBER nel gruppo: permesso SOLO sulle proprie (booking.user_id === user.id)
   * - Veicolo personale: permesso solo all'autore (booking.user_id === user.id)
   */
  const canManageBooking = (booking, vehicle) => {
    if (!booking || !user) return false;
    if (!canCreateGroups && isGlobalDriver) return false;

    const targetVehicle = vehicle || booking.vehicle;
    const groupId = targetVehicle?.group_id;

    if (groupId) {
      const role = getRoleInGroup(groupId);
      if (role === "DRIVER") return false;
      if (role === "ADMIN") return true;
      if (role === "MEMBER") return booking.user_id === user.id;
      return false;
    }

    return booking.user_id === user.id;
  };

  /**
   * Valuta se l'utente ha il permesso di aggiungere veicoli
   */
  const canAddVehicle = (groupId = null) => {
    if (!canCreateGroups) return false;
    if (groupId) return isAdminInGroup(groupId);
    return hasAdminGroups || canCreateGroups;
  };

  /**
   * Valuta se l'utente ha il permesso di modificare o eliminare un veicolo
   */
  const canManageVehicle = (vehicle) => {
    if (!vehicle || !user) return false;
    if (!canCreateGroups) return false;
    if (vehicle.group_id) return isAdminInGroup(vehicle.group_id);
    return vehicle.owner_id === user.id;
  };

  return {
    user,
    groupsById,
    canCreateGroups,
    isGlobalDriver,
    hasAdminGroups,
    getRoleInGroup,
    isAdminInGroup,
    isMemberInGroup,
    isDriverInGroup,
    canManageBooking,
    canAddVehicle,
    canManageVehicle,
  };
}
