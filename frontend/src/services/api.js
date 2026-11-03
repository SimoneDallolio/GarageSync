import axios from "axios";

// Vite inoltra /api al backend in sviluppo; withCredentials invia il cookie JWT HttpOnly.
const api = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

export const authApi = {
  login: (credentials) => api.post("/auth/login", credentials),
  register: (user) => api.post("/auth/register", user),
  currentUser: () => api.get("/auth/me"),
  updateProfile: (profile) => api.patch("/auth/me", profile),
  logout: () => api.post("/auth/logout"),
};

// I servizi raccolgono le chiamate HTTP: le pagine si concentrano su UI e stato.
export const groupsApi = {
  list: () => api.get("/groups/"),
  create: (name) => api.post("/groups/", { name }),
  join: (inviteCode) => api.post("/groups/join", { invite_code: inviteCode }),
  updateMember: (groupId, userId, data) => api.patch(`/groups/${groupId}/members/${userId}`, data),
  removeMember: (groupId, userId) => api.delete(`/groups/${groupId}/members/${userId}`),
  assignPersonalVehicle: (groupId, vehicleId) => api.post(`/groups/${groupId}/vehicles/${vehicleId}`),
};

export const vehiclesApi = {
  list: () => api.get("/vehicles/"),
  create: (vehicle) => api.post("/vehicles/", vehicle),
  update: (vehicleId, vehicle) => api.put(`/vehicles/${vehicleId}`, vehicle),
};

export default api;
