import { useEffect, useMemo, useState } from "react";
import MatchScorecard from "../pages/MatchScorecard";
import { useNavigate, useLocation } from "react-router-dom";
import { ROLES, normalizeRole } from "../constants/roles";
import {
  ArrowLeft,
  ChevronDown,
  CircleDot,
  Clock3,
  Flag,
  History,
  Play,
  RotateCcw,
  Save,
  ShieldAlert,
  Trophy,
  User,
  Users,
  X,
  Zap,
} from "lucide-react";
import "./Scoreboard.css";

import {
  inningsAPI,
  matchAPI,
  playerAPI,
  scoreAPI,
  tournamentAPI,
} from "../services/api";

/* =========================================================
   HELPERS
========================================================= */

const getStoredRole = () => {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "{}");

    return String(
      user?.role || user?.userRole || user?.authorities?.[0]?.authority || "",
    )
      .replace("ROLE_", "")
      .toUpperCase();
  } catch {
    return "";
  }
};

const canManageScores = () => {
  return ["ADMIN", "ORGANIZER", "SCORER"].includes(getStoredRole());
};

const emptyBatsman = {
  name: "",
  runs: 0,
  balls: 0,
  fours: 0,
  sixes: 0,
};

const emptyBowler = {
  name: "",
  runs: 0,
  wickets: 0,
  balls: 0,
};

const emptyScore = {
  teamName: "",
  runs: 0,
  wickets: 0,
  balls: 0,
  overs: "0.0",
  target: null,
  striker: { ...emptyBatsman },
  nonStriker: { ...emptyBatsman },
  bowler: { ...emptyBowler },
};

/* Super Over rules: 1 over (6 legal balls) and 2 wickets per innings. */
const SUPER_OVER_MAX_BALLS = 6;
const SUPER_OVER_MAX_WICKETS = 2;

const isTiedResultText = (text) => /\btied\b/i.test(String(text || ""));

/* Summary of the latest Super Over pair, built from the saved innings list. */
const buildSuperOverSummary = (rows = []) => {
  const superOverRows = rows
    .filter((row) => Number(row?.inningsNumber || 0) >= 3)
    .sort((a, b) => Number(a.inningsNumber) - Number(b.inningsNumber));
  if (!superOverRows.length) return null;

  const last = superOverRows[superOverRows.length - 1];
  const lastNumber = Number(last.inningsNumber);
  const pair =
    lastNumber % 2 === 0 && superOverRows.length > 1
      ? [superOverRows[superOverRows.length - 2], last]
      : [last];

  return {
    round: Math.floor((lastNumber - 3) / 2) + 1,
    innings: pair.map((row) => ({
      team: row?.battingTeam?.teamName || row?.battingTeam?.name || "",
      runs: Number(row?.runs ?? 0),
      wickets: Number(row?.wickets ?? 0),
    })),
  };
};

const formatSuperOverSummary = (summary) =>
  summary
    ? summary.innings
        .map(
          (inn) =>
            `${inn.team || "Team"} ${inn.runs}${
              inn.wickets != null ? `/${inn.wickets}` : ""
            }`,
        )
        .join(" vs ")
    : "";

const normalizeResponse = (response) => {
  return response?.data ?? response ?? {};
};

const getMatchId = (match) => {
  return match?.id ?? match?.matchId;
};

const getTournamentId = (match) => {
  return (
    match?.tournamentId ??
    match?.tournamentID ??
    match?.tournament?.id ??
    match?.tournament?.tournamentId
  );
};

const getMatchStatus = (match) => {
  return String(match?.status || "").toUpperCase();
};

const getTournamentName = (tournament) => {
  return (
    tournament?.name ||
    tournament?.tournamentName ||
    tournament?.tournament_name ||
    tournament?.shortName ||
    "Unnamed tournament"
  );
};

const getTeamId = (match, side) => {
  const team =
    side === 1
      ? match?.team1 || match?.teamA || match?.homeTeam
      : match?.team2 || match?.teamB || match?.awayTeam;

  return (
    team?.id ||
    (side === 1
      ? match?.team1Id || match?.teamAId || match?.homeTeamId
      : match?.team2Id || match?.teamBId || match?.awayTeamId)
  );
};

const getTeamName = (match, side) => {
  if (!match) return "";

  if (side === 1) {
    return (
      match?.team1?.name ||
      match?.team1?.teamName ||
      match?.teamA?.name ||
      match?.teamA?.teamName ||
      match?.team1Name ||
      match?.teamAName ||
      match?.homeTeam?.name ||
      match?.homeTeam?.teamName ||
      match?.homeTeamName ||
      "Team 1"
    );
  }

  return (
    match?.team2?.name ||
    match?.team2?.teamName ||
    match?.teamB?.name ||
    match?.teamB?.teamName ||
    match?.team2Name ||
    match?.teamBName ||
    match?.awayTeam?.name ||
    match?.awayTeam?.teamName ||
    match?.awayTeamName ||
    "Team 2"
  );
};

const getMatchName = (match) => {
  const explicitName = match?.name || match?.matchName;

  if (explicitName) {
    return explicitName;
  }

  return `${getTeamName(match, 1)} vs ${getTeamName(match, 2)}`;
};

const getWinnerFromMatch = (match) => {
  if (match?.winner) return match.winner;

  const result = String(match?.result || "").trim();

  const winnerMatch = result.match(/^(.*?)\s+won by\s+/i);

  return winnerMatch?.[1]?.trim() || null;
};

const buildMatchUpdatePayload = (match, overrides = {}) => ({
  name: match?.name || getMatchName(match),
  tournamentId: getTournamentId(match) ? Number(getTournamentId(match)) : null,
  teamAId: getTeamId(match, 1) ? Number(getTeamId(match, 1)) : null,
  teamBId: getTeamId(match, 2) ? Number(getTeamId(match, 2)) : null,
  matchDate: match?.matchDate || null,
  time: match?.time || null,
  venue: match?.venue || null,
  matchType: match?.matchType || null,
  overs: match?.overs ?? null,
  status: overrides.status ?? match?.status ?? "SCHEDULED",
  team1Score: overrides.team1Score ?? match?.team1Score ?? null,
  team2Score: overrides.team2Score ?? match?.team2Score ?? null,
  result: overrides.result ?? match?.result ?? null,
  toss: overrides.toss ?? match?.toss ?? null,
});

const normalizeMatch = (match) => ({
  ...match,
  tournamentId: getTournamentId(match),
  name: getMatchName(match),
});

// Convert cricket notation to legal balls. Example: 2.3 = 15 balls,
// never 2.3 decimal overs and never just 3 balls.
const getBallCount = (overs) => {
  if (overs === null || overs === undefined || overs === "") return 0;

  const value = String(overs).trim();
  const match = value.match(/^(\d+)(?:\.(\d))?$/);

  if (!match) return 0;

  const completedOvers = Number(match[1]);
  const ballsInOver = match[2] === undefined ? 0 : Number(match[2]);

  if (!Number.isFinite(completedOvers) || ballsInOver < 0 || ballsInOver > 5) {
    return 0;
  }

  return completedOvers * 6 + ballsInOver;
};

// When the API supplies `overs`, it is authoritative cricket notation.
// This avoids a `balls: 3` current-over field incorrectly replacing 2.3.
const getInningsTotalBalls = (innings) => {
  if (!innings) return 0;

  const oversValue = innings.overs ?? innings.over;
  if (oversValue !== null && oversValue !== undefined && oversValue !== "") {
    return getBallCount(oversValue);
  }

  const ballsValue = innings.balls ?? innings.totalBalls ?? innings.total_balls;
  return Math.max(0, Number(ballsValue) || 0);
};

const getDeliveryInningsNumber = (delivery) => {
  const value =
    delivery?.inningsNumber ??
    delivery?.innings_number ??
    delivery?.innings?.inningsNumber ??
    delivery?.innings?.innings_number ??
    delivery?.innings?.number;

  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const formatOvers = (balls) => {
  const numericBalls = Number(balls || 0);

  return `${Math.floor(numericBalls / 6)}.${numericBalls % 6}`;
};

const normalizeDeliveryRecord = (record, index) => {
  const batsmanRuns = Number(record?.batsmanRuns ?? 0);
  const teamRuns = Number(record?.teamRuns ?? record?.runs ?? batsmanRuns);
  const ballType = String(record?.ballType || record?.label || "");
  const wicketValue = record?.wicket;
  const legalValue = record?.legalBall;

  const wicket =
    wicketValue === true ||
    wicketValue === 1 ||
    String(wicketValue).toLowerCase() === "true";

  const legalBall =
    legalValue === undefined || legalValue === null
      ? !/wide|no.?ball|\bwd\b|\bnb\b/i.test(ballType)
      : legalValue === true ||
        legalValue === 1 ||
        String(legalValue).toLowerCase() === "true";

  const striker =
    record?.strikerName || record?.striker || record?.batterName || "";

  const nonStriker = record?.nonStrikerName || record?.nonStriker || "";

  const bowler = record?.bowlerName || record?.bowler || "";

  return {
    ...record,
    id: record?.id ?? `restored-${index}`,
    label: ballType || (wicket ? "W" : String(teamRuns)),
    teamRuns,
    batsmanRuns,
    wicket,
    legalBall,
    wicketType: record?.wicketType || "",
    description:
      record?.description || `${striker || "Batter"} vs ${bowler || "Bowler"}`,
    striker,
    nonStriker,
    bowler,
    timestamp: record?.timestamp || "",
  };
};

const getCurrentOverStartIndex = (deliveries = []) => {
  let legalBalls = 0;
  let currentOverStart = 0;

  deliveries.forEach((delivery, index) => {
    if (delivery?.legalBall) {
      legalBalls += 1;
      if (legalBalls % 6 === 0) currentOverStart = index + 1;
    }
  });

  return currentOverStart;
};

const rebuildPlayerStatistics = (deliveries = []) => {
  const batting = {};
  const bowling = {};

  deliveries.forEach((delivery) => {
    const batter = String(delivery?.striker || "").trim();
    const bowler = String(delivery?.bowler || "").trim();
    const runs = Number(delivery?.batsmanRuns || 0);
    const teamRuns = Number(delivery?.teamRuns || 0);

    if (batter) {
      batting[batter] ||= {
        name: batter,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
      };

      batting[batter].runs += runs;
      if (delivery?.legalBall) batting[batter].balls += 1;
      if (runs === 4) batting[batter].fours += 1;
      if (runs === 6) batting[batter].sixes += 1;
    }

    if (bowler) {
      bowling[bowler] ||= {
        name: bowler,
        runs: 0,
        wickets: 0,
        balls: 0,
      };

      bowling[bowler].runs += teamRuns;
      if (delivery?.legalBall) bowling[bowler].balls += 1;

      const wicketType = String(delivery?.wicketType || "").toUpperCase();
      if (
        delivery?.wicket &&
        ![
          "RUN_OUT",
          "RETIRED_HURT",
          "OBSTRUCTING_FIELD",
          "RETIRED_OUT",
        ].includes(wicketType)
      ) {
        bowling[bowler].wickets += 1;
      }
    }
  });

  return { batting, bowling };
};

/* =========================================================
   COMPONENT
========================================================= */

export default function Scoreboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const requestedMatchId =
    location.state?.matchId != null ? String(location.state.matchId) : "";
  const [matches, setMatches] = useState([]);
  const [tournaments, setTournaments] = useState([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState(() => {
    try {
      return localStorage.getItem("myvscric:lastTournamentId") || "";
    } catch {
      return "";
    }
  });
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [matchId, setMatchId] = useState("");
  const [currentInningsId, setCurrentInningsId] = useState(null);
  const [activeBattingTeamId, setActiveBattingTeamId] = useState(null);
  // Complete match history is kept separately from the active innings history.
  const [allInnings, setAllInnings] = useState([]);
  const [allDeliveryHistory, setAllDeliveryHistory] = useState([]);
  const [selectedScorecardInnings, setSelectedScorecardInnings] = useState(1);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [lastAction, setLastAction] = useState("");

  const [score, setScore] = useState(emptyScore);

  const [strikerName, setStrikerName] = useState("");
  const [nonStrikerName, setNonStrikerName] = useState("");
  const [bowlerName, setBowlerName] = useState("");
  const [nextBowlerName, setNextBowlerName] = useState("");
  const [registeredPlayers, setRegisteredPlayers] = useState([]);
  const [playersLoading, setPlayersLoading] = useState(false);

  const [currentOverBalls, setCurrentOverBalls] = useState([]);
  const [history, setHistory] = useState([]);

  const [selectedRuns, setSelectedRuns] = useState(0);

  const [inningsCompleted, setInningsCompleted] = useState(false);
  const [matchCompleted, setMatchCompleted] = useState(false);
  const [bowlerChangeRequired, setBowlerChangeRequired] = useState(false);

  const [matchResult, setMatchResult] = useState(null);
  const [firstInningsRuns, setFirstInningsRuns] = useState(null);
  const [superOverActive, setSuperOverActive] = useState(false);
  const [superOverInningsNumber, setSuperOverInningsNumber] = useState(0);
  const [superOverFirstRuns, setSuperOverFirstRuns] = useState(null);

  const [showExceptionPanel, setShowExceptionPanel] = useState(false);
  const [exceptionType, setExceptionType] = useState("NO_BALL");
  const [exceptionRuns, setExceptionRuns] = useState(0);
  const [exceptionWicket, setExceptionWicket] = useState(false);
  const [exceptionWicketType, setExceptionWicketType] = useState("RUN_OUT");
  const [exceptionDismissedBatter, setExceptionDismissedBatter] =
    useState("STRIKER");
  const [exceptionDescription, setExceptionDescription] = useState("");
  const [exceptionFielderName, setExceptionFielderName] = useState("");
  // Toss Configuration State
  const [showTossModal, setShowTossModal] = useState(false);
  const [tossWinner, setTossWinner] = useState("");
  const [tossDecision, setTossDecision] = useState("BAT");

  const canUpdate = useMemo(() => canManageScores(), []);
  const loadMatches = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await matchAPI.getAll();
      const data = normalizeResponse(response);

      const allMatches = (
        Array.isArray(data)
          ? data
          : data?.data || data?.content || data?.matches || []
      ).map(normalizeMatch);

      // Dashboard madhun आलेला match ID सर्वात आधी वापरा.
      const requestedMatch = requestedMatchId
        ? allMatches.find(
            (item) => String(getMatchId(item)) === String(requestedMatchId),
          )
        : null;

      if (requestedMatch) {
        const requestedTournamentId = getTournamentId(requestedMatch);

        if (requestedTournamentId) {
          setSelectedTournamentId(String(requestedTournamentId));

          try {
            localStorage.setItem(
              "myvscric:lastTournamentId",
              String(requestedTournamentId),
            );
          } catch (error) {
            console.warn("Unable to save tournament:", error);
          }
        }

        setMatches(
          allMatches.filter(
            (match) =>
              String(getTournamentId(match)) === String(requestedTournamentId),
          ),
        );

        // जुना savedMatchId वापरू नका.
        await initializeMatch(requestedMatch);
        return;
      }

      // Dashboard match ID नसेल तर normal tournament filtering.
      if (!selectedTournamentId) {
        setMatches([]);
        return;
      }

      const list = allMatches.filter(
        (match) =>
          String(getTournamentId(match)) === String(selectedTournamentId),
      );

      setMatches(list);

      // फक्त dashboard वरून match आलेला नसल्यास saved match वापरा.
      const savedMatchId = localStorage.getItem("myvscric:lastMatchId");

      const savedMatch = savedMatchId
        ? list.find((item) => String(getMatchId(item)) === String(savedMatchId))
        : null;

      if (savedMatch) {
        await initializeMatch(savedMatch);
      }
    } catch (err) {
      console.error("LOAD MATCHES ERROR:", err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to load matches.",
      );
    } finally {
      setLoading(false);
    }
  };
  const loadTournaments = async () => {
    const response = await tournamentAPI.getAll();
    const data = normalizeResponse(response);
    const list = Array.isArray(data)
      ? data
      : data?.data || data?.content || data?.tournaments || [];

    setTournaments(
      list
        .filter((tournament) => tournament?.id)
        .map((tournament) => ({
          ...tournament,
          name: getTournamentName(tournament),
        })),
    );
  };

  useEffect(() => {
    loadTournaments().catch((err) => {
      console.error("LOAD TOURNAMENTS ERROR:", err);
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to load tournaments.",
      );
    });
  }, []);
  useEffect(() => {
    setSelectedMatch(null);
    setMatchId("");
    resetScoreboardUI();

    if (requestedMatchId || selectedTournamentId) {
      loadMatches();
    } else {
      setMatches([]);
    }
  }, [selectedTournamentId, requestedMatchId]);
  // useEffect(() => {
  //   setSelectedMatch(null);
  //   setMatchId("");
  //   resetScoreboardUI();

  //   if (selectedTournamentId) {
  //     loadMatches();
  //   } else {
  //     setMatches([]);
  //   }
  // }, [selectedTournamentId]);

  useEffect(() => {
    let cancelled = false;
    const loadPlayers = async () => {
      if (!selectedMatch) {
        setRegisteredPlayers([]);
        return;
      }
      try {
        setPlayersLoading(true);
        const response = await playerAPI.getAll();
        const data = normalizeResponse(response);
        const rows = Array.isArray(data)
          ? data
          : data?.data || data?.content || data?.players || [];
        if (!cancelled) setRegisteredPlayers(rows.filter(Boolean));
      } catch (err) {
        console.error("LOAD REGISTERED PLAYERS ERROR:", err);
        if (!cancelled) setRegisteredPlayers([]);
      } finally {
        if (!cancelled) setPlayersLoading(false);
      }
    };
    loadPlayers();
    return () => {
      cancelled = true;
    };
  }, [selectedMatch?.id, selectedMatch?.matchId]);

  const normalizePlayerOption = (player) => ({
    id: player?.id ?? player?.playerId ?? player?.player_id ?? player?.name,
    name: String(
      player?.name || player?.playerName || player?.fullName || "",
    ).trim(),
    teamId:
      player?.teamId ??
      player?.team?.id ??
      player?.team_id ??
      player?.team?.teamId,
    teamName: String(
      player?.team?.teamName ||
        player?.team?.name ||
        player?.teamName ||
        player?.team_name ||
        "",
    ).trim(),
    role: String(player?.role || player?.playerRole || "").toLowerCase(),
  });

  const team1IdForPlayers = getTeamId(selectedMatch, 1);
  const team2IdForPlayers = getTeamId(selectedMatch, 2);
  const team1NameForPlayers = getTeamName(selectedMatch, 1);
  const team2NameForPlayers = getTeamName(selectedMatch, 2);
  const activeBattingSideById =
    activeBattingTeamId != null &&
    String(activeBattingTeamId) === String(team2IdForPlayers)
      ? 2
      : activeBattingTeamId != null &&
          String(activeBattingTeamId) === String(team1IdForPlayers)
        ? 1
        : null;
  const activeBattingSide =
    activeBattingSideById ??
    (String(score?.teamName || "")
      .trim()
      .toLowerCase() === String(team2NameForPlayers).trim().toLowerCase()
      ? 2
      : 1);
  const activeBowlingSide = 3 - activeBattingSide;
  const battingTeamIdForPlayers =
    activeBattingSide === 1 ? team1IdForPlayers : team2IdForPlayers;
  const bowlingTeamIdForPlayers =
    activeBowlingSide === 1 ? team1IdForPlayers : team2IdForPlayers;
  const battingTeamNameForPlayers =
    activeBattingSide === 1 ? team1NameForPlayers : team2NameForPlayers;
  const bowlingTeamNameForPlayers =
    activeBowlingSide === 1 ? team1NameForPlayers : team2NameForPlayers;

  const playersForTeam = (teamId, teamName) =>
    registeredPlayers
      .map(normalizePlayerOption)
      .filter(
        (player) =>
          player.name &&
          ((teamId != null &&
            player.teamId != null &&
            String(player.teamId) === String(teamId)) ||
            (teamName &&
              player.teamName &&
              player.teamName.toLowerCase() ===
                String(teamName).toLowerCase())),
      )
      .filter(
        (player, index, list) =>
          list.findIndex(
            (candidate) =>
              candidate.name.toLowerCase() === player.name.toLowerCase(),
          ) === index,
      )
      .sort((a, b) => a.name.localeCompare(b.name));

  const battingTeamPlayers = playersForTeam(
    battingTeamIdForPlayers,
    battingTeamNameForPlayers,
  );
  const bowlingTeamPlayers = playersForTeam(
    bowlingTeamIdForPlayers,
    bowlingTeamNameForPlayers,
  );

  useEffect(() => {
    if (!matchId || !history.length) return;
    try {
      localStorage.setItem(
        `myvscric:history:${matchId}`,
        JSON.stringify(history),
      );
    } catch (cacheError) {
      console.warn("Unable to cache scoreboard history:", cacheError);
    }
  }, [matchId, history]);

  const resetScoreboardUI = () => {
    setScore(emptyScore);
    setCurrentInningsId(null);
    setActiveBattingTeamId(null);
    setStrikerName("");
    setNonStrikerName("");
    setBowlerName("");
    setNextBowlerName("");
    setCurrentOverBalls([]);
    setHistory([]);
    setAllInnings([]);
    setAllDeliveryHistory([]);
    setSelectedRuns(0);
    setInningsCompleted(false);
    setMatchCompleted(false);
    setBowlerChangeRequired(false);
    setMatchResult(null);
    setFirstInningsRuns(null);
    setSuperOverActive(false);
    setSuperOverInningsNumber(0);
    setSuperOverFirstRuns(null);
    setLastAction("");
    setShowExceptionPanel(false);
    setExceptionType("NO_BALL");
    setExceptionRuns(0);
    setExceptionWicket(false);
    setExceptionWicketType("RUN_OUT");
    setExceptionDismissedBatter("STRIKER");
    setExceptionDescription("");
    setTossWinner("");
    setTossDecision("BAT");
  };

  const persistActivePlayers = async (id, striker, nonStriker, bowler) => {
    if (!id) return;

    const activePlayers = {
      striker: String(striker ?? ""),
      nonStriker: String(nonStriker ?? ""),
      bowler: String(bowler ?? ""),
      savedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(
        `myvscric:activePlayers:${id}`,
        JSON.stringify(activePlayers),
      );
    } catch (storageError) {
      console.warn("Unable to cache active players:", storageError);
    }

    try {
      await scoreAPI.updateActivePlayers(id, {
        striker: striker ?? "",
        nonStriker: nonStriker ?? "",
        bowler: bowler ?? "",
      });
    } catch (persistError) {
      console.warn(
        "Unable to persist active scoreboard players:",
        persistError,
      );
    }
  };

  const initializeMatch = async (match, fallbackBattingTeamId = null) => {
    const id = getMatchId(match);

    if (!id) return;

    try {
      try {
        localStorage.setItem("myvscric:lastMatchId", String(id));
        const tournamentId = getTournamentId(match) || selectedTournamentId;
        if (tournamentId) {
          localStorage.setItem(
            "myvscric:lastTournamentId",
            String(tournamentId),
          );
        }
      } catch (storageError) {
        console.warn("Unable to persist selected match:", storageError);
      }

      setLoading(true);
      setError("");

      setSelectedMatch(match);
      setMatchId(String(id));
      setAllInnings([]);
      setAllDeliveryHistory([]);

      resetScoreboardUI();
      if (fallbackBattingTeamId != null) {
        setActiveBattingTeamId(Number(fallbackBattingTeamId));
      }

      const status = getMatchStatus(match);
      let loadedInningsRows = [];

      let cachedActivePlayers = {
        striker: "",
        nonStriker: "",
        bowler: "",
      };
      let databaseActivePlayers = {
        striker: "",
        nonStriker: "",
        bowler: "",
      };

      {
        try {
          const cachedPlayers = JSON.parse(
            localStorage.getItem(`myvscric:activePlayers:${id}`) || "null",
          );
          if (cachedPlayers) {
            cachedActivePlayers = {
              striker: cachedPlayers.striker || "",
              nonStriker: cachedPlayers.nonStriker || "",
              bowler: cachedPlayers.bowler || "",
            };
          }
        } catch (cacheError) {
          console.warn("Unable to restore cached active players:", cacheError);
        }

        setStrikerName(cachedActivePlayers.striker);
        setNonStrikerName(cachedActivePlayers.nonStriker);
        setBowlerName(cachedActivePlayers.bowler);

        if (status === "LIVE" || status === "COMPLETED") {
          try {
            const scoreResponse = await scoreAPI.getCurrent(id);
            const scoreData = normalizeResponse(scoreResponse);

            if (scoreData && Object.keys(scoreData).length > 0) {
              const scoreOversValue = scoreData?.overs ?? scoreData?.over;
              const balls =
                scoreOversValue !== undefined &&
                scoreOversValue !== null &&
                scoreOversValue !== ""
                  ? getBallCount(scoreOversValue)
                  : Math.max(
                      0,
                      Number(
                        scoreData?.balls ??
                          scoreData?.totalBalls ??
                          scoreData?.total_balls ??
                          0,
                      ) || 0,
                    );

              setScore({
                ...emptyScore,
                ...scoreData,
                balls,
                overs: formatOvers(balls),
                striker: {
                  ...emptyBatsman,
                  ...(typeof scoreData?.striker === "object"
                    ? scoreData.striker
                    : {}),
                  name:
                    typeof scoreData?.striker === "string"
                      ? scoreData.striker
                      : scoreData?.striker?.name ||
                        scoreData?.strikerName ||
                        "",
                },
                nonStriker: {
                  ...emptyBatsman,
                  ...(typeof scoreData?.nonStriker === "object"
                    ? scoreData.nonStriker
                    : {}),
                  name:
                    typeof scoreData?.nonStriker === "string"
                      ? scoreData.nonStriker
                      : scoreData?.nonStriker?.name ||
                        scoreData?.nonStrikerName ||
                        "",
                },
                bowler: {
                  ...emptyBowler,
                  ...(typeof scoreData?.bowler === "object"
                    ? scoreData.bowler
                    : {}),
                  name:
                    typeof scoreData?.bowler === "string"
                      ? scoreData.bowler
                      : scoreData?.bowler?.name || scoreData?.bowlerName || "",
                },
              });

              databaseActivePlayers = {
                striker:
                  (typeof scoreData?.striker === "string"
                    ? scoreData.striker
                    : scoreData?.striker?.name) ||
                  scoreData?.strikerName ||
                  "",
                nonStriker:
                  (typeof scoreData?.nonStriker === "string"
                    ? scoreData.nonStriker
                    : scoreData?.nonStriker?.name) ||
                  scoreData?.nonStrikerName ||
                  "",
                bowler:
                  (typeof scoreData?.bowler === "string"
                    ? scoreData.bowler
                    : scoreData?.bowler?.name) ||
                  scoreData?.bowlerName ||
                  "",
              };

              const restoredActivePlayers = {
                striker:
                  databaseActivePlayers.striker || cachedActivePlayers.striker,
                nonStriker:
                  databaseActivePlayers.nonStriker ||
                  cachedActivePlayers.nonStriker,
                bowler:
                  databaseActivePlayers.bowler || cachedActivePlayers.bowler,
              };

              setStrikerName(restoredActivePlayers.striker);
              setNonStrikerName(restoredActivePlayers.nonStriker);
              setBowlerName(restoredActivePlayers.bowler);
              setScore((previous) => ({
                ...previous,
                striker: {
                  ...previous.striker,
                  name: restoredActivePlayers.striker,
                },
                nonStriker: {
                  ...previous.nonStriker,
                  name: restoredActivePlayers.nonStriker,
                },
                bowler: {
                  ...previous.bowler,
                  name: restoredActivePlayers.bowler,
                },
              }));

              try {
                localStorage.setItem(
                  `myvscric:activePlayers:${id}`,
                  JSON.stringify(restoredActivePlayers),
                );
              } catch (storageError) {
                console.warn(
                  "Unable to cache restored active players:",
                  storageError,
                );
              }
            }
          } catch (err) {
            console.log("No current score yet.");
          }

          try {
            const inningsResponse = await inningsAPI.getCurrent(id);
            const inningsPayload = normalizeResponse(inningsResponse);
            const inningsData = Array.isArray(inningsPayload)
              ? inningsPayload[inningsPayload.length - 1]
              : inningsPayload?.data || inningsPayload;

            if (inningsData) {
              setCurrentInningsId(inningsData?.id || null);
              const inningsBattingTeamId =
                inningsData?.battingTeam?.id ??
                inningsData?.battingTeamId ??
                inningsData?.batting_team_id ??
                fallbackBattingTeamId;
              if (inningsBattingTeamId != null) {
                setActiveBattingTeamId(Number(inningsBattingTeamId));
              }
              const totalInningsBalls = getInningsTotalBalls(inningsData);

              setScore((prev) => {
                const hasInningsPosition =
                  inningsData?.overs !== undefined &&
                  inningsData?.overs !== null;
                const restoredBalls = hasInningsPosition
                  ? totalInningsBalls
                  : prev.balls;

                return {
                  ...prev,
                  runs:
                    inningsData?.runs ??
                    inningsData?.totalRuns ??
                    inningsData?.score ??
                    prev.runs,
                  wickets:
                    inningsData?.wickets ??
                    inningsData?.totalWickets ??
                    prev.wickets,
                  balls: restoredBalls,
                  overs: hasInningsPosition
                    ? formatOvers(restoredBalls)
                    : prev.overs || formatOvers(restoredBalls),
                  teamName:
                    inningsData?.battingTeam?.teamName ||
                    inningsData?.battingTeam?.name ||
                    inningsData?.teamName ||
                    (Number(inningsBattingTeamId) ===
                    Number(getTeamId(match, 1))
                      ? getTeamName(match, 1)
                      : Number(inningsBattingTeamId) ===
                          Number(getTeamId(match, 2))
                        ? getTeamName(match, 2)
                        : "") ||
                    prev.teamName,
                  target:
                    inningsData?.target ??
                    inningsData?.targetRuns ??
                    prev.target,
                };
              });
            }
          } catch (err) {
            console.log("No innings data yet.");
          }
        }
      }

      // Load every innings for the full match scorecard. Keep this separate
      // from the active-innings state used by the live scoring controls.
      try {
        const allInningsResponse = await inningsAPI.getByMatch(id);
        const inningsPayload = normalizeResponse(allInningsResponse);
        const inningsRows = Array.isArray(inningsPayload)
          ? inningsPayload
          : Array.isArray(inningsPayload?.data)
            ? inningsPayload.data
            : Array.isArray(inningsPayload?.content)
              ? inningsPayload.content
              : Array.isArray(inningsPayload?.innings)
                ? inningsPayload.innings
                : [];
        const sortedInningsRows = [...inningsRows].sort(
          (a, b) =>
            Number(a?.inningsNumber || 1) - Number(b?.inningsNumber || 1),
        );
        loadedInningsRows = sortedInningsRows;
        setAllInnings(sortedInningsRows);

        // Restore Super Over state after a page reload.
        const latestInningsNo = sortedInningsRows.reduce(
          (max, row) => Math.max(max, Number(row?.inningsNumber || 1)),
          0,
        );
        if (latestInningsNo >= 3) {
          const previousInnings = sortedInningsRows.find(
            (row) => Number(row?.inningsNumber) === latestInningsNo - 1,
          );
          setSuperOverActive(true);
          setSuperOverInningsNumber(latestInningsNo);
          setSuperOverFirstRuns(
            latestInningsNo % 2 === 0 && previousInnings
              ? Number(previousInnings.runs ?? 0)
              : null,
          );
        }
      } catch (inningsListError) {
        console.error("LOAD ALL INNINGS ERROR:", inningsListError);
        setAllInnings([]);
      }

      try {
        const historyResponse = await scoreAPI.getBallHistory(id);
        const historyPayload = normalizeResponse(historyResponse);
        const records = Array.isArray(historyPayload)
          ? historyPayload
          : Array.isArray(historyPayload?.data)
            ? historyPayload.data
            : Array.isArray(historyPayload?.content)
              ? historyPayload.content
              : [];

        const normalizedAllRecords = records.map(normalizeDeliveryRecord);
        setAllDeliveryHistory(normalizedAllRecords);

        let restoredHistory = [];

        if (records.length) {
          const inningsNumbers = records
            .map(getDeliveryInningsNumber)
            .filter((number) => number !== null);
          const latestInningsNumber = inningsNumbers.length
            ? Math.max(...inningsNumbers)
            : null;
          const inningsRecords =
            latestInningsNumber === null
              ? []
              : records.filter(
                  (record) =>
                    getDeliveryInningsNumber(record) === latestInningsNumber,
                );
          restoredHistory = inningsRecords.map(normalizeDeliveryRecord);
        } else {
          try {
            const cached = JSON.parse(
              localStorage.getItem(`myvscric:history:${id}`) || "[]",
            );
            if (Array.isArray(cached) && cached.length) {
              restoredHistory = cached.map(normalizeDeliveryRecord);
              setAllDeliveryHistory(restoredHistory);
            }
          } catch (cacheError) {
            console.warn("Unable to restore cached ball history:", cacheError);
          }
        }

        if (restoredHistory.length) {
          setHistory(restoredHistory);

          // Delivery history is the source of truth for legal balls. The
          // current-score/innings endpoints can contain a stale overs value
          // (for example 2.0) even when the recorded deliveries total 2.3.
          const historyLegalBalls = restoredHistory.reduce(
            (total, delivery) => total + (delivery?.legalBall ? 1 : 0),
            0,
          );
          setScore((previous) => ({
            ...previous,
            balls: historyLegalBalls,
            overs: formatOvers(historyLegalBalls),
          }));

          const currentOverStart = getCurrentOverStartIndex(restoredHistory);
          setCurrentOverBalls(restoredHistory.slice(currentOverStart));

          const { batting, bowling } = rebuildPlayerStatistics(restoredHistory);
          const lastDelivery = restoredHistory[restoredHistory.length - 1];
          const activePlayers = {
            striker:
              databaseActivePlayers.striker ||
              cachedActivePlayers.striker ||
              lastDelivery?.striker ||
              "",
            nonStriker:
              databaseActivePlayers.nonStriker ||
              cachedActivePlayers.nonStriker ||
              lastDelivery?.nonStriker ||
              "",
            bowler:
              databaseActivePlayers.bowler ||
              cachedActivePlayers.bowler ||
              lastDelivery?.bowler ||
              "",
          };

          setStrikerName(activePlayers.striker);
          setNonStrikerName(activePlayers.nonStriker);
          setBowlerName(activePlayers.bowler);

          setScore((previous) => ({
            ...previous,
            striker: {
              ...emptyBatsman,
              ...(batting[activePlayers.striker] || {}),
              name: activePlayers.striker,
            },
            nonStriker: {
              ...emptyBatsman,
              ...(batting[activePlayers.nonStriker] || {}),
              name: activePlayers.nonStriker,
            },
            bowler: {
              ...emptyBowler,
              ...(bowling[activePlayers.bowler] || {}),
              name: activePlayers.bowler,
            },
          }));
        } else {
          setHistory([]);
          setCurrentOverBalls([]);
        }

        const currentActivePlayers = {
          striker:
            databaseActivePlayers.striker || cachedActivePlayers.striker || "",
          nonStriker:
            databaseActivePlayers.nonStriker ||
            cachedActivePlayers.nonStriker ||
            "",
          bowler:
            databaseActivePlayers.bowler || cachedActivePlayers.bowler || "",
        };
        if (
          currentActivePlayers.striker ||
          currentActivePlayers.nonStriker ||
          currentActivePlayers.bowler
        ) {
          try {
            localStorage.setItem(
              `myvscric:activePlayers:${id}`,
              JSON.stringify(currentActivePlayers),
            );
          } catch (storageError) {
            console.warn(
              "Unable to cache restored active players:",
              storageError,
            );
          }
        }
      } catch (historyError) {
        console.warn("Unable to restore saved delivery history:", historyError);
        try {
          const cached = JSON.parse(
            localStorage.getItem(`myvscric:history:${id}`) || "[]",
          );
          if (Array.isArray(cached) && cached.length) {
            const restored = cached.map(normalizeDeliveryRecord);
            setHistory(restored);
            setCurrentOverBalls(
              restored.slice(getCurrentOverStartIndex(restored)),
            );
          }
        } catch (cacheError) {
          console.warn(
            "Unable to restore browser delivery backup:",
            cacheError,
          );
        }
      }

      const completed = status === "COMPLETED";
      const latestLoadedInnings =
        loadedInningsRows[loadedInningsRows.length - 1];
      const superOverInningsDone =
        Number(latestLoadedInnings?.inningsNumber || 0) >= 3 &&
        String(latestLoadedInnings?.status || "").toUpperCase() === "COMPLETED";

      setMatchCompleted(completed);
      setInningsCompleted(
        status === "INNINGS_COMPLETED" || completed || superOverInningsDone,
      );

      if (completed) {
        // A tied result must stay "TIED" after a reload so the Super Over
        // option is still offered (and offered again if the Super Over ties).
        const tied = isTiedResultText(match?.result);
        const superOverSummary = buildSuperOverSummary(loadedInningsRows);
        setMatchResult({
          winner: tied ? null : getWinnerFromMatch(match),
          result: match?.result || "Match completed",
          firstInningsScore: match?.team1Score ?? match?.team1Runs ?? null,
          secondInningsScore: match?.team2Score ?? match?.team2Runs ?? null,
          winnerTeam: null,
          resultType: tied ? "TIED" : "COMPLETED",
          superOverSummary,
        });

        if (match?.team1Score !== undefined && match?.team1Score !== null) {
          setFirstInningsRuns(Number(match.team1Score));
        }
      }
    } catch (err) {
      console.error("INITIALIZE MATCH ERROR:", err);
      setError(
        err?.response?.data?.message || err?.message || "Unable to open match.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleMatchSelect = async (event) => {
    const id = event.target.value;

    if (!id) {
      try {
        localStorage.removeItem("myvscric:lastMatchId");
      } catch {}
      setSelectedMatch(null);
      setMatchId("");
      resetScoreboardUI();
      return;
    }

    const match = matches.find(
      (item) => String(getMatchId(item)) === String(id),
    );

    if (match) {
      try {
        localStorage.setItem("myvscric:lastMatchId", String(id));
        if (selectedTournamentId) {
          localStorage.setItem(
            "myvscric:lastTournamentId",
            String(selectedTournamentId),
          );
        }
      } catch (storageError) {
        console.warn("Unable to save selected match:", storageError);
      }
      await initializeMatch(match);
    }
  };

  const handleStartMatch = () => {
    if (!canUpdate) {
      setError("You do not have permission to start this match.");
      return;
    }

    if (!matchId) {
      setError("Please select a match first.");
      return;
    }

    setTossWinner("");
    setTossDecision("BAT");
    setShowTossModal(true);
  };

  const confirmStartWithToss = async () => {
    if (!tossWinner || !tossDecision) {
      setError("Please select who won the toss and their decision.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setShowTossModal(false);

      const team1Name = getTeamName(selectedMatch, 1);
      const team2Name = getTeamName(selectedMatch, 2);
      const team1Id = getTeamId(selectedMatch, 1);
      const team2Id = getTeamId(selectedMatch, 2);
      const tossWinnerTeamId = Number(tossWinner);

      if (![Number(team1Id), Number(team2Id)].includes(tossWinnerTeamId)) {
        throw new Error(
          "Please select the toss winner from the two match teams.",
        );
      }

      const didTeam1BatFirst =
        tossWinnerTeamId === Number(team1Id)
          ? tossDecision === "BAT"
          : tossDecision === "BOWL";

      const tossWinnerName =
        tossWinnerTeamId === Number(team1Id) ? team1Name : team2Name;
      const tossInfo =
        `${tossWinnerName} won the toss and elected to ` +
        `${tossDecision.toLowerCase()} first`;

      const battingTeamId = didTeam1BatFirst ? team1Id : team2Id;
      const bowlingTeamId = didTeam1BatFirst ? team2Id : team1Id;

      if (!battingTeamId || !bowlingTeamId) {
        throw new Error("Unable to identify both teams for the toss.");
      }
      const startResponse = await matchAPI.start(matchId, {
        tossWinnerTeamId,
        tossDecision,
        toss: tossInfo,
      });

      const startedMatchPayload = normalizeResponse(startResponse);
      const returnedMatch =
        startedMatchPayload?.match ||
        startedMatchPayload?.data ||
        startedMatchPayload;
      const liveMatch = {
        ...selectedMatch,
        ...(returnedMatch && typeof returnedMatch === "object"
          ? returnedMatch
          : {}),
        status: "LIVE",
        toss: tossInfo,
      };

      const inningsResponse = await inningsAPI.getCurrent(Number(matchId));
      const inningsPayload = normalizeResponse(inningsResponse);
      const startedInnings = Array.isArray(inningsPayload)
        ? inningsPayload[inningsPayload.length - 1]
        : inningsPayload?.data || inningsPayload;

      if (Number(startedInnings?.inningsNumber) !== 1) {
        throw new Error(
          "The API did not return the first innings after starting the match.",
        );
      }

      const persistedBattingTeamId =
        startedInnings?.battingTeam?.id ??
        startedInnings?.battingTeamId ??
        startedInnings?.batting_team_id;

      if (persistedBattingTeamId == null) {
        throw new Error(
          "The API did not return the first-innings batting team.",
        );
      }

      if (Number(persistedBattingTeamId) !== Number(battingTeamId)) {
        const persistedTeamName =
          startedInnings?.battingTeam?.teamName ||
          startedInnings?.battingTeam?.name ||
          `Team ${persistedBattingTeamId}`;
        const selectedTeamName = didTeam1BatFirst ? team1Name : team2Name;
        throw new Error(
          `The API saved ${persistedTeamName} to bat, but ${selectedTeamName} was selected.`,
        );
      }

      setMatches((previousMatches) =>
        previousMatches.map((item) =>
          String(getMatchId(item)) === String(matchId) ? liveMatch : item,
        ),
      );
      setLastAction(tossInfo);
      await initializeMatch(liveMatch, Number(persistedBattingTeamId));
    } catch (err) {
      console.error("START MATCH WITH TOSS ERROR:", err);
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to start match with toss.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAnotherMatch = () => {
    setSuperOverActive(false);
    setSuperOverInningsNumber(0);
    setSuperOverFirstRuns(null);
    setSelectedMatch(null);
    setMatchId("");
    resetScoreboardUI();
  };

  const createBallEntry = ({
    label,
    teamRuns,
    batsmanRuns = 0,
    wicket = false,
    legalBall = true,
    wicketType = "",
    description = "",
    dismissedBatter = "STRIKER",
  }) => ({
    id: `${Date.now()}-${Math.random()}`,
    label,
    teamRuns: Number(teamRuns || 0),
    batsmanRuns: Number(batsmanRuns || 0),
    wicket: Boolean(wicket),
    legalBall: Boolean(legalBall),
    wicketType,
    dismissedBatter: wicket ? dismissedBatter : "",
    description,
    overBallNumber: currentOverBalls.length + 1,
    striker: strikerName,
    nonStriker: nonStrikerName,
    bowler: bowlerName,
    timestamp: new Date().toLocaleTimeString(),
  });

  const recordDelivery = async ({
    runs = 0,
    batsmanRuns = null,
    wicket = false,
    label = "",
    legalBall = true,
    wicketType = "",
    description = "",
    dismissedBatter = "STRIKER",
  }) => {
    if (!canUpdate) {
      setError("You do not have permission to update scores.");
      return false;
    }

    if (!matchId) {
      setError("Please select a match.");
      return false;
    }

    if (matchCompleted || inningsCompleted) {
      setError("This innings/match has already been completed.");
      return false;
    }

    if (bowlerChangeRequired) {
      setError("Please enter the new bowler before recording a ball.");
      return false;
    }

    if (!strikerName || !nonStrikerName || !bowlerName) {
      setError("Please select both batters and a bowler before scoring.");
      return false;
    }

    const numericRuns = Number(runs || 0);
    const numericBatsmanRuns =
      batsmanRuns === null ? numericRuns : Number(batsmanRuns || 0);

    if (numericRuns < 0 || numericBatsmanRuns < 0) {
      setError("Runs cannot be negative.");
      return false;
    }

    if (numericBatsmanRuns > numericRuns) {
      setError("Batsman runs cannot be greater than total team runs.");
      return false;
    }

    try {
      setSaving(true);
      setError("");

      await scoreAPI.recordBall({
        matchId: Number(matchId),
        striker: strikerName,
        nonStriker: nonStrikerName,
        bowler: bowlerName,
        runs: numericRuns,
        wicket: Boolean(wicket),
        ballType: label,
        batsmanRuns: numericBatsmanRuns,
        wicketType: wicket ? wicketType : null,
        description: description || null,
        legalBall: Boolean(legalBall),
      });

      const previousScore = score;
      const newRuns = Number(previousScore.runs || 0) + numericRuns;
      const newWickets = Number(previousScore.wickets || 0) + (wicket ? 1 : 0);
      const newBalls = Number(previousScore.balls || 0) + (legalBall ? 1 : 0);
      const newOvers = formatOvers(newBalls);

      const updatedStriker = {
        ...previousScore.striker,
        name: strikerName,
        runs: Number(previousScore.striker?.runs || 0) + numericBatsmanRuns,
        balls: Number(previousScore.striker?.balls || 0) + (legalBall ? 1 : 0),
        fours:
          Number(previousScore.striker?.fours || 0) +
          (numericBatsmanRuns === 4 ? 1 : 0),
        sixes:
          Number(previousScore.striker?.sixes || 0) +
          (numericBatsmanRuns === 6 ? 1 : 0),
      };

      const updatedBowler = {
        ...previousScore.bowler,
        name: bowlerName,
        runs: Number(previousScore.bowler?.runs || 0) + numericRuns,
        wickets: Number(previousScore.bowler?.wickets || 0) + (wicket ? 1 : 0),
        balls: Number(previousScore.bowler?.balls || 0) + (legalBall ? 1 : 0),
      };

      setScore((prev) => ({
        ...prev,
        runs: newRuns,
        wickets: newWickets,
        balls: newBalls,
        overs: newOvers,
        striker: updatedStriker,
        bowler: updatedBowler,
      }));

      const entry = createBallEntry({
        label,
        teamRuns: numericRuns,
        batsmanRuns: numericBatsmanRuns,
        wicket,
        legalBall,
        wicketType,
        description,
        dismissedBatter,
      });

      setCurrentOverBalls((prev) => [...prev, entry]);
      setHistory((prev) => [
        ...prev,
        {
          ...entry,
          previousScore: {
            ...previousScore,
            striker: { ...previousScore.striker },
            nonStriker: { ...previousScore.nonStriker },
            bowler: { ...previousScore.bowler },
          },
        },
      ]);

      let shouldSwapStrike = numericBatsmanRuns % 2 === 1;

      // Remove only the dismissed batter. The surviving batter stays at the crease.
      const dismissedSlot =
        dismissedBatter === "NON_STRIKER" ? "NON_STRIKER" : "STRIKER";
      const nextStrikerName =
        wicket && dismissedSlot === "STRIKER" ? "" : strikerName;
      const nextNonStrikerName =
        wicket && dismissedSlot === "NON_STRIKER" ? "" : nonStrikerName;
      if (wicket) {
        setStrikerName(nextStrikerName);
        setNonStrikerName(nextNonStrikerName);
        setScore((prev) => ({
          ...prev,
          striker:
            dismissedSlot === "STRIKER"
              ? { ...emptyBatsman }
              : { ...prev.striker, name: strikerName },
          nonStriker:
            dismissedSlot === "NON_STRIKER"
              ? { ...emptyBatsman }
              : { ...prev.nonStriker, name: nonStrikerName },
        }));
        setLastAction(
          `${dismissedSlot === "STRIKER" ? strikerName : nonStrikerName} is out. Select a new batter.`,
        );
      }

      if (legalBall && newBalls % 6 === 0) {
        shouldSwapStrike = !shouldSwapStrike;
        setCurrentOverBalls([]);
        // A Super Over is a single over, so no new bowler is needed.
        setBowlerChangeRequired(!superOverActive);
        setNextBowlerName("");
        setLastAction(
          `${label || "Ball"} recorded. Over completed. Enter new bowler.`,
        );
      } else {
        setLastAction(`${label || "Ball"} recorded successfully.`);
      }

      if (!wicket && shouldSwapStrike) {
        const rotatedStriker = nonStrikerName;
        const rotatedNonStriker = strikerName;

        setStrikerName(rotatedStriker);
        setNonStrikerName(rotatedNonStriker);

        setScore((prev) => ({
          ...prev,
          striker: { ...prev.nonStriker, name: rotatedStriker },
          nonStriker: { ...prev.striker, name: rotatedNonStriker },
        }));
      }

      const activeStrikerAfterBall = wicket
        ? nextStrikerName
        : shouldSwapStrike
          ? nonStrikerName
          : strikerName;
      const activeNonStrikerAfterBall = wicket
        ? nextNonStrikerName
        : shouldSwapStrike
          ? strikerName
          : nonStrikerName;
      await persistActivePlayers(
        matchId,
        activeStrikerAfterBall,
        activeNonStrikerAfterBall,
        bowlerName,
      );

      const target = Number(previousScore.target || 0);
      const maxWicketsForInnings = superOverActive
        ? SUPER_OVER_MAX_WICKETS
        : 10;

      if (target > 0 && newRuns >= target) {
        const result = getFinalMatchResult(newRuns, newWickets);

        setMatchResult(result);
        setMatchCompleted(true);
        setInningsCompleted(true);
        setLastAction(result.result);

        try {
          await matchAPI.update(
            matchId,
            buildMatchUpdatePayload(selectedMatch, {
              status: "COMPLETED",
              team1Score: result.firstInningsScore,
              team2Score: result.secondInningsScore,
              result: result.result,
            }),
          );

          setSelectedMatch((previous) => ({
            ...previous,
            status: "COMPLETED",
            team1Score: result.firstInningsScore,
            team2Score: result.secondInningsScore,
            result: result.result,
            winner: result.winner,
          }));

          await loadMatches();
        } catch (completeError) {
          console.error("AUTO COMPLETE ERROR:", completeError);
        }
      }

      if (newWickets >= maxWicketsForInnings) {
        setInningsCompleted(true);

        if (target > 0 && !matchCompleted) {
          const result = getFinalMatchResult(newRuns, newWickets);

          setMatchResult(result);
          setMatchCompleted(true);
          setLastAction(result.result);

          try {
            await matchAPI.update(
              matchId,
              buildMatchUpdatePayload(selectedMatch, {
                status: "COMPLETED",
                team1Score: result.firstInningsScore,
                team2Score: result.secondInningsScore,
                result: result.result,
                winner: result.winner,
              }),
            );

            setSelectedMatch((previous) => ({
              ...previous,
              status: "COMPLETED",
              team1Score: result.firstInningsScore,
              team2Score: result.secondInningsScore,
              result: result.result,
              winner: result.winner,
            }));

            await loadMatches();
          } catch (completeError) {
            console.error("AUTO COMPLETE ALL OUT ERROR:", completeError);
          }
        } else if (!matchCompleted) {
          setLastAction("All out. Innings completed.");
        }
      }

      // Super Over: the innings also ends when the 6 legal balls are bowled.
      if (
        superOverActive &&
        newWickets < maxWicketsForInnings &&
        !(target > 0 && newRuns >= target) &&
        newBalls >= SUPER_OVER_MAX_BALLS
      ) {
        setInningsCompleted(true);

        if (target > 0) {
          await finalizeMatch(getFinalMatchResult(newRuns, newWickets));
        } else {
          setLastAction(
            "Super Over innings complete. Start the second innings.",
          );
        }
      }

      return true;
    } catch (err) {
      console.error("RECORD BALL ERROR:", err);
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to record delivery.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleRuns = async (runs) => {
    setSelectedRuns(runs);
    await recordDelivery({
      runs,
      batsmanRuns: runs,
      wicket: false,
      label: String(runs),
      legalBall: true,
    });
  };

  const handleDotBall = async () => {
    setSelectedRuns(0);
    await recordDelivery({
      runs: 0,
      batsmanRuns: 0,
      wicket: false,
      label: "0",
      legalBall: true,
    });
  };

  const handleWide = () => {
    setExceptionType("WIDE");
    setExceptionRuns(0);
    setExceptionWicket(false);
    setShowExceptionPanel(true);
  };

  const handleNoBall = () => {
    setExceptionType("NO_BALL");
    setExceptionRuns(0);
    setExceptionWicket(false);
    setShowExceptionPanel(true);
  };

  const handleWicket = () => {
    setExceptionType("LEGAL_WICKET");
    setExceptionRuns(0);
    setExceptionWicket(true);
    setExceptionWicketType("CAUGHT");
    setExceptionDismissedBatter("STRIKER");
    setShowExceptionPanel(true);
  };

  const recordManualException = async () => {
    let totalRuns = 0;
    let batsmanRuns = 0;
    let legalBall = true;
    let label = "";

    if (exceptionType === "NO_BALL") {
      const batRuns = Number(exceptionRuns || 0);
      totalRuns = 1 + batRuns;
      batsmanRuns = batRuns;
      legalBall = false;

      if (exceptionWicket) label = "NB + W";
      else if (batRuns > 0) label = `NB + ${batRuns}`;
      else label = "NB";
    }

    if (exceptionType === "WIDE") {
      const wideRuns = Number(exceptionRuns || 0);
      totalRuns = 1 + wideRuns;
      batsmanRuns = 0;
      legalBall = false;

      if (exceptionWicket) label = "WD + W";
      else if (wideRuns > 0) label = `WD + ${wideRuns}`;
      else label = "WD";
    }

    if (exceptionType === "LEGAL_WICKET") {
      const batRuns = Number(exceptionRuns || 0);
      totalRuns = batRuns;
      batsmanRuns = batRuns;
      legalBall = true;
      label = batRuns > 0 ? `${batRuns} + W` : "W";
    }

    if (exceptionType === "RUN_OUT") {
      const batRuns = Number(exceptionRuns || 0);
      totalRuns = batRuns;
      batsmanRuns = batRuns;
      legalBall = true;
      label = batRuns > 0 ? `${batRuns} + W` : "W";
    }

    const success = await recordDelivery({
      runs: totalRuns,
      batsmanRuns,
      wicket: exceptionWicket || exceptionType === "RUN_OUT",
      label,
      legalBall,
      wicketType:
        exceptionWicket || exceptionType === "RUN_OUT"
          ? exceptionWicketType || "RUN_OUT"
          : "",
      dismissedBatter: exceptionDismissedBatter,
      description: exceptionDescription,
    });

    if (success) {
      setExceptionRuns(0);
      setExceptionWicket(false);
      setExceptionWicketType("RUN_OUT");
      setExceptionDismissedBatter("STRIKER");
      setExceptionDescription("");
      setExceptionType("NO_BALL");
      setShowExceptionPanel(false);
    }
  };

  const applyQuickException = async (type) => {
    if (type === "NB_W") {
      await recordDelivery({
        runs: 1,
        batsmanRuns: 0,
        wicket: true,
        label: "NB + W",
        legalBall: false,
        wicketType: "RUN_OUT",
      });
      return;
    }
    if (type === "NB_4") {
      await recordDelivery({
        runs: 5,
        batsmanRuns: 4,
        wicket: false,
        label: "NB + 4",
        legalBall: false,
      });
      return;
    }
    if (type === "NB_6") {
      await recordDelivery({
        runs: 7,
        batsmanRuns: 6,
        wicket: false,
        label: "NB + 6",
        legalBall: false,
      });
      return;
    }
    if (type === "WD_W") {
      await recordDelivery({
        runs: 1,
        batsmanRuns: 0,
        wicket: true,
        label: "WD + W",
        legalBall: false,
        wicketType: "RUN_OUT",
      });
      return;
    }
    if (type === "WD_4") {
      await recordDelivery({
        runs: 5,
        batsmanRuns: 0,
        wicket: false,
        label: "WD + 4",
        legalBall: false,
      });
      return;
    }
    if (type === "WD_6") {
      await recordDelivery({
        runs: 7,
        batsmanRuns: 0,
        wicket: false,
        label: "WD + 6",
        legalBall: false,
      });
      return;
    }
    if (type === "1_W") {
      await recordDelivery({
        runs: 1,
        batsmanRuns: 1,
        wicket: true,
        label: "1 + W",
        legalBall: true,
        wicketType: "RUN_OUT",
      });
      return;
    }
    if (type === "2_W") {
      await recordDelivery({
        runs: 2,
        batsmanRuns: 2,
        wicket: true,
        label: "2 + W",
        legalBall: true,
        wicketType: "RUN_OUT",
      });
      return;
    }
    if (type === "3_W") {
      await recordDelivery({
        runs: 3,
        batsmanRuns: 3,
        wicket: true,
        label: "3 + W",
        legalBall: true,
        wicketType: "RUN_OUT",
      });
      return;
    }
    if (type === "W") {
      await recordDelivery({
        runs: 0,
        batsmanRuns: 0,
        wicket: true,
        label: "W",
        legalBall: true,
        wicketType: "CAUGHT",
      });
    }
  };

  const changeBowler = () => {
    const selectedBowler = nextBowlerName.trim();

    if (!selectedBowler) {
      setError("Select the new bowler.");
      return;
    }

    // Same bowler cannot bowl two consecutive overs.
    if (
      selectedBowler.toLowerCase() ===
      String(bowlerName || "")
        .trim()
        .toLowerCase()
    ) {
      setError(
        "The same bowler cannot bowl consecutive overs. Select a different bowler.",
      );
      return;
    }

    // If the bowler already bowled earlier in this innings, keep their figures.
    const earlierFigures =
      rebuildPlayerStatistics(history).bowling[selectedBowler];

    setBowlerName(selectedBowler);
    void persistActivePlayers(
      matchId,
      strikerName,
      nonStrikerName,
      selectedBowler,
    );

    setScore((prev) => ({
      ...prev,
      bowler: {
        ...emptyBowler,
        ...(earlierFigures || {}),
        name: selectedBowler,
      },
    }));

    setNextBowlerName("");
    setBowlerChangeRequired(false);
    setLastAction(`New bowler set: ${selectedBowler}`);
    setError("");
  };

  const undoLastBall = async () => {
    if (!canUpdate) {
      setError("You do not have permission to undo.");
      return;
    }

    if (history.length === 0) {
      setError("Nothing to undo.");
      return;
    }

    if (saving) return;

    const undone = history[history.length - 1];

    try {
      setSaving(true);
      setError("");

      // 1. Undo in the database (innings, score, players, delivery record).
      await scoreAPI.undoLastBall(Number(matchId));

      // 2. Reload everything from the backend so the UI matches the database.
      await initializeMatch(selectedMatch, activeBattingTeamId);

      setLastAction(`Undo: ${undone?.label || "last delivery"}`);
    } catch (err) {
      console.error("UNDO ERROR:", err);
      setError(
        err?.response?.data?.message ||
          (typeof err?.response?.data === "string" ? err.response.data : "") ||
          err?.message ||
          "Unable to undo the last delivery.",
      );
    } finally {
      setSaving(false);
    }
  };

  //   const selectedBowler = nextBowlerName.trim();
  //   // A bowler cannot bowl two consecutive overs. The current bowler is
  //   // the bowler who completed the over, so reject that same player here.
  //   if (
  //     selectedBowler.toLowerCase() ===
  //     String(bowlerName || "")
  //       .trim()
  //       .toLowerCase()
  //   ) {
  //     setError(
  //       "The same bowler cannot bowl consecutive overs. Select a different bowler.",
  //     );
  //     return;
  //   }
  //   setBowlerName(selectedBowler);
  //   void persistActivePlayers(
  //     matchId,
  //     strikerName,
  //     nonStrikerName,
  //     selectedBowler,
  //   );

  //   setScore((prev) => ({
  //     ...prev,
  //     bowler: {
  //       ...emptyBowler,
  //       name: selectedBowler,
  //     },
  //   }));

  //   setNextBowlerName("");
  //   setBowlerChangeRequired(false);
  //   setLastAction(`New bowler set: ${selectedBowler}`);
  //   setError("");
  // };

  // const undoLastBall = async () => {
  //   if (!canUpdate) {
  //     setError("You do not have permission to undo.");
  //     return;
  //   }

  //   if (history.length === 0) {
  //     setError("Nothing to undo.");
  //     return;
  //   }

  //   if (saving) return;

  //   const last = history[history.length - 1];

  //   try {
  //     setSaving(true);
  //     setError("");

  //     // First undo the delivery in the backend/database
  //     await scoreAPI.undoLastBall(selectedMatch.id);

  //     // Fetch the updated score and delivery history from backend
  //     const [scoreResponse, historyResponse] = await Promise.all([
  //       scoreAPI.getCurrent(selectedMatch.id),
  //       scoreAPI.getBallHistory(selectedMatch.id),
  //     ]);

  //     const updatedScore = scoreResponse.data;
  //     const updatedHistory = Array.isArray(historyResponse.data)
  //       ? historyResponse.data
  //       : historyResponse.data?.content || [];

  //     // Restore score from backend response
  //     setScore((prev) => ({
  //       ...prev,
  //       ...updatedScore,
  //     }));

  //     // Restore delivery history from backend
  //     setHistory(updatedHistory);

  //     // Restore current over balls
  //     const legalBalls = updatedHistory.filter((ball) => {
  //       if (typeof ball.legalBall === "boolean") {
  //         return ball.legalBall;
  //       }

  //       const label = String(ball.label || "").toUpperCase();
  //       return !label.startsWith("WD") && !label.startsWith("NB");
  //     });

  //     const lastSixBalls = legalBalls.slice(-6);

  //     setCurrentOverBalls(lastSixBalls.map((ball) => ball.label || "0"));

  //     // Restore active players from updated score
  //     setStrikerName(
  //       updatedScore?.striker?.name || updatedScore?.striker || "",
  //     );

  //     setNonStrikerName(
  //       updatedScore?.nonStriker?.name || updatedScore?.nonStriker || "",
  //     );

  //     setBowlerName(updatedScore?.bowler?.name || updatedScore?.bowler || "");

  //     setBowlerChangeRequired(false);

  //     setLastAction(`Undo: ${last.label || "last delivery"}`);
  //   } catch (error) {
  //     console.error("UNDO ERROR:", error);

  //     setError(
  //       error.response?.data?.message ||
  //         error.response?.data?.error ||
  //         "Unable to undo the last delivery. Please try again.",
  //     );
  //   } finally {
  //     setSaving(false);
  //   }
  // };

  // const undoLastBall = async () => {
  //   if (!canUpdate) {
  //     setError("You do not have permission to undo.");
  //     return;
  //   }

  //   if (history.length === 0) {
  //     setError("Nothing to undo.");
  //     return;
  //   }

  //   const last = history[history.length - 1];

  //   if (!last?.previousScore) {
  //     setError("Unable to restore previous score.");
  //     return;
  //   }

  //   setScore(last.previousScore);
  //   setStrikerName(last.previousScore?.striker?.name || "");
  //   setNonStrikerName(last.previousScore?.nonStriker?.name || "");
  //   setBowlerName(last.previousScore?.bowler?.name || "");
  //   setHistory((prev) => prev.slice(0, -1));
  //   setCurrentOverBalls((prev) => (prev.length > 0 ? prev.slice(0, -1) : []));
  //   setBowlerChangeRequired(false);
  //   setLastAction(`Undo: ${last.label || "last delivery"}`);
  // };

  const endFirstInnings = async () => {
    if (!canUpdate) {
      setError("You do not have permission.");
      return;
    }

    if (!matchId) {
      setError("Please select a match.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      let inningsId = currentInningsId;

      if (!inningsId) {
        const response = await inningsAPI.getCurrent(Number(matchId));
        const data = response?.data ?? response;

        if (Array.isArray(data)) {
          const liveInnings = data.find(
            (item) => String(item?.status).toUpperCase() === "LIVE",
          );
          inningsId = liveInnings?.id || data[data.length - 1]?.id;
        } else {
          inningsId = data?.id || data?.data?.id;
        }
      }

      if (!inningsId) {
        throw new Error(
          "No innings exists for this match. Start the match first.",
        );
      }

      await inningsAPI.complete(Number(inningsId));

      setCurrentInningsId(Number(inningsId));
      setInningsCompleted(true);
      setLastAction(
        superOverActive
          ? "Super Over innings completed. Start the second innings."
          : "First innings completed. Start the second innings.",
      );
      setError("");
    } catch (err) {
      console.error("END INNINGS ERROR:", err);
      setError(
        err?.response?.data?.message ||
          err?.response?.data ||
          err?.message ||
          "Unable to complete first innings.",
      );
    } finally {
      setSaving(false);
    }
  };

  // Reload innings list + ball history so the scorecard shows every innings,
  // including Super Over innings.
  const refreshScorecardData = async (id = matchId) => {
    if (!id) return;

    try {
      const inningsResponse = await inningsAPI.getByMatch(Number(id));
      const payload = normalizeResponse(inningsResponse);
      const rows = Array.isArray(payload)
        ? payload
        : payload?.data || payload?.content || payload?.innings || [];
      setAllInnings(
        [...rows].sort(
          (a, b) =>
            Number(a?.inningsNumber || 1) - Number(b?.inningsNumber || 1),
        ),
      );
    } catch (refreshError) {
      console.warn("Unable to refresh innings list:", refreshError);
    }

    try {
      const historyResponse = await scoreAPI.getBallHistory(Number(id));
      const payload = normalizeResponse(historyResponse);
      const records = Array.isArray(payload)
        ? payload
        : payload?.data || payload?.content || [];
      setAllDeliveryHistory(records.map(normalizeDeliveryRecord));
    } catch (refreshError) {
      console.warn("Unable to refresh ball history:", refreshError);
    }
  };

  // Save a final result to the match and show it.
  const finalizeMatch = async (result) => {
    setMatchResult(result);
    setMatchCompleted(true);
    setInningsCompleted(true);
    setLastAction(result.result);

    try {
      await matchAPI.update(
        matchId,
        buildMatchUpdatePayload(selectedMatch, {
          status: "COMPLETED",
          team1Score: result.firstInningsScore,
          team2Score: result.secondInningsScore,
          result: result.result,
        }),
      );

      setSelectedMatch((previous) => ({
        ...previous,
        status: "COMPLETED",
        team1Score: result.firstInningsScore ?? previous?.team1Score,
        team2Score: result.secondInningsScore ?? previous?.team2Score,
        result: result.result,
        winner: result.winner,
      }));

      await loadMatches();
      await refreshScorecardData();
    } catch (finalizeError) {
      console.error("FINALIZE MATCH ERROR:", finalizeError);
      setError(
        finalizeError?.response?.data?.message ||
          (typeof finalizeError?.response?.data === "string"
            ? finalizeError.response.data
            : "") ||
          finalizeError?.message ||
          "Unable to save the match result.",
      );
    }
  };

  // Result of the second Super Over innings (chase of the first one).
  // The main match score is kept untouched (both sides finished level);
  // the Super Over score is reported in the result text and the summary.
  const getSuperOverResult = (finalRuns, finalWickets) => {
    const chasingSide = activeBattingSide;
    const firstSide = 3 - chasingSide;
    const chasingTeam = getTeamName(selectedMatch, chasingSide);
    const firstTeam = getTeamName(selectedMatch, firstSide);
    const runs = Number(finalRuns || 0);
    const wickets = Number(finalWickets || 0);
    const target = Number(score.target || 0);
    const firstScore =
      superOverFirstRuns !== null
        ? Number(superOverFirstRuns)
        : target > 0
          ? target - 1
          : 0;

    const mainScore = selectedMatch?.team1Score ?? firstInningsRuns ?? null;

    const superOverSummary = {
      round: Math.floor((superOverInningsNumber - 3) / 2) + 1,
      innings: [
        { team: firstTeam, runs: firstScore, wickets: null },
        { team: chasingTeam, runs, wickets },
      ],
    };

    const base = {
      firstInningsTeam: getTeamName(selectedMatch, 1),
      secondInningsTeam: getTeamName(selectedMatch, 2),
      firstInningsScore: mainScore,
      secondInningsScore: mainScore,
      superOverSummary,
    };

    const detail = formatSuperOverSummary(superOverSummary);

    if (target > 0 && runs >= target) {
      return {
        ...base,
        winner: chasingTeam,
        winnerTeam: chasingSide,
        result: `${chasingTeam} won by Super Over (${detail})`,
        resultType: "WON_BY_SUPER_OVER",
      };
    }

    if (target > 0 && runs === target - 1) {
      return {
        ...base,
        winner: null,
        winnerTeam: null,
        result: `Super Over Tied (${detail})`,
        resultType: "TIED",
      };
    }

    if (target > 0 && runs < target - 1) {
      return {
        ...base,
        winner: firstTeam,
        winnerTeam: firstSide,
        result: `${firstTeam} won by Super Over (${detail})`,
        resultType: "WON_BY_SUPER_OVER",
      };
    }

    return {
      ...base,
      winner: null,
      winnerTeam: null,
      result: "Match completed",
      resultType: "COMPLETED",
    };
  };

  const getFinalMatchResult = (
    finalRuns = score.runs,
    finalWickets = score.wickets,
  ) => {
    if (superOverActive) {
      return getSuperOverResult(finalRuns, finalWickets);
    }

    const firstInningsSide = activeBattingSide === 1 ? 2 : 1;
    const secondInningsSide = activeBattingSide;
    const firstInningsTeam = getTeamName(selectedMatch, firstInningsSide);
    const secondInningsTeam = getTeamName(selectedMatch, secondInningsSide);
    const runs = Number(finalRuns || 0);
    const wickets = Number(finalWickets || 0);
    const target = Number(score.target || 0);

    let firstScore =
      firstInningsRuns !== null ? Number(firstInningsRuns) : null;

    const savedFirstInningsScore =
      firstInningsSide === 1
        ? selectedMatch?.team1Score
        : selectedMatch?.team2Score;
    if (firstScore === null && savedFirstInningsScore != null) {
      firstScore = Number(savedFirstInningsScore);
    }
    if (firstScore === null && target > 0) firstScore = target - 1;

    if (target > 0 && runs >= target) {
      return {
        winner: secondInningsTeam,
        winnerTeam: secondInningsSide,
        result: `${secondInningsTeam} won by ${Math.max(0, 10 - wickets)} wickets`,
        firstInningsTeam,
        secondInningsTeam,
        firstInningsScore: firstScore,
        secondInningsScore: runs,
        resultType: "WON_BY_WICKETS",
      };
    }

    if (target > 0 && runs === target - 1) {
      return {
        winner: null,
        winnerTeam: null,
        result: "Match Tied",
        firstInningsTeam,
        secondInningsTeam,
        firstInningsScore: firstScore,
        secondInningsScore: runs,
        resultType: "TIED",
      };
    }

    if (firstScore !== null && target > 0 && runs < target - 1) {
      return {
        winner: firstInningsTeam,
        winnerTeam: firstInningsSide,
        result: `${firstInningsTeam} won by ${Math.max(1, firstScore - runs)} runs`,
        firstInningsTeam,
        secondInningsTeam,
        firstInningsScore: firstScore,
        secondInningsScore: runs,
        resultType: "WON_BY_RUNS",
      };
    }

    return {
      winner: null,
      winnerTeam: null,
      result: "Match completed",
      firstInningsTeam,
      secondInningsTeam,
      firstInningsScore: firstScore,
      secondInningsScore: runs,
      resultType: "COMPLETED",
    };
  };

  const startSuperOver = async () => {
    if (!canUpdate || !matchId || !selectedMatch) {
      setError("You do not have permission or no match is selected.");
      return;
    }

    const team1Id = getTeamId(selectedMatch, 1);
    const team2Id = getTeamId(selectedMatch, 2);
    if (!team1Id || !team2Id) {
      setError("The selected match does not have both teams.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      const newInningsNumber = superOverActive ? superOverInningsNumber + 1 : 3;
      const pairIndex = Math.floor((newInningsNumber - 3) / 2);
      // The team that batted second (in the match, or in the previous
      // Super Over) bats first in the new Super Over.
      const battingSide = activeBattingSide;
      const battingTeam = battingSide === 1 ? team1Id : team2Id;
      const bowlingTeam = battingSide === 1 ? team2Id : team1Id;

      const response = await inningsAPI.create({
        matchId: Number(matchId),
        inningsNumber: newInningsNumber,
        battingTeamId: Number(battingTeam),
        bowlingTeamId: Number(bowlingTeam),
        target: 0,
      });
      const inningsData = normalizeResponse(response);
      await scoreAPI.resetForNewInnings(Number(matchId));
      await matchAPI.update(
        matchId,
        buildMatchUpdatePayload(selectedMatch, {
          status: "LIVE",
          // Keeps the word "tied" so the backend does not count player stats twice.
          result: "Match Tied - Super Over in progress",
        }),
      );

      setCurrentInningsId(inningsData?.id || null);
      setSuperOverActive(true);
      setSuperOverInningsNumber(newInningsNumber);
      setSuperOverFirstRuns(null);
      setActiveBattingTeamId(Number(battingTeam));
      setScore({
        ...emptyScore,
        teamName: getTeamName(selectedMatch, battingSide),
      });
      setStrikerName("");
      setNonStrikerName("");
      setBowlerName("");
      setNextBowlerName("");
      setCurrentOverBalls([]);
      setHistory([]);
      setSelectedRuns(0);
      setInningsCompleted(false);
      setMatchCompleted(false);
      setMatchResult(null);
      setBowlerChangeRequired(false);
      setSelectedMatch((previous) => ({
        ...previous,
        status: "LIVE",
        result: "Match Tied - Super Over in progress",
      }));
      setLastAction(
        `Super Over ${pairIndex + 1} started. ${getTeamName(selectedMatch, battingSide)} batting first.`,
      );
      setSelectedScorecardInnings(newInningsNumber);
      await refreshScorecardData();
    } catch (err) {
      console.error("START SUPER OVER ERROR:", err);
      setError(
        err?.response?.data?.message ||
          (typeof err?.response?.data === "string" ? err.response.data : "") ||
          err?.message ||
          "Unable to start Super Over.",
      );
    } finally {
      setSaving(false);
    }
  };

  const startSecondInnings = async () => {
    if (!canUpdate) {
      setError("You do not have permission.");
      return;
    }

    const nextInningsNumber = superOverActive ? superOverInningsNumber + 1 : 2;
    const battingSide = activeBattingSide === 1 ? 2 : 1;
    const bowlingSide = 3 - battingSide;
    const battingTeamId = getTeamId(selectedMatch, battingSide);
    const bowlingTeamId = getTeamId(selectedMatch, bowlingSide);

    if (!matchId || !battingTeamId || !bowlingTeamId) {
      setError("The selected match does not have both teams.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const firstRuns = Number(score.runs || 0);
      if (superOverActive) setSuperOverFirstRuns(firstRuns);
      else setFirstInningsRuns(firstRuns);

      let existingSecondInnings = null;

      try {
        const allInningsResponse = await inningsAPI.getByMatch(Number(matchId));
        const allInnings = normalizeResponse(allInningsResponse);
        const inningsList = Array.isArray(allInnings)
          ? allInnings
          : allInnings?.data ||
            allInnings?.content ||
            allInnings?.innings ||
            [];

        existingSecondInnings =
          inningsList.find(
            (item) => Number(item?.inningsNumber) === nextInningsNumber,
          ) || null;
      } catch (checkError) {
        console.log("No existing second innings found.");
      }

      let inningsData = existingSecondInnings;

      if (!inningsData) {
        const inningsResponse = await inningsAPI.create({
          matchId: Number(matchId),
          inningsNumber: nextInningsNumber,
          battingTeamId: Number(battingTeamId),
          bowlingTeamId: Number(bowlingTeamId),
          target: firstRuns + 1,
        });

        inningsData = normalizeResponse(inningsResponse);
      }

      await scoreAPI.resetForNewInnings(Number(matchId));

      setCurrentInningsId(inningsData?.id || null);
      setActiveBattingTeamId(Number(battingTeamId));

      setScore({
        ...emptyScore,
        target: Number(
          inningsData?.target || inningsData?.targetRuns || firstRuns + 1,
        ),
        teamName: getTeamName(selectedMatch, battingSide),
      });

      setStrikerName("");
      setNonStrikerName("");
      setBowlerName("");
      setNextBowlerName("");
      setCurrentOverBalls([]);
      setHistory([]);
      setSelectedRuns(0);
      setInningsCompleted(false);
      setMatchCompleted(false);
      setMatchResult(null);
      if (superOverActive) setSuperOverInningsNumber(nextInningsNumber);
      setBowlerChangeRequired(false);

      setLastAction(
        `${superOverActive ? "Super Over: " : ""}${getTeamName(selectedMatch, battingSide)} batting. Target: ${Number(
          inningsData?.target || inningsData?.targetRuns || firstRuns + 1,
        )}.`,
      );
      setSelectedScorecardInnings(nextInningsNumber);
      await refreshScorecardData();
    } catch (err) {
      console.error("START SECOND INNINGS ERROR:", err);
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to start second innings.",
      );
    } finally {
      setSaving(false);
    }
  };

  const completeMatch = async () => {
    if (!canUpdate) {
      setError("You do not have permission.");
      return;
    }

    if (!matchId || !selectedMatch) {
      setError("Please select a match.");
      return;
    }

    if (superOverActive && superOverInningsNumber % 2 === 1) {
      setError(
        "Finish the Super Over first: end this innings and play the second one.",
      );
      return;
    }

    try {
      setSaving(true);
      setError("");

      let result = getFinalMatchResult(
        Number(score.runs || 0),
        Number(score.wickets || 0),
      );

      await matchAPI.update(
        matchId,
        buildMatchUpdatePayload(selectedMatch, {
          status: "COMPLETED",
          team1Score: result.firstInningsScore,
          team2Score: result.secondInningsScore,
          result: result.result,
        }),
      );

      setMatchResult(result);
      setMatchCompleted(true);
      setInningsCompleted(true);

      setSelectedMatch((previous) => ({
        ...previous,
        status: "COMPLETED",
        team1Score: result.firstInningsScore,
        team2Score: result.secondInningsScore,
        result: result.result,
        winner: result.winner,
      }));

      setLastAction(result.result);
      await loadMatches();
    } catch (err) {
      console.error("COMPLETE MATCH ERROR:", err);
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to complete match.",
      );
    } finally {
      setSaving(false);
    }
  };

  const getExceptionPreview = () => {
    let totalRuns = 0;
    let batsmanRuns = 0;
    let label = "";
    let legal = true;

    if (exceptionType === "NO_BALL") {
      batsmanRuns = Number(exceptionRuns || 0);
      totalRuns = 1 + batsmanRuns;
      legal = false;
      if (exceptionWicket) label = "NB + W";
      else if (batsmanRuns > 0) label = `NB + ${batsmanRuns}`;
      else label = "NB";
    }

    if (exceptionType === "WIDE") {
      const additionalWideRuns = Number(exceptionRuns || 0);
      totalRuns = 1 + additionalWideRuns;
      batsmanRuns = 0;
      legal = false;
      if (exceptionWicket) label = "WD + W";
      else if (additionalWideRuns > 0) label = `WD + ${additionalWideRuns}`;
      else label = "WD";
    }

    if (exceptionType === "LEGAL_WICKET") {
      batsmanRuns = Number(exceptionRuns || 0);
      totalRuns = batsmanRuns;
      legal = true;
      label = batsmanRuns > 0 ? `${batsmanRuns} + W` : "W";
    }

    if (exceptionType === "RUN_OUT") {
      batsmanRuns = Number(exceptionRuns || 0);
      totalRuns = batsmanRuns;
      legal = true;
      label = batsmanRuns > 0 ? `${batsmanRuns} + W` : "W";
    }

    return {
      totalRuns,
      batsmanRuns,
      label,
      legal,
      wicket: exceptionWicket || exceptionType === "RUN_OUT",
    };
  };

  const exceptionPreview = getExceptionPreview();
  // TARGET CHASE CALCULATIONS
  const activeInnings = allInnings.find(
    (item) => Number(item?.id) === Number(currentInningsId),
  );

  const activeInningsNumber = Number(
    activeInnings?.inningsNumber || selectedScorecardInnings || 1,
  );

  const chaseTarget = Number(
    score.target ?? activeInnings?.target ?? activeInnings?.targetRuns ?? 0,
  );

  const isChaseInnings = activeInningsNumber >= 2 && chaseTarget > 0;

  const chaseRuns = Number(score.runs || 0);

  const matchOvers = Number(
    selectedMatch?.overs ??
      selectedMatch?.totalOvers ??
      selectedMatch?.numberOfOvers ??
      0,
  );

  const chaseTotalBalls = superOverActive
    ? SUPER_OVER_MAX_BALLS
    : matchOvers > 0
      ? matchOvers * 6
      : 0;

  const chaseBallsBowled = Math.max(
    0,
    Number(score.balls ?? getBallCount(score.overs)),
  );

  const chaseRunsRequired = Math.max(0, chaseTarget - chaseRuns);

  const chaseBallsRemaining =
    chaseTotalBalls > 0 ? Math.max(0, chaseTotalBalls - chaseBallsBowled) : 0;

  const chaseCurrentRunRate =
    chaseBallsBowled > 0 ? (chaseRuns / chaseBallsBowled) * 6 : 0;

  const chaseRequiredRunRate =
    chaseBallsRemaining > 0
      ? (chaseRunsRequired / chaseBallsRemaining) * 6
      : chaseRunsRequired === 0
        ? 0
        : null;

  const chaseCompleted = isChaseInnings && chaseRuns >= chaseTarget;

  const chaseLost =
    isChaseInnings &&
    chaseTotalBalls > 0 &&
    chaseBallsRemaining === 0 &&
    chaseRunsRequired > 0;
  // // =========================================================
  // // TARGET CHASE CALCULATIONS
  // // =========================================================

  // const activeInnings = allInnings.find(
  //   (item) => Number(item?.id) === Number(currentInningsId),
  // );

  // const activeInningsNumber = Number(
  //   activeInnings?.inningsNumber || selectedScorecardInnings || 1,
  // );

  // const chaseTarget = Number(
  //   score.target ?? activeInnings?.target ?? activeInnings?.targetRuns ?? 0,
  // );

  // const isChaseInnings = activeInningsNumber >= 2 && chaseTarget > 0;

  // const chaseRuns = Number(score.runs || 0);

  // // Match's allotted overs should be a whole number, e.g. 20.
  // const matchOvers = Number(
  //   selectedMatch?.overs ??
  //     selectedMatch?.totalOvers ??
  //     selectedMatch?.numberOfOvers ??
  //     0,
  // );

  // const chaseTotalBalls = superOverActive
  //   ? SUPER_OVER_MAX_BALLS
  //   : matchOvers > 0
  //     ? matchOvers * 6
  //     : 0;

  // // score.balls is the legal-ball count (integer).
  // const chaseBallsBowled = Math.max(
  //   0,
  //   Number(score.balls ?? getBallCount(score.overs)),
  // );

  // const chaseRunsRequired = Math.max(0, chaseTarget - chaseRuns);

  // const chaseBallsRemaining =
  //   chaseTotalBalls > 0 ? Math.max(0, chaseTotalBalls - chaseBallsBowled) : 0;

  // const chaseCurrentRunRate =
  //   chaseBallsBowled > 0 ? (chaseRuns / chaseBallsBowled) * 6 : 0;

  // const chaseRequiredRunRate =
  //   chaseBallsRemaining > 0
  //     ? (chaseRunsRequired / chaseBallsRemaining) * 6
  //     : chaseRunsRequired === 0
  //       ? 0
  //       : null;

  // const chaseCompleted = isChaseInnings && chaseRuns >= chaseTarget;

  // const chaseLost =
  //   isChaseInnings &&
  //   chaseTotalBalls > 0 &&
  //   chaseBallsRemaining === 0 &&
  //   chaseRunsRequired > 0;

  return (
    <div className="scoreboard-page">
      <header className="scoreboard-header">
        <div className="header-left">
          <div className="header-left">
            <button
              type="button"
              className="back-button"
              onClick={() => {
                const user = JSON.parse(localStorage.getItem("user") || "{}");
                const role = normalizeRole(user?.role);

                const dashboardRoutes = {
                  [ROLES.ADMIN]: "/admin",
                  [ROLES.ORGANIZER]: "/organizer",
                  [ROLES.SCORER]: "/scorer",
                  [ROLES.USER]: "/dashboard",
                };

                navigate(dashboardRoutes[role] || "/login");
              }}
            >
              <ArrowLeft size={18} />
              Dashboard
            </button>
          </div>

          <div className="page-brand">
            <div className="brand-icon">
              <Trophy size={21} />
            </div>

            <div>
              <h1>Live Scoreboard</h1>
              <p>Cricket Command Center</p>
            </div>
          </div>
        </div>

        <div className="header-right">
          <div className="role-badge">
            <ShieldAlert size={15} />
            {getStoredRole() || "VIEWER"}
          </div>
        </div>
      </header>

      <main className="scoreboard-content">
        {error && (
          <div className="error-banner">
            <ShieldAlert size={19} />
            <span>{error}</span>
            <button onClick={() => setError("")}>
              <X size={17} />
            </button>
          </div>
        )}

        <section className="match-selector-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">MATCH CENTER</span>
              <h2>Select Match</h2>
              <p>Choose a scheduled or live match to manage its scoreboard.</p>
            </div>

            <div className="match-selector-actions">
              <button
                type="button"
                className="create-match-action"
                onClick={() => navigate("/matches")}
                title="Open Matches to create a new match"
              >
                <Users size={16} />
                Create Match
              </button>
              <div className="live-indicator">
                <span />
                LIVE SCORING
              </div>
            </div>
          </div>

          <div className="match-select-wrapper">
            <select
              value={selectedTournamentId}
              onChange={(event) => {
                const value = event.target.value;
                setSelectedTournamentId(value);
                try {
                  if (value)
                    localStorage.setItem("myvscric:lastTournamentId", value);
                  else localStorage.removeItem("myvscric:lastTournamentId");
                  localStorage.removeItem("myvscric:lastMatchId");
                } catch (storageError) {
                  console.warn(
                    "Unable to save scoreboard selection:",
                    storageError,
                  );
                }
              }}
            >
              <option value="">Select a tournament...</option>
              {tournaments.map((tournament) => (
                <option key={tournament.id} value={tournament.id}>
                  {getTournamentName(tournament)}
                </option>
              ))}
            </select>
            <ChevronDown size={18} />
          </div>

          <div className="match-select-wrapper">
            <select
              value={matchId}
              onChange={handleMatchSelect}
              disabled={!selectedTournamentId || loading}
            >
              <option value="">
                {!selectedTournamentId
                  ? "Select tournament first"
                  : loading
                    ? "Loading matches..."
                    : "Select a match..."}
              </option>
              {selectedTournamentId &&
                matches.map((match) => (
                  <option key={getMatchId(match)} value={getMatchId(match)}>
                    {getMatchName(match)}{" "}
                    {getMatchStatus(match) ? `— ${getMatchStatus(match)}` : ""}
                  </option>
                ))}
            </select>
            <ChevronDown size={18} />
          </div>

          {!selectedTournamentId && (
            <div className="selection-required-message">
              <Trophy size={18} />
              <div>
                <strong>Select a tournament first</strong>
                <span>Choose a tournament to load its matches.</span>
              </div>
            </div>
          )}

          {selectedTournamentId && matches.length === 0 && !loading && (
            <p>No matches have been created for this tournament.</p>
          )}
        </section>

        {!selectedMatch && (
          <section className="empty-scoreboard-card">
            <div className="empty-icon">
              <CircleDot size={40} />
            </div>
            <h2>No Match Selected</h2>
            <p>Select a match above to open the live scoring center.</p>
          </section>
        )}

        {selectedMatch &&
          !matchCompleted &&
          getMatchStatus(selectedMatch) !== "LIVE" &&
          !score.runs &&
          !inningsCompleted && (
            <section className="start-match-card">
              <div className="start-match-icon">
                <Play size={30} />
              </div>

              <div className="start-match-content">
                <span className="eyebrow">MATCH READY</span>
                <h2>
                  {getTeamName(selectedMatch, 1)}
                  <span> vs </span>
                  {getTeamName(selectedMatch, 2)}
                </h2>
                <p>Start the match to begin live scoring.</p>
              </div>

              {canUpdate && (
                <button
                  className="primary-action-button"
                  onClick={handleStartMatch}
                  disabled={saving}
                >
                  <Play size={17} />
                  Start Match
                </button>
              )}
            </section>
          )}

        {selectedMatch &&
          !matchCompleted &&
          !inningsCompleted &&
          canUpdate &&
          getMatchStatus(selectedMatch) === "LIVE" &&
          !selectedMatch.toss &&
          !score.runs &&
          !score.balls &&
          !score.wickets && (
            <section className="match-controls-card toss-correction-card">
              <div>
                <strong>Toss details are missing</strong>
                <p>
                  Set the toss winner and their bat-or-bowl choice before
                  scoring begins.
                </p>
              </div>
              <button
                className="primary-action-button"
                onClick={handleStartMatch}
                disabled={saving}
              >
                Set Toss &amp; Teams
              </button>
            </section>
          )}

        {selectedMatch &&
          (getMatchStatus(selectedMatch) === "LIVE" ||
            getMatchStatus(selectedMatch) === "COMPLETED" ||
            score.runs > 0 ||
            inningsCompleted ||
            matchCompleted) && (
            <>
              {matchCompleted && (
                <section className="completed-result-banner">
                  <div className="completed-result-icon">
                    <Trophy size={28} />
                  </div>

                  <div className="completed-result-content">
                    <span className="completed-result-label">
                      {matchResult?.resultType === "TIED"
                        ? "MATCH TIED"
                        : "MATCH COMPLETED"}
                    </span>
                    <h2>{matchResult?.winner || "Match Tied"}</h2>
                    <p>{matchResult?.result || "Match completed"}</p>
                  </div>

                  <button
                    className="secondary-action-button"
                    onClick={handleAnotherMatch}
                  >
                    <RotateCcw size={16} />
                    Another Match
                  </button>
                </section>
              )}

              {matchCompleted &&
                matchResult?.resultType === "TIED" &&
                canUpdate && (
                  <section className="match-controls-card">
                    <p>
                      {superOverActive
                        ? "The Super Over is also tied. Play another Super Over to decide the winner, or leave the match as a tie."
                        : "The scores are level. Start a Super Over to decide the winner, or leave the match as a tie."}
                    </p>
                    <button
                      className="primary-action-button"
                      onClick={startSuperOver}
                      disabled={saving}
                    >
                      <Zap size={16} />{" "}
                      {superOverActive
                        ? "Start Another Super Over"
                        : "Start Super Over"}
                    </button>
                  </section>
                )}

              {matchCompleted && matchResult?.superOverSummary && (
                <section className="match-controls-card">
                  <p>
                    <strong>
                      Super Over {matchResult.superOverSummary.round}:
                    </strong>{" "}
                    {formatSuperOverSummary(matchResult.superOverSummary)}
                  </p>
                </section>
              )}

              {matchCompleted && matchResult && (
                <section className="final-score-card">
                  <div className="final-score-team">
                    <span>
                      {matchResult.firstInningsTeam ||
                        getTeamName(selectedMatch, 1)}
                    </span>
                    <strong>{matchResult.firstInningsScore ?? "—"}</strong>
                  </div>

                  <div className="final-score-vs">VS</div>

                  <div className="final-score-team">
                    <span>
                      {matchResult.secondInningsTeam ||
                        getTeamName(selectedMatch, 2)}
                    </span>
                    <strong>{matchResult.secondInningsScore ?? "—"}</strong>
                  </div>
                </section>
              )}

              <section className="score-hero">
                {/* =====================================================
    TARGET CHASE PANEL
===================================================== */}

                {isChaseInnings && (
                  <section className="target-chase-card">
                    <div className="target-chase-header">
                      <div>
                        <span className="eyebrow">SECOND INNINGS</span>
                        <h3>Target Chase</h3>
                      </div>

                      <div className="chase-target-badge">
                        TARGET {chaseTarget}
                      </div>
                    </div>

                    {chaseCompleted ? (
                      <div className="chase-result-message success">
                        <Trophy size={24} />

                        <div>
                          <strong>Target Achieved!</strong>
                          <span>
                            {chaseRunsRequired === 0
                              ? "The batting team has successfully chased the target."
                              : ""}
                          </span>
                        </div>
                      </div>
                    ) : chaseLost ? (
                      <div className="chase-result-message danger">
                        <Flag size={24} />

                        <div>
                          <strong>Target Not Achieved</strong>
                          <span>
                            The required runs could not be scored within the
                            allotted balls.
                          </span>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="chase-main-stats">
                          <div className="chase-stat">
                            <span>RUNS REQUIRED</span>
                            <strong>{chaseRunsRequired}</strong>
                          </div>

                          <div className="chase-stat">
                            <span>BALLS REMAINING</span>
                            <strong>
                              {chaseTotalBalls > 0 ? chaseBallsRemaining : "—"}
                            </strong>
                          </div>
                        </div>

                        <div className="chase-rate-grid">
                          <div className="chase-rate-item">
                            <span>REQUIRED RUN RATE</span>
                            <strong>
                              {chaseRequiredRunRate === null
                                ? "—"
                                : chaseRequiredRunRate.toFixed(2)}
                            </strong>
                          </div>

                          <div className="chase-rate-item">
                            <span>CURRENT RUN RATE</span>
                            <strong>{chaseCurrentRunRate.toFixed(2)}</strong>
                          </div>
                        </div>

                        <div className="chase-progress-track">
                          <div
                            className="chase-progress-fill"
                            style={{
                              width: `${Math.min(
                                100,
                                (chaseRuns / chaseTarget) * 100,
                              )}%`,
                            }}
                          />
                        </div>

                        <div className="chase-footer">
                          <span>
                            {chaseRuns} / {chaseTarget} runs
                          </span>

                          <span>
                            {chaseTotalBalls > 0
                              ? `${chaseBallsRemaining} balls left`
                              : "Overs information unavailable"}
                          </span>
                        </div>
                      </>
                    )}
                  </section>
                )}
                <div className="score-hero-top">
                  <div>
                    <span className="eyebrow">
                      {superOverActive ? "SUPER OVER · " : ""}
                      {battingTeamNameForPlayers ||
                        score.teamName ||
                        getTeamName(selectedMatch, 1)}
                    </span>
                    <div className="score-innings-teams">
                      <span>
                        <strong>Batting</strong>
                        {battingTeamNameForPlayers ||
                          score.teamName ||
                          getTeamName(selectedMatch, 1)}
                      </span>
                      <span>
                        <strong>Bowling</strong>
                        {bowlingTeamNameForPlayers ||
                          getTeamName(
                            selectedMatch,
                            activeBattingSide === 1 ? 2 : 1,
                          )}
                      </span>
                    </div>
                    <h2>
                      {score.runs}
                      <span>/</span>
                      {score.wickets}
                    </h2>
                    <p>{score.overs} overs</p>
                  </div>

                  <div className="target-box">
                    <span>TARGET</span>
                    <strong>{score.target || "—"}</strong>
                  </div>
                </div>

                <div className="score-meta">
                  <div>
                    <Clock3 size={15} />
                    {score.overs} Overs
                  </div>
                  <div>
                    <Zap size={15} />
                    {score.balls} Legal Balls
                  </div>
                  <div>
                    <Flag size={15} />
                    {score.wickets} Wickets
                  </div>
                </div>
              </section>

              {lastAction && (
                <div className="last-action">
                  <Zap size={17} />
                  <span>{lastAction}</span>
                </div>
              )}

              {bowlerChangeRequired && (
                <section className="new-bowler-card">
                  <div className="new-bowler-icon">
                    <Users size={23} />
                  </div>
                  <div className="new-bowler-text">
                    <span className="eyebrow">OVER COMPLETED</span>
                    <h3>Enter New Bowler</h3>
                    <p>The next legal delivery requires a new bowler.</p>
                  </div>
                  <div className="new-bowler-form">
                    <select
                      value={nextBowlerName}
                      onChange={(e) => setNextBowlerName(e.target.value)}
                      disabled={
                        playersLoading || bowlingTeamPlayers.length === 0
                      }
                    >
                      <option value="">
                        {playersLoading
                          ? "Loading bowlers..."
                          : `Select bowler (${bowlingTeamNameForPlayers || "bowling team"})`}
                      </option>
                      {bowlingTeamPlayers
                        .filter(
                          (player) =>
                            String(player.name || "")
                              .trim()
                              .toLowerCase() !==
                            String(bowlerName || "")
                              .trim()
                              .toLowerCase(),
                        )
                        .map((player) => (
                          <option key={player.id} value={player.name}>
                            {player.name}
                          </option>
                        ))}
                    </select>
                    <button onClick={changeBowler} disabled={saving}>
                      Save Bowler
                    </button>
                  </div>
                </section>
              )}

              <section className="players-grid">
                <div className="player-card striker-card">
                  <div className="player-card-header">
                    <span className="player-role">STRIKER</span>
                    <div className="batting-dot" />
                  </div>

                  <div className="player-name">
                    <User size={18} />
                    <select
                      value={strikerName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setStrikerName(value);
                        setScore((prev) => ({
                          ...prev,
                          striker: { ...prev.striker, name: value },
                        }));
                        void persistActivePlayers(
                          matchId,
                          value,
                          nonStrikerName,
                          bowlerName,
                        );
                      }}
                      disabled={!canUpdate || matchCompleted || playersLoading}
                    >
                      <option value="">
                        {playersLoading
                          ? "Loading players..."
                          : `Select striker (${battingTeamNameForPlayers || "batting team"})`}
                      </option>
                      {battingTeamPlayers.map((player) => (
                        <option key={player.id} value={player.name}>
                          {player.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="player-stat">
                    <strong>{score.striker?.runs || 0}</strong>
                    <span>({score.striker?.balls || 0})</span>
                  </div>

                  <div className="player-mini-stats">
                    <span>
                      4s <strong>{score.striker?.fours || 0}</strong>
                    </span>
                    <span>
                      6s <strong>{score.striker?.sixes || 0}</strong>
                    </span>
                  </div>
                </div>

                <div className="player-card">
                  <div className="player-card-header">
                    <span className="player-role">NON-STRIKER</span>
                  </div>

                  <div className="player-name">
                    <User size={18} />
                    <select
                      value={nonStrikerName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setNonStrikerName(value);
                        setScore((prev) => ({
                          ...prev,
                          nonStriker: { ...prev.nonStriker, name: value },
                        }));
                        void persistActivePlayers(
                          matchId,
                          strikerName,
                          value,
                          bowlerName,
                        );
                      }}
                      disabled={!canUpdate || matchCompleted || playersLoading}
                    >
                      <option value="">
                        {playersLoading
                          ? "Loading players..."
                          : `Select non-striker (${battingTeamNameForPlayers || "batting team"})`}
                      </option>
                      {battingTeamPlayers
                        .filter((player) => player.name !== strikerName)
                        .map((player) => (
                          <option key={player.id} value={player.name}>
                            {player.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="player-stat">
                    <strong>{score.nonStriker?.runs || 0}</strong>
                    <span>({score.nonStriker?.balls || 0})</span>
                  </div>

                  <div className="player-mini-stats">
                    <span>
                      4s <strong>{score.nonStriker?.fours || 0}</strong>
                    </span>
                    <span>
                      6s <strong>{score.nonStriker?.sixes || 0}</strong>
                    </span>
                  </div>
                </div>

                <div className="player-card bowler-card">
                  <div className="player-card-header">
                    <span className="player-role">BOWLER</span>
                  </div>

                  <div className="player-name">
                    <User size={18} />
                    <select
                      value={bowlerName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setBowlerName(value);
                        void persistActivePlayers(
                          matchId,
                          strikerName,
                          nonStrikerName,
                          value,
                        );
                      }}
                      disabled={!canUpdate || matchCompleted || playersLoading}
                    >
                      <option value="">
                        {playersLoading
                          ? "Loading bowlers..."
                          : `Select bowler (${bowlingTeamNameForPlayers || "bowling team"})`}
                      </option>
                      {bowlingTeamPlayers.map((player) => (
                        <option key={player.id} value={player.name}>
                          {player.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="bowler-stat-line">
                    <strong>{score.bowler?.runs || 0}</strong>
                    <span>runs</span>
                    <strong>{score.bowler?.wickets || 0}</strong>
                    <span>wickets</span>
                  </div>

                  <div className="bowler-final-overs">
                    <strong>{formatOvers(score.bowler?.balls || 0)}</strong>
                    <span>overs</span>
                  </div>
                </div>
              </section>

              <section className="current-over-card">
                <div className="current-over-header">
                  <div>
                    <span className="eyebrow">BALL BY BALL</span>
                    <h3>Current Over</h3>
                  </div>

                  <div className="over-number">
                    Over{" "}
                    {Math.floor(Number(score.balls || 0) / 6) +
                      (Number(score.balls || 0) % 6 === 0 ? 0 : 1)}
                  </div>
                </div>

                <div className="current-over-balls">
                  {currentOverBalls.length === 0 && (
                    <div className="empty-over">No deliveries recorded yet</div>
                  )}

                  {currentOverBalls.map((ball) => (
                    <div
                      key={ball.id}
                      className={`ball-result ${
                        ball.wicket ? "ball-wicket" : ""
                      } ${!ball.legalBall ? "ball-extra" : ""}`}
                      title={ball.description || ball.label}
                    >
                      <strong>{ball.label}</strong>
                      {ball.wicket && (
                        <span className="ball-wicket-mark">W</span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="over-legend">
                  <span>
                    <i className="legend-dot legal" />
                    Legal
                  </span>
                  <span>
                    <i className="legend-dot extra" />
                    Extra
                  </span>
                  <span>
                    <i className="legend-dot wicket" />
                    Wicket
                  </span>
                </div>
              </section>

              {canUpdate && !matchCompleted && (
                <section className="scoring-card">
                  <div className="scoring-header">
                    <div>
                      <span className="eyebrow">LIVE SCORING</span>
                      <h3>Record Delivery</h3>
                    </div>

                    <div className="selected-run">
                      Selected <strong>{selectedRuns}</strong>
                    </div>
                  </div>

                  <div className="run-buttons">
                    <button onClick={handleDotBall} className="run-button dot">
                      0
                    </button>

                    {[1, 2, 3, 4, 6].map((run) => (
                      <button
                        key={run}
                        onClick={() => handleRuns(run)}
                        className={`run-button ${
                          run === 4 ? "four" : run === 6 ? "six" : ""
                        }`}
                      >
                        {run}
                      </button>
                    ))}
                  </div>

                  <div className="special-buttons">
                    <button
                      className="special-button wide"
                      onClick={handleWide}
                    >
                      WD
                    </button>

                    <button
                      className="special-button no-ball"
                      onClick={handleNoBall}
                    >
                      NB
                    </button>

                    <button
                      className="special-button wicket"
                      onClick={handleWicket}
                    >
                      WICKET
                    </button>
                  </div>

                  <div className="manual-exception-wrapper">
                    <button
                      className="manual-exception-toggle"
                      onClick={() => setShowExceptionPanel((prev) => !prev)}
                    >
                      <ShieldAlert size={18} />
                      <span>Manual Exception Scoring</span>
                      <ChevronDown
                        size={18}
                        className={showExceptionPanel ? "rotate" : ""}
                      />
                    </button>

                    {showExceptionPanel && (
                      <div className="manual-exception-panel">
                        <div className="exception-header">
                          <div>
                            <span className="eyebrow">ADVANCED SCORING</span>
                            <h4>Manual Exception</h4>
                            <p>
                              Record unusual delivery combinations manually.
                            </p>
                          </div>
                        </div>

                        <div className="exception-section">
                          <label>QUICK EXCEPTIONS</label>

                          <div className="exception-quick-grid">
                            <button
                              onClick={() => applyQuickException("NB_W")}
                              className="quick-exception danger"
                            >
                              NB + W
                            </button>

                            <button
                              onClick={() => applyQuickException("NB_4")}
                              className="quick-exception"
                            >
                              NB + 4
                            </button>

                            <button
                              onClick={() => applyQuickException("NB_6")}
                              className="quick-exception"
                            >
                              NB + 6
                            </button>

                            <button
                              onClick={() => applyQuickException("WD_W")}
                              className="quick-exception danger"
                            >
                              WD + W
                            </button>

                            <button
                              onClick={() => applyQuickException("WD_4")}
                              className="quick-exception"
                            >
                              WD + 4
                            </button>

                            <button
                              onClick={() => applyQuickException("1_W")}
                              className="quick-exception runout"
                            >
                              1 + W
                            </button>

                            <button
                              onClick={() => applyQuickException("2_W")}
                              className="quick-exception runout"
                            >
                              2 + W
                            </button>

                            <button
                              onClick={() => applyQuickException("3_W")}
                              className="quick-exception runout"
                            >
                              3 + W
                            </button>

                            <button
                              onClick={() => applyQuickException("W")}
                              className="quick-exception danger"
                            >
                              WICKET
                            </button>
                          </div>
                        </div>

                        <div className="exception-section">
                          <label>CUSTOM DELIVERY</label>

                          <div className="exception-input-grid">
                            <div className="exception-field">
                              <span>Delivery Type</span>
                              <select
                                value={exceptionType}
                                onChange={(e) =>
                                  setExceptionType(e.target.value)
                                }
                              >
                                <option value="NO_BALL">No Ball</option>
                                <option value="WIDE">Wide</option>
                                <option value="LEGAL_WICKET">
                                  Legal Ball + Wicket
                                </option>
                                <option value="RUN_OUT">Run Out</option>
                              </select>
                            </div>

                            <div className="exception-field">
                              <span>
                                {exceptionType === "WIDE"
                                  ? "Additional Wide Runs"
                                  : "Batsman Runs"}
                              </span>

                              <input
                                type="number"
                                min="0"
                                max="6"
                                value={exceptionRuns}
                                onChange={(e) =>
                                  setExceptionRuns(Number(e.target.value))
                                }
                              />
                            </div>
                          </div>

                          {exceptionType !== "RUN_OUT" && (
                            <label className="exception-checkbox">
                              <input
                                type="checkbox"
                                checked={exceptionWicket}
                                onChange={(e) =>
                                  setExceptionWicket(e.target.checked)
                                }
                              />
                              <span>Wicket on this delivery</span>
                            </label>
                          )}

                          {(exceptionWicket || exceptionType === "RUN_OUT") && (
                            <>
                              <div className="exception-field wicket-type-field">
                                <span>Wicket Type</span>

                                <select
                                  value={exceptionWicketType}
                                  onChange={(e) =>
                                    setExceptionWicketType(e.target.value)
                                  }
                                >
                                  <option value="RUN_OUT">Run Out</option>
                                  <option value="STUMPED">Stumped</option>
                                  <option value="CAUGHT">Caught</option>
                                  <option value="BOWLED">Bowled</option>
                                  <option value="LBW">LBW</option>
                                  <option value="HIT_WICKET">Hit Wicket</option>
                                  <option value="OTHER">Other</option>
                                </select>
                              </div>

                              <div className="exception-field">
                                <span>Who got out?</span>

                                <select
                                  value={exceptionDismissedBatter}
                                  onChange={(e) =>
                                    setExceptionDismissedBatter(e.target.value)
                                  }
                                >
                                  <option value="STRIKER">
                                    Striker — {strikerName || "not selected"}
                                  </option>

                                  <option value="NON_STRIKER">
                                    Non-striker —{" "}
                                    {nonStrikerName || "not selected"}
                                  </option>
                                </select>
                              </div>

                              <div className="exception-field">
                                <span>
                                  {exceptionWicketType === "RUN_OUT"
                                    ? "Run Out By / Fielder Name"
                                    : exceptionWicketType === "CAUGHT"
                                      ? "Caught By / Fielder Name"
                                      : "Fielder Name (Optional)"}
                                </span>

                                <input
                                  type="text"
                                  value={exceptionFielderName}
                                  onChange={(e) =>
                                    setExceptionFielderName(e.target.value)
                                  }
                                  placeholder={
                                    exceptionWicketType === "RUN_OUT"
                                      ? "Enter run out fielder name..."
                                      : "Enter catcher / fielder name..."
                                  }
                                />
                              </div>
                            </>
                          )}

                          <div className="exception-field">
                            <span>Description</span>

                            <input
                              type="text"
                              value={exceptionDescription}
                              onChange={(e) =>
                                setExceptionDescription(e.target.value)
                              }
                              placeholder="Optional note..."
                            />
                          </div>
                        </div>

                        <div className="exception-preview">
                          <div>
                            <span>BALL DISPLAY</span>
                            <strong>{exceptionPreview.label}</strong>
                          </div>

                          <div>
                            <span>TEAM RUNS</span>
                            <strong>+{exceptionPreview.totalRuns}</strong>
                          </div>

                          <div>
                            <span>BATSMAN RUNS</span>
                            <strong>+{exceptionPreview.batsmanRuns}</strong>
                          </div>

                          <div>
                            <span>BALL</span>
                            <strong>
                              {exceptionPreview.legal ? "LEGAL" : "ILLEGAL"}
                            </strong>
                          </div>
                        </div>

                        <button
                          className="record-exception-button"
                          onClick={recordManualException}
                          disabled={saving}
                        >
                          <Save size={17} />
                          Record Exception
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              )}

              <section className="history-card">
                <div className="history-header">
                  <div>
                    <span className="eyebrow">DELIVERY HISTORY</span>
                    <h3>Recent Balls</h3>
                  </div>
                  <History size={20} />
                </div>

                {history.length === 0 ? (
                  <div className="empty-history">No deliveries recorded.</div>
                ) : (
                  <div className="history-list">
                    {history
                      .slice(-12)
                      .reverse()
                      .map((ball) => (
                        <div key={ball.id} className="history-row">
                          <div className="history-ball">{ball.label}</div>
                          <div className="history-info">
                            <strong>{ball.striker || "Striker"}</strong>
                            <span>{ball.timestamp}</span>
                          </div>
                          <div className="history-runs">+{ball.teamRuns}</div>
                        </div>
                      ))}
                  </div>
                )}

                {canUpdate && !matchCompleted && history.length > 0 && (
                  <button
                    className="undo-button"
                    onClick={undoLastBall}
                    disabled={saving}
                  >
                    <RotateCcw size={16} />
                    Undo Last Ball
                  </button>
                )}
              </section>

              {canUpdate && !matchCompleted && (
                <section className="match-controls-card">
                  <button
                    className="secondary-action-button"
                    onClick={endFirstInnings}
                    disabled={saving || inningsCompleted}
                  >
                    <Flag size={16} />
                    {superOverActive
                      ? "End Super Over Innings"
                      : "End First Innings"}
                  </button>

                  {inningsCompleted &&
                    !matchCompleted &&
                    !(superOverActive && superOverInningsNumber % 2 === 0) && (
                      <button
                        className="primary-action-button"
                        onClick={startSecondInnings}
                        disabled={saving}
                      >
                        <Play size={16} />
                        Start Second Innings
                      </button>
                    )}

                  <button
                    className="complete-button"
                    onClick={completeMatch}
                    disabled={saving || matchCompleted}
                  >
                    <Trophy size={16} />
                    Complete Match
                  </button>
                </section>
              )}
            </>
          )}
      </main>

      {showTossModal && selectedMatch && (
        <div className="toss-modal-overlay">
          <section
            className="toss-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="toss-modal-title"
          >
            <div className="toss-modal-heading">
              <span className="toss-modal-kicker">MATCH SETUP</span>
              <h2 id="toss-modal-title">Toss Result</h2>
              <p>The toss winner chooses whether to bat or bowl first.</p>
            </div>

            <label className="toss-modal-field">
              <span>Toss won by</span>
              <select
                value={tossWinner}
                onChange={(e) => setTossWinner(e.target.value)}
              >
                <option value="">Select the toss winner</option>
                <option value={String(getTeamId(selectedMatch, 1))}>
                  {getTeamName(selectedMatch, 1)}
                </option>
                <option value={String(getTeamId(selectedMatch, 2))}>
                  {getTeamName(selectedMatch, 2)}
                </option>
              </select>
            </label>

            <label className="toss-modal-field">
              <span>Winner elects to</span>
              <select
                value={tossDecision}
                onChange={(e) => setTossDecision(e.target.value)}
              >
                <option value="BAT">Bat first</option>
                <option value="BOWL">Bowl first</option>
              </select>
            </label>

            <div className="toss-modal-actions">
              <button
                className="secondary-action-button"
                onClick={() => setShowTossModal(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                className="primary-action-button"
                onClick={confirmStartWithToss}
                disabled={saving || !tossWinner}
              >
                Confirm & Start
              </button>
            </div>
          </section>
        </div>
      )}

      {selectedTournamentId && selectedMatch && (
        <section className="match-full-scorecard-list">
          <div
            className="scorecard-innings-switcher"
            role="tablist"
            aria-label="Select innings scorecard"
          >
            {Array.from(
              new Set([
                1,
                2,
                ...allInnings.map((item) => Number(item?.inningsNumber || 1)),
              ]),
            )
              .sort((a, b) => a - b)
              .map((inningsNo) => {
                const exists = allInnings.some(
                  (item) => Number(item?.inningsNumber || 1) === inningsNo,
                );
                return (
                  <button
                    key={inningsNo}
                    type="button"
                    role="tab"
                    aria-selected={selectedScorecardInnings === inningsNo}
                    className={`scorecard-innings-button ${selectedScorecardInnings === inningsNo ? "active" : ""}`}
                    onClick={() => setSelectedScorecardInnings(inningsNo)}
                  >
                    {inningsNo === 1
                      ? "1st Innings"
                      : inningsNo === 2
                        ? "2nd Innings"
                        : `Super Over ${Math.floor((inningsNo - 3) / 2) + 1}${
                            inningsNo % 2 === 1 ? " · 1st" : " · 2nd"
                          }`}
                    {exists ? <span className="innings-available-dot" /> : null}
                  </button>
                );
              })}
          </div>

          {allInnings.length > 0 ? (
            (() => {
              const innings = allInnings.find(
                (item) =>
                  Number(item?.inningsNumber || 1) === selectedScorecardInnings,
              );

              if (!innings) {
                return (
                  <div className="scorecard-empty-innings">
                    {selectedScorecardInnings >= 2
                      ? "This innings has not started yet."
                      : "First innings scorecard is not available yet."}
                  </div>
                );
              }

              const inningsNumber = Number(innings?.inningsNumber || 1);
              const inningsHistory = allDeliveryHistory.filter(
                (delivery) =>
                  getDeliveryInningsNumber(delivery) === inningsNumber,
              );
              const battingTeamName =
                innings?.battingTeam?.teamName ||
                innings?.battingTeam?.name ||
                innings?.teamName ||
                (Number(innings?.battingTeamId ?? innings?.batting_team_id) ===
                Number(getTeamId(selectedMatch, 1))
                  ? getTeamName(selectedMatch, 1)
                  : Number(
                        innings?.battingTeamId ?? innings?.batting_team_id,
                      ) === Number(getTeamId(selectedMatch, 2))
                    ? getTeamName(selectedMatch, 2)
                    : `Innings ${inningsNumber}`);
              const inningsBalls = getInningsTotalBalls(innings);
              const inningsScore = {
                ...emptyScore,
                teamName: battingTeamName,
                runs: Number(innings?.runs ?? innings?.totalRuns ?? 0),
                wickets: Number(innings?.wickets ?? innings?.totalWickets ?? 0),
                balls: inningsBalls,
                overs: formatOvers(inningsBalls),
                target: innings?.target ?? null,
              };

              return (
                <MatchScorecard
                  key={innings?.id || inningsNumber}
                  history={inningsHistory}
                  score={inningsScore}
                  selectedMatch={selectedMatch}
                  strikerName={
                    inningsNumber ===
                    Number(
                      allInnings[allInnings.length - 1]?.inningsNumber || 1,
                    )
                      ? strikerName
                      : ""
                  }
                  nonStrikerName={
                    inningsNumber ===
                    Number(
                      allInnings[allInnings.length - 1]?.inningsNumber || 1,
                    )
                      ? nonStrikerName
                      : ""
                  }
                  inningsNumber={inningsNumber}
                />
              );
            })()
          ) : selectedScorecardInnings === 1 ? (
            <MatchScorecard
              history={history}
              score={score}
              selectedMatch={selectedMatch}
              strikerName={strikerName}
              nonStrikerName={nonStrikerName}
              inningsNumber={1}
            />
          ) : (
            <div className="scorecard-empty-innings">
              Second innings has not started yet.
            </div>
          )}
        </section>
      )}

      {(loading || saving) && (
        <div className="loading-overlay">
          <div className="loading-card">
            <div className="loading-spinner" />
            <strong>
              {saving ? "Saving score..." : "Loading scoreboard..."}
            </strong>
            <span>Please wait</span>
          </div>
        </div>
      )}
    </div>
  );
}
