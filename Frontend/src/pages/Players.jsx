
import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
  Search,
  Plus,
  Users,
  Target,
  Activity,
  MoreVertical,
  Pencil,
  Trash2,
  Eye,
  X,
  ChevronDown,
  MapPin,
  Shield,
  RefreshCw,
  UserRound,
  Trophy,
  CheckCircle2,
  AlertCircle,
  CalendarDays,
  Award,
  Clock,
} from "lucide-react";

import "./Player.css";

import { playerAPI } from "../services/api";
import { ROLES, canManageCricket, getStoredRole } from "../constants/roles";

const EMPTY_FORM = {
  name: "",
  team: "",
  role: "",
  battingStyle: "Right Hand",
  bowlingStyle: "",
  city: "",
};

const PLAYER_ROLES = ["Batter", "Bowler", "All-Rounder", "Wicket-Keeper"];

const BOWLING_STYLES = [
  "Right Arm Fast",
  "Left Arm Fast",
  "Right Arm Medium",
  "Left Arm Medium",
  "Right Arm Spin",
  "Left Arm Spin",
];

// =========================================================
// RESPONSE HELPERS
// =========================================================

function getRecords(response) {
  const data = response?.data;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.content)) return data.content;
  if (Array.isArray(response)) return response;

  return [];
}

function getStatsData(response) {
  const data = response?.data;

  if (data?.data && typeof data.data === "object") {
    return data.data;
  }

  return data || {};
}

function getProfileData(response) {
  const data = response?.data;

  if (data?.data && typeof data.data === "object") {
    return data.data;
  }

  return data || {};
}

function getTeamName(team) {
  if (!team) return "";
  if (typeof team === "string") return team;

  return (
    team.teamName ||
    team.name ||
    team.shortName ||
    team.team_name ||
    ""
  );
}

function getTeamId(team) {
  if (!team || typeof team !== "object") return "";

  return team.id || team.teamId || "";
}

function normalizeTeams(records) {
  return records
    .map((team, index) => {
      if (typeof team === "string") {
        return {
          id: team,
          name: team,
          shortName: team.substring(0, 3).toUpperCase(),
        };
      }

      const name = getTeamName(team);

      if (!name) return null;

      return {
        id: getTeamId(team) || name || index,
        name,
        shortName: team.shortName || name.substring(0, 3).toUpperCase(),
      };
    })
    .filter(Boolean);
}

function normalizePlayer(player) {
  if (!player) return null;

  const team =
    getTeamName(player.team) ||
    player.teamName ||
    player.team_name ||
    "";

  return {
    ...player,
    id: player.id ?? player.playerId,
    name: player.name || player.playerName || player.fullName || "",
    team,
    teamId: player.teamId || player.team?.id || "",
    role: String(player.role || player.playerRole || "Batter").trim(),
    battingStyle:
      player.battingStyle || player.batting_style || "Right Hand",
    bowlingStyle:
      player.bowlingStyle || player.bowling_style || "",
    city: player.city || player.location || "",
    matches: Number(
      player.matches ?? player.matchesPlayed ?? player.matchCount ?? 0,
    ),
    runs: Number(player.runs ?? player.totalRuns ?? 0),
    wickets: Number(player.wickets ?? player.totalWickets ?? 0),
    status: String(player.status || "ACTIVE").toUpperCase(),
  };
}

function getRoleClass(role) {
  const normalized = String(role || "")
    .toLowerCase()
    .replace(/[\s_-]/g, "");

  if (normalized === "allrounder" || normalized === "allround") {
    return "role-all-rounder";
  }

  if (
    normalized === "wicketkeeper" ||
    normalized === "keeper" ||
    normalized === "wk"
  ) {
    return "role-wicket-keeper";
  }

  if (normalized === "bowler") return "role-bowler";

  return "role-batter";
}

function getRoleIcon(role) {
  const normalized = String(role || "").toLowerCase();

  if (normalized.includes("bowler")) return <Target size={14} />;

  if (normalized.includes("all") || normalized.includes("round")) {
    return <Activity size={14} />;
  }

  if (normalized.includes("keeper") || normalized.includes("wicket")) {
    return <Shield size={14} />;
  }

  return <Trophy size={14} />;
}

function getInitials(name) {
  if (!name) return "PL";

  return name
    .trim()
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getErrorMessage(err, fallback) {
  return (
    err?.response?.data?.message ||
    err?.response?.data?.error ||
    (typeof err?.response?.data === "string"
      ? err.response.data
      : null) ||
    fallback
  );
}

function numberValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatOvers(value, legalBalls) {
  if (value !== undefined && value !== null && value !== "") {
    return String(value);
  }

  const balls = numberValue(legalBalls);

  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function formatDate(value) {
  if (!value) return "Date not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function normalizeProfileMatch(match) {
  const batting = match?.batting || {};
  const bowling = match?.bowling || {};

  const legalBalls =
    bowling.legalBalls ??
    bowling.balls ??
    match?.legalBallsBowled ??
    0;

  return {
    ...match,
    matchId: match.matchId ?? match.id,
    matchName:
      match.matchName ||
      match.name ||
      [match.teamA, match.teamB].filter(Boolean).join(" vs ") ||
      "Cricket Match",
    matchDate: match.matchDate || match.date,
    venue: match.venue || "",
    opponentTeam:
      match.opponentTeam ||
      match.opponent ||
      "Unknown Opponent",
    batting: {
      ...batting,
      runs: numberValue(batting.runs ?? match.battingRuns),
      balls: numberValue(batting.balls ?? match.ballsFaced),
      fours: numberValue(batting.fours ?? match.fours),
      sixes: numberValue(batting.sixes ?? match.sixes),
    },
    bowling: {
      ...bowling,
      overs: formatOvers(bowling.overs, legalBalls),
      legalBalls: numberValue(legalBalls),
      runs: numberValue(
        bowling.runs ??
          bowling.runsConceded ??
          match.runsConceded,
      ),
      wickets: numberValue(
        bowling.wickets ?? match.bowlingWickets,
      ),
    },
    appearedAs: Array.isArray(match.appearedAs)
      ? match.appearedAs
      : [],
  };
}

function normalizeOpponent(opponent) {
  return {
    ...opponent,
    opponentTeam:
      opponent.opponentTeam ||
      opponent.teamName ||
      opponent.opponent ||
      "Unknown Opponent",
    matches: numberValue(opponent.matches),
    runs: numberValue(opponent.runs),
    wickets: numberValue(opponent.wickets),
  };
}

// =========================================================
// MAIN COMPONENT
// =========================================================

function Players() {
  const role = getStoredRole();

  const canCreate = canManageCricket(role);
  const canEdit = canManageCricket(role);
  const canDelete = role === ROLES.ADMIN;

  // =========================================================
  // URL SEARCH PARAMETER
  // =========================================================

  const [searchParams, setSearchParams] = useSearchParams();

  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);

  const [stats, setStats] = useState({
    players: 0,
    runs: 0,
    wickets: 0,
    active: 0,
  });

  // Initialize search from URL
  const [search, setSearch] = useState(
    () => searchParams.get("search") || "",
  );

  const [teamFilter, setTeamFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [menuOpen, setMenuOpen] = useState(null);

  const [form, setForm] = useState({ ...EMPTY_FORM });

  // Player performance profile state
  const [profilePlayer, setProfilePlayer] = useState(null);
  const [profileData, setProfileData] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");

  // =========================================================
  // URL SEARCH SYNCHRONIZATION
  // =========================================================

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

  // =========================================================
  // LOAD DATA
  // =========================================================

  const loadPlayers = async () => {
    try {
      const response = await playerAPI.getAll();

      setPlayers(
        getRecords(response)
          .map(normalizePlayer)
          .filter(Boolean),
      );
    } catch (err) {
      console.error("Failed to load players:", err);

      throw new Error(
        getErrorMessage(err, "Unable to load players from server."),
      );
    }
  };

  const loadStats = async () => {
    try {
      const response = await playerAPI.getStats();
      const data = getStatsData(response);

      setStats({
        players: numberValue(data.players ?? data.totalPlayers),
        runs: numberValue(data.runs ?? data.totalRuns),
        wickets: numberValue(data.wickets ?? data.totalWickets),
        active: numberValue(data.active ?? data.activePlayers),
      });
    } catch (err) {
      console.error("Failed to load player statistics:", err);
    }
  };

  const loadTeams = async () => {
    try {
      const response = await playerAPI.getTeams();

      setTeams(normalizeTeams(getRecords(response)));
    } catch (err) {
      console.error("Failed to load teams:", err);
      setTeams([]);
    }
  };

  const loadAllData = async () => {
    try {
      setLoading(true);
      setError("");

      await Promise.all([
        loadPlayers(),
        loadStats(),
        loadTeams(),
      ]);
    } catch (err) {
      console.error("Failed to load player data:", err);

      setError(err?.message || "Unable to load player data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();

    const refreshOnFocus = () => loadAllData();

    window.addEventListener("focus", refreshOnFocus);

    return () => {
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = () => setMenuOpen(null);

    if (menuOpen !== null) {
      document.addEventListener("click", handleClickOutside);
    }

    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [menuOpen]);

  // =========================================================
  // FILTER PLAYERS
  // =========================================================

  const filteredPlayers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return players.filter((player) => {
      const matchesSearch =
        !query ||
        String(player.name || "").toLowerCase().includes(query) ||
        String(player.team || "").toLowerCase().includes(query) ||
        String(player.city || "").toLowerCase().includes(query) ||
        String(player.role || "").toLowerCase().includes(query);

      const matchesTeam =
        teamFilter === "ALL" ||
        String(player.team || "").toLowerCase() ===
          teamFilter.toLowerCase();

      const matchesRole =
        roleFilter === "ALL" ||
        String(player.role || "").toLowerCase() ===
          roleFilter.toLowerCase();

      return matchesSearch && matchesTeam && matchesRole;
    });
  }, [players, search, teamFilter, roleFilter]);

  // =========================================================
  // GROUP PLAYERS BY TEAM
  // =========================================================

  const teamWisePlayers = useMemo(() => {
    const grouped = {};

    filteredPlayers.forEach((player) => {
      const teamName = player.team || "Unassigned Players";

      if (!grouped[teamName]) {
        grouped[teamName] = [];
      }

      grouped[teamName].push(player);
    });

    const orderedGroups = teams
      .filter((team) => grouped[team.name]?.length)
      .map((team) => ({
        teamName: team.name,
        players: grouped[team.name],
      }));

    Object.entries(grouped).forEach(([teamName, teamPlayers]) => {
      if (
        !orderedGroups.some(
          (group) => group.teamName === teamName,
        )
      ) {
        orderedGroups.push({
          teamName,
          players: teamPlayers,
        });
      }
    });

    return orderedGroups;
  }, [filteredPlayers, teams]);

  // =========================================================
  // ADD PLAYER
  // =========================================================

  const openCreateModal = () => {
    if (!canCreate) {
      setError("You do not have permission to add players.");
      return;
    }

    setEditingPlayer(null);
    setForm({ ...EMPTY_FORM });
    setError("");
    setSuccess("");
    setModalOpen(true);
  };

  // =========================================================
  // EDIT PLAYER
  // =========================================================

  const openEditModal = (player) => {
    if (!canEdit) {
      setError("You do not have permission to edit players.");
      return;
    }

    setEditingPlayer(player);

    setForm({
      name: player.name || "",
      team: player.team || "",
      role: player.role || "",
      battingStyle: player.battingStyle || "Right Hand",
      bowlingStyle: player.bowlingStyle || "",
      city: player.city || "",
    });

    setError("");
    setSuccess("");
    setMenuOpen(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;

    setModalOpen(false);
    setEditingPlayer(null);
    setForm({ ...EMPTY_FORM });
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // =========================================================
  // VALIDATE FORM
  // =========================================================

  const validateForm = () => {
    if (!form.name.trim()) {
      return "Player name is required.";
    }

    if (!form.team.trim()) {
      return "Please select a team.";
    }

    if (!form.role) {
      return "Please select player role.";
    }

    if (!form.city.trim()) {
      return "City is required.";
    }

    return "";
  };

  // =========================================================
  // SAVE PLAYER
  // =========================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    if (editingPlayer && !canEdit) {
      setError("You do not have permission to edit players.");
      return;
    }

    if (!editingPlayer && !canCreate) {
      setError("You do not have permission to add players.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        name: form.name.trim(),
        team: form.team.trim(),
        role: form.role,
        battingStyle: form.battingStyle.trim(),
        bowlingStyle: form.bowlingStyle.trim(),
        city: form.city.trim(),
      };

      if (editingPlayer) {
        await playerAPI.update(editingPlayer.id, payload);

        setSuccess("Player updated successfully.");
      } else {
        await playerAPI.create(payload);

        setSuccess("Player added successfully.");
      }

      await Promise.all([
        loadPlayers(),
        loadStats(),
        loadTeams(),
      ]);

      setModalOpen(false);
      setEditingPlayer(null);
      setForm({ ...EMPTY_FORM });
    } catch (err) {
      console.error("Player save failed:", err);

      setError(getErrorMessage(err, "Failed to save player."));
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // DELETE PLAYER
  // =========================================================

  const handleDelete = async (id) => {
    if (!canDelete) {
      setError("Only ADMIN can delete players.");
      return;
    }

    const player = players.find((item) => item.id === id);

    if (!player) return;

    if (
      !window.confirm(
        `Delete "${player.name}"?\n\nThis action cannot be undone.`,
      )
    ) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      await playerAPI.delete(id);

      setPlayers((previous) =>
        previous.filter((item) => item.id !== id),
      );

      setMenuOpen(null);

      await loadStats();

      setSuccess("Player deleted successfully.");
    } catch (err) {
      console.error("Player delete failed:", err);

      setError(getErrorMessage(err, "Failed to delete player."));
    }
  };

  // =========================================================
  // PLAYER PERFORMANCE PROFILE
  // =========================================================

  const closeProfile = () => {
    setProfilePlayer(null);
    setProfileData(null);
    setProfileError("");
    setProfileLoading(false);
  };

  const handleView = async (player) => {
    setMenuOpen(null);

    setProfilePlayer(player);
    setProfileData(null);
    setProfileError("");
    setProfileLoading(true);

    try {
      if (!player?.id) {
        throw new Error("Player ID is missing.");
      }

      if (typeof playerAPI.getMatchPerformance !== "function") {
        throw new Error(
          "Player performance API is not configured. Add getMatchPerformance to playerAPI.",
        );
      }

      const response = await playerAPI.getMatchPerformance(player.id);
      const data = getProfileData(response);

      const summary = data.summary || {};

      const matches = Array.isArray(data.matches)
        ? data.matches.map(normalizeProfileMatch)
        : [];

      const opponentSummary = Array.isArray(data.opponentSummary)
        ? data.opponentSummary.map(normalizeOpponent)
        : [];

      setProfileData({
        ...data,
        player: data.player || {},
        summary: {
          ...summary,
          matches: numberValue(summary.matches),
          runs: numberValue(summary.runs),
          wickets: numberValue(summary.wickets),
          ballsFaced: numberValue(summary.ballsFaced),
          fours: numberValue(summary.fours),
          sixes: numberValue(summary.sixes),
          legalBallsBowled: numberValue(summary.legalBallsBowled),
          overs: formatOvers(
            summary.overs,
            summary.legalBallsBowled,
          ),
          runsConceded: numberValue(summary.runsConceded),
        },
        matches,
        opponentSummary,
      });
    } catch (err) {
      console.error("Player performance load failed:", err);

      setProfileError(
        getErrorMessage(
          err,
          "Unable to load player performance.",
        ),
      );
    } finally {
      setProfileLoading(false);
    }
  };

  // =========================================================
  // FILTER RESET
  // =========================================================

  const clearFilters = () => {
    const params = new URLSearchParams(searchParams);

    params.delete("search");

    setSearch("");
    setTeamFilter("ALL");
    setRoleFilter("ALL");

    setSearchParams(params, { replace: true });
  };

  const hasFilters =
    Boolean(search) ||
    teamFilter !== "ALL" ||
    roleFilter !== "ALL";

  // Profile fields with fallback to the selected player
  const profileInfo = profileData?.player || {};
  const profileSummary = profileData?.summary || {};

  const profileName =
    profileInfo.name ||
    profileInfo.playerName ||
    profilePlayer?.name ||
    "Player";

  const profileTeam =
    profileInfo.team ||
    profileInfo.teamName ||
    profilePlayer?.team ||
    "No Team";

  const profileRole =
    profileInfo.role ||
    profilePlayer?.role ||
    "Batter";

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <div className="players-page">
      {/* PAGE HEADER */}
      <header className="page-header">
        <div className="header-content">
          <div>
            <div className="page-eyebrow">
              <span className="eyebrow-line" />
              PLAYER MANAGEMENT
            </div>

            <h1>
              Cricket <span>Players</span>
            </h1>

            <p>
              Manage your cricket squad, player profiles and performance.
            </p>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={loadAllData}
              disabled={loading}
            >
              <RefreshCw
                size={17}
                className={loading ? "spin-icon" : ""}
              />
              Refresh
            </button>

            {canCreate && (
              <button
                type="button"
                className="primary-btn"
                onClick={openCreateModal}
              >
                <Plus size={18} />
                Add Player
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ALERTS */}
      {(error || success) && (
        <div
          className={`players-alert ${
            error ? "alert-error" : "alert-success"
          }`}
        >
          {error ? (
            <AlertCircle size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}

          <span>{error || success}</span>

          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => {
              setError("");
              setSuccess("");
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* STATISTICS */}
      <section className="player-stats">
        <PlayerStat
          icon={<Users size={22} />}
          label="Total Players"
          value={stats.players}
          detail="Registered players"
        />

        <PlayerStat
          icon={<Activity size={22} />}
          label="Total Runs"
          value={stats.runs}
          detail="Career runs"
        />

        <PlayerStat
          icon={<Target size={22} />}
          label="Total Wickets"
          value={stats.wickets}
          detail="Career wickets"
        />

        <PlayerStat
          icon={<CheckCircle2 size={22} />}
          label="Active Players"
          value={stats.active}
          detail="Currently active"
        />
      </section>

      {/* SEARCH AND FILTERS */}
      <section className="players-toolbar">
        <div className="search-box">
          <Search size={19} />

          <input
            type="text"
            placeholder="Search players, teams, cities..."
            value={search}
            onChange={(event) =>
              handleSearchChange(event.target.value)
            }
          />

          {search && (
            <button
              type="button"
              className="clear-search"
              onClick={clearSearch}
              aria-label="Clear player search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div className="player-filters">
          <div className="select-wrapper">
            <select
              value={teamFilter}
              onChange={(event) => setTeamFilter(event.target.value)}
            >
              <option value="ALL">All Teams</option>

              {teams.map((team) => (
                <option key={team.id} value={team.name}>
                  {team.name}
                </option>
              ))}
            </select>

            <ChevronDown size={16} />
          </div>

          <div className="select-wrapper">
            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
            >
              <option value="ALL">All Roles</option>

              {PLAYER_ROLES.map((playerRole) => (
                <option key={playerRole} value={playerRole}>
                  {playerRole}
                </option>
              ))}
            </select>

            <ChevronDown size={16} />
          </div>

          {hasFilters && (
            <button
              type="button"
              className="reset-filter"
              onClick={clearFilters}
            >
              <X size={15} /> Clear
            </button>
          )}
        </div>
      </section>

      {/* RESULTS HEADER */}
      <div className="result-header">
        <div>
          <div className="result-title">
            Players{" "}
            <span className="result-count">
              {filteredPlayers.length}
            </span>
          </div>

          <p>
            {hasFilters
              ? "Showing filtered player results"
              : "All registered cricket players, grouped by team"}
          </p>
        </div>
      </div>

      {/* PLAYER LIST */}
      {loading ? (
        <div className="loading-state">
          <div className="loading-spinner">
            <RefreshCw size={26} className="spin-icon" />
          </div>

          <h3>Loading players</h3>
          <p>Fetching player information...</p>
        </div>
      ) : filteredPlayers.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Users size={34} />
          </div>

          <h3>
            {hasFilters ? "No players found" : "No players yet"}
          </h3>

          <p>
            {hasFilters
              ? "Try changing your search or filters."
              : "Start building your squad by adding the first player."}
          </p>

          {hasFilters ? (
            <button
              type="button"
              className="secondary-btn"
              onClick={clearFilters}
            >
              Clear Filters
            </button>
          ) : canCreate ? (
            <button
              type="button"
              className="primary-btn"
              onClick={openCreateModal}
            >
              <Plus size={17} /> Add First Player
            </button>
          ) : null}
        </div>
      ) : (
        <div className="team-wise-player-list">
          {teamWisePlayers.map(
            ({ teamName, players: teamPlayers }) => (
              <section
                className="team-player-section"
                key={teamName}
              >
                <div className="team-player-heading">
                  <div className="team-player-title">
                    <div className="team-player-icon">
                      <Shield size={20} />
                    </div>

                    <div>
                      <h2>{teamName}</h2>
                      <p>Registered squad members</p>
                    </div>
                  </div>

                  <span className="team-player-count">
                    <Users size={15} />

                    {teamPlayers.length}{" "}
                    {teamPlayers.length === 1
                      ? "Player"
                      : "Players"}
                  </span>
                </div>

                <div className="players-grid">
                  {teamPlayers.map((player) => (
                    <article
                      className="player-card"
                      key={player.id ?? player.name}
                    >
                      <div className="player-card-glow" />

                      <div className="player-card-top">
                        <div className="player-identity">
                          <div className="player-avatar">
                            <span>{getInitials(player.name)}</span>
                          </div>

                          <div className="player-info">
                            <h3>
                              {player.name || "Unnamed Player"}
                            </h3>

                            <div className="player-team">
                              <Shield size={13} />
                              <span>
                                {player.team || "No Team"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="player-menu-wrapper">
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Actions for ${player.name}`}
                            onClick={(event) => {
                              event.stopPropagation();

                              setMenuOpen(
                                menuOpen === player.id
                                  ? null
                                  : player.id,
                              );
                            }}
                          >
                            <MoreVertical size={19} />
                          </button>

                          {menuOpen === player.id && (
                            <div
                              className="dropdown-menu"
                              onClick={(event) =>
                                event.stopPropagation()
                              }
                            >
                              <button
                                type="button"
                                onClick={() => handleView(player)}
                              >
                                <Eye size={16} />
                                View Profile
                              </button>

                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEditModal(player)
                                  }
                                >
                                  <Pencil size={16} />
                                  Edit Player
                                </button>
                              )}

                              {canDelete && (
                                <button
                                  type="button"
                                  className="danger-action"
                                  onClick={() =>
                                    handleDelete(player.id)
                                  }
                                >
                                  <Trash2 size={16} />
                                  Delete Player
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="player-role-row">
                        <span
                          className={`player-role ${getRoleClass(
                            player.role,
                          )}`}
                        >
                          {getRoleIcon(player.role)}
                          {player.role || "Batter"}
                        </span>

                        <span className="player-location">
                          <MapPin size={13} />
                          {player.city || "Unknown"}
                        </span>
                      </div>

                      <div className="playing-style">
                        <div className="style-item">
                          <span>Batting</span>
                          <strong>
                            {player.battingStyle || "Right Hand"}
                          </strong>
                        </div>

                        <div className="style-divider" />

                        <div className="style-item">
                          <span>Bowling</span>
                          <strong>
                            {player.bowlingStyle || "—"}
                          </strong>
                        </div>
                      </div>

                      <div className="player-performance">
                        <div className="performance-item">
                          <span>Matches</span>
                          <strong>{player.matches}</strong>
                        </div>

                        <div className="performance-item">
                          <span>Runs</span>
                          <strong className="runs-value">
                            {player.runs.toLocaleString()}
                          </strong>
                        </div>

                        <div className="performance-item">
                          <span>Wickets</span>
                          <strong className="wickets-value">
                            {player.wickets}
                          </strong>
                        </div>
                      </div>

                      <div className="player-card-footer">
                        <div className="team-status">
                          <span
                            className={`status-dot ${
                              player.status === "ACTIVE"
                                ? "status-active"
                                : "status-inactive"
                            }`}
                          />

                          <span>
                            {player.status === "ACTIVE"
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </div>

                        <button
                          type="button"
                          className="view-btn"
                          onClick={() => handleView(player)}
                        >
                          View <Eye size={14} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ),
          )}
        </div>
      )}

      {/* =====================================================
          ADD / EDIT PLAYER MODAL
      ===================================================== */}

      {modalOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div
            className="tournament-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="player-modal-title"
          >
            <div className="modal-header">
              <div>
                <div className="modal-eyebrow">
                  <UserRound size={14} />
                  PLAYER MANAGEMENT
                </div>

                <h2 id="player-modal-title">
                  {editingPlayer ? "Edit Player" : "Add New Player"}
                </h2>

                <p>
                  {editingPlayer
                    ? "Update player profile and playing information."
                    : "Create a new player profile for your squad."}
                </p>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {error && (
              <div className="modal-error">
                <AlertCircle size={16} />
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="player-form">
              <div className="form-grid">
                <div className="form-field full-width">
                  <label>
                    Player Name <span>*</span>
                  </label>

                  <input
                    type="text"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="e.g. Virat Kohli"
                    disabled={saving}
                    autoComplete="off"
                    required
                  />
                </div>

                <div className="form-field">
                  <label>
                    Team <span>*</span>
                  </label>

                  <div className="form-select">
                    <select
                      name="team"
                      value={form.team}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    >
                      <option value="">Select Team</option>

                      {teams.map((team) => (
                        <option key={team.id} value={team.name}>
                          {team.name}
                        </option>
                      ))}
                    </select>

                    <ChevronDown size={17} />
                  </div>
                </div>

                <div className="form-field">
                  <label>
                    Player Role <span>*</span>
                  </label>

                  <div className="form-select">
                    <select
                      name="role"
                      value={form.role}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    >
                      <option value="">Select Role</option>

                      {PLAYER_ROLES.map((playerRole) => (
                        <option
                          key={playerRole}
                          value={playerRole}
                        >
                          {playerRole}
                        </option>
                      ))}
                    </select>

                    <ChevronDown size={17} />
                  </div>
                </div>

                <div className="form-field">
                  <label>Batting Style</label>

                  <div className="form-select">
                    <select
                      name="battingStyle"
                      value={form.battingStyle}
                      onChange={handleChange}
                      disabled={saving}
                    >
                      <option value="Right Hand">Right Hand</option>
                      <option value="Left Hand">Left Hand</option>
                    </select>

                    <ChevronDown size={17} />
                  </div>
                </div>

                <div className="form-field">
                  <label>Bowling Style</label>

                  <div className="form-select">
                    <select
                      name="bowlingStyle"
                      value={form.bowlingStyle}
                      onChange={handleChange}
                      disabled={saving}
                    >
                      <option value="">Select Style</option>

                      {BOWLING_STYLES.map((style) => (
                        <option key={style} value={style}>
                          {style}
                        </option>
                      ))}
                    </select>

                    <ChevronDown size={17} />
                  </div>
                </div>

                <div className="form-field full-width">
                  <label>
                    City <span>*</span>
                  </label>

                  <div className="form-select">
                    <input
                      type="text"
                      name="city"
                      value={form.city}
                      onChange={handleChange}
                      placeholder="e.g. Mumbai"
                      disabled={saving}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-btn"
                  disabled={saving}
                >
                  {saving ? (
                    <>
                      <RefreshCw
                        size={17}
                        className="spin-icon"
                      />
                      Saving...
                    </>
                  ) : (
                    <>
                      {editingPlayer ? (
                        <Pencil size={17} />
                      ) : (
                        <Plus size={18} />
                      )}

                      {editingPlayer
                        ? "Update Player"
                        : "Create Player"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================
          PLAYER PERFORMANCE PROFILE MODAL
      ===================================================== */}

      {profilePlayer && (
        <div
          className="profile-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeProfile();
            }
          }}
        >
          <div
            className="profile-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-title"
          >
            {/* PROFILE HEADER */}
            <div className="profile-header">
              <div className="profile-identity">
                <div className="profile-avatar">
                  {getInitials(profileName)}
                </div>

                <div>
                  <div className="profile-eyebrow">
                    PLAYER PERFORMANCE
                  </div>

                  <h2 id="profile-title">{profileName}</h2>

                  <p>
                    {profileTeam} · {profileRole}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="profile-close"
                onClick={closeProfile}
                aria-label="Close player profile"
              >
                <X size={20} />
              </button>
            </div>

            {/* PROFILE CONTENT */}
            <div className="profile-content">
              {profileLoading ? (
                <div className="profile-loading">
                  <RefreshCw
                    size={25}
                    className="spin-icon"
                  />

                  <p>Loading player performance...</p>
                </div>
              ) : profileError ? (
                <div className="profile-error">
                  <AlertCircle size={22} />

                  <p>{profileError}</p>

                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => handleView(profilePlayer)}
                  >
                    <RefreshCw size={15} />
                    Retry
                  </button>
                </div>
              ) : profileData ? (
                <>
                  {/* CAREER SUMMARY */}
                  <section className="profile-data-section">
                    <h3>Career Performance</h3>

                    <div className="profile-stat-grid">
                      <div className="profile-stat-card">
                        <span>Matches Played</span>
                        <strong>
                          {profileSummary.matches}
                        </strong>
                      </div>

                      <div className="profile-stat-card">
                        <span>Total Runs</span>
                        <strong>
                          {profileSummary.runs.toLocaleString()}
                        </strong>
                      </div>

                      <div className="profile-stat-card">
                        <span>Total Wickets</span>
                        <strong>
                          {profileSummary.wickets}
                        </strong>
                      </div>

                      <div className="profile-stat-card">
                        <span>Runs Conceded</span>
                        <strong>
                          {profileSummary.runsConceded}
                        </strong>
                      </div>
                    </div>
                  </section>

                  {/* SECONDARY STATISTICS */}
                  <section className="profile-data-section">
                    <h3>Batting & Bowling Details</h3>

                    <div className="profile-secondary-stats">
                      <div>
                        <span>Balls Faced</span>
                        <strong>
                          {profileSummary.ballsFaced}
                        </strong>
                      </div>

                      <div>
                        <span>Fours</span>
                        <strong>{profileSummary.fours}</strong>
                      </div>

                      <div>
                        <span>Sixes</span>
                        <strong>{profileSummary.sixes}</strong>
                      </div>

                      <div>
                        <span>Overs Bowled</span>
                        <strong>
                          {profileSummary.overs || "0.0"}
                        </strong>
                      </div>
                    </div>
                  </section>

                  {/* OPPONENT SUMMARY */}
                  <section className="profile-data-section">
                    <h3>
                      <Award
                        size={17}
                        style={{
                          display: "inline",
                          verticalAlign: "middle",
                          marginRight: 7,
                        }}
                      />
                      Opponent-wise Performance
                    </h3>

                    {profileData.opponentSummary.length > 0 ? (
                      <div className="profile-table-wrap">
                        <table className="profile-table">
                          <thead>
                            <tr>
                              <th>Opponent Team</th>
                              <th>Matches</th>
                              <th>Runs</th>
                              <th>Wickets</th>
                            </tr>
                          </thead>

                          <tbody>
                            {profileData.opponentSummary.map(
                              (opponent, index) => (
                                <tr
                                  key={
                                    opponent.opponentTeamId ??
                                    `${opponent.opponentTeam}-${index}`
                                  }
                                >
                                  <td>
                                    {opponent.opponentTeam}
                                  </td>

                                  <td>{opponent.matches}</td>

                                  <td>{opponent.runs}</td>

                                  <td>{opponent.wickets}</td>
                                </tr>
                              ),
                            )}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="profile-empty">
                        No opponent-wise performance available yet.
                      </div>
                    )}
                  </section>

                  {/* MATCH HISTORY */}
                  <section className="profile-data-section">
                    <h3>
                      <Trophy
                        size={17}
                        style={{
                          display: "inline",
                          verticalAlign: "middle",
                          marginRight: 7,
                        }}
                      />
                      Match-wise Performance
                      <span
                        className="result-count"
                        style={{ marginLeft: 9 }}
                      >
                        {profileData.matches.length}
                      </span>
                    </h3>

                    {profileData.matches.length > 0 ? (
                      <div className="profile-match-list">
                        {profileData.matches.map((match, index) => (
                          <article
                            className="profile-match-card"
                            key={
                              match.matchId ??
                              `${match.matchName}-${index}`
                            }
                          >
                            <div className="profile-match-top">
                              <h4>{match.matchName}</h4>

                              <span className="profile-opponent-tag">
                                vs {match.opponentTeam}
                              </span>
                            </div>

                            <div className="profile-match-details">
                              <span>
                                <CalendarDays
                                  size={12}
                                  style={{
                                    display: "inline",
                                    verticalAlign: "middle",
                                    marginRight: 4,
                                  }}
                                />
                                {formatDate(match.matchDate)}
                              </span>

                              {match.venue && (
                                <span>
                                  <MapPin
                                    size={12}
                                    style={{
                                      display: "inline",
                                      verticalAlign: "middle",
                                      marginRight: 4,
                                    }}
                                  />
                                  {match.venue}
                                </span>
                              )}

                              {match.status && (
                                <span>
                                  <Clock
                                    size={12}
                                    style={{
                                      display: "inline",
                                      verticalAlign: "middle",
                                      marginRight: 4,
                                    }}
                                  />
                                  {match.status}
                                </span>
                              )}
                            </div>

                            <div className="profile-performance-block">
                              <div>
                                <h5>Batting</h5>

                                <strong>
                                  {match.batting.runs} Runs
                                </strong>

                                <p>
                                  {match.batting.balls} Balls
                                  {" · "}
                                  {match.batting.fours} Fours
                                  {" · "}
                                  {match.batting.sixes} Sixes
                                </p>
                              </div>

                              <div>
                                <h5>Bowling</h5>

                                <strong>
                                  {match.bowling.wickets}/
                                  {match.bowling.runs}
                                </strong>

                                <p>
                                  {match.bowling.overs} Overs
                                  {" · "}
                                  {match.bowling.legalBalls} Legal Balls
                                </p>
                              </div>
                            </div>

                            {match.appearedAs.length > 0 && (
                              <div className="profile-match-venue">
                                Participated as:{" "}
                                {match.appearedAs.join(", ")}
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="profile-empty">
                        No played matches found for this player.
                        Scheduled matches are not included.
                      </div>
                    )}
                  </section>
                </>
              ) : (
                <div className="profile-empty">
                  No performance information available.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================
// STAT CARD
// =========================================================

function PlayerStat({ icon, label, value, detail }) {
  return (
    <div className="player-stat-card">
      <div className="player-stat-icon">{icon}</div>

      <div className="player-stat-info">
        <span>{label}</span>

        <strong>
          {Number(value || 0).toLocaleString()}
        </strong>

        <small>{detail}</small>
      </div>
    </div>
  );
}

export default Players;
