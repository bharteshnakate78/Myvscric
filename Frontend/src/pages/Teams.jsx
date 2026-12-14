import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Users,
  Trophy,
  MapPin,
  UserRound,
  X,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

import "./Teams.css";

import { teamAPI, tournamentAPI, matchAPI } from "../services/api";
import { ROLES, canManageCricket, getStoredRole } from "../constants/roles";

const EMPTY_FORM = {
  name: "",
  shortName: "",
  tournamentId: "",
  captain: "",
  coach: "",
  city: "",
};

// ============================================================
// NORMALIZE TEAM
// ============================================================

function normalizeTeam(team) {
  if (!team) return null;

  const tournamentObject =
    team.tournament && typeof team.tournament === "object"
      ? team.tournament
      : null;

  const tournament =
    tournamentObject?.tournamentName ||
    tournamentObject?.name ||
    team.tournamentName ||
    (typeof team.tournament === "string" ? team.tournament : "");

  return {
    ...team,

    id: team.id ?? team.teamId,

    name: team.teamName || team.name || team.team_name || "",

    shortName:
      team.shortName ||
      team.short_name ||
      (team.teamName ? team.teamName.substring(0, 3).toUpperCase() : "TM"),

    tournament,

    tournamentId:
      tournamentObject?.id ?? team.tournamentId ?? team.tournament_id ?? "",

    captain: team.captain || "",
    coach: team.coach || "",
    city: team.city || "",

    players: Number(team.playersCount ?? team.playerCount ?? team.players ?? 0),

    matches: Number(team.matches ?? team.matchesPlayed ?? 0),

    wins: Number(team.wins ?? 0),
    losses: Number(team.losses ?? 0),
    ties: Number(team.ties ?? 0),
    points: Number(team.points ?? 0),

    status: String(team.status || "ACTIVE").toUpperCase(),
  };
}

// ============================================================
// GET API RECORDS
// ============================================================

function getRecords(response) {
  const data = response?.data;

  if (Array.isArray(data)) return data;

  if (Array.isArray(data?.data)) return data.data;

  if (Array.isArray(data?.content)) return data.content;

  if (Array.isArray(data?.items)) return data.items;

  return [];
}

// ============================================================
// MATCH HELPERS
// ============================================================

function getTeamIdFromMatchSide(side) {
  if (side && typeof side === "object") {
    return side.id ?? side.teamId ?? "";
  }

  return side ?? "";
}

function getTeamNameFromMatchSide(side) {
  if (side && typeof side === "object") {
    return side.teamName || side.name || side.shortName || "";
  }

  return String(side || "");
}

// ============================================================
// COMPLETED TEAM STATISTICS
// ============================================================

function getCompletedTeamStats(team, matches) {
  const stats = {
    matches: 0,
    wins: 0,
    losses: 0,
    ties: 0,
    points: 0,
  };

  const teamId = String(team.id ?? "");

  const teamName = String(team.name || "")
    .trim()
    .toLowerCase();

  matches.forEach((match) => {
    if (
      !["COMPLETED", "FINISHED"].includes(
        String(match.status || "").toUpperCase(),
      )
    ) {
      return;
    }

    const sideA = match.teamA ?? match.team1 ?? match.team_a;
    const sideB = match.teamB ?? match.team2 ?? match.team_b;

    const idA = String(
      match.teamAId ?? match.team1Id ?? getTeamIdFromMatchSide(sideA) ?? "",
    );

    const idB = String(
      match.teamBId ?? match.team2Id ?? getTeamIdFromMatchSide(sideB) ?? "",
    );

    const nameA = String(
      match.teamAName || match.team1Name || getTeamNameFromMatchSide(sideA),
    ).trim();

    const nameB = String(
      match.teamBName || match.team2Name || getTeamNameFromMatchSide(sideB),
    ).trim();

    const isA =
      (teamId && idA === teamId) || (!idA && nameA.toLowerCase() === teamName);

    const isB =
      (teamId && idB === teamId) || (!idB && nameB.toLowerCase() === teamName);

    if (!isA && !isB) return;

    stats.matches += 1;

    const resultText = String(match.result || "").toLowerCase();

    const winner = match.winner;

    const winnerId = String(
      winner && typeof winner === "object"
        ? (winner.id ?? winner.teamId ?? "")
        : (match.winnerId ?? ""),
    );

    const winnerName = String(
      (winner && typeof winner === "object"
        ? winner.teamName || winner.name || ""
        : winner) || "",
    )
      .trim()
      .toLowerCase();

    let wonByResult = false;
    let lostByResult = false;

    if (winnerId) {
      wonByResult = winnerId === (isA ? idA : idB);
      lostByResult = winnerId === (isA ? idB : idA);
    } else if (winnerName) {
      wonByResult = winnerName === (isA ? nameA : nameB).toLowerCase();

      lostByResult = winnerName === (isA ? nameB : nameA).toLowerCase();
    } else {
      const thisName = (isA ? nameA : nameB).toLowerCase();
      const otherName = (isA ? nameB : nameA).toLowerCase();

      wonByResult = resultText.includes(thisName) && resultText.includes("won");

      lostByResult =
        resultText.includes(otherName) && resultText.includes("won");
    }

    const scoreA = Number(
      match.team1Score ?? match.teamAScore ?? match.teamAScorecard ?? NaN,
    );

    const scoreB = Number(
      match.team2Score ?? match.teamBScore ?? match.teamBScorecard ?? NaN,
    );

    const tied =
      !wonByResult &&
      !lostByResult &&
      (resultText.includes("tied") ||
        resultText === "tie" ||
        (Number.isFinite(scoreA) &&
          Number.isFinite(scoreB) &&
          scoreA === scoreB));

    if (tied) {
      stats.ties += 1;
      stats.points += 1;
    } else if (
      wonByResult ||
      (!lostByResult &&
        Number.isFinite(scoreA) &&
        Number.isFinite(scoreB) &&
        (isA ? scoreA > scoreB : scoreB > scoreA))
    ) {
      stats.wins += 1;
      stats.points += 2;
    } else if (
      lostByResult ||
      (Number.isFinite(scoreA) &&
        Number.isFinite(scoreB) &&
        (isA ? scoreA < scoreB : scoreB < scoreA))
    ) {
      stats.losses += 1;
    }
  });

  return stats;
}

// ============================================================
// COMPONENT
// ============================================================

export default function Teams() {
  const role = getStoredRole();

  const canCreate = canManageCricket(role);
  const canEdit = canManageCricket(role);
  const canDelete = role === ROLES.ADMIN;

  const [searchParams, setSearchParams] = useSearchParams();

  const [teams, setTeams] = useState([]);
  const [tournaments, setTournaments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Initialize search from Topbar URL query.
  const [search, setSearch] = useState(() => searchParams.get("search") || "");

  const [selectedTournament, setSelectedTournament] = useState("ALL");

  const [showModal, setShowModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);

  // ==========================================================
  // SYNC TOPBAR SEARCH WITH URL
  // ==========================================================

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

  // ==========================================================
  // LOAD DATA
  // ==========================================================

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [teamsResponse, tournamentsResponse, matchesResponse] =
        await Promise.all([
          teamAPI.getAll(),

          tournamentAPI.getAll(),

          matchAPI.getAll().catch((matchError) => {
            console.error(
              "Could not load matches for team standings:",
              matchError,
            );

            return { data: [] };
          }),
        ]);

      const teamRecords = getRecords(teamsResponse);
      const tournamentRecords = getRecords(tournamentsResponse);
      const completedMatches = getRecords(matchesResponse);

      const normalizedTeams = teamRecords
        .map(normalizeTeam)
        .filter((team) => team && team.id != null)
        .map((team) => ({
          ...team,
          ...getCompletedTeamStats(team, completedMatches),
        }));

      setTeams(normalizedTeams);
      setTournaments(tournamentRecords);
    } catch (err) {
      console.error("Failed to load teams:", err);

      setError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          (typeof err?.response?.data === "string"
            ? err.response.data
            : null) ||
          "Failed to load teams and tournaments.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();

    const refreshOnFocus = () => loadData();

    window.addEventListener("focus", refreshOnFocus);

    return () => {
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [loadData]);

  // ==========================================================
  // TOURNAMENT HELPERS
  // ==========================================================

  const getTournamentName = (tournament) => {
    if (!tournament) return "Tournament";

    return (
      tournament.tournamentName ||
      tournament.name ||
      tournament.shortName ||
      "Tournament"
    );
  };

  const findTournamentId = useCallback(
    (tournamentName) => {
      if (!tournamentName) return "";

      const found = tournaments.find(
        (tournament) =>
          String(getTournamentName(tournament)).toLowerCase() ===
          String(tournamentName).toLowerCase(),
      );

      return found?.id || "";
    },
    [tournaments],
  );

  // ==========================================================
  // FILTER TEAMS
  // ==========================================================

  const filteredTeams = useMemo(() => {
    const query = search.trim().toLowerCase();

    return teams.filter((team) => {
      const searchableValues = [
        team.name,
        team.shortName,
        team.city,
        team.captain,
        team.coach,
        team.tournament,
      ];

      const matchesSearch =
        !query ||
        searchableValues.some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(query),
        );

      const matchesTournament =
        selectedTournament === "ALL" ||
        String(team.tournamentId) === String(selectedTournament) ||
        (!team.tournamentId &&
          String(team.tournament).toLowerCase() ===
            String(
              tournaments.find(
                (item) => String(item.id) === String(selectedTournament),
              )
                ? getTournamentName(
                    tournaments.find(
                      (item) => String(item.id) === String(selectedTournament),
                    ),
                  )
                : "",
            ).toLowerCase());

      return matchesSearch && matchesTournament;
    });
  }, [teams, search, selectedTournament, tournaments]);

  // ==========================================================
  // FORM HANDLERS
  // ==========================================================

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const openCreateModal = () => {
    if (!canCreate) {
      setError("You do not have permission to create teams.");
      return;
    }

    setEditingTeam(null);
    setForm(EMPTY_FORM);
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  const openEditModal = (team) => {
    if (!canEdit) {
      setError("You do not have permission to edit teams.");
      return;
    }

    setEditingTeam(team);

    setForm({
      name: team.name || "",
      shortName: team.shortName || "",
      tournamentId: team.tournamentId || findTournamentId(team.tournament),
      captain: team.captain || "",
      coach: team.coach || "",
      city: team.city || "",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingTeam(null);
    setForm(EMPTY_FORM);
  };

  // ==========================================================
  // SAVE TEAM
  // ==========================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      setError("Team name is required.");
      return;
    }

    if (!editingTeam && !canCreate) {
      setError("You do not have permission to create teams.");
      return;
    }

    if (editingTeam && !canEdit) {
      setError("You do not have permission to edit teams.");
      return;
    }

    if (
      form.tournamentId &&
      !tournaments.some(
        (tournament) => String(tournament.id) === String(form.tournamentId),
      )
    ) {
      setError("Please select a valid tournament.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        teamName: form.name.trim(),
        shortName: form.shortName.trim(),
        captain: form.captain.trim(),
        coach: form.coach.trim(),
        city: form.city.trim(),
        tournamentId: form.tournamentId ? Number(form.tournamentId) : null,
      };

      if (editingTeam) {
        await teamAPI.update(editingTeam.id, payload);
      } else {
        await teamAPI.create(payload);
      }

      await loadData();

      setShowModal(false);
      setEditingTeam(null);
      setForm(EMPTY_FORM);

      setSuccess(
        editingTeam
          ? "Team updated successfully."
          : "Team created successfully.",
      );
    } catch (err) {
      console.error("Team save error:", err);

      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (typeof err?.response?.data === "string" ? err.response.data : null) ||
        "Failed to save team.";

      setError(message);
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // DELETE TEAM
  // ==========================================================

  const handleDelete = async (team) => {
    if (!canDelete) {
      setError("Only ADMIN can delete teams.");
      return;
    }

    const confirmed = window.confirm(
      `Delete "${team.name}"? This action cannot be undone.`,
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await teamAPI.delete(team.id);

      setTeams((previous) =>
        previous.filter((item) => String(item.id) !== String(team.id)),
      );

      setSuccess("Team deleted successfully.");
    } catch (err) {
      console.error("Delete team error:", err);

      setError(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          (typeof err?.response?.data === "string"
            ? err.response.data
            : null) ||
          "Failed to delete team.",
      );
    }
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="teams-page">
      {/* HEADER */}

      <div className="teams-header">
        <div>
          <div className="eyebrow">
            <ShieldCheck size={15} />
            CRICKET MANAGEMENT
          </div>

          <h1>Teams</h1>

          <p>
            Manage tournament teams, captains, coaches and team information.
          </p>
        </div>

        <div className="header-actions">
          <button
            className="refresh-btn"
            onClick={loadData}
            disabled={loading}
            title="Refresh"
            type="button"
          >
            <RefreshCw size={18} className={loading ? "spin" : ""} />
          </button>

          {canCreate && (
            <button
              className="primary-btn"
              onClick={openCreateModal}
              type="button"
            >
              <Plus size={19} />
              Create Team
            </button>
          )}
        </div>
      </div>

      {/* ALERTS */}

      {error && (
        <div className="alert error">
          <AlertCircle size={19} />
          <span>{error}</span>

          <button
            onClick={() => setError("")}
            type="button"
            aria-label="Close error"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="alert success">
          <ShieldCheck size={19} />
          <span>{success}</span>

          <button
            onClick={() => setSuccess("")}
            type="button"
            aria-label="Close success"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* STATS */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">
            <Users size={22} />
          </div>

          <div>
            <span>Total Teams</span>
            <strong>{teams.length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <Trophy size={22} />
          </div>

          <div>
            <span>Tournaments</span>
            <strong>{tournaments.length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <UserRound size={22} />
          </div>

          <div>
            <span>Captains</span>
            <strong>{teams.filter((team) => team.captain).length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <MapPin size={22} />
          </div>

          <div>
            <span>Cities</span>
            <strong>
              {new Set(teams.map((team) => team.city).filter(Boolean)).size}
            </strong>
          </div>
        </div>
      </div>

      {/* FILTER BAR */}

      <div className="filter-bar">
        <div className="search-box">
          <Search size={19} />

          <input
            type="text"
            placeholder="Search teams, captain, city..."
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

        <select
          value={selectedTournament}
          onChange={(event) => setSelectedTournament(event.target.value)}
        >
          <option value="ALL">All Tournaments</option>

          {tournaments.map((tournament) => (
            <option key={tournament.id} value={tournament.id}>
              {getTournamentName(tournament)}
            </option>
          ))}
        </select>
      </div>

      {/* TEAM LIST */}

      <div className="teams-section">
        <div className="section-heading">
          <div>
            <h2>Registered Teams</h2>

            <span>
              {filteredTeams.length} team
              {filteredTeams.length !== 1 ? "s" : ""}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="loading-box">
            <RefreshCw className="spin" size={30} />
            <p>Loading teams...</p>
          </div>
        ) : filteredTeams.length === 0 ? (
          <div className="empty-box">
            <Users size={45} />

            <h3>No teams found</h3>

            <p>
              {teams.length === 0
                ? "No teams are available."
                : "Try changing your search or tournament filter."}
            </p>

            {teams.length === 0 && canCreate && (
              <button
                className="primary-btn"
                onClick={openCreateModal}
                type="button"
              >
                <Plus size={18} />
                Create First Team
              </button>
            )}
          </div>
        ) : (
          <div className="team-grid">
            {filteredTeams.map((team) => (
              <div className="team-card" key={team.id}>
                <div className="team-card-top">
                  <div className="team-logo">
                    {team.shortName?.slice(0, 3).toUpperCase()}
                  </div>

                  <div className="team-title">
                    <h3>{team.name}</h3>
                    <span>{team.shortName}</span>
                  </div>

                  <div className="team-actions">
                    {canEdit && (
                      <button
                        className="icon-btn"
                        onClick={() => openEditModal(team)}
                        title="Edit"
                        type="button"
                      >
                        <Edit3 size={17} />
                      </button>
                    )}

                    {canDelete && (
                      <button
                        className="icon-btn danger"
                        onClick={() => handleDelete(team)}
                        title="Delete"
                        type="button"
                      >
                        <Trash2 size={17} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="tournament-tag">
                  <Trophy size={14} />
                  {team.tournament || "No tournament assigned"}
                </div>

                <div className="team-details">
                  <div>
                    <span>Captain</span>
                    <strong>{team.captain || "Not assigned"}</strong>
                  </div>

                  <div>
                    <span>Coach</span>
                    <strong>{team.coach || "Not assigned"}</strong>
                  </div>

                  <div>
                    <span>City</span>
                    <strong>{team.city || "Not specified"}</strong>
                  </div>
                </div>

                <div className="team-stats">
                  <div>
                    <strong>{team.players}</strong>
                    <span>Players</span>
                  </div>

                  <div>
                    <strong>{team.matches}</strong>
                    <span>Matches</span>
                  </div>

                  <div>
                    <strong>{team.wins}</strong>
                    <span>Wins</span>
                  </div>

                  <div>
                    <strong>{team.losses}</strong>
                    <span>Losses</span>
                  </div>

                  <div>
                    <strong>{team.ties || 0}</strong>
                    <span>Ties</span>
                  </div>

                  <div>
                    <strong>{team.points || 0}</strong>
                    <span>Points</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}

      {showModal && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              closeModal();
            }
          }}
        >
          <div className="team-modal">
            <div className="modal-header">
              <div>
                <span className="modal-eyebrow">TEAM MANAGEMENT</span>

                <h2>{editingTeam ? "Edit Team" : "Create Team"}</h2>

                <p>Enter the team information below.</p>
              </div>

              <button
                className="close-btn"
                onClick={closeModal}
                disabled={saving}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-grid">
                <div className="form-group full">
                  <label>Team Name *</label>

                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="e.g. Mumbai Warriors"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Short Name</label>

                  <input
                    name="shortName"
                    value={form.shortName}
                    onChange={handleChange}
                    placeholder="e.g. MW"
                    maxLength={5}
                  />
                </div>

                <div className="form-group">
                  <label>City</label>

                  <input
                    name="city"
                    value={form.city}
                    onChange={handleChange}
                    placeholder="e.g. Nashik"
                  />
                </div>

                <div className="form-group full">
                  <label>Tournament</label>

                  <select
                    name="tournamentId"
                    value={form.tournamentId}
                    onChange={handleChange}
                  >
                    <option value="">Select Tournament</option>

                    {tournaments.map((tournament) => (
                      <option key={tournament.id} value={tournament.id}>
                        {getTournamentName(tournament)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Captain</label>

                  <input
                    name="captain"
                    value={form.captain}
                    onChange={handleChange}
                    placeholder="Captain name"
                  />
                </div>

                <div className="form-group">
                  <label>Coach</label>

                  <input
                    name="coach"
                    value={form.coach}
                    onChange={handleChange}
                    placeholder="Coach name"
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button type="submit" className="primary-btn" disabled={saving}>
                  {saving ? (
                    <>
                      <RefreshCw size={17} className="spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      {editingTeam ? <Edit3 size={17} /> : <Plus size={17} />}

                      {editingTeam ? "Update Team" : "Create Team"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
