
import axios from "axios";

// =========================================================
// API BASE URL
// =========================================================

const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV
    ? "http://localhost:8081/api"
    : "https://myvscric-production-db0d.up.railway.app/api");

// =========================================================
// AXIOS INSTANCE
// =========================================================

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

// =========================================================
// REQUEST INTERCEPTOR
// =========================================================

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");

    if (token?.trim()) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// =========================================================
// RESPONSE INTERCEPTOR
// =========================================================

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";

    console.error(
      "API ERROR",
      status,
      url,
      error.response?.data || error.message
    );

    if (
      status === 401 &&
      !url.includes("/auth/login") &&
      !url.includes("/auth/register")
    ) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);

// =========================================================
// AUTH API
// =========================================================

export const authAPI = {
  login: (data) =>
    api.post("/auth/login", data),

  register: (data) =>
    api.post("/auth/register", data),

  logout: () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  },
};

// =========================================================
// TOURNAMENT API
// =========================================================

export const tournamentAPI = {
  getAll: () =>
    api.get("/tournaments"),

  getById: (id) =>
    api.get(`/tournaments/${id}`),

  create: (data) =>
    api.post("/tournaments", data),

  update: (id, data) =>
    api.put(`/tournaments/${id}`, data),

  delete: (id) =>
    api.delete(`/tournaments/${id}`),
};

// =========================================================
// TEAM API
// =========================================================

export const teamAPI = {
  getAll: () =>
    api.get("/teams"),

  getById: (id) =>
    api.get(`/teams/${id}`),

  getByTournament: (id) =>
    api.get(`/teams/tournament/${id}`),

  create: (data) =>
    api.post("/teams", data),

  update: (id, data) =>
    api.put(`/teams/${id}`, data),

  delete: (id) =>
    api.delete(`/teams/${id}`),
};

// =========================================================
// PLAYER API
// =========================================================

export const playerAPI = {
  getAll: () =>
    api.get("/players"),

  getById: (id) =>
    api.get(`/players/${id}`),

  getByTeam: (id) =>
    api.get(`/players/team/${id}`),

  getStats: () =>
    api.get("/players/stats"),

  getTeams: () =>
    api.get("/players/teams"),

  getMatchPerformance: (id) =>
    api.get(`/players/${id}/match-performance`),

  create: (data) =>
    api.post("/players", data),

  update: (id, data) =>
    api.put(`/players/${id}`, data),

  delete: (id) =>
    api.delete(`/players/${id}`),
};

// =========================================================
// MATCH API
// =========================================================

export const matchAPI = {
  getAll: () =>
    api.get("/matches"),

  getById: (id) =>
    api.get(`/matches/${id}`),

  getByStatus: (status) =>
    api.get(`/matches/status/${status}`),

  getByTournament: (id) =>
    api.get(`/matches/tournament/${id}`),

  create: (data) =>
    api.post("/matches", data),

  update: (id, data) =>
    api.put(`/matches/${id}`, data),

  delete: (id) =>
    api.delete(`/matches/${id}`),

  start: (id, tossSelection) =>
    api.post(`/matches/${id}/start`, tossSelection),
};

// =========================================================
// INNINGS API
// =========================================================

export const inningsAPI = {
  getAll: () =>
    api.get("/innings"),

  getById: (id) =>
    api.get(`/innings/${id}`),

  getByMatch: (id) =>
    api.get(`/innings/match/${id}`),

  getCurrent: (id) =>
    api.get(`/innings/current/${id}`),

  create: (data) =>
    api.post("/innings", data),

  update: (id, data) =>
    api.put(`/innings/${id}/score`, data),

  updateScore: (id, data) =>
    api.put(`/innings/${id}/score`, data),

  complete: (id) =>
    api.put(`/innings/${id}/complete`),

  delete: (id) =>
    api.delete(`/innings/${id}`),
};

// =========================================================
// SCORE API
// =========================================================

export const scoreAPI = {
  // Get all scores
  getAll: () =>
    api.get("/scores"),

  // Get saved score for a match
  getByMatch: (id) =>
    api.get(`/scores/match/${id}`),

  // Alias used by the scoreboard
  getCurrent: (id) =>
    api.get(`/scores/match/${id}`),

  // Get saved ball-by-ball delivery history.
  // Requires GET /api/scores/match/{id}/history in the backend.
  getBallHistory: (id) =>
    api.get(`/scores/match/${id}/history`),

  // Create a score
  create: (data) =>
    api.post("/scores", data),

  // Create a score for a match
  createForMatch: (id, data) =>
    api.post(`/scores/match/${id}`, data),

  // Update a score
  update: (id, data) =>
    api.put(`/scores/${id}`, data),

  // Persist currently selected striker, non-striker and bowler without
  // changing the current runs, wickets or overs.
  updateActivePlayers: (matchId, data) =>
    api.put(`/scores/match/${matchId}/active-players`, {
      striker: data.striker ?? "",
      nonStriker: data.nonStriker ?? "",
      bowler: data.bowler ?? "",
    }),

  // Record one delivery
  recordBall: (data) =>
    api.post("/scores/ball", {
      matchId: Number(data.matchId),
      runs: Number(data.runs || 0),
      wicket: Boolean(data.wicket),
      ballType: data.ballType || "NORMAL",
      striker: data.striker || null,
      nonStriker: data.nonStriker || null,
      bowler: data.bowler || null,
      batsmanRuns: Number(data.batsmanRuns || 0),
      wicketType: data.wicketType || null,
      description: data.description || null,
      legalBall:
        data.legalBall !== undefined
          ? Boolean(data.legalBall)
          : true,
    }),

  // Undo the last delivery
  undoLastBall: (id) =>
    api.post(`/scores/match/${id}/undo`),

  // Start a new innings
  startInnings: (id) =>
    api.post(`/scores/match/${id}/start-innings`),

  // Preserve existing alias
  resetForNewInnings: (id) =>
    api.post(`/scores/match/${id}/start-innings`),

  // Reset a score
  reset: (id) =>
    api.post(`/scores/${id}/reset`),

  // Delete a score
  delete: (id) =>
    api.delete(`/scores/${id}`),
};

// =========================================================
// USER API
// =========================================================

export const userAPI = {
  getAll: () =>
    api.get("/users"),

  getById: (id) =>
    api.get(`/users/id/${id}`),

  getByEmail: (email) =>
    api.get(`/users/email/${encodeURIComponent(email)}`),

  create: (data) =>
    api.post("/users", data),

  update: (id, data) =>
    api.put(`/users/${id}`, data),

  toggleStatus: (id) =>
    api.patch(`/users/${id}/status`),

  delete: (id) =>
    api.delete(`/users/${id}`),
};

// =========================================================
// ADMIN API
// =========================================================

export const adminAPI = {
  getUsers: () =>
    api.get("/admin/users"),

  createUser: (data) =>
    api.post("/admin/users", data),

  changeRole: (id, role) =>
    api.put(`/admin/users/${id}/role`, { role }),

  deleteUser: (id) =>
    api.delete(`/admin/users/${id}`),
};

// =========================================================
// DASHBOARD API
// =========================================================

export const dashboardAPI = {
  get: () =>
    api.get("/dashboard"),

  getStats: () =>
    api.get("/dashboard/stats"),
};

// =========================================================
// AUTH HELPERS
// =========================================================

export const getStoredUser = () => {
  try {
    return JSON.parse(
      localStorage.getItem("user") || "null"
    );
  } catch {
    return null;
  }
};

export const getToken = () =>
  localStorage.getItem("token");

export const isAuthenticated = () =>
  Boolean(getToken()?.trim());

export const getUserRole = () =>
  String(getStoredUser()?.role || "")
    .replace(/^ROLE_/i, "")
    .toUpperCase();

export const logout = () => {
  authAPI.logout();
  window.location.href = "/login";
};

// =========================================================
// DEFAULT EXPORT
// =========================================================

export default api;
