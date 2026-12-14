
// ============================================================
// ROLES
// ============================================================

export const ROLES = {
  ADMIN: "ADMIN",
  ORGANIZER: "ORGANIZER",
  SCORER: "SCORER",
  USER: "USER",
};

// ============================================================
// ROLE OPTIONS
// ============================================================

export const ROLE_OPTIONS = [
  { value: ROLES.ADMIN, label: "Administrator" },
  { value: ROLES.ORGANIZER, label: "Organizer" },
  { value: ROLES.SCORER, label: "Scorer" },
  { value: ROLES.USER, label: "User" },
];

// ============================================================
// NORMALIZE ROLE
// ============================================================

export const normalizeRole = (role) => {
  if (!role) return ROLES.USER;

  const normalized = String(role)
    .trim()
    .toUpperCase()
    .replace(/^ROLE_/, "");

  return Object.values(ROLES).includes(normalized)
    ? normalized
    : ROLES.USER;
};

// ============================================================
// ROLE LABEL
// ============================================================

export const roleLabel = (role) => {
  const labels = {
    [ROLES.ADMIN]: "Administrator",
    [ROLES.ORGANIZER]: "Organizer",
    [ROLES.SCORER]: "Scorer",
    [ROLES.USER]: "User",
  };

  return labels[normalizeRole(role)];
};

// ============================================================
// GET STORED USER
// ============================================================

export const getStoredUser = () => {
  try {
    const storedUser = localStorage.getItem("user");

    return storedUser ? JSON.parse(storedUser) : null;
  } catch (error) {
    console.error("Unable to read stored user:", error);
    return null;
  }
};

// ============================================================
// GET STORED ROLE
// ============================================================

export const getStoredRole = () => {
  return normalizeRole(getStoredUser()?.role);
};

// ============================================================
// BASIC ROLE CHECKS
// ============================================================

export const isAdmin = () =>
  getStoredRole() === ROLES.ADMIN;

export const isOrganizer = () =>
  getStoredRole() === ROLES.ORGANIZER;

export const isScorer = () =>
  getStoredRole() === ROLES.SCORER;

export const isUser = () =>
  getStoredRole() === ROLES.USER;

// ============================================================
// CRICKET MANAGEMENT
// ADMIN / ORGANIZER
// ============================================================

export const canManageCricket = (role = null) => {
  const currentRole = role
    ? normalizeRole(role)
    : getStoredRole();

  return [
    ROLES.ADMIN,
    ROLES.ORGANIZER,
  ].includes(currentRole);
};

// ============================================================
// SCORE MANAGEMENT
// ADMIN / ORGANIZER / SCORER
// ============================================================

export const canManageScores = (role = null) => {
  const currentRole = role
    ? normalizeRole(role)
    : getStoredRole();

  return [
    ROLES.ADMIN,
    ROLES.ORGANIZER,
    ROLES.SCORER,
  ].includes(currentRole);
};

// ============================================================
// USER MANAGEMENT
// ADMIN ONLY
// ============================================================

export const canManageUsers = (role = null) => {
  const currentRole = role
    ? normalizeRole(role)
    : getStoredRole();

  return currentRole === ROLES.ADMIN;
};

// ============================================================
// TOURNAMENT MANAGEMENT
// ADMIN ONLY
// ============================================================

export const canManageTournaments = (role = null) => {
  const currentRole = role
    ? normalizeRole(role)
    : getStoredRole();

  return currentRole === ROLES.ADMIN;
};

// ============================================================
// TEAM MANAGEMENT
// ADMIN / ORGANIZER
// ============================================================

export const canManageTeams = (role = null) => {
  return canManageCricket(role);
};

// ============================================================
// PLAYER MANAGEMENT
// ADMIN / ORGANIZER
// ============================================================

export const canManagePlayers = (role = null) => {
  return canManageCricket(role);
};

// ============================================================
// MATCH MANAGEMENT
// ADMIN / ORGANIZER
// ============================================================

export const canManageMatches = (role = null) => {
  return canManageCricket(role);
};

// ============================================================
// SCORING
// ADMIN / ORGANIZER / SCORER
// ============================================================

export const canScore = (role = null) => {
  return canManageScores(role);
};

// ============================================================
// VIEW PERMISSIONS
// ============================================================

export const canViewDashboard = () => {
  return Boolean(getStoredUser());
};

export const canViewScoreboard = () => {
  return Boolean(getStoredUser());
};

// ============================================================
// GENERIC ROLE CHECK
// ============================================================

export const hasRole = (role) => {
  return getStoredRole() === normalizeRole(role);
};

// ============================================================
// MULTIPLE ROLE CHECK
// ============================================================

export const hasAnyRole = (roles = []) => {
  return roles
    .map(normalizeRole)
    .includes(getStoredRole());
};

