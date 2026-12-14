import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
  Trophy,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Users,
  UserPlus,
  MapPin,
  CalendarDays,
  Shield,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  RefreshCw,
  User,
  Crown,
  ClipboardList,
} from "lucide-react";

import { ROLES, getStoredRole } from "../constants/roles";
import { tournamentAPI, teamAPI, playerAPI } from "../services/api";

import "./Tournament.css";

// ======================================================
// CONSTANTS
// ======================================================

const STEPS = [
  { id: 1, title: "Tournament", icon: Trophy },
  { id: 2, title: "Teams", icon: Shield },
  { id: 3, title: "Players", icon: UserPlus },
  { id: 4, title: "Review", icon: CheckCircle2 },
];

const FORMAT_OPTIONS = [
  { value: "T5", label: "T5", overs: 5 },
  { value: "T10", label: "T10", overs: 10 },
  { value: "T20", label: "T20", overs: 20 },
  { value: "T25", label: "T25", overs: 25 },
  { value: "T50", label: "T50", overs: 50 },
];

const EMPTY_TOURNAMENT = {
  name: "",
  shortName: "",
  format: "",
  location: "",
  startDate: "",
  endDate: "",
  organizer: "",
};

const createTeam = () => ({
  id: `temp-team-${Date.now()}-${Math.random()}`,
  name: "",
  captain: "",
  coach: "",
  players: [],
});

const createPlayer = () => ({
  id: `temp-player-${Date.now()}-${Math.random()}`,
  name: "",
  role: "BATSMAN",
});

// ======================================================
// HELPERS
// ======================================================

const normalizeTournament = (item) => ({
  ...item,

  id: item.id ?? item.tournamentId,

  name: item.name ?? item.tournamentName ?? "",

  shortName: item.shortName ?? "",
  format: item.format ?? "",
  location: item.location ?? "",
  startDate: item.startDate ?? "",
  endDate: item.endDate ?? "",
  organizer: item.organizer ?? "",
  teams: Array.isArray(item.teams) ? item.teams : [],
});

const normalizeTeam = (item) => {
  const tournamentObject =
    item.tournament && typeof item.tournament === "object"
      ? item.tournament
      : null;

  return {
    ...item,

    id: item.id ?? item.teamId,

    name: item.name ?? item.teamName ?? "",

    captain: item.captain ?? "",
    coach: item.coach ?? "",

    tournamentId:
      tournamentObject?.id ?? item.tournamentId ?? item.tournament_id ?? null,

    players: Array.isArray(item.players) ? item.players : [],
  };
};

const normalizePlayer = (player) => ({
  ...player,

  id: player.id ?? player.playerId,

  name: player.name ?? player.playerName ?? "",

  role: player.role ?? "BATSMAN",
});

const getFormatOvers = (format) => {
  return (
    FORMAT_OPTIONS.find(
      (item) => item.value === String(format || "").toUpperCase(),
    )?.overs ?? null
  );
};

const formatDate = (date) => {
  if (!date) return "-";

  try {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return date;
    }

    return parsedDate.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return date;
  }
};

const getErrorMessage = (err, fallback) => {
  const data = err?.response?.data;

  if (typeof data === "string") {
    return data;
  }

  return data?.message || data?.error || err?.message || fallback;
};

// Handles:
// response.data = []
// response.data = { data: [] }
// response.data = { content: [] }
// response.data = { items: [] }

const getResponseData = (response) => {
  let data = response?.data ?? response ?? [];

  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.data)) {
    return data.data;
  }

  if (Array.isArray(data?.content)) {
    return data.content;
  }

  if (Array.isArray(data?.items)) {
    return data.items;
  }

  if (data && typeof data === "object") {
    return data;
  }

  return [];
};

const isTemporaryId = (id, prefix) => {
  return typeof id === "string" && id.startsWith(prefix);
};

const isExistingRecord = (id, prefix) => {
  return (
    id !== null &&
    id !== undefined &&
    !isTemporaryId(id, prefix) &&
    Number.isFinite(Number(id))
  );
};

// ======================================================
// COMPONENT
// ======================================================

function Tournaments() {
  // ====================================================
  // ROLE PERMISSIONS
  // ====================================================

  const role = getStoredRole();

  const isAdmin = role === ROLES.ADMIN;

  const canViewTournaments = [
    ROLES.ADMIN,
    ROLES.ORGANIZER,
    ROLES.SCORER,
    ROLES.USER,
  ].includes(role);

  // Only ADMIN can manage tournaments.
  const canManageTournaments = isAdmin;

  // ====================================================
  // URL SEARCH
  // ====================================================

  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(() => searchParams.get("search") || "");

  useEffect(() => {
    setSearch(searchParams.get("search") || "");
  }, [searchParams]);

  const handleSearchChange = (value) => {
    setSearch(value);

    const params = new URLSearchParams(searchParams);

    if (value.trim()) {
      params.set("search", value);
    } else {
      params.delete("search");
    }

    setSearchParams(params, { replace: true });
  };

  const clearSearch = () => {
    const params = new URLSearchParams(searchParams);

    params.delete("search");

    setSearch("");
    setSearchParams(params, { replace: true });
  };

  // ====================================================
  // STATE
  // ====================================================

  const [tournaments, setTournaments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingTournament, setEditingTournament] = useState(null);

  const [step, setStep] = useState(1);

  const [form, setForm] = useState(EMPTY_TOURNAMENT);

  const [teams, setTeams] = useState([createTeam(), createTeam()]);

  const [activeTeam, setActiveTeam] = useState(0);

  const selectedOvers = getFormatOvers(form.format);

  // ====================================================
  // LOAD TOURNAMENTS
  // ====================================================

  const loadTournaments = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      if (!canViewTournaments) {
        setTournaments([]);
        return;
      }

      const response = await tournamentAPI.getAll();

      const tournamentData = getResponseData(response);

      if (!Array.isArray(tournamentData)) {
        throw new Error("Invalid tournament response from server.");
      }

      const normalized = await Promise.all(
        tournamentData.map(async (item) => {
          const tournament = normalizeTournament(item);

          try {
            const teamResponse = await teamAPI.getByTournament(tournament.id);

            const teamData = getResponseData(teamResponse);

            return {
              ...tournament,

              teams: Array.isArray(teamData)
                ? teamData.map((team) => ({
                    ...normalizeTeam(team),

                    players: Array.isArray(team.players)
                      ? team.players.map(normalizePlayer)
                      : [],
                  }))
                : [],
            };
          } catch (teamError) {
            console.error(
              `Unable to load teams for tournament ${tournament.id}:`,
              teamError,
            );

            // Keep teams from the tournament response
            // if the separate team API fails.
            return {
              ...tournament,

              teams: tournament.teams.map(normalizeTeam),
            };
          }
        }),
      );

      setTournaments(normalized);
    } catch (err) {
      console.error("LOAD TOURNAMENTS ERROR:", err);

      setError(getErrorMessage(err, "Unable to load tournaments."));
    } finally {
      setLoading(false);
    }
  }, [canViewTournaments]);

  useEffect(() => {
    loadTournaments();

    const refreshOnFocus = () => loadTournaments();

    window.addEventListener("focus", refreshOnFocus);

    return () => {
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [loadTournaments]);

  // ====================================================
  // FILTER
  // ====================================================

  const filteredTournaments = useMemo(() => {
    const value = search.trim().toLowerCase();

    if (!value) return tournaments;

    return tournaments.filter((tournament) => {
      const searchableValues = [
        tournament.name,
        tournament.shortName,
        tournament.location,
        tournament.format,
        tournament.organizer,
      ];

      return searchableValues
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(value);
    });
  }, [tournaments, search]);

  // ====================================================
  // MODAL RESET
  // ====================================================

  const resetModal = () => {
    setForm(EMPTY_TOURNAMENT);

    setTeams([createTeam(), createTeam()]);

    setActiveTeam(0);
    setStep(1);
    setEditingTournament(null);
    setError("");
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    resetModal();
  };

  // ====================================================
  // CREATE MODAL
  // ====================================================

  const openCreate = () => {
    if (!canManageTournaments) {
      setError("Only ADMIN can create tournaments.");
      return;
    }

    setError("");
    setSuccess("");

    resetModal();
    setShowModal(true);
  };

  // ====================================================
  // EDIT
  // ====================================================

  const openEdit = async (tournament) => {
    if (!canManageTournaments) {
      setError("Only ADMIN can edit tournaments.");
      return;
    }

    try {
      setError("");
      setSuccess("");

      const teamResponse = await teamAPI.getByTournament(tournament.id);

      const teamData = getResponseData(teamResponse);

      const loadedTeams = Array.isArray(teamData)
        ? teamData.map((team) => ({
            ...normalizeTeam(team),

            players: Array.isArray(team.players)
              ? team.players.map(normalizePlayer)
              : [],
          }))
        : [];

      setEditingTournament(tournament);

      setForm({
        name: tournament.name || "",
        shortName: tournament.shortName || "",
        format: tournament.format || "",
        location: tournament.location || "",
        startDate: tournament.startDate || "",
        endDate: tournament.endDate || "",
        organizer: tournament.organizer || "",
      });

      setTeams(loadedTeams.length ? loadedTeams : [createTeam(), createTeam()]);

      setActiveTeam(0);
      setStep(1);
      setShowModal(true);
    } catch (err) {
      console.error("LOAD TOURNAMENT EDIT ERROR:", err);

      setError(getErrorMessage(err, "Unable to load tournament teams."));
    }
  };

  // ====================================================
  // FORM
  // ====================================================

  const updateForm = (field, value) => {
    if (!canManageTournaments) return;

    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const updateTeam = (index, field, value) => {
    if (!canManageTournaments) return;

    setTeams((previous) =>
      previous.map((team, teamIndex) =>
        teamIndex === index
          ? {
              ...team,
              [field]: value,
            }
          : team,
      ),
    );
  };

  const addTeam = () => {
    if (!canManageTournaments) return;

    const newIndex = teams.length;

    setTeams((previous) => [...previous, createTeam()]);

    setActiveTeam(newIndex);
    setError("");
  };

  const removeTeam = (index) => {
    if (!canManageTournaments) return;

    if (teams.length <= 2) {
      setError("A tournament must have at least 2 teams.");
      return;
    }

    setTeams((previous) =>
      previous.filter((_, teamIndex) => teamIndex !== index),
    );

    setActiveTeam((previous) =>
      Math.max(0, Math.min(previous, teams.length - 2)),
    );

    setError("");
  };

  // ====================================================
  // PLAYERS
  // ====================================================

  const addPlayer = (teamIndex) => {
    if (!canManageTournaments) return;

    setTeams((previous) =>
      previous.map((team, index) =>
        index === teamIndex
          ? {
              ...team,
              players: [...(team.players || []), createPlayer()],
            }
          : team,
      ),
    );
  };

  const updatePlayer = (teamIndex, playerIndex, field, value) => {
    if (!canManageTournaments) return;

    setTeams((previous) =>
      previous.map((team, index) => {
        if (index !== teamIndex) return team;

        return {
          ...team,

          players: (team.players || []).map((player, pIndex) =>
            pIndex === playerIndex
              ? {
                  ...player,
                  [field]: value,
                }
              : player,
          ),
        };
      }),
    );
  };

  const removePlayer = (teamIndex, playerIndex) => {
    if (!canManageTournaments) return;

    setTeams((previous) =>
      previous.map((team, index) =>
        index === teamIndex
          ? {
              ...team,

              players: team.players.filter(
                (_, pIndex) => pIndex !== playerIndex,
              ),
            }
          : team,
      ),
    );
  };

  // ====================================================
  // VALIDATION
  // ====================================================

  const validateStep = () => {
    if (!canManageTournaments) return false;

    setError("");

    if (step === 1) {
      if (!form.name.trim()) {
        setError("Tournament name is required.");
        return false;
      }

      if (!form.shortName.trim()) {
        setError("Short name is required.");
        return false;
      }

      if (!form.format || !getFormatOvers(form.format)) {
        setError("Please select a valid tournament format.");
        return false;
      }

      if (!form.location.trim()) {
        setError("Location is required.");
        return false;
      }

      if (!form.startDate) {
        setError("Start date is required.");
        return false;
      }

      if (form.endDate && form.endDate < form.startDate) {
        setError("End date cannot be before start date.");
        return false;
      }

      return true;
    }

    if (step === 2) {
      if (teams.length < 2) {
        setError("Add at least 2 teams.");
        return false;
      }

      for (let i = 0; i < teams.length; i++) {
        if (!teams[i].name.trim()) {
          setError(`Team ${i + 1} name is required.`);
          setActiveTeam(i);
          return false;
        }
      }

      return true;
    }

    if (step === 3) {
      for (let i = 0; i < teams.length; i++) {
        const players = teams[i].players || [];

        for (let j = 0; j < players.length; j++) {
          if (!players[j].name.trim()) {
            setError(`Player ${j + 1} in ${teams[i].name} needs a name.`);

            setActiveTeam(i);
            return false;
          }
        }
      }

      return true;
    }

    return true;
  };

  const nextStep = () => {
    if (!canManageTournaments) return;

    if (!validateStep()) return;

    setStep((previous) => Math.min(4, previous + 1));
  };

  const previousStep = () => {
    if (!canManageTournaments) return;

    setError("");

    setStep((previous) => Math.max(1, previous - 1));
  };

  // ====================================================
  // PAYLOADS
  // ====================================================

  const getTournamentPayload = () => ({
    tournamentName: form.name.trim(),
    shortName: form.shortName.trim(),
    format: form.format,
    location: form.location.trim(),
    startDate: form.startDate,
    endDate: form.endDate || null,
    organizer: form.organizer.trim() || null,
  });

  const getTeamPayload = (team, tournamentId) => ({
    teamName: team.name.trim(),
    captain: team.captain?.trim() || null,
    coach: team.coach?.trim() || null,
    tournamentId: Number(tournamentId),
  });

  const getPlayerPayload = (player, teamId) => ({
    name: player.name.trim(),
    role: player.role || "BATSMAN",
    teamId: Number(teamId),
  });

  // ====================================================
  // CREATE TOURNAMENT
  // ====================================================

  const handleCreate = async () => {
    if (!canManageTournaments) {
      setError("Only ADMIN can create tournaments.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      // 1. Create tournament.

      const tournamentResponse = await tournamentAPI.create(
        getTournamentPayload(),
      );

      const createdTournament = getResponseData(tournamentResponse);

      const tournamentId = Number(createdTournament?.id);

      if (!Number.isFinite(tournamentId) || tournamentId <= 0) {
        throw new Error("Tournament created but ID was not returned.");
      }

      // 2. Create teams.

      for (const team of teams) {
        const teamResponse = await teamAPI.create(
          getTeamPayload(team, tournamentId),
        );

        const createdTeam = getResponseData(teamResponse);

        const teamId = Number(createdTeam?.id);

        if (!Number.isFinite(teamId) || teamId <= 0) {
          throw new Error(
            `Team "${team.name}" created but ID was not returned.`,
          );
        }

        // 3. Create players.

        for (const player of team.players || []) {
          if (!player.name?.trim()) continue;

          await playerAPI.create(getPlayerPayload(player, teamId));
        }
      }

      // 4. Refresh list.

      await loadTournaments();

      setShowModal(false);
      resetModal();

      setSuccess("Tournament, teams and players created successfully.");
    } catch (err) {
      console.error("CREATE TOURNAMENT ERROR:", err);

      setError(getErrorMessage(err, "Unable to create tournament."));
    } finally {
      setSaving(false);
    }
  };

  // ====================================================
  // UPDATE TOURNAMENT
  // ====================================================

  const handleUpdate = async () => {
    if (!canManageTournaments) {
      setError("Only ADMIN can update tournaments.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const tournamentId = Number(editingTournament?.id);

      if (!Number.isFinite(tournamentId) || tournamentId <= 0) {
        throw new Error("Invalid tournament ID.");
      }

      // 1. Update tournament.

      await tournamentAPI.update(tournamentId, getTournamentPayload());

      // 2. Update or create teams.

      for (const team of teams) {
        let teamId;

        if (isExistingRecord(team.id, "temp-team")) {
          teamId = Number(team.id);

          await teamAPI.update(teamId, getTeamPayload(team, tournamentId));
        } else {
          const response = await teamAPI.create(
            getTeamPayload(team, tournamentId),
          );

          const createdTeam = getResponseData(response);

          teamId = Number(createdTeam?.id);
        }

        if (!Number.isFinite(teamId) || teamId <= 0) {
          throw new Error(`Unable to save team "${team.name}".`);
        }

        // 3. Update or create players.

        for (const player of team.players || []) {
          if (!player.name?.trim()) continue;

          const playerPayload = getPlayerPayload(player, teamId);

          if (isExistingRecord(player.id, "temp-player")) {
            await playerAPI.update(Number(player.id), playerPayload);
          } else {
            await playerAPI.create(playerPayload);
          }
        }
      }

      await loadTournaments();

      setShowModal(false);
      resetModal();

      setSuccess("Tournament updated successfully.");
    } catch (err) {
      console.error("UPDATE TOURNAMENT ERROR:", err);

      setError(getErrorMessage(err, "Unable to update tournament."));
    } finally {
      setSaving(false);
    }
  };

  // ====================================================
  // SAVE
  // ====================================================

  const handleSave = async () => {
    if (!canManageTournaments) {
      setError("Only ADMIN can save tournament changes.");
      return;
    }

    if (step !== 4) {
      if (!validateStep()) return;

      setStep(4);
      return;
    }

    if (
      !form.name.trim() ||
      !form.shortName.trim() ||
      !form.location.trim() ||
      !form.startDate ||
      !form.format ||
      !getFormatOvers(form.format)
    ) {
      setStep(1);
      setError("Complete all required tournament details.");
      return;
    }

    if (form.endDate && form.endDate < form.startDate) {
      setStep(1);
      setError("End date cannot be before start date.");
      return;
    }

    if (teams.length < 2 || teams.some((team) => !team.name.trim())) {
      setStep(2);
      setError("Please enter names for all teams.");
      return;
    }

    const invalidPlayerTeam = teams.find((team) =>
      (team.players || []).some((player) => !player.name.trim()),
    );

    if (invalidPlayerTeam) {
      setStep(3);
      setError(`Please complete player names for ${invalidPlayerTeam.name}.`);
      return;
    }

    if (editingTournament) {
      await handleUpdate();
    } else {
      await handleCreate();
    }
  };

  // ====================================================
  // DELETE
  // ====================================================

  const handleDelete = async (id) => {
    if (!canManageTournaments) {
      setError("Only ADMIN can delete tournaments.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this tournament?",
    );

    if (!confirmed) return;

    try {
      setDeleting(id);
      setError("");
      setSuccess("");

      await tournamentAPI.delete(id);

      setTournaments((previous) =>
        previous.filter((tournament) => String(tournament.id) !== String(id)),
      );

      setSuccess("Tournament deleted successfully.");
    } catch (err) {
      console.error("DELETE TOURNAMENT ERROR:", err);

      setError(getErrorMessage(err, "Unable to delete tournament."));
    } finally {
      setDeleting(null);
    }
  };

  // ====================================================
  // STATS
  // ====================================================

  const totalTeams = tournaments.reduce(
    (sum, tournament) => sum + (tournament.teams?.length || 0),
    0,
  );

  const totalPlayers = tournaments.reduce(
    (sum, tournament) =>
      sum +
      (tournament.teams || []).reduce(
        (teamSum, team) => teamSum + (team.players?.length || 0),
        0,
      ),
    0,
  );

  const totalFormats = new Set(
    tournaments.map((tournament) => tournament.format).filter(Boolean),
  ).size;

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="tournaments-page">
      {/* HEADER */}

      <div className="tournaments-header">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            CRICKET MANAGEMENT
          </div>

          <h1>
            Tournaments<span>.</span>
          </h1>

          <p>
            {isAdmin
              ? "Create, manage and organize your cricket tournaments."
              : "View your assigned cricket tournaments, teams and players."}
          </p>
        </div>

        {canManageTournaments && (
          <button
            className="create-tournament-btn"
            onClick={openCreate}
            type="button"
          >
            <Plus size={19} />
            Create Tournament
          </button>
        )}
      </div>

      {/* ROLE INFORMATION */}

      {!isAdmin && (
        <div className="alert-box">
          <Shield size={19} />

          <span>
            {role === ROLES.ORGANIZER
              ? "ORGANIZER: You can view only your assigned tournaments. Tournament management is restricted to ADMIN."
              : role === ROLES.SCORER
                ? "SCORER: You can view only your assigned tournaments. Tournament management is restricted to ADMIN."
                : "You have read-only access to tournaments."}
          </span>
        </div>
      )}

      {/* ALERTS */}

      {error && (
        <div className="alert-box error">
          <AlertCircle size={19} />

          <span>{String(error)}</span>

          <button onClick={() => setError("")} type="button">
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="alert-box success">
          <CheckCircle2 size={19} />

          <span>{success}</span>

          <button onClick={() => setSuccess("")} type="button">
            <X size={17} />
          </button>
        </div>
      )}

      {/* STATS */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">
            <Trophy size={22} />
          </div>

          <div>
            <span>Total Tournaments</span>
            <strong>{tournaments.length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <Shield size={22} />
          </div>

          <div>
            <span>Total Teams</span>
            <strong>{totalTeams}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <Users size={22} />
          </div>

          <div>
            <span>Total Players</span>
            <strong>{totalPlayers}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <ClipboardList size={22} />
          </div>

          <div>
            <span>Formats</span>
            <strong>{totalFormats}</strong>
          </div>
        </div>
      </div>

      {/* TOOLBAR */}

      <div className="tournament-toolbar">
        <div className="search-box">
          <Search size={19} />

          <input
            type="text"
            placeholder="Search tournaments..."
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
          />

          {search && (
            <button
              onClick={clearSearch}
              type="button"
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <button
          className="refresh-btn"
          onClick={loadTournaments}
          disabled={loading}
          type="button"
        >
          <RefreshCw size={17} className={loading ? "spin" : ""} />
          Refresh
        </button>
      </div>

      {/* CONTENT */}

      {loading ? (
        <div className="loading-state">
          <Loader2 size={38} className="spin" />
          <p>Loading tournaments...</p>
        </div>
      ) : filteredTournaments.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Trophy size={34} />
          </div>

          <h2>{search ? "No tournaments found" : "No tournaments assigned"}</h2>

          <p>
            {search
              ? "Try another search term."
              : isAdmin
                ? "Create your first tournament to get started."
                : "No tournaments are currently assigned to your account."}
          </p>

          {!search && canManageTournaments && (
            <button
              className="create-tournament-btn"
              onClick={openCreate}
              type="button"
            >
              <Plus size={18} />
              Create Tournament
            </button>
          )}
        </div>
      ) : (
        <div className="tournament-grid">
          {filteredTournaments.map((tournament) => (
            <div className="tournament-card" key={tournament.id}>
              <div className="card-glow" />

              <div className="card-top">
                <div className="trophy-box">
                  <Trophy size={23} />
                </div>

                {canManageTournaments && (
                  <div className="card-actions">
                    <button
                      onClick={() => openEdit(tournament)}
                      title="Edit"
                      type="button"
                    >
                      <Pencil size={17} />
                    </button>

                    <button
                      className="delete-action"
                      onClick={() => handleDelete(tournament.id)}
                      disabled={deleting === tournament.id}
                      title="Delete"
                      type="button"
                    >
                      {deleting === tournament.id ? (
                        <Loader2 size={17} className="spin" />
                      ) : (
                        <Trash2 size={17} />
                      )}
                    </button>
                  </div>
                )}
              </div>

              <div className="tournament-title">
                <h2>{tournament.name}</h2>
                <span>{tournament.shortName}</span>
              </div>

              <div className="tournament-meta">
                <div>
                  <MapPin size={16} />
                  {tournament.location || "Location not set"}
                </div>

                <div>
                  <CalendarDays size={16} />
                  {formatDate(tournament.startDate)}
                </div>
              </div>

              <div className="card-divider" />

              <div className="card-footer">
                <div className="format-pill">
                  {tournament.format || "Format not set"}

                  {getFormatOvers(tournament.format) !== null &&
                    ` • ${getFormatOvers(tournament.format)} Overs`}
                </div>

                <div className="team-count">
                  <Users size={16} />

                  <strong>{tournament.teams?.length || 0}</strong>

                  <span>Teams</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ADMIN CREATE / EDIT MODAL */}

      {canManageTournaments && showModal && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              closeModal();
            }
          }}
        >
          <div className="tournament-modal">
            {/* MODAL HEADER */}

            <div className="modal-header">
              <div>
                <div className="modal-kicker">
                  {editingTournament ? "EDIT TOURNAMENT" : "NEW TOURNAMENT"}
                </div>

                <h2>
                  {editingTournament
                    ? "Update Tournament"
                    : "Create Tournament"}
                </h2>

                <p>Build your tournament, teams and players.</p>
              </div>

              <button
                className="modal-close"
                onClick={closeModal}
                disabled={saving}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            {/* STEPPER */}

            <div className="stepper">
              {STEPS.map((item, index) => {
                const Icon = item.icon;

                const active = step === item.id;
                const completed = step > item.id;

                return (
                  <React.Fragment key={item.id}>
                    <button
                      type="button"
                      className={`step-item ${active ? "active" : ""} ${
                        completed ? "completed" : ""
                      }`}
                      disabled={saving || item.id >= step}
                      onClick={() => {
                        if (item.id < step) {
                          setError("");
                          setStep(item.id);
                        }
                      }}
                    >
                      <div className="step-circle">
                        {completed ? (
                          <CheckCircle2 size={18} />
                        ) : (
                          <Icon size={18} />
                        )}
                      </div>

                      <span>{item.title}</span>
                    </button>

                    {index < STEPS.length - 1 && (
                      <div
                        className={`step-line ${
                          step > item.id ? "filled" : ""
                        }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* MODAL ERROR */}

            {error && (
              <div className="modal-error">
                <AlertCircle size={18} />
                {String(error)}
              </div>
            )}

            {/* MODAL CONTENT */}

            <div className="modal-content">
              {/* STEP 1: TOURNAMENT */}

              {step === 1 && (
                <div className="form-section">
                  <div className="section-heading">
                    <div className="section-icon">
                      <Trophy size={20} />
                    </div>

                    <div>
                      <h3>Tournament Details</h3>
                      <p>Enter the basic tournament information.</p>
                    </div>
                  </div>

                  <div className="form-grid">
                    <div className="field full">
                      <label>Tournament Name *</label>

                      <input
                        value={form.name}
                        onChange={(event) =>
                          updateForm("name", event.target.value)
                        }
                        placeholder="e.g. Nashik Premier League"
                      />
                    </div>

                    <div className="field">
                      <label>Short Name *</label>

                      <input
                        value={form.shortName}
                        onChange={(event) =>
                          updateForm("shortName", event.target.value)
                        }
                        placeholder="e.g. NPL"
                      />
                    </div>

                    <div className="field">
                      <label>Tournament Format *</label>

                      <select
                        value={form.format}
                        onChange={(event) =>
                          updateForm("format", event.target.value)
                        }
                        required
                      >
                        <option value="">Select Match Format</option>

                        {FORMAT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label} - {option.overs} Overs
                          </option>
                        ))}
                      </select>
                    </div>

                    {selectedOvers && (
                      <div className="field full">
                        <div className="format-preview">
                          <div>
                            <span>Selected Match Format</span>
                            <strong>{form.format}</strong>
                          </div>

                          <div>
                            <span>Overs Per Innings</span>
                            <strong>{selectedOvers} Overs</strong>
                          </div>

                          <div className="format-preview-icon">
                            <CheckCircle2 size={22} />
                          </div>
                        </div>

                        <small className="field-hint">
                          All matches in this tournament will use{" "}
                          {selectedOvers} overs per innings.
                        </small>
                      </div>
                    )}

                    <div className="field">
                      <label>Location *</label>

                      <input
                        value={form.location}
                        onChange={(event) =>
                          updateForm("location", event.target.value)
                        }
                        placeholder="e.g. Nashik"
                      />
                    </div>

                    <div className="field">
                      <label>Organizer</label>

                      <input
                        value={form.organizer}
                        onChange={(event) =>
                          updateForm("organizer", event.target.value)
                        }
                        placeholder="Organizer name"
                      />
                    </div>

                    <div className="field">
                      <label>Start Date *</label>

                      <input
                        type="date"
                        value={form.startDate}
                        onChange={(event) =>
                          updateForm("startDate", event.target.value)
                        }
                      />
                    </div>

                    <div className="field">
                      <label>End Date</label>

                      <input
                        type="date"
                        min={form.startDate || undefined}
                        value={form.endDate}
                        onChange={(event) =>
                          updateForm("endDate", event.target.value)
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: TEAMS */}

              {step === 2 && (
                <div className="form-section">
                  <div className="section-heading-row">
                    <div className="section-heading">
                      <div className="section-icon">
                        <Shield size={20} />
                      </div>

                      <div>
                        <h3>Tournament Teams</h3>
                        <p>Add all teams participating.</p>
                      </div>
                    </div>

                    <button
                      className="small-add-btn"
                      onClick={addTeam}
                      type="button"
                    >
                      <Plus size={17} />
                      Add Team
                    </button>
                  </div>

                  <div className="team-tabs">
                    {teams.map((team, index) => (
                      <button
                        key={team.id}
                        type="button"
                        className={activeTeam === index ? "selected" : ""}
                        onClick={() => setActiveTeam(index)}
                      >
                        <span>{index + 1}</span>

                        {team.name || `Team ${index + 1}`}
                      </button>
                    ))}
                  </div>

                  {teams[activeTeam] && (
                    <div className="team-editor">
                      <div className="team-editor-header">
                        <div className="team-avatar">
                          <Shield size={25} />
                        </div>

                        <div>
                          <span>TEAM {activeTeam + 1}</span>

                          <h3>{teams[activeTeam].name || "New Team"}</h3>
                        </div>

                        {teams.length > 2 && (
                          <button
                            className="remove-team-btn"
                            onClick={() => removeTeam(activeTeam)}
                            type="button"
                          >
                            <Trash2 size={17} />
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="form-grid">
                        <div className="field full">
                          <label>Team Name *</label>

                          <input
                            value={teams[activeTeam].name}
                            onChange={(event) =>
                              updateTeam(activeTeam, "name", event.target.value)
                            }
                            placeholder="e.g. Mumbai Warriors"
                          />
                        </div>

                        <div className="field">
                          <label>Captain</label>

                          <div className="input-icon">
                            <Crown size={17} />

                            <input
                              value={teams[activeTeam].captain}
                              onChange={(event) =>
                                updateTeam(
                                  activeTeam,
                                  "captain",
                                  event.target.value,
                                )
                              }
                              placeholder="Captain name"
                            />
                          </div>
                        </div>

                        <div className="field">
                          <label>Coach</label>

                          <div className="input-icon">
                            <User size={17} />

                            <input
                              value={teams[activeTeam].coach}
                              onChange={(event) =>
                                updateTeam(
                                  activeTeam,
                                  "coach",
                                  event.target.value,
                                )
                              }
                              placeholder="Coach name"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: PLAYERS */}

              {step === 3 && (
                <div className="form-section">
                  <div className="section-heading-row">
                    <div className="section-heading">
                      <div className="section-icon">
                        <Users size={20} />
                      </div>

                      <div>
                        <h3>Players</h3>
                        <p>Add players to each tournament team.</p>
                      </div>
                    </div>
                  </div>

                  <div className="player-team-list">
                    {teams.map((team, teamIndex) => (
                      <div className="player-team-card" key={team.id}>
                        <div className="player-team-header">
                          <div className="player-team-info">
                            <div className="mini-team-icon">
                              <Shield size={18} />
                            </div>

                            <div>
                              <h3>{team.name || `Team ${teamIndex + 1}`}</h3>

                              <span>{team.players?.length || 0} players</span>
                            </div>
                          </div>

                          <button
                            className="small-add-btn"
                            onClick={() => addPlayer(teamIndex)}
                            type="button"
                          >
                            <Plus size={16} />
                            Add Player
                          </button>
                        </div>

                        {team.players?.length > 0 ? (
                          <div className="players-list">
                            {team.players.map((player, playerIndex) => (
                              <div className="player-row" key={player.id}>
                                <div className="player-number">
                                  {playerIndex + 1}
                                </div>

                                <input
                                  value={player.name}
                                  onChange={(event) =>
                                    updatePlayer(
                                      teamIndex,
                                      playerIndex,
                                      "name",
                                      event.target.value,
                                    )
                                  }
                                  placeholder="Player name"
                                />

                                <select
                                  value={player.role}
                                  onChange={(event) =>
                                    updatePlayer(
                                      teamIndex,
                                      playerIndex,
                                      "role",
                                      event.target.value,
                                    )
                                  }
                                >
                                  <option value="BATSMAN">Batsman</option>

                                  <option value="BOWLER">Bowler</option>

                                  <option value="ALL_ROUNDER">
                                    All Rounder
                                  </option>

                                  <option value="WICKET_KEEPER">
                                    Wicket Keeper
                                  </option>
                                </select>

                                <button
                                  onClick={() =>
                                    removePlayer(teamIndex, playerIndex)
                                  }
                                  title="Remove player"
                                  type="button"
                                >
                                  <X size={17} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="no-players">
                            <UserPlus size={25} />
                            <span>No players added yet</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 4: REVIEW */}

              {step === 4 && (
                <div className="form-section">
                  <div className="review-hero">
                    <div className="review-icon">
                      <CheckCircle2 size={34} />
                    </div>

                    <div>
                      <h3>
                        Ready to {editingTournament ? "update" : "create"}
                      </h3>

                      <p>Review everything before saving.</p>
                    </div>
                  </div>

                  <div className="review-card">
                    <div className="review-title">
                      <Trophy size={19} />
                      <span>Tournament</span>
                    </div>

                    <h2>{form.name}</h2>

                    <div className="review-meta">
                      <span>{form.shortName}</span>
                      <span>{form.location}</span>
                    </div>

                    <div className="review-format">
                      <div>
                        <span>Format</span>
                        <strong>{form.format}</strong>
                      </div>

                      <div>
                        <span>Overs per innings</span>
                        <strong>{selectedOvers ?? "-"} Overs</strong>
                      </div>

                      <div>
                        <span>Start date</span>
                        <strong>{formatDate(form.startDate)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="review-stats">
                    <div>
                      <Shield size={20} />
                      <strong>{teams.length}</strong>
                      <span>Teams</span>
                    </div>

                    <div>
                      <Users size={20} />

                      <strong>
                        {teams.reduce(
                          (sum, team) => sum + (team.players || []).length,
                          0,
                        )}
                      </strong>

                      <span>Players</span>
                    </div>
                  </div>

                  <div className="review-teams">
                    {teams.map((team, index) => (
                      <div className="review-team" key={team.id}>
                        <div className="review-team-number">{index + 1}</div>

                        <div>
                          <strong>{team.name || "Unnamed Team"}</strong>

                          <span>{team.captain || "Captain not set"}</span>
                        </div>

                        <small>{team.players?.length || 0} players</small>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* MODAL FOOTER */}

            <div className="modal-footer">
              <button
                className="secondary-btn"
                onClick={step === 1 ? closeModal : previousStep}
                disabled={saving}
                type="button"
              >
                <ChevronLeft size={18} />

                {step === 1 ? "Cancel" : "Back"}
              </button>

              {step < 4 ? (
                <button
                  className="primary-btn"
                  onClick={nextStep}
                  disabled={saving}
                  type="button"
                >
                  Continue
                  <ChevronRight size={18} />
                </button>
              ) : (
                <button
                  className="primary-btn save-btn"
                  onClick={handleSave}
                  disabled={saving}
                  type="button"
                >
                  {saving ? (
                    <>
                      <Loader2 size={18} className="spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={18} />

                      {editingTournament
                        ? "Update Tournament"
                        : "Create Tournament"}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Tournaments;
