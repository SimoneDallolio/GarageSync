import axios from "axios";

// Vite inoltra /api al backend in sviluppo; withCredentials invia il cookie JWT HttpOnly.
const api = axios.create({
  baseURL: "/api/v1",
  withCredentials: true, // Invia cookie JWT HttpOnly ad ogni richiesta
  headers: { "Content-Type": "application/json" },
});

export const authApi = {
  login: (credentials) => api.post("/auth/login", credentials),
  register: (user) => api.post("/auth/register", user),
  currentUser: () => api.get("/auth/me"),
  updateProfile: (profile) => api.patch("/auth/me", profile),
  logout: () => api.post("/auth/logout"),
  getGoogleConnectUrl: (service) =>
    api.get("/auth/google/connect", { params: service ? { service } : {} }),
  exchangeGoogleCode: (code) => api.post("/auth/google/exchange-token", { code }),
  disconnectGoogleCalendar: () => api.delete("/auth/google/disconnect"),
};

export const usersApi = {
  getPreferences: () => api.get("/users/me/preferences"),
  updatePreferences: (preferences) => api.patch("/users/me/preferences", preferences),
  deleteAccount: () => api.delete("/users/me"),
};

// I servizi raccolgono le chiamate HTTP: le pagine si concentrano su UI e stato.
export const groupsApi = {
  list: () => api.get("/groups/"),
  create: (name) => api.post("/groups/", { name }),
  join: (inviteCode) => api.post("/groups/join", { invite_code: inviteCode }),
  delete: (groupId) => api.delete(`/groups/${groupId}`),
  addMember: (groupId, data) => api.post(`/groups/${groupId}/members`, data),
  updateMember: (groupId, userId, data) => api.patch(`/groups/${groupId}/members/${userId}`, data),
  removeMember: (groupId, userId) => api.delete(`/groups/${groupId}/members/${userId}`),
  getAvailableDrivers: (groupId, params) =>
    api.get(`/groups/${groupId}/available-drivers`, { params }),
  assignPersonalVehicle: (groupId, vehicleId) => api.post(`/groups/${groupId}/vehicles/${vehicleId}`),
};

export const vehiclesApi = {
  list: () => api.get("/vehicles/"),
  create: (vehicle) => api.post("/vehicles/", vehicle),
  update: (vehicleId, vehicle) => api.put(`/vehicles/${vehicleId}`, vehicle),
  updateLocation: (vehicleId, location) => api.patch(`/vehicles/${vehicleId}`, location),
  remove: (vehicleId) => api.delete(`/vehicles/${vehicleId}`),
};

export const bookingsApi = {
  list: (params) => api.get("/bookings/", { params }),
  create: (booking) => api.post("/bookings/", booking),
  update: (bookingId, booking) => api.patch(`/bookings/${bookingId}`, booking),
  remove: (bookingId) => api.delete(`/bookings/${bookingId}`),
  listByVehicle: (vehicleId) => api.get(`/bookings/vehicle/${vehicleId}`),
};

export default api;
