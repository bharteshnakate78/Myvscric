import React, { useEffect, useMemo, useState } from "react";

import {
  Search,
  Plus,
  Users as UsersIcon,
  Shield,
  Trophy,
  UserCog,
  ClipboardCheck,
  Pencil,
  Trash2,
  Power,
  X,
  Eye,
  EyeOff,
  ChevronDown,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Mail,
  LockKeyhole,
  User,
  ShieldCheck,
} from "lucide-react";

import "./Users.css";

import { userAPI, tournamentAPI } from "../services/api";

import { ROLES, ROLE_OPTIONS, normalizeRole } from "../constants/roles";

// =============================================================
// ROLE CONFIG
// =============================================================

const ROLE_CONFIG = {
  ADMIN: {
    label: "Administrator",
    shortLabel: "Admin",
    icon: Shield,
    className: "role-admin",
  },
  ORGANIZER: {
    label: "Organizer",
    shortLabel: "Organizer",
    icon: Trophy,
    className: "role-organizer",
  },
  SCORER: {
    label: "Scorer",
    shortLabel: "Scorer",
    icon: ClipboardCheck,
    className: "role-scorer",
  },
  USER: {
    label: "User",
    shortLabel: "User",
    icon: UserCog,
    className: "role-user",
  },
};

// =============================================================
// HELPERS
// =============================================================

const isActiveUser = (user) => {
  if (typeof user?.enabled === "boolean") {
    return user.enabled;
  }

  return String(user?.status || "ACTIVE").toUpperCase() === "ACTIVE";
};

const requiresTournamentAssignment = (role) => {
  const normalizedRole = normalizeRole(role);

  return [ROLES.ORGANIZER, ROLES.SCORER].includes(normalizedRole);
};

const getTournamentName = (tournament) => {
  return (
    tournament?.tournamentName ||
    tournament?.tournament_name ||
    tournament?.name ||
    tournament?.title ||
    tournament?.shortName ||
    tournament?.short_name ||
    `Tournament #${tournament?.id ?? "N/A"}`
  );
};

const getTournamentShortName = (tournament) => {
  return (
    tournament?.shortName ||
    tournament?.short_name ||
    tournament?.abbreviation ||
    tournament?.code ||
    ""
  );
};

const getTournamentIds = (user) => {
  const rawIds = Array.isArray(user?.tournamentIds)
    ? user.tournamentIds
    : Array.isArray(user?.assignedTournaments)
      ? user.assignedTournaments.map((item) =>
          typeof item === "object" ? item?.id : item,
        )
      : [];

  return [
    ...new Set(
      rawIds.map(Number).filter((id) => Number.isFinite(id) && id > 0),
    ),
  ];
};

const getErrorMessage = (err, fallback) => {
  const message =
    err?.response?.data?.message ||
    err?.response?.data?.error ||
    err?.response?.data?.detail ||
    err?.message;

  return typeof message === "string" ? message : fallback;
};

// =============================================================
// EMPTY FORM
// =============================================================

const EMPTY_FORM = {
  name: "",
  email: "",
  password: "",
  role: ROLES.USER,
  status: "ACTIVE",
  tournamentIds: [],
};

// =============================================================
// USERS PAGE
// =============================================================

const Users = () => {
  // DATA
  const [users, setUsers] = useState([]);
  const [tournaments, setTournaments] = useState([]);

  // LOADING
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingTournaments, setLoadingTournaments] = useState(false);

  // ALERTS
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // FILTERS
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // MODAL
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("create");
  const [selectedUser, setSelectedUser] = useState(null);

  // FORM
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // TOURNAMENT SEARCH
  const [tournamentSearch, setTournamentSearch] = useState("");

  // DELETE
  const [deleteUser, setDeleteUser] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // ===========================================================
  // LOAD USERS
  // ===========================================================

  const loadUsers = async (showRefresh = false) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const response = await userAPI.getAll();

      const data = response?.data;

      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.content)
          ? data.content
          : Array.isArray(data?.data)
            ? data.data
            : [];

      setUsers(list);
    } catch (err) {
      console.error("LOAD USERS ERROR:", err);

      setError(getErrorMessage(err, "Unable to load users."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ===========================================================
  // LOAD TOURNAMENTS
  // ===========================================================

  const loadTournaments = async () => {
    try {
      setLoadingTournaments(true);

      const response = await tournamentAPI.getAll();

      const data = response?.data;

      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.content)
          ? data.content
          : Array.isArray(data?.tournaments)
            ? data.tournaments
            : Array.isArray(data?.data)
              ? data.data
              : [];

      setTournaments(list);

      console.log("TOURNAMENTS LOADED:", list);
    } catch (err) {
      console.error("LOAD TOURNAMENTS ERROR:", err);

      setTournaments([]);

      setError(
        getErrorMessage(
          err,
          "Unable to load tournaments. Please check the tournament API.",
        ),
      );
    } finally {
      setLoadingTournaments(false);
    }
  };

  // ===========================================================
  // INITIAL LOAD
  // ===========================================================

  useEffect(() => {
    loadUsers();
    loadTournaments();
  }, []);

  // ===========================================================
  // CLEAR SUCCESS MESSAGE
  // ===========================================================

  useEffect(() => {
    if (!success) return;

    const timer = setTimeout(() => {
      setSuccess("");
    }, 3500);

    return () => clearTimeout(timer);
  }, [success]);

  // ===========================================================
  // FORM CHANGE
  // ===========================================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "role") {
      const nextRole = normalizeRole(value);

      setFormData((previous) => ({
        ...previous,
        role: nextRole,
        tournamentIds: requiresTournamentAssignment(nextRole)
          ? previous.tournamentIds
          : [],
      }));
    } else {
      setFormData((previous) => ({
        ...previous,
        [name]: value,
      }));
    }

    setError("");
  };

  // ===========================================================
  // TOURNAMENT TOGGLE
  // ===========================================================

  const handleTournamentToggle = (tournamentId, checked) => {
    const id = Number(tournamentId);

    if (!Number.isFinite(id) || id <= 0) return;

    setFormData((previous) => {
      const currentIds = previous.tournamentIds || [];

      return {
        ...previous,
        tournamentIds: checked
          ? [...new Set([...currentIds.map(Number), id])]
          : currentIds.filter((item) => Number(item) !== id),
      };
    });

    setError("");
  };

  // ===========================================================
  // OPEN CREATE MODAL
  // ===========================================================

  const openCreateModal = () => {
    setModalMode("create");
    setSelectedUser(null);

    setFormData({
      ...EMPTY_FORM,
      tournamentIds: [],
    });

    setTournamentSearch("");
    setShowPassword(false);
    setError("");
    setShowModal(true);

    if (tournaments.length === 0) {
      loadTournaments();
    }
  };

  // ===========================================================
  // OPEN EDIT MODAL
  // ===========================================================

  const openEditModal = (user) => {
    setModalMode("edit");
    setSelectedUser(user);

    setFormData({
      name: user?.name || "",
      email: user?.email || "",
      password: "",
      role: normalizeRole(user?.role),

      status: isActiveUser(user) ? "ACTIVE" : "INACTIVE",

      tournamentIds: getTournamentIds(user),
    });

    setTournamentSearch("");
    setShowPassword(false);
    setError("");
    setShowModal(true);

    if (tournaments.length === 0) {
      loadTournaments();
    }
  };

  // ===========================================================
  // CLOSE MODAL
  // ===========================================================

  const closeModal = () => {
    if (submitting) return;

    setShowModal(false);
    setSelectedUser(null);
    setFormData({ ...EMPTY_FORM });
    setTournamentSearch("");
    setShowPassword(false);
  };

  // ===========================================================
  // VALIDATE FORM
  // ===========================================================

  const validateForm = () => {
    const name = formData.name.trim();
    const email = formData.email.trim();

    if (!name) {
      return "Please enter the user's name.";
    }

    if (name.length < 2) {
      return "Name must contain at least 2 characters.";
    }

    if (!email) {
      return "Please enter an email address.";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return "Please enter a valid email address.";
    }

    if (modalMode === "create") {
      if (!formData.password) {
        return "Please enter a password.";
      }

      if (formData.password.length < 6) {
        return "Password must contain at least 6 characters.";
      }
    }

    if (!Object.values(ROLES).includes(normalizeRole(formData.role))) {
      return "Please select a valid role.";
    }

    if (!["ACTIVE", "INACTIVE"].includes(formData.status)) {
      return "Please select a valid status.";
    }

    if (requiresTournamentAssignment(formData.role)) {
      if (loadingTournaments) {
        return "Please wait until tournaments finish loading.";
      }

      if (tournaments.length === 0) {
        return "No tournaments available. Create a tournament first.";
      }

      if (!formData.tournamentIds?.length) {
        return "Please assign at least one tournament to this user.";
      }

      const validIds = tournaments.map((item) => Number(item.id));

      const invalidId = formData.tournamentIds.some(
        (id) => !validIds.includes(Number(id)),
      );

      if (invalidId) {
        return "One or more selected tournaments are invalid. Please select again.";
      }
    }

    return "";
  };

  // ===========================================================
  // CREATE / UPDATE USER
  // ===========================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);

    try {
      const selectedRole = normalizeRole(formData.role);

      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        role: selectedRole,
        status: formData.status,

        tournamentIds: requiresTournamentAssignment(selectedRole)
          ? formData.tournamentIds.map(Number)
          : [],
      };

      if (modalMode === "create" || formData.password.trim()) {
        payload.password = formData.password;
      }

      let response;

      if (modalMode === "create") {
        response = await userAPI.create(payload);

        setSuccess("User account created successfully.");
      } else {
        response = await userAPI.update(selectedUser.id, payload);

        setSuccess("User account updated successfully.");
      }

      console.log(
        modalMode === "create" ? "USER CREATED:" : "USER UPDATED:",
        response?.data,
      );

      setShowModal(false);
      setSelectedUser(null);
      setFormData({ ...EMPTY_FORM });
      setTournamentSearch("");
      setShowPassword(false);

      await loadUsers(true);
    } catch (err) {
      console.error(
        modalMode === "create" ? "CREATE USER ERROR:" : "UPDATE USER ERROR:",
        err,
      );

      setError(
        getErrorMessage(
          err,
          `Unable to ${modalMode === "create" ? "create" : "update"} user.`,
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ===========================================================
  // TOGGLE USER STATUS
  // ===========================================================

  const handleToggleStatus = async (user) => {
    if (!user?.id) {
      setError("User ID is missing.");
      return;
    }

    setError("");
    setSuccess("");

    const currentlyActive = isActiveUser(user);

    const actionText = currentlyActive ? "deactivate" : "activate";

    const confirmed = window.confirm(
      `Are you sure you want to ${actionText} ${user.name || "this user"}?`,
    );

    if (!confirmed) return;

    try {
      await userAPI.toggleStatus(user.id);

      setSuccess(
        currentlyActive
          ? "User deactivated successfully."
          : "User activated successfully.",
      );

      await loadUsers(true);
    } catch (err) {
      console.error("TOGGLE USER STATUS ERROR:", err);

      setError(getErrorMessage(err, "Unable to change user status."));
    }
  };

  // ===========================================================
  // DELETE
  // ===========================================================

  const openDeleteModal = (user) => {
    setDeleteUser(user);
    setError("");
  };

  const closeDeleteModal = () => {
    if (deleting) return;

    setDeleteUser(null);
  };

  const handleDelete = async () => {
    if (!deleteUser?.id) {
      setError("User ID is missing.");
      return;
    }

    setDeleting(true);
    setError("");
    setSuccess("");

    try {
      await userAPI.delete(deleteUser.id);

      setSuccess(`${deleteUser.name || "User"} deleted successfully.`);

      setDeleteUser(null);

      await loadUsers(true);
    } catch (err) {
      console.error("DELETE USER ERROR:", err);

      setError(getErrorMessage(err, "Unable to delete user."));
    } finally {
      setDeleting(false);
    }
  };

  // ===========================================================
  // FILTER USERS
  // ===========================================================

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      const matchesSearch =
        !query ||
        String(user?.name || "")
          .toLowerCase()
          .includes(query) ||
        String(user?.email || "")
          .toLowerCase()
          .includes(query);

      const userRole = normalizeRole(user?.role);

      const matchesRole = roleFilter === "ALL" || userRole === roleFilter;

      const active = isActiveUser(user);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && active) ||
        (statusFilter === "INACTIVE" && !active);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  // ===========================================================
  // TOURNAMENT FILTER
  // ===========================================================

  const filteredTournaments = useMemo(() => {
    const query = tournamentSearch.trim().toLowerCase();

    return tournaments.filter((tournament) => {
      if (!query) return true;

      const searchableText = [
        getTournamentName(tournament),
        getTournamentShortName(tournament),
        tournament?.id,
        tournament?.matchType,
        tournament?.format,
      ]
        .join(" ")
        .toLowerCase();

      return searchableText.includes(query);
    });
  }, [tournaments, tournamentSearch]);

  // ===========================================================
  // STATISTICS
  // ===========================================================

  const stats = useMemo(() => {
    const total = users.length;

    const active = users.filter(isActiveUser).length;

    const inactive = total - active;

    const admins = users.filter(
      (user) => normalizeRole(user?.role) === ROLES.ADMIN,
    ).length;

    const organizers = users.filter(
      (user) => normalizeRole(user?.role) === ROLES.ORGANIZER,
    ).length;

    const scorers = users.filter(
      (user) => normalizeRole(user?.role) === ROLES.SCORER,
    ).length;

    const normalUsers = users.filter(
      (user) => normalizeRole(user?.role) === ROLES.USER,
    ).length;

    return {
      total,
      active,
      inactive,
      admins,
      organizers,
      scorers,
      normalUsers,
    };
  }, [users]);

  // ===========================================================
  // ROLE ICON
  // ===========================================================

  const RoleIcon = ({ role, size = 15 }) => {
    const normalizedRole = normalizeRole(role);

    const config = ROLE_CONFIG[normalizedRole] || ROLE_CONFIG.USER;

    const Icon = config.icon;

    return <Icon size={size} />;
  };

  // ===========================================================
  // USER INITIALS
  // ===========================================================

  const getInitials = (name) => {
    if (!name) return "U";

    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");
  };

  // ===========================================================
  // RENDER
  // ===========================================================

  return (
    <>
      <div className="users-page">
        <div className="users-container">
          {/* HEADER */}

          <div className="users-header">
            <div className="users-heading">
              <div className="users-heading-icon">
                <UsersIcon size={23} />
              </div>

              <div>
                <h1>User Management</h1>
                <p>Manage accounts, roles and access permissions.</p>
              </div>
            </div>

            <button
              type="button"
              className="users-add-btn"
              onClick={openCreateModal}
            >
              <Plus size={17} />
              Create User
            </button>
          </div>

          {/* ERROR */}

          {error && (
            <div className="users-alert error">
              <AlertCircle size={17} />
              <span>{error}</span>

              <button type="button" onClick={() => setError("")}>
                <X size={15} />
              </button>
            </div>
          )}

          {/* SUCCESS */}

          {success && (
            <div className="users-alert success">
              <CheckCircle2 size={17} />
              <span>{success}</span>

              <button type="button" onClick={() => setSuccess("")}>
                <X size={15} />
              </button>
            </div>
          )}

          {/* STATS */}

          <div className="users-stats">
            <div className="user-stat-card">
              <div className="user-stat-top">
                <div className="user-stat-icon stat-blue">
                  <UsersIcon size={19} />
                </div>
              </div>

              <div className="user-stat-label">Total Users</div>
              <div className="user-stat-value">{stats.total}</div>
              <div className="user-stat-decoration" />
            </div>

            <div className="user-stat-card">
              <div className="user-stat-top">
                <div className="user-stat-icon stat-green">
                  <CheckCircle2 size={19} />
                </div>
              </div>

              <div className="user-stat-label">Active</div>
              <div className="user-stat-value">{stats.active}</div>
              <div className="user-stat-decoration" />
            </div>

            <div className="user-stat-card">
              <div className="user-stat-top">
                <div className="user-stat-icon stat-orange">
                  <Trophy size={19} />
                </div>
              </div>

              <div className="user-stat-label">Organizers</div>
              <div className="user-stat-value">{stats.organizers}</div>
              <div className="user-stat-decoration" />
            </div>

            <div className="user-stat-card">
              <div className="user-stat-top">
                <div className="user-stat-icon stat-purple">
                  <Shield size={19} />
                </div>
              </div>

              <div className="user-stat-label">Administrators</div>
              <div className="user-stat-value">{stats.admins}</div>
              <div className="user-stat-decoration" />
            </div>
          </div>

          {/* USERS TABLE */}

          <div className="users-card">
            {/* TOOLBAR */}

            <div className="users-toolbar">
              <div className="users-search">
                <Search size={17} />

                <input
                  type="text"
                  placeholder="Search by name or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="users-filter">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="ALL">All Roles</option>

                  {ROLE_OPTIONS.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>

                <ChevronDown size={15} />
              </div>

              <div className="users-filter">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">All Status</option>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>

                <ChevronDown size={15} />
              </div>

              <button
                type="button"
                className="users-refresh-btn"
                onClick={() => {
                  loadUsers(true);
                  loadTournaments();
                }}
                disabled={refreshing || loadingTournaments}
                title="Refresh users"
              >
                <RefreshCw
                  size={17}
                  className={refreshing ? "refresh-spinning" : ""}
                />
              </button>
            </div>

            {/* TABLE CONTENT */}

            {loading ? (
              <div className="users-loading">
                <div className="loading-spinner" />
                <span>Loading users...</span>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="users-empty">
                <div className="users-empty-icon">
                  <UsersIcon size={26} />
                </div>

                <h3>No users found</h3>
                <p>Try changing your search or filters.</p>
              </div>
            ) : (
              <div className="users-table-wrapper">
                <table className="users-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredUsers.map((user) => {
                      const normalizedRole = normalizeRole(user?.role);

                      const roleConfig =
                        ROLE_CONFIG[normalizedRole] || ROLE_CONFIG.USER;

                      const active = isActiveUser(user);

                      return (
                        <tr key={user.id}>
                          <td>
                            <div className="user-cell">
                              <div className="user-avatar">
                                {getInitials(user?.name)}
                              </div>

                              <div>
                                <div className="user-name">
                                  {user?.name || "Unnamed User"}
                                </div>

                                <div className="user-id">
                                  ID: {user?.id ?? "N/A"}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td>
                            <div className="user-email">
                              <Mail size={14} />
                              {user?.email || "No email"}
                            </div>
                          </td>

                          <td>
                            <span
                              className={`role-badge ${roleConfig.className}`}
                            >
                              <RoleIcon role={normalizedRole} size={13} />
                              {roleConfig.label}
                            </span>
                          </td>

                          <td>
                            <span
                              className={`status-badge ${
                                active ? "status-active" : "status-inactive"
                              }`}
                            >
                              <span className="status-dot" />
                              {active ? "Active" : "Inactive"}
                            </span>
                          </td>

                          <td>
                            <div className="user-actions">
                              <button
                                type="button"
                                className="user-action-btn edit"
                                onClick={() => openEditModal(user)}
                                title="Edit user"
                              >
                                <Pencil size={14} />
                              </button>

                              <button
                                type="button"
                                className="user-action-btn power"
                                onClick={() => handleToggleStatus(user)}
                                title={
                                  active ? "Deactivate user" : "Activate user"
                                }
                              >
                                <Power size={14} />
                              </button>

                              <button
                                type="button"
                                className="user-action-btn delete"
                                onClick={() => openDeleteModal(user)}
                                title="Delete user"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =======================================================
          CREATE / EDIT MODAL
      ======================================================= */}

      {showModal && (
        <div
          className="users-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeModal();
            }
          }}
        >
          <div className="users-modal">
            {/* HEADER */}

            <div className="users-modal-header">
              <div className="users-modal-title">
                <div className="users-modal-title-icon">
                  {modalMode === "create" ? (
                    <Plus size={19} />
                  ) : (
                    <Pencil size={18} />
                  )}
                </div>

                <div>
                  <h2>
                    {modalMode === "create" ? "Create User" : "Edit User"}
                  </h2>

                  <p>
                    {modalMode === "create"
                      ? "Create a new account and assign permissions."
                      : "Update account details and permissions."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="users-modal-close"
                onClick={closeModal}
                disabled={submitting}
              >
                <X size={17} />
              </button>
            </div>

            {/* BODY */}

            <div className="users-modal-body">
              <form className="users-form" onSubmit={handleSubmit}>
                {/* NAME + EMAIL */}

                <div className="users-form-row">
                  <div className="users-form-field">
                    <label className="users-form-label" htmlFor="user-name">
                      Full Name
                    </label>

                    <div className="users-input-wrap">
                      <User size={16} />

                      <input
                        id="user-name"
                        className="users-form-input"
                        type="text"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        placeholder="Enter full name"
                        disabled={submitting}
                        autoComplete="name"
                      />
                    </div>
                  </div>

                  <div className="users-form-field">
                    <label className="users-form-label" htmlFor="user-email">
                      Email Address
                    </label>

                    <div className="users-input-wrap">
                      <Mail size={16} />

                      <input
                        id="user-email"
                        className="users-form-input"
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        placeholder="Enter email"
                        disabled={submitting}
                        autoComplete="email"
                      />
                    </div>
                  </div>
                </div>

                {/* PASSWORD */}

                <div className="users-form-field">
                  <label className="users-form-label" htmlFor="user-password">
                    {modalMode === "create" ? "Password" : "New Password"}
                  </label>

                  <div className="users-input-wrap">
                    <LockKeyhole size={16} />

                    <input
                      id="user-password"
                      className="users-form-input"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder={
                        modalMode === "create"
                          ? "Minimum 6 characters"
                          : "Leave blank to keep current password"
                      }
                      disabled={submitting}
                      autoComplete={
                        modalMode === "create" ? "new-password" : "off"
                      }
                    />

                    <button
                      type="button"
                      className="users-password-toggle"
                      onClick={() => setShowPassword((previous) => !previous)}
                      disabled={submitting}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>

                  {modalMode === "edit" && (
                    <div className="users-form-help">
                      Leave blank if you do not want to change the password.
                    </div>
                  )}
                </div>

                {/* ROLE + STATUS */}

                <div className="users-form-row">
                  <div className="users-form-field">
                    <label className="users-form-label" htmlFor="user-role">
                      Account Role
                    </label>

                    <div className="users-input-wrap">
                      <RoleIcon role={formData.role} size={16} />

                      <select
                        id="user-role"
                        className="users-form-select"
                        name="role"
                        value={formData.role}
                        onChange={handleChange}
                        disabled={submitting}
                      >
                        {ROLE_OPTIONS.map((role) => (
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </select>

                      <ChevronDown className="users-select-arrow" size={15} />
                    </div>
                  </div>

                  <div className="users-form-field">
                    <label className="users-form-label" htmlFor="user-status">
                      Account Status
                    </label>

                    <div className="users-input-wrap">
                      <CheckCircle2 size={16} />

                      <select
                        id="user-status"
                        className="users-form-select"
                        name="status"
                        value={formData.status}
                        onChange={handleChange}
                        disabled={submitting}
                      >
                        <option value="ACTIVE">Active</option>
                        <option value="INACTIVE">Inactive</option>
                      </select>

                      <ChevronDown className="users-select-arrow" size={15} />
                    </div>
                  </div>
                </div>

                {/* SEARCHABLE TOURNAMENT ASSIGNMENT */}

                {requiresTournamentAssignment(formData.role) && (
                  <div className="users-form-field tournament-assignment-field">
                    <div className="tournament-heading">
                      <div>
                        <label className="users-form-label">
                          Assign Tournaments *
                        </label>

                        <p className="tournament-description">
                          Select tournaments this user can access.
                        </p>
                      </div>

                      <span className="tournament-count">
                        {formData.tournamentIds.length} Selected
                      </span>
                    </div>

                    {loadingTournaments ? (
                      <div className="tournament-empty">
                        <span className="loading-spinner" />
                        Loading tournaments...
                      </div>
                    ) : tournaments.length > 0 ? (
                      <>
                        {/* SEARCH */}

                        <div className="tournament-search-box">
                          <Search size={16} />

                          <input
                            type="text"
                            placeholder="Search tournament by name..."
                            value={tournamentSearch}
                            onChange={(e) =>
                              setTournamentSearch(e.target.value)
                            }
                            disabled={submitting}
                          />

                          {tournamentSearch && (
                            <button
                              type="button"
                              onClick={() => setTournamentSearch("")}
                              title="Clear search"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>

                        {/* TOURNAMENT LIST */}

                        <div className="tournament-list">
                          {filteredTournaments.map((tournament) => {
                            const id = Number(tournament.id);

                            const checked = formData.tournamentIds
                              .map(Number)
                              .includes(id);

                            return (
                              <label
                                key={id}
                                className={`tournament-option ${
                                  checked ? "selected" : ""
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    handleTournamentToggle(id, e.target.checked)
                                  }
                                  disabled={submitting}
                                />

                                <span className="tournament-checkbox">
                                  {checked && <CheckCircle2 size={15} />}
                                </span>

                                <span className="tournament-option-info">
                                  <strong>
                                    {getTournamentName(tournament)}
                                  </strong>

                                  <small>
                                    {getTournamentShortName(tournament)
                                      ? `${getTournamentShortName(tournament)} · `
                                      : ""}
                                    ID: {id}
                                    {tournament?.matchType
                                      ? ` · ${tournament.matchType}`
                                      : tournament?.format
                                        ? ` · ${tournament.format}`
                                        : ""}
                                  </small>
                                </span>

                                {checked && (
                                  <span className="tournament-selected-label">
                                    Selected
                                  </span>
                                )}
                              </label>
                            );
                          })}

                          {filteredTournaments.length === 0 && (
                            <div className="tournament-no-results">
                              No matching tournaments found.
                            </div>
                          )}
                        </div>

                        {/* SELECTED SUMMARY */}

                        <div className="tournament-summary">
                          <div className="tournament-summary-title">
                            <Trophy size={15} />
                            Selected Tournaments
                          </div>

                          {formData.tournamentIds.length > 0 ? (
                            <div className="tournament-selected-tags">
                              {formData.tournamentIds.map((id) => {
                                const tournament = tournaments.find(
                                  (item) => Number(item.id) === Number(id),
                                );

                                if (!tournament) return null;

                                return (
                                  <span key={id} className="tournament-tag">
                                    {getTournamentName(tournament)}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleTournamentToggle(id, false)
                                      }
                                      disabled={submitting}
                                      title="Remove tournament"
                                    >
                                      <X size={12} />
                                    </button>
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="tournament-no-selection">
                              No tournament selected. Please select at least
                              one.
                            </p>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="tournament-empty">
                        No tournaments available. Create a tournament first.
                      </div>
                    )}
                  </div>
                )}

                {/* SECURITY INFO */}

                <div className="users-security-box">
                  <div className="users-security-icon">
                    <ShieldCheck size={16} />
                  </div>

                  <div>
                    <strong>Administrator Access</strong>

                    <span>
                      You are managing this account as an administrator. The
                      selected role controls what this user can access in
                      CricketScore.
                    </span>
                  </div>
                </div>

                {/* FOOTER */}

                <div className="users-modal-footer">
                  <button
                    type="button"
                    className="users-cancel-btn"
                    onClick={closeModal}
                    disabled={submitting}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="users-save-btn"
                    disabled={
                      submitting ||
                      (requiresTournamentAssignment(formData.role) &&
                        (loadingTournaments || tournaments.length === 0))
                    }
                  >
                    {submitting ? (
                      <>
                        <span className="modal-spinner" />
                        {modalMode === "create" ? "Creating..." : "Saving..."}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={14} />
                        {modalMode === "create"
                          ? "Create User"
                          : "Save Changes"}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* =======================================================
          DELETE MODAL
      ======================================================= */}

      {deleteUser && (
        <div
          className="users-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeDeleteModal();
            }
          }}
        >
          <div className="delete-modal">
            <div className="delete-icon">
              <Trash2 size={23} />
            </div>

            <h3>Delete User?</h3>

            <p>
              You are about to permanently delete{" "}
              <span className="delete-user-name">
                {deleteUser.name || "this user"}
              </span>
              . This action cannot be undone.
            </p>

            <div className="delete-warning">
              <strong>Warning:</strong> Deleting the account removes the user
              from the user-management list. Make sure this is the correct
              account before continuing.
            </div>

            <div className="delete-actions">
              <button
                type="button"
                className="delete-cancel"
                onClick={closeDeleteModal}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                type="button"
                className="delete-confirm"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? (
                  <>
                    <span className="modal-spinner" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 size={14} />
                    Delete User
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Users;
