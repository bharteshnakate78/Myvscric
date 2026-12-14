import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Eye,
  Search,
  Edit3,
  Trash2,
  X,
  CalendarDays,
  MapPin,
  Trophy,
  Users,
  Clock3,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Shield,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";

import "./Matches.css";

import {
  matchAPI,
  teamAPI,
  tournamentAPI,
  inningsAPI,
  scoreAPI,
} from "../services/api";

import MatchScorecard from "./MatchScorecard";

/* =========================================================
   DEFAULT MATCH
========================================================= */

const emptyMatch = {
  id: null,
  name: "",
  tournamentId: "",
  team1Id: "",
  team2Id: "",
  team1: "",
  team2: "",
  matchDate: "",
  time: "",
  venue: "",
  matchType: "LEAGUE",
  status: "SCHEDULED",
  overs: 20,
  team1Score: "",
  team2Score: "",
  result: "",
  toss: "",
};

/* =========================================================
   ROLE HELPERS
========================================================= */

const getStoredUser = () => {
  try {
    const user = localStorage.getItem("user");
    return user ? JSON.parse(user) : null;
  } catch {
    return null;
  }
};

const getRole = () => {
  const user = getStoredUser();
  return String(user?.role || "").toLowerCase();
};

const canManageMatches = () => {
  const role = getRole();
  return role === "admin" || role === "organizer" || role === "scorer";
};

/* =========================================================
   ARRAY EXTRACTOR
========================================================= */

function extractArray(response) {
  let data = response?.data ?? response;

  if (data?.data && !Array.isArray(data)) {
    data = data.data;
  }

  if (Array.isArray(data)) return data;

  const possibleKeys = [
    "content",
    "items",
    "matches",
    "teams",
    "tournaments",
    "innings",
    "history",
    "deliveries",
    "balls",
    "records",
  ];

  for (const key of possibleKeys) {
    if (Array.isArray(data?.[key])) {
      return data[key];
    }
  }

  // Some APIs return a single innings object instead of an array.
  if (
    data &&
    typeof data === "object" &&
    (data.inningsNumber != null ||
      data.innings_number != null ||
      data.battingTeamId != null ||
      data.totalRuns != null ||
      data.runs != null)
  ) {
    return [data];
  }

  return [];
}

/* =========================================================
   NORMALIZE TOURNAMENT
========================================================= */

function normalizeTournament(tournament) {
  if (!tournament) return null;

  const name =
    tournament.name ||
    tournament.tournamentName ||
    tournament.tournament_name ||
    "";

  return {
    ...tournament,
    id: tournament.id,
    name: String(name).trim(),
  };
}

/* =========================================================
   NORMALIZE TEAM
========================================================= */

function normalizeTeam(team) {
  if (!team) return null;

  const name = team.name || team.teamName || team.team_name || "";

  return {
    ...team,
    id: team.id,
    name: String(name).trim(),
  };
}

/* =========================================================
   NORMALIZE MATCH
========================================================= */

function normalizeMatch(match) {
  if (!match) return null;

  const tournament = match.tournament || match.tournamentDetails || null;

  const team1 = match.team1 || match.teamA || match.homeTeam || null;
  const team2 = match.team2 || match.teamB || match.awayTeam || null;

  const tournamentId = match.tournamentId ?? tournament?.id ?? "";

  const team1Id =
    match.team1Id ?? match.teamAId ?? match.homeTeamId ?? team1?.id ?? "";

  const team2Id =
    match.team2Id ?? match.teamBId ?? match.awayTeamId ?? team2?.id ?? "";

  return {
    ...match,
    id: match.id,
    name: match.name || match.matchName || "",
    tournamentId,

    tournamentName:
      match.tournamentName ||
      tournament?.name ||
      tournament?.tournamentName ||
      "",

    team1Id,
    team2Id,

    team1Name:
      match.team1Name ||
      match.teamAName ||
      team1?.name ||
      team1?.teamName ||
      "",

    team2Name:
      match.team2Name ||
      match.teamBName ||
      team2?.name ||
      team2?.teamName ||
      "",

    matchDate: match.matchDate || match.date || "",
    time: match.time || "",
    venue: match.venue || "",
    matchType: match.matchType || match.type || "LEAGUE",
    status: match.status || "SCHEDULED",
    overs: match.overs ?? 20,
    team1Score: match.team1Score ?? "",
    team2Score: match.team2Score ?? "",
    result: match.result || "",
    winner: match.winner || "",
    toss: match.toss || "",
  };
}

/* =========================================================
   MATCH SCHEDULE DATE / TIME FORMATTERS
========================================================= */

function formatMatchDateParts(value) {
  if (!value) return { day: "--", month: "TBA", year: "" };

  // Keep date-only values local and avoid UTC date shifting.
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return { day: "--", month: "Date TBA", year: "" };
  }

  return {
    day: new Intl.DateTimeFormat("en-IN", { day: "2-digit" }).format(date),
    month: new Intl.DateTimeFormat("en-IN", { month: "short" }).format(date),
    year: new Intl.DateTimeFormat("en-IN", { year: "numeric" }).format(date),
  };
}

function formatMatchTime(value) {
  if (!value) return "Time TBA";

  const text = String(value).trim();
  const match = text.match(/^(\d{1,2}):(\d{2})/);

  if (!match) return text;

  const date = new Date();
  date.setHours(Number(match[1]), Number(match[2]), 0, 0);

  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/* =========================================================
   CRICKET BALL / OVER HELPERS
========================================================= */

// 2.3 overs = 2 completed overs + 3 balls = 15 legal balls.
// Do not use normal decimal arithmetic for cricket overs.

function formatCricketOvers(balls) {
  const totalBalls = Math.max(0, Math.floor(Number(balls) || 0));

  const completedOvers = Math.floor(totalBalls / 6);
  const remainingBalls = totalBalls % 6;

  return `${completedOvers}.${remainingBalls}`;
}

function cricketOversToBalls(overs) {
  if (overs === null || overs === undefined || overs === "") return 0;

  const value = String(overs).trim();
  const match = value.match(/^(\d+)(?:\.(\d))?$/);

  if (!match) return 0;

  const completedOvers = Number(match[1]);
  const ballsInOver = match[2] === undefined ? 0 : Number(match[2]);

  if (
    !Number.isFinite(completedOvers) ||
    !Number.isFinite(ballsInOver) ||
    ballsInOver < 0 ||
    ballsInOver > 5
  ) {
    return 0;
  }

  return completedOvers * 6 + ballsInOver;
}

function getApiInningsBalls(innings) {
  if (!innings) return 0;

  const ballsValue = innings.balls ?? innings.totalBalls ?? innings.total_balls;

  if (ballsValue !== null && ballsValue !== undefined && ballsValue !== "") {
    return Math.max(0, Math.floor(Number(ballsValue) || 0));
  }

  return cricketOversToBalls(innings.overs ?? innings.over);
}

/* =========================================================
   INNINGS HELPERS
========================================================= */

function getInningsTeamId(innings) {
  return (
    innings?.battingTeam?.id ??
    innings?.battingTeam?.team?.id ??
    innings?.battingTeamId ??
    innings?.batting_team_id ??
    innings?.teamId ??
    innings?.team?.id ??
    null
  );
}

function getInningsTeamName(innings) {
  const battingTeam = innings?.battingTeam;

  if (typeof battingTeam === "string") {
    return battingTeam;
  }

  return (
    battingTeam?.name ||
    battingTeam?.teamName ||
    innings?.battingTeamName ||
    innings?.teamName ||
    innings?.team?.name ||
    ""
  );
}

function getInningsNumber(innings) {
  return Number(
    innings?.inningsNumber ?? innings?.innings_number ?? innings?.number ?? 1,
  );
}

function getMainTeamInnings(inningsList, teamId, teamName, history = []) {
  const normalizedTeamId = String(teamId ?? "");

  const normalizedTeamName = String(teamName || "")
    .trim()
    .toLowerCase();

  // First try matching the innings' own batting team.
  const teamInnings = inningsList.filter((innings) => {
    const inningsTeamId = getInningsTeamId(innings);

    if (inningsTeamId != null && normalizedTeamId) {
      return String(inningsTeamId) === normalizedTeamId;
    }

    const inningsTeamName = getInningsTeamName(innings).trim().toLowerCase();

    return Boolean(
      normalizedTeamName &&
      inningsTeamName &&
      inningsTeamName === normalizedTeamName,
    );
  });

  if (teamInnings.length) {
    return [...teamInnings].sort(
      (a, b) => getInningsNumber(a) - getInningsNumber(b),
    )[0];
  }

  // Fallback: use delivery battingTeamId when the innings object
  // does not contain batting-team information.
  const historyTeamIds = new Set(
    history
      .filter(
        (delivery) =>
          delivery?.battingTeamId != null || delivery?.batting_team_id != null,
      )
      .filter((delivery) => {
        const deliveryTeamId =
          delivery.battingTeamId ?? delivery.batting_team_id;

        return String(deliveryTeamId) === normalizedTeamId;
      })
      .map((delivery) => {
        return String(
          delivery.inningsId ??
            delivery.innings_id ??
            delivery.innings?.id ??
            delivery.inningsNumber ??
            delivery.innings_number ??
            "",
        );
      }),
  );

  const fallback = inningsList.filter((innings) => {
    const inningsId = String(
      innings?.id ??
        innings?.inningsId ??
        innings?.innings_id ??
        getInningsNumber(innings),
    );

    return historyTeamIds.has(inningsId);
  });

  if (fallback.length) {
    return [...fallback].sort(
      (a, b) => getInningsNumber(a) - getInningsNumber(b),
    )[0];
  }

  return null;
}

/* =========================================================
   DELIVERY HELPERS
========================================================= */

function getDeliveryInningsNumber(delivery) {
  const value =
    delivery?.inningsNumber ??
    delivery?.innings_number ??
    delivery?.innings?.inningsNumber ??
    delivery?.innings?.innings_number ??
    delivery?.innings?.number;

  if (value == null || value === "") return null;

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function getDeliveryInningsId(delivery) {
  return (
    delivery?.inningsId ??
    delivery?.innings_id ??
    delivery?.innings?.id ??
    delivery?.innings?.inningsId ??
    null
  );
}

function getDeliveryTeamId(delivery) {
  return (
    delivery?.battingTeamId ??
    delivery?.batting_team_id ??
    delivery?.battingTeam?.id ??
    delivery?.batting_team?.id ??
    null
  );
}

function isLegalDelivery(delivery) {
  if (typeof delivery?.legalBall === "boolean") {
    return delivery.legalBall;
  }

  if (typeof delivery?.legal_ball === "boolean") {
    return delivery.legal_ball;
  }

  const extras = String(
    delivery?.extraType ??
      delivery?.extra_type ??
      delivery?.extrasType ??
      delivery?.extras_type ??
      "",
  ).toUpperCase();

  if (
    extras.includes("WD") ||
    extras.includes("WIDE") ||
    extras.includes("NB") ||
    extras.includes("NO_BALL") ||
    extras.includes("NO BALL")
  ) {
    return false;
  }

  return true;
}

function getDeliveryRuns(delivery) {
  return Number(
    delivery?.teamRuns ??
      delivery?.team_runs ??
      delivery?.totalRuns ??
      delivery?.total_runs ??
      0,
  );
}

function getDeliveryWicket(delivery) {
  return Boolean(
    delivery?.wicket ?? delivery?.isWicket ?? delivery?.is_wicket ?? false,
  );
}

/*
  Prefer innings ID matching.
  If IDs are unavailable, use innings number.
  Never assign an unknown delivery to an innings by guessing.
*/

function getHistoryForInnings(history, innings) {
  if (!Array.isArray(history) || !innings) return [];

  const inningsNumber = getInningsNumber(innings);

  const inningsId =
    innings?.id ?? innings?.inningsId ?? innings?.innings_id ?? null;

  return history.filter((delivery) => {
    const deliveryInningsId = getDeliveryInningsId(delivery);
    const deliveryNumber = getDeliveryInningsNumber(delivery);

    if (inningsId != null && deliveryInningsId != null) {
      return String(inningsId) === String(deliveryInningsId);
    }

    if (deliveryNumber != null) {
      return deliveryNumber === inningsNumber;
    }

    return false;
  });
}

/* =========================================================
   CREATE SCORE FROM API + BALL HISTORY
========================================================= */

function createInningsScore(innings, history = []) {
  if (!innings) return null;

  const runsValue = innings.runs ?? innings.totalRuns ?? innings.total_runs;

  const wicketsValue =
    innings.wickets ?? innings.totalWickets ?? innings.total_wickets;

  const historyRuns = history.reduce(
    (total, delivery) => total + getDeliveryRuns(delivery),
    0,
  );

  const historyWickets = history.filter(getDeliveryWicket).length;

  const historyLegalBalls = history.filter(isLegalDelivery).length;

  const apiBalls = getApiInningsBalls(innings);

  // Use history as a correction when the innings API is stale.
  // Example: API says 2.0 but history contains 15 legal balls.
  const balls = Math.max(apiBalls, historyLegalBalls);

  const runs =
    runsValue !== null && runsValue !== undefined
      ? Number(runsValue)
      : historyRuns;

  const wickets =
    wicketsValue !== null && wicketsValue !== undefined
      ? Number(wicketsValue)
      : historyWickets;

  return {
    runs,
    wickets,
    balls,
    overs: formatCricketOvers(balls),
    score: `${runs}-${wickets}`,
    status: innings.status || "",
  };
}

/* =========================================================
   SCORECARD TEAM NAME
========================================================= */

function getScorecardTeamName(innings, match) {
  const name = getInningsTeamName(innings);

  if (name) return name;

  const battingTeamId = getInningsTeamId(innings);

  if (
    battingTeamId != null &&
    String(battingTeamId) === String(match.team1Id)
  ) {
    return match.team1Name || "Team 1";
  }

  if (
    battingTeamId != null &&
    String(battingTeamId) === String(match.team2Id)
  ) {
    return match.team2Name || "Team 2";
  }

  return `Innings ${getInningsNumber(innings)}`;
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function Matches() {
  const [matches, setMatches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [tournaments, setTournaments] = useState([]);

  const [inningsScores, setInningsScores] = useState({});

  const [loading, setLoading] = useState(true);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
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

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tournamentFilter, setTournamentFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyMatch);

  // Full scorecard states
  const [viewScorecard, setViewScorecard] = useState(null);
  const [scorecardInnings, setScorecardInnings] = useState([]);
  const [scorecardHistory, setScorecardHistory] = useState([]);
  const [scorecardLoading, setScorecardLoading] = useState(false);
  const [scorecardError, setScorecardError] = useState("");

  // Selected innings tab
  const [selectedInnings, setSelectedInnings] = useState(1);

  /* =======================================================
     LOAD MATCHES + TOURNAMENTS
  ======================================================= */

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [matchResponse, tournamentResponse] = await Promise.all([
        matchAPI.getAll(),
        tournamentAPI.getAll(),
      ]);

      const matchData = extractArray(matchResponse)
        .map(normalizeMatch)
        .filter(Boolean);

      const tournamentData = extractArray(tournamentResponse)
        .map(normalizeTournament)
        .filter((item) => item && item.id && item.name);

      setMatches(matchData);
      setTournaments(tournamentData);
      setTeams([]);
    } catch (err) {
      console.error("Failed to load match data:", err);

      setError(
        err?.response?.data?.message ||
          "Failed to load matches and tournaments.",
      );
    } finally {
      setLoading(false);
    }
  };

  /* =======================================================
     LOAD FULL SCORECARD
  ======================================================= */

  const openScorecard = async (match) => {
    try {
      setViewScorecard(match);
      setScorecardLoading(true);
      setScorecardError("");

      setSelectedInnings(1);
      setScorecardInnings([]);
      setScorecardHistory([]);

      const [inningsResponse, historyResponse] = await Promise.all([
        inningsAPI.getByMatch(match.id),
        scoreAPI.getBallHistory(match.id),
      ]);

      const innings = extractArray(inningsResponse);
      const history = extractArray(historyResponse);

      const sortedInnings = [...innings].sort(
        (a, b) => getInningsNumber(a) - getInningsNumber(b),
      );

      setScorecardInnings(sortedInnings);
      setScorecardHistory(history);

      if (sortedInnings.length > 0) {
        setSelectedInnings(getInningsNumber(sortedInnings[0]));
      } else {
        setScorecardError("No innings have been recorded for this match yet.");
      }
    } catch (err) {
      console.error("Failed to load full scorecard:", err);

      setScorecardError(
        err?.response?.data?.message ||
          "Unable to load the full scorecard. Please try again.",
      );
    } finally {
      setScorecardLoading(false);
    }
  };

  const closeScorecard = () => {
    setViewScorecard(null);
    setScorecardInnings([]);
    setScorecardHistory([]);
    setScorecardError("");
    setSelectedInnings(1);
  };

  /* =======================================================
     LOAD TEAMS FOR TOURNAMENT
  ======================================================= */

  const loadTeamsForTournament = async (tournamentId) => {
    if (!tournamentId) {
      setTeams([]);
      return [];
    }

    try {
      setTeamsLoading(true);
      setError("");

      const response = await teamAPI.getByTournament(tournamentId);

      const teamData = extractArray(response)
        .map(normalizeTeam)
        .filter((team) => team && team.id && team.name);

      setTeams(teamData);

      return teamData;
    } catch (err) {
      console.error("Failed to load tournament teams:", err);

      setTeams([]);

      setError(
        err?.response?.data?.message ||
          "Failed to load teams for this tournament.",
      );

      return [];
    } finally {
      setTeamsLoading(false);
    }
  };

  /* =======================================================
     INITIAL LOAD
  ======================================================= */

  useEffect(() => {
    loadData();
  }, []);

  /* =======================================================
     LOAD LIVE + COMPLETED INNINGS SCORES
  ======================================================= */

  useEffect(() => {
    let active = true;

    const refreshInningsScores = async () => {
      const scoreMatches = matches.filter((match) => {
        const status = String(match.status || "").toUpperCase();

        return status === "LIVE" || status === "COMPLETED";
      });

      if (!scoreMatches.length) {
        if (active) setInningsScores({});
        return;
      }

      const results = await Promise.all(
        scoreMatches.map(async (match) => {
          try {
            // Fetch innings AND delivery history together.
            const [inningsResponse, historyResponse] = await Promise.all([
              inningsAPI.getByMatch(match.id),
              scoreAPI.getBallHistory(match.id),
            ]);

            const inningsList = extractArray(inningsResponse);
            const history = extractArray(historyResponse);

            const team1Innings = getMainTeamInnings(
              inningsList,
              match.team1Id,
              match.team1Name,
              history,
            );

            const team2Innings = getMainTeamInnings(
              inningsList,
              match.team2Id,
              match.team2Name,
              history,
            );

            const team1History = team1Innings
              ? getHistoryForInnings(history, team1Innings)
              : [];

            const team2History = team2Innings
              ? getHistoryForInnings(history, team2Innings)
              : [];

            return {
              matchId: String(match.id),
              team1: createInningsScore(team1Innings, team1History),
              team2: createInningsScore(team2Innings, team2History),
            };
          } catch (err) {
            console.error(`Failed to load innings for match ${match.id}:`, err);

            return {
              matchId: String(match.id),
              failed: true,
            };
          }
        }),
      );

      if (!active) return;

      setInningsScores((previous) => {
        const updated = {};

        results.forEach((item) => {
          if (!item || item.failed) {
            const old = previous[item?.matchId];

            if (old) updated[item.matchId] = old;
            return;
          }

          updated[item.matchId] = {
            team1: item.team1,
            team2: item.team2,
          };
        });

        return updated;
      });
    };

    refreshInningsScores();

    const hasLiveMatches = matches.some(
      (match) => String(match.status || "").toUpperCase() === "LIVE",
    );

    let intervalId = null;

    if (hasLiveMatches) {
      intervalId = window.setInterval(() => {
        refreshInningsScores();
      }, 5000);
    }

    return () => {
      active = false;

      if (intervalId) {
        window.clearInterval(intervalId);
      }
    };
  }, [matches]);

  /* =======================================================
     FORM CHANGE
  ======================================================= */

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  /* =======================================================
     TOURNAMENT CHANGE
  ======================================================= */

  const handleTournamentChange = async (event) => {
    const tournamentId = event.target.value;

    setForm((previous) => ({
      ...previous,
      tournamentId,
      team1Id: "",
      team2Id: "",
      team1: "",
      team2: "",
    }));

    setTeams([]);

    if (tournamentId) {
      await loadTeamsForTournament(tournamentId);
    }
  };

  /* =======================================================
     OPEN CREATE MODAL
  ======================================================= */

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...emptyMatch });
    setTeams([]);
    setError("");
    setSuccess("");
    setModalOpen(true);
  };

  /* =======================================================
     OPEN EDIT MODAL
  ======================================================= */

  const openEditModal = async (match) => {
    setEditingId(match.id);
    setError("");
    setSuccess("");

    const tournamentId = match.tournamentId || "";

    let loadedTeams = [];

    if (tournamentId) {
      loadedTeams = await loadTeamsForTournament(tournamentId);
    }

    const team1Id = match.team1Id ? String(match.team1Id) : "";
    const team2Id = match.team2Id ? String(match.team2Id) : "";

    const team1 = loadedTeams.find((team) => String(team.id) === team1Id);

    const team2 = loadedTeams.find((team) => String(team.id) === team2Id);

    setForm({
      id: match.id,
      name: match.name || "",
      tournamentId,
      team1Id,
      team2Id,
      team1: team1?.name || match.team1Name || "",
      team2: team2?.name || match.team2Name || "",
      matchDate: match.matchDate || "",
      time: match.time || "",
      venue: match.venue || "",
      matchType: match.matchType || "LEAGUE",
      status: match.status || "SCHEDULED",
      overs: match.overs ?? 20,
      team1Score: match.team1Score ?? "",
      team2Score: match.team2Score ?? "",
      result: match.result || "",
      toss: match.toss || "",
    });

    setModalOpen(true);
  };

  /* =======================================================
     CLOSE CREATE / EDIT MODAL
  ======================================================= */

  const closeModal = () => {
    if (saving) return;

    setModalOpen(false);
    setEditingId(null);
    setForm({ ...emptyMatch });
    setTeams([]);
    setError("");
  };

  /* =======================================================
     SAVE MATCH
  ======================================================= */

  const handleSave = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const tournamentId = form.tournamentId;
    const team1Id = form.team1Id;
    const team2Id = form.team2Id;

    if (!tournamentId) {
      setError("Please select a tournament.");
      return;
    }

    if (!team1Id) {
      setError("Please select Team 1.");
      return;
    }

    if (!team2Id) {
      setError("Please select Team 2.");
      return;
    }

    if (String(team1Id) === String(team2Id)) {
      setError("Team 1 and Team 2 must be different.");
      return;
    }

    if (!form.matchDate) {
      setError("Please select match date.");
      return;
    }

    const team1 = teams.find((team) => String(team.id) === String(team1Id));

    const team2 = teams.find((team) => String(team.id) === String(team2Id));

    const payload = {
      name:
        form.name?.trim() ||
        `${team1?.name || "Team 1"} vs ${team2?.name || "Team 2"}`,

      tournamentId: Number(tournamentId),
      teamAId: Number(team1Id),
      teamBId: Number(team2Id),

      matchDate: form.matchDate,
      time: form.time || null,
      venue: form.venue?.trim() || null,
      matchType: form.matchType || "LEAGUE",
      status: form.status || "SCHEDULED",
      overs: form.overs ? Number(form.overs) : 20,

      team1Score: form.team1Score === "" ? null : Number(form.team1Score),

      team2Score: form.team2Score === "" ? null : Number(form.team2Score),

      result: form.result?.trim() || null,
      toss: form.toss?.trim() || null,
    };

    try {
      setSaving(true);

      if (editingId) {
        await matchAPI.update(editingId, payload);
        setSuccess("Match updated successfully.");
      } else {
        await matchAPI.create(payload);
        setSuccess("Match created successfully.");
      }

      await loadData();

      setTeams([]);
      setForm({ ...emptyMatch });
      setEditingId(null);

      window.setTimeout(() => {
        setModalOpen(false);
        setSuccess("");
      }, 700);
    } catch (err) {
      console.error("Save match error:", err);

      const backendMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.response?.data;

      setError(
        typeof backendMessage === "string"
          ? backendMessage
          : "Failed to save match.",
      );
    } finally {
      setSaving(false);
    }
  };

  /* =======================================================
     DELETE MATCH
  ======================================================= */

  const handleDelete = async (id) => {
    if (!id) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this match?",
    );

    if (!confirmed) return;

    try {
      setError("");

      await matchAPI.delete(id);

      setMatches((previous) =>
        previous.filter((match) => String(match.id) !== String(id)),
      );

      setInningsScores((previous) => {
        const updated = { ...previous };
        delete updated[String(id)];
        return updated;
      });

      setSuccess("Match deleted successfully.");

      window.setTimeout(() => {
        setSuccess("");
      }, 2500);
    } catch (err) {
      console.error("Delete match error:", err);

      setError(err?.response?.data?.message || "Failed to delete match.");
    }
  };

  /* =======================================================
     FILTER MATCHES
  ======================================================= */
  const filteredMatches = useMemo(() => {
    const searchValue = search.trim().toLowerCase();

    return matches
      .filter((match) => {
        const searchableFields = [
          match.name,
          match.team1Name,
          match.team2Name,
          match.tournamentName,
          match.venue,
          match.matchType,
          match.status,
          match.result,
          match.winner,
        ];

        const matchesSearch =
          !searchValue ||
          searchableFields.some((field) =>
            String(field || "")
              .toLowerCase()
              .includes(searchValue),
          );

        const matchesStatus =
          statusFilter === "ALL" ||
          String(match.status || "").toUpperCase() === statusFilter;

        const matchesTournament =
          tournamentFilter === "ALL" ||
          String(match.tournamentId) === String(tournamentFilter);

        return matchesSearch && matchesStatus && matchesTournament;
      })
      .sort((a, b) => {
        const priority = (status) => {
          const value = String(status || "").toUpperCase();

          if (value === "LIVE") return 0;
          if (value === "SCHEDULED" || value === "UPCOMING") return 1;
          if (value === "COMPLETED") return 2;
          if (value === "CANCELLED") return 3;

          return 4;
        };

        const statusDifference = priority(a.status) - priority(b.status);

        if (statusDifference !== 0) return statusDifference;

        const dateA = a.matchDate
          ? new Date(`${String(a.matchDate).slice(0, 10)}T00:00:00`).getTime()
          : Number.MAX_SAFE_INTEGER;

        const dateB = b.matchDate
          ? new Date(`${String(b.matchDate).slice(0, 10)}T00:00:00`).getTime()
          : Number.MAX_SAFE_INTEGER;

        if (priority(a.status) >= 2) return dateB - dateA;

        return dateA - dateB;
      });
  }, [matches, search, statusFilter, tournamentFilter]);
  // const filteredMatches = useMemo(() => {
  //   const searchValue = search.trim().toLowerCase();

  //   return matches
  //     .filter((match) => {
  //       const matchesSearch =
  //         !searchValue ||
  //         String(match.name || "")
  //           .toLowerCase()
  //           .includes(searchValue) ||
  //         String(match.team1Name || "")
  //           .toLowerCase()
  //           .includes(searchValue) ||
  //         String(match.team2Name || "")
  //           .toLowerCase()
  //           .includes(searchValue) ||
  //         String(match.venue || "")
  //           .toLowerCase()
  //           .includes(searchValue);

  //       const matchesStatus =
  //         statusFilter === "ALL" ||
  //         String(match.status).toUpperCase() === statusFilter;

  //       const matchesTournament =
  //         tournamentFilter === "ALL" ||
  //         String(match.tournamentId) === String(tournamentFilter);

  //       return matchesSearch && matchesStatus && matchesTournament;
  //     })
  //     .sort((a, b) => {
  //       const priority = (status) => {
  //         const value = String(status || "").toUpperCase();
  //         if (value === "LIVE") return 0;
  //         if (value === "SCHEDULED" || value === "UPCOMING") return 1;
  //         if (value === "COMPLETED") return 2;
  //         if (value === "CANCELLED") return 3;
  //         return 4;
  //       };

  //       const statusDifference = priority(a.status) - priority(b.status);
  //       if (statusDifference !== 0) return statusDifference;

  //       const dateA = a.matchDate
  //         ? new Date(`${String(a.matchDate).slice(0, 10)}T00:00:00`).getTime()
  //         : Number.MAX_SAFE_INTEGER;
  //       const dateB = b.matchDate
  //         ? new Date(`${String(b.matchDate).slice(0, 10)}T00:00:00`).getTime()
  //         : Number.MAX_SAFE_INTEGER;

  //       if (priority(a.status) >= 2) return dateB - dateA;
  //       return dateA - dateB;
  //     });
  // }, [matches, search, statusFilter, tournamentFilter]);

  /* =======================================================
     STATS
  ======================================================= */

  const totalMatches = matches.length;

  const scheduledMatches = matches.filter(
    (match) => String(match.status).toUpperCase() === "SCHEDULED",
  ).length;

  const liveMatches = matches.filter(
    (match) => String(match.status).toUpperCase() === "LIVE",
  ).length;

  const completedMatches = matches.filter(
    (match) => String(match.status).toUpperCase() === "COMPLETED",
  ).length;

  /* =======================================================
     SELECTED SCORECARD INNINGS
  ======================================================= */

  const selectedInningsData = useMemo(() => {
    return (
      scorecardInnings.find(
        (innings) => getInningsNumber(innings) === Number(selectedInnings),
      ) || null
    );
  }, [scorecardInnings, selectedInnings]);

  const selectedInningsHistory = useMemo(() => {
    if (!selectedInningsData) return [];

    return getHistoryForInnings(scorecardHistory, selectedInningsData);
  }, [scorecardHistory, selectedInningsData]);

  /* =======================================================
     LOADING
  ======================================================= */

  if (loading) {
    return (
      <div className="matches-page">
        <div className="matches-loading">
          <RefreshCw size={28} className="spin" />
          <span>Loading matches...</span>
        </div>
      </div>
    );
  }

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="matches-page">
      {/* HEADER */}

      <div className="page-header">
        <div>
          <div className="eyebrow">
            <Trophy size={15} />
            MATCH CENTER
          </div>

          <h1>Matches</h1>
          <p>Create, schedule and manage tournament matches.</p>
        </div>

        <div className="header-actions">
          {/* <button className="refresh-btn" onClick={loadData} disabled={loading}>
            <RefreshCw size={16} />
            Refresh
          </button> */}
          <button className="refresh-btn" onClick={loadData} disabled={loading}>
            <RefreshCw size={16} className={loading ? "spin" : ""} />
            {loading ? "loading..." : "Refresh"}
          </button>

          {canManageMatches() && (
            <button className="primary-btn" onClick={openCreateModal}>
              <Plus size={18} />
              Create Match
            </button>
          )}
        </div>
      </div>

      {/* ALERTS */}

      {error && (
        <div className="alert error">
          <AlertCircle size={18} />
          <span>{error}</span>

          <button onClick={() => setError("")}>
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="alert success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      {/* STAT CARDS */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">
            <CalendarDays size={20} />
          </div>
          <div>
            <span>Total Matches</span>
            <strong>{totalMatches}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <Clock3 size={20} />
          </div>
          <div>
            <span>Scheduled</span>
            <strong>{scheduledMatches}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon live">
            <span />
          </div>
          <div>
            <span>Live</span>
            <strong>{liveMatches}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <span>Completed</span>
            <strong>{completedMatches}</strong>
          </div>
        </div>
      </div>

      {/* FILTER BAR */}

      <div className="filter-card">
        <div className="search-box">
          <Search size={18} />

          <input
            type="text"
            placeholder="Search matches, teams, tournaments or venue..."
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
          />

          {search && (
            <button
              type="button"
              className="clear-search"
              onClick={clearSearch}
              title="Clear search"
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>
        {/* <div className="search-box">
          <Search size={18} />

          <input
            type="text"
            placeholder="Search matches, teams or venue..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div> */}

        <select
          value={tournamentFilter}
          onChange={(event) => setTournamentFilter(event.target.value)}
        >
          <option value="ALL">All Tournaments</option>

          {tournaments.map((tournament) => (
            <option key={tournament.id} value={tournament.id}>
              {tournament.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="ALL">All Status</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="LIVE">Live</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* MATCH LIST */}

      <section className="matches-card">
        <div className="matches-section-heading">
          <div>
            <span className="section-kicker">FIXTURES & RESULTS</span>
            <h2>Match Schedule</h2>
            <p>Track fixtures, match details and results.</p>
          </div>

          <span className="match-count">{filteredMatches.length} Matches</span>
        </div>

        {filteredMatches.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Trophy size={30} />
            </div>

            <h3>No matches found</h3>
            <p>Create a match or change your filters.</p>

            {canManageMatches() && (
              <button className="primary-btn" onClick={openCreateModal}>
                <Plus size={17} />
                Create Match
              </button>
            )}
          </div>
        ) : (
          <div className="matches-grid">
            {filteredMatches.map((match) => {
              const status = String(match.status || "SCHEDULED").toUpperCase();

              const team1Name = match.team1Name || "Team 1";
              const team2Name = match.team2Name || "Team 2";

              const inningsData = inningsScores[String(match.id)];

              const team1InningsScore = inningsData?.team1;
              const team2InningsScore = inningsData?.team2;

              const showScores = status === "LIVE" || status === "COMPLETED";

              const team1DisplayScore = team1InningsScore
                ? team1InningsScore.score
                : match.team1Score !== "" && match.team1Score != null
                  ? match.team1Score
                  : null;

              const team2DisplayScore = team2InningsScore
                ? team2InningsScore.score
                : match.team2Score !== "" && match.team2Score != null
                  ? match.team2Score
                  : null;

              const team1Initials = team1Name
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((word) => word[0])
                .join("")
                .toUpperCase();

              const team2Initials = team2Name
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((word) => word[0])
                .join("")
                .toUpperCase();

              return (
                <article
                  className={`match-card match-card-${status.toLowerCase()}`}
                  key={match.id}
                >
                  <div className="match-card-top">
                    <div className="match-tournament">
                      <span className="tournament-icon">
                        <Trophy size={14} />
                      </span>

                      <span>{match.tournamentName || "Tournament"}</span>
                    </div>

                    <span className={`status ${status.toLowerCase()}`}>
                      {status}
                    </span>
                  </div>

                  <div className="match-card-title">
                    <span>{match.name || `${team1Name} vs ${team2Name}`}</span>

                    <span className="match-type-label">
                      {(match.matchType || "LEAGUE").replaceAll("_", " ")}
                    </span>
                  </div>

                  {/* PROMINENT FIXTURE DATE / TIME */}
                  {(() => {
                    const dateParts = formatMatchDateParts(match.matchDate);

                    return (
                      <div className="match-schedule-strip">
                        <div className="schedule-date-tile">
                          <strong>{dateParts.day}</strong>
                          <span>{dateParts.month}</span>
                          {dateParts.year && <small>{dateParts.year}</small>}
                        </div>

                        <div className="schedule-time-block">
                          <span className="schedule-label">
                            {status === "LIVE"
                              ? "MATCH IN PROGRESS"
                              : status === "COMPLETED"
                                ? "MATCH FINISHED"
                                : "MATCH DAY"}
                          </span>
                          <strong>
                            <Clock3 size={16} />
                            {formatMatchTime(match.time)}
                          </strong>
                        </div>

                        <div className="schedule-format">
                          <span>{match.overs || 20}</span>
                          <small>OVERS</small>
                        </div>
                      </div>
                    );
                  })()}

                  {/* TEAM SCORES */}

                  <div className="match-team-versus">
                    <div className="match-team-block">
                      <div className="team-avatar team-avatar-one">
                        {team1Initials || "T1"}
                      </div>

                      <strong className="match-team-name">{team1Name}</strong>

                      {showScores && team1DisplayScore !== null && (
                        <div className="match-score-wrapper">
                          <span className="match-team-score">
                            {team1DisplayScore}
                          </span>

                          {team1InningsScore && (
                            <small className="match-overs">
                              {team1InningsScore.overs} ov
                            </small>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="match-vs-divider">
                      <span>VS</span>
                    </div>

                    <div className="match-team-block">
                      <div className="team-avatar team-avatar-two">
                        {team2Initials || "T2"}
                      </div>

                      <strong className="match-team-name">{team2Name}</strong>

                      {showScores && team2DisplayScore !== null && (
                        <div className="match-score-wrapper">
                          <span className="match-team-score">
                            {team2DisplayScore}
                          </span>

                          {team2InningsScore && (
                            <small className="match-overs">
                              {team2InningsScore.overs} ov
                            </small>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* LIVE SCORE LOADING */}

                  {status === "LIVE" &&
                    !team1InningsScore &&
                    !team2InningsScore && (
                      <div className="match-score-loading">
                        <RefreshCw size={13} className="spin" />
                        <span>Waiting for live score...</span>
                      </div>
                    )}

                  {/* RESULT */}

                  {status === "COMPLETED" && match.result && (
                    <div className="match-result">
                      <Trophy size={14} />
                      <span>{match.result}</span>
                    </div>
                  )}

                  <div className="match-card-divider" />

                  {/* FOOTER */}

                  <div className="match-card-footer">
                    <div className="match-meta">
                      <div className="match-venue-meta">
                        <MapPin size={15} />
                        <span>{match.venue || "Venue to be announced"}</span>
                      </div>
                    </div>

                    <div className="row-actions">
                      <button
                        className="icon-btn scorecard-view-btn"
                        title="View full scorecard"
                        onClick={() => openScorecard(match)}
                      >
                        <Eye size={16} />
                      </button>

                      {canManageMatches() && (
                        <>
                          <button
                            className="icon-btn"
                            title="Edit match"
                            onClick={() => openEditModal(match)}
                          >
                            <Edit3 size={16} />
                          </button>

                          <button
                            className="icon-btn danger"
                            title="Delete match"
                            onClick={() => handleDelete(match.id)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* CREATE / EDIT MODAL */}

      {modalOpen && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <div>
                <div className="modal-eyebrow">
                  <Shield size={14} />
                  MATCH MANAGEMENT
                </div>

                <h2>{editingId ? "Edit Match" : "Create Match"}</h2>

                <p>
                  Select a tournament first. Teams will automatically load for
                  that tournament.
                </p>
              </div>

              <button
                className="close-btn"
                onClick={closeModal}
                disabled={saving}
              >
                <X size={20} />
              </button>
            </div>

            {error && (
              <div className="modal-error">
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            {success && (
              <div className="modal-success">
                <CheckCircle2 size={17} />
                {success}
              </div>
            )}

            <form onSubmit={handleSave} className="match-form">
              <div className="form-group full">
                <label>Match Name</label>

                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Example: Semi Final 1"
                />
              </div>

              <div className="form-group full">
                <label>
                  Tournament <span>*</span>
                </label>

                <select
                  name="tournamentId"
                  value={form.tournamentId}
                  onChange={handleTournamentChange}
                >
                  <option value="">Select Tournament</option>

                  {tournaments.map((tournament) => (
                    <option key={tournament.id} value={tournament.id}>
                      {tournament.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* TEAM SELECTION */}

              <div className="team-selection">
                <div className="team-box">
                  <label>
                    Team 1<span>*</span>
                  </label>

                  <div className="select-wrapper">
                    <Users size={16} />

                    <select
                      name="team1Id"
                      value={form.team1Id}
                      onChange={handleChange}
                      disabled={
                        !form.tournamentId || teamsLoading || teams.length === 0
                      }
                    >
                      <option value="">
                        {!form.tournamentId
                          ? "Select tournament first"
                          : teamsLoading
                            ? "Loading teams..."
                            : teams.length === 0
                              ? "No teams available"
                              : "Select Team 1"}
                      </option>

                      {teams.map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="vs-box">VS</div>

                <div className="team-box">
                  <label>
                    Team 2<span>*</span>
                  </label>

                  <div className="select-wrapper">
                    <Users size={16} />

                    <select
                      name="team2Id"
                      value={form.team2Id}
                      onChange={handleChange}
                      disabled={
                        !form.tournamentId || teamsLoading || teams.length === 0
                      }
                    >
                      <option value="">
                        {!form.tournamentId
                          ? "Select tournament first"
                          : teamsLoading
                            ? "Loading teams..."
                            : teams.length === 0
                              ? "No teams available"
                              : "Select Team 2"}
                      </option>

                      {teams.map((team) => (
                        <option
                          key={team.id}
                          value={team.id}
                          disabled={String(team.id) === String(form.team1Id)}
                        >
                          {team.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* TEAM STATUS */}

              {form.tournamentId && (
                <div className="team-status">
                  {teamsLoading ? (
                    <>
                      <RefreshCw size={15} className="spin" />
                      Loading teams for selected tournament...
                    </>
                  ) : teams.length === 0 ? (
                    <>
                      <AlertCircle size={15} />
                      No teams found for this tournament. Create or assign teams
                      to this tournament first.
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} />
                      {teams.length} team
                      {teams.length !== 1 ? "s" : ""} available for this
                      tournament.
                    </>
                  )}
                </div>
              )}

              {/* DATE / TIME */}

              <div className="form-group">
                <label>
                  Match Date <span>*</span>
                </label>

                <input
                  type="date"
                  name="matchDate"
                  value={form.matchDate}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label>Time</label>

                <input
                  type="time"
                  name="time"
                  value={form.time}
                  onChange={handleChange}
                />
              </div>

              {/* VENUE */}

              <div className="form-group">
                <label>Venue</label>

                <input
                  type="text"
                  name="venue"
                  value={form.venue}
                  onChange={handleChange}
                  placeholder="Stadium / Ground"
                />
              </div>

              {/* MATCH TYPE */}

              <div className="form-group">
                <label>Match Type</label>

                <select
                  name="matchType"
                  value={form.matchType}
                  onChange={handleChange}
                >
                  <option value="LEAGUE">League</option>
                  <option value="QUARTER_FINAL">Quarter Final</option>
                  <option value="SEMI_FINAL">Semi Final</option>
                  <option value="FINAL">Final</option>
                  <option value="FRIENDLY">Friendly</option>
                </select>
              </div>

              {/* OVERS */}

              <div className="form-group">
                <label>Overs</label>

                <input
                  type="number"
                  name="overs"
                  min="1"
                  max="100"
                  value={form.overs}
                  onChange={handleChange}
                />
              </div>

              {/* STATUS */}

              <div className="form-group">
                <label>Status</label>

                <select
                  name="status"
                  value={form.status}
                  onChange={handleChange}
                >
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="LIVE">Live</option>
                  <option value="UPCOMING">Upcoming</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>

              {/* MODAL FOOTER */}

              <div className="modal-footer">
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
                  className="primary-btn save-btn"
                  disabled={
                    saving ||
                    teamsLoading ||
                    !form.tournamentId ||
                    !form.team1Id ||
                    !form.team2Id ||
                    teams.length < 2
                  }
                >
                  {saving ? (
                    <>
                      <RefreshCw size={17} className="spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={17} />
                      {editingId ? "Update Match" : "Create Match"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================
          FULL SCORECARD MODAL
      ===================================================== */}

      {viewScorecard && (
        <div
          className="modal-overlay scorecard-overlay"
          onClick={closeScorecard}
        >
          <div
            className="scorecard-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="scorecard-modal-header">
              <div>
                <div className="modal-eyebrow">
                  <Trophy size={14} />
                  MATCH SCORECARD
                </div>

                <h2>
                  {viewScorecard.name ||
                    `${viewScorecard.team1Name} vs ${viewScorecard.team2Name}`}
                </h2>

                <p>
                  {viewScorecard.tournamentName || "Tournament"}
                  {viewScorecard.venue ? ` • ${viewScorecard.venue}` : ""}
                </p>
              </div>

              <button
                type="button"
                className="close-btn"
                onClick={closeScorecard}
              >
                <X size={20} />
              </button>
            </div>

            <div className="scorecard-modal-body">
              {scorecardLoading ? (
                <div className="scorecard-loading">
                  <RefreshCw size={25} className="spin" />
                  <span>Loading complete scorecard...</span>
                </div>
              ) : scorecardError ? (
                <div className="scorecard-message">
                  <AlertCircle size={20} />
                  <span>{scorecardError}</span>
                </div>
              ) : (
                <>
                  {/* MATCH SUMMARY */}

                  <div className="scorecard-match-summary">
                    <div>
                      <span>{viewScorecard.team1Name || "Team 1"}</span>

                      <strong>
                        {inningsScores[String(viewScorecard.id)]?.team1
                          ?.score ||
                          viewScorecard.team1Score ||
                          "Yet to bat"}
                      </strong>
                    </div>

                    <span className="scorecard-summary-vs">VS</span>

                    <div>
                      <span>{viewScorecard.team2Name || "Team 2"}</span>

                      <strong>
                        {inningsScores[String(viewScorecard.id)]?.team2
                          ?.score ||
                          viewScorecard.team2Score ||
                          "Yet to bat"}
                      </strong>
                    </div>
                  </div>

                  {viewScorecard.result && (
                    <div className="scorecard-result">
                      <Trophy size={16} />
                      {viewScorecard.result}
                    </div>
                  )}

                  {/* INNINGS TABS */}

                  {scorecardInnings.length > 0 && (
                    <>
                      <div className="scorecard-innings-tabs">
                        {scorecardInnings.map((innings) => {
                          const number = getInningsNumber(innings);

                          const tabScore = createInningsScore(
                            innings,
                            getHistoryForInnings(scorecardHistory, innings),
                          );

                          return (
                            <button
                              key={innings.id || number}
                              type="button"
                              className={`scorecard-innings-tab ${
                                selectedInnings === number ? "active" : ""
                              }`}
                              onClick={() => setSelectedInnings(number)}
                            >
                              <span>
                                {number === 1
                                  ? "1st Innings"
                                  : number === 2
                                    ? "2nd Innings"
                                    : `${number}th Innings`}
                              </span>

                              <small>
                                {tabScore?.runs ?? 0}/{tabScore?.wickets ?? 0}
                              </small>
                            </button>
                          );
                        })}
                      </div>

                      {/* SELECTED INNINGS SCORECARD */}

                      {selectedInningsData && (
                        <section
                          className="scorecard-innings-section"
                          key={
                            selectedInningsData.id ||
                            getInningsNumber(selectedInningsData)
                          }
                        >
                          {(() => {
                            const innings = selectedInningsData;
                            const inningsNumber = getInningsNumber(innings);

                            // IMPORTANT:
                            // Use the API's overs value when balls is absent,
                            // and reconcile it with legal deliveries.
                            const inningsScore = createInningsScore(
                              innings,
                              selectedInningsHistory,
                            );

                            const score = {
                              teamName: getScorecardTeamName(
                                innings,
                                viewScorecard,
                              ),
                              runs: inningsScore?.runs ?? 0,
                              wickets: inningsScore?.wickets ?? 0,
                              balls: inningsScore?.balls ?? 0,
                              overs: inningsScore?.overs ?? "0.0",
                              target: innings.target ?? null,
                            };

                            return (
                              <>
                                <div className="scorecard-innings-heading">
                                  <div>
                                    <span className="section-kicker">
                                      INNINGS {inningsNumber}
                                    </span>

                                    <h3>{score.teamName}</h3>
                                  </div>

                                  <div className="scorecard-innings-total">
                                    <strong>
                                      {score.runs}/{score.wickets}
                                    </strong>

                                    <span>{score.overs} Overs</span>
                                  </div>
                                </div>

                                {selectedInningsHistory.length > 0 ? (
                                  <MatchScorecard
                                    history={selectedInningsHistory}
                                    score={score}
                                    selectedMatch={viewScorecard}
                                    inningsNumber={inningsNumber}
                                  />
                                ) : (
                                  <div className="scorecard-no-history">
                                    <AlertCircle size={17} />
                                    <span>
                                      Ball-by-ball details are not available for
                                      this innings.
                                    </span>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </section>
                      )}
                    </>
                  )}
                </>
              )}
            </div>

            <div className="scorecard-modal-footer">
              <button
                type="button"
                className="cancel-btn"
                onClick={closeScorecard}
              >
                Close Scorecard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
