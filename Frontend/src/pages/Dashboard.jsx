import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Trophy,
  Users,
  UserRound,
  CalendarDays,
  Activity,
  Plus,
  ArrowUpRight,
  ChevronRight,
  Radio,
  MapPin,
  Clock3,
  Target,
  ShieldCheck,
  Zap,
  TrendingUp,
  CalendarClock,
} from "lucide-react";

import {
  inningsAPI,
  matchAPI,
  playerAPI,
  scoreAPI,
  teamAPI,
  tournamentAPI,
} from "../services/api";

import { canManageCricket, getStoredRole } from "../constants/roles";
import "./Dashboard.css";

import stadiumBanner from "../assets/stadium-banner.png";

// ============================================================
// HELPER FUNCTIONS
// ============================================================

const extractList = (response, key) => {
  const data = response?.data ?? response ?? {};

  if (Array.isArray(data)) return data;

  const result = data?.data || data?.[key] || data?.content || [];

  return Array.isArray(result) ? result : [];
};

const getTeamName = (match, side) => {
  const team =
    side === 1
      ? match?.team1 || match?.teamA || match?.homeTeam
      : match?.team2 || match?.teamB || match?.awayTeam;

  return (
    team?.name ||
    team?.teamName ||
    (side === 1
      ? match?.team1Name || match?.teamAName
      : match?.team2Name || match?.teamBName) ||
    `Team ${side}`
  );
};

const formatInningsOvers = (innings) => {
  if (!innings) return "0.0 overs";

  return `${Number(innings.overs || 0)}.${Number(innings.balls || 0)} overs`;
};

const getStatus = (item) =>
  String(item?.status || "")
    .trim()
    .toUpperCase();

const getMatchOverview = (matches) => {
  const completed = matches.filter((match) =>
    ["COMPLETED", "FINISHED", "RESULT", "ABANDONED"].includes(getStatus(match)),
  ).length;

  const live = matches.filter((match) => getStatus(match) === "LIVE").length;

  const upcoming = matches.filter((match) =>
    ["UPCOMING", "SCHEDULED", "PENDING", "FIXTURE"].includes(getStatus(match)),
  ).length;

  const progress =
    matches.length > 0 ? Math.round((completed / matches.length) * 100) : 0;

  return {
    completed,
    live,
    upcoming,
    progress,
    remaining: Math.max(matches.length - completed, 0),
  };
};

// ============================================================
// DASHBOARD COMPONENT
// ============================================================

function Dashboard() {
  const navigate = useNavigate();

  const [counts, setCounts] = useState({
    tournaments: 0,
    teams: 0,
    players: 0,
    matches: 0,
  });

  const [liveMatches, setLiveMatches] = useState([]);

  const [matchOverview, setMatchOverview] = useState({
    completed: 0,
    live: 0,
    upcoming: 0,
    progress: 0,
    remaining: 0,
  });

  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);

  // ==========================================================
  // LOAD DASHBOARD DATA
  // ==========================================================

  useEffect(() => {
    let active = true;

    const loadDashboard = async () => {
      const [tournamentsResult, teamsResult, playersResult, matchesResult] =
        await Promise.allSettled([
          tournamentAPI.getAll(),
          teamAPI.getAll(),
          playerAPI.getAll(),
          matchAPI.getAll(),
        ]);

      if (!active) return;

      const tournaments =
        tournamentsResult.status === "fulfilled"
          ? extractList(tournamentsResult.value, "tournaments")
          : [];

      const teams =
        teamsResult.status === "fulfilled"
          ? extractList(teamsResult.value, "teams")
          : [];

      const players =
        playersResult.status === "fulfilled"
          ? extractList(playersResult.value, "players")
          : [];

      const matches =
        matchesResult.status === "fulfilled"
          ? extractList(matchesResult.value, "matches")
          : [];

      // LIVE MATCHES
      const activeMatches = matches.filter(
        (match) => getStatus(match) === "LIVE",
      );

      const liveResults = await Promise.allSettled(
        activeMatches.map(async (match) => {
          const [inningsResult, scoreResult] = await Promise.allSettled([
            inningsAPI.getByMatch(match.id),
            scoreAPI.getCurrent(match.id),
          ]);

          const innings =
            inningsResult.status === "fulfilled"
              ? extractList(inningsResult.value, "innings")
              : [];

          const score =
            scoreResult.status === "fulfilled"
              ? (scoreResult.value?.data ?? scoreResult.value ?? {})
              : {};

          const firstInnings = innings.find(
            (item) => Number(item.inningsNumber) === 1,
          );

          const currentInnings = innings[innings.length - 1] || {};

          return {
            ...match,
            liveInnings: innings,
            currentScore: score,
            firstInnings,
            currentInnings,
          };
        }),
      );

      if (!active) return;

      setCounts({
        tournaments: tournaments.length,
        teams: teams.length,
        players: players.length,
        matches: matches.length,
      });

      setLiveMatches(
        liveResults
          .filter((result) => result.status === "fulfilled")
          .map((result) => result.value),
      );

      setMatchOverview(getMatchOverview(matches));
      setLastUpdated(new Date());
      setLoading(false);
    };

    loadDashboard().catch(() => {
      if (active) setLoading(false);
    });

    const refreshTimer = window.setInterval(() => {
      loadDashboard().catch(() => undefined);
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, []);

  // ==========================================================
  // USER DETAILS
  // ==========================================================

  let user = null;

  try {
    user = JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    user = null;
  }

  const role = getStoredRole();

  const userName = user?.name || user?.username || "Cricket Manager";

  const canManage = canManageCricket(role);

  // ==========================================================
  // STATISTICS
  // ==========================================================

  const stats = [
    {
      title: "Tournaments",
      value: counts.tournaments,
      label: "Total competitions",
      icon: Trophy,
      path: "/tournaments",
      tone: "mint",
    },
    {
      title: "Teams",
      value: counts.teams,
      label: "Registered teams",
      icon: Users,
      path: "/teams",
      tone: "blue",
    },
    {
      title: "Players",
      value: counts.players,
      label: "Registered players",
      icon: UserRound,
      path: "/players",
      tone: "purple",
    },
    {
      title: "Matches",
      value: counts.matches,
      label: "Total fixtures",
      icon: CalendarDays,
      path: "/matches",
      tone: "orange",
    },
  ];

  // ==========================================================
  // LIVE MATCH CARDS
  // ==========================================================

  const liveMatchCards = useMemo(
    () =>
      liveMatches.map((match) => {
        const team1 = getTeamName(match, 1);
        const team2 = getTeamName(match, 2);

        const firstInnings = match.firstInnings;
        const currentInnings = match.currentInnings;

        const secondInningsActive = Number(currentInnings?.inningsNumber) === 2;

        return {
          ...match,

          tournament:
            match.tournament?.name ||
            match.tournament?.tournamentName ||
            match.tournamentName ||
            "Live Match",

          venue: match.venue || "",

          team1,
          team1Short: team1.slice(0, 2).toUpperCase(),

          team1Score: `${
            firstInnings?.runs || 0
          }/${firstInnings?.wickets || 0}`,

          team1Overs: formatInningsOvers(firstInnings),

          team2,
          team2Short: team2.slice(0, 2).toUpperCase(),

          team2Score: secondInningsActive
            ? `${currentInnings?.runs || 0}/${currentInnings?.wickets || 0}`
            : "0/0",

          team2Overs: formatInningsOvers(
            secondInningsActive ? currentInnings : null,
          ),

          target:
            secondInningsActive && currentInnings?.target
              ? `Target ${currentInnings.target}`
              : "",
        };
      }),
    [liveMatches],
  );

  // ==========================================================
  // QUICK ACTIONS
  // ==========================================================

  const quickActions = [
    {
      title: canManage ? "Create Tournament" : "View Tournaments",
      description: canManage
        ? "Start a new competition"
        : "Explore competitions",
      icon: Trophy,
      path: "/tournaments",
    },
    {
      title: "Manage Teams",
      description: "View and update teams",
      icon: Users,
      path: "/teams",
    },
    {
      title: canManage ? "Add Players" : "View Players",
      description: canManage
        ? "Register tournament players"
        : "Explore registered players",
      icon: UserRound,
      path: "/players",
    },
    {
      title: "Schedule Match",
      description: "View match fixtures",
      icon: CalendarDays,
      path: "/matches",
    },
  ];

  const firstLiveMatch = liveMatchCards[0];

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="dashboard-page">
      {/* =====================================================
          HERO SECTION WITH STADIUM IMAGE
      ====================================================== */}

      <section
        className="dashboard-hero"
        style={{
          backgroundImage: `
            linear-gradient(
              90deg,
              rgba(0, 15, 35, 0.92),
              rgba(0, 15, 35, 0.72),
              rgba(0, 15, 35, 0.35)
            ),
            url("${stadiumBanner}")
          `,
        }}
      >
        <div className="dashboard-hero-bg" />

        <div className="dashboard-hero-decoration dashboard-decoration-one" />
        <div className="dashboard-hero-decoration dashboard-decoration-two" />

        <div className="dashboard-hero-content">
          {/* WELCOME CONTENT */}

          <div className="dashboard-welcome-content">
            <div className="dashboard-eyebrow">
              <span className="dashboard-live-dot" />
              MYVSCRIC CONTROL CENTER
            </div>

            <h1>
              Welcome back,
              <span>{userName}</span>
            </h1>

            <p>
              Your cricket operations, competitions and live match updates — all
              in one place.
            </p>

            <div className="dashboard-hero-actions">
              {canManage && (
                <button
                  className="dashboard-primary-btn"
                  onClick={() => navigate("/tournaments")}
                >
                  <Plus size={18} />
                  Create Tournament
                  <ArrowUpRight size={16} />
                </button>
              )}

              <button
                className="dashboard-secondary-btn"
                onClick={() => navigate("/matches")}
              >
                <Activity size={18} />
                Explore Matches
              </button>
            </div>

            <div className="dashboard-updated">
              <span className="dashboard-updated-dot" />

              {lastUpdated
                ? `Last synced ${lastUpdated.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : "Connecting to dashboard"}
            </div>
          </div>

          {/* FEATURED LIVE MATCH */}

          {firstLiveMatch ? (
            <div className="dashboard-hero-score">
              <div className="hero-score-top">
                <span className="hero-score-live">
                  <Radio size={14} />
                  LIVE NOW
                </span>

                <span className="hero-score-label">FEATURED MATCH</span>
              </div>

              <div className="hero-score-tournament">
                {firstLiveMatch.tournament}
              </div>

              <div className="hero-score-teams">
                <div className="hero-score-team">
                  <strong>{firstLiveMatch.team1Short}</strong>
                  <span>{firstLiveMatch.team1}</span>
                </div>

                <div className="hero-score-value">
                  {firstLiveMatch.team1Score}
                  <small>{firstLiveMatch.team1Overs}</small>
                </div>

                <div className="hero-score-team">
                  <strong>{firstLiveMatch.team2Short}</strong>
                  <span>{firstLiveMatch.team2}</span>
                </div>
              </div>

              <div className="hero-score-footer">
                <span>Live score available</span>

                <button
                  onClick={() =>
                    navigate("/scoreboard", {
                      state: {
                        matchId: firstLiveMatch.id,
                      },
                    })
                  }
                >
                  Open Scoreboard
                  <ArrowUpRight size={15} />
                </button>
              </div>
            </div>
          ) : (
            /* NO LIVE MATCH */

            <div className="dashboard-hero-score dashboard-no-live">
              <div className="hero-score-top">
                <span className="hero-score-label">MATCH CENTER</span>

                <CalendarClock size={18} />
              </div>

              <div className="no-live-content">
                <div className="no-live-icon">
                  <Radio size={23} />
                </div>

                <strong>No live matches right now</strong>

                <span>
                  {loading
                    ? "Loading match information..."
                    : "Your next cricket action starts here."}
                </span>
              </div>

              <div className="hero-score-footer">
                <span>{matchOverview.upcoming} upcoming fixtures</span>

                <button onClick={() => navigate("/matches")}>
                  View Fixtures
                  <ArrowUpRight size={15} />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================
          STATS SECTION
      ====================================================== */}

      <section className="dashboard-stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <button
              className={`dashboard-stat-card stat-${stat.tone}`}
              key={stat.title}
              onClick={() => navigate(stat.path)}
            >
              <div className="stat-card-top">
                <div className="stat-icon">
                  <Icon size={21} />
                </div>

                <ArrowUpRight size={17} className="stat-arrow" />
              </div>

              <div className="stat-value">{loading ? "—" : stat.value}</div>

              <div className="stat-title">{stat.title}</div>

              <div className="stat-bottom">
                <span className="stat-bottom-dot" />
                {stat.label}
              </div>
            </button>
          );
        })}
      </section>

      {/* =====================================================
          MAIN GRID
      ====================================================== */}

      <section className="dashboard-main-grid">
        {/* LIVE MATCHES */}

        <div className="dashboard-panel live-panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">
                <span className="panel-live-icon">
                  <Radio size={16} />
                </span>
                Live Matches
                <span className="panel-count">{liveMatchCards.length}</span>
              </div>

              <div className="panel-subtitle">
                Matches currently in progress
              </div>
            </div>

            <button className="panel-link" onClick={() => navigate("/matches")}>
              View all
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="live-match-list">
            {liveMatchCards.length > 0 ? (
              liveMatchCards.map((match) => (
                <div className="live-match-card" key={match.id}>
                  <div className="match-card-top">
                    <div className="match-card-meta">
                      <span className="live-badge">
                        <span />
                        LIVE
                      </span>

                      <span className="match-id">MATCH #{match.id}</span>
                    </div>

                    <span className="match-tournament">{match.tournament}</span>
                  </div>

                  <div className="match-teams">
                    <div className="match-team">
                      <div className="team-logo">{match.team1Short}</div>

                      <div className="team-info">
                        <strong>{match.team1}</strong>
                        <span>{match.team1Overs}</span>
                      </div>

                      <div className="team-score">{match.team1Score}</div>
                    </div>

                    <div className="match-vs">VS</div>

                    <div className="match-team">
                      <div className="team-logo">{match.team2Short}</div>

                      <div className="team-info">
                        <strong>{match.team2}</strong>
                        <span>{match.team2Overs}</span>
                      </div>

                      <div className="team-score">{match.team2Score}</div>
                    </div>
                  </div>

                  <div className="match-card-footer">
                    <span className="match-venue">
                      <MapPin size={14} />
                      {match.venue || "Venue not specified"}
                    </span>

                    {match.target && (
                      <span className="target-text">
                        <Target size={14} />
                        {match.target}
                      </span>
                    )}

                    <button
                      onClick={() =>
                        navigate("/scoreboard", {
                          state: {
                            matchId: match.id,
                          },
                        })
                      }
                    >
                      Scoreboard
                      <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="dashboard-empty-state">
                <div className="empty-state-icon">
                  <Radio size={23} />
                </div>

                <strong>
                  {loading ? "Loading live matches" : "No live matches"}
                </strong>

                <span>
                  {loading
                    ? "Checking for matches in progress..."
                    : "Live matches will appear here when a match begins."}
                </span>

                {!loading && (
                  <button onClick={() => navigate("/matches")}>
                    Browse all matches
                    <ArrowUpRight size={15} />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* QUICK ACTIONS */}

        <div className="dashboard-panel quick-panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">
                <Zap size={17} />
                Quick Actions
              </div>

              <div className="panel-subtitle">
                Your frequently used controls
              </div>
            </div>
          </div>

          <div className="quick-actions-list">
            {quickActions.map((action) => {
              const Icon = action.icon;

              return (
                <button
                  key={action.title}
                  className="quick-action"
                  onClick={() => navigate(action.path)}
                >
                  <div className="quick-action-icon">
                    <Icon size={19} />
                  </div>

                  <div className="quick-action-content">
                    <strong>{action.title}</strong>
                    <span>{action.description}</span>
                  </div>

                  <ChevronRight size={17} />
                </button>
              );
            })}
          </div>

          <div className="role-card">
            <div className="role-card-icon">
              <ShieldCheck size={21} />
            </div>

            <div className="role-card-content">
              <span>Your current role</span>
              <strong>{role || "USER"}</strong>
            </div>

            <span className="role-card-status">ACTIVE</span>
          </div>
        </div>
      </section>

      {/* =====================================================
          BOTTOM GRID
      ====================================================== */}

      <section className="dashboard-bottom-grid">
        {/* RECENT ACTIVITY */}

        <div className="dashboard-panel activity-panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">
                <Activity size={17} />
                Recent Activity
              </div>

              <div className="panel-subtitle">Latest tournament updates</div>
            </div>

            <TrendingUp size={18} className="panel-header-icon" />
          </div>

          <div className="activity-list">
            <div className="dashboard-empty-state compact-empty">
              <div className="empty-state-icon">
                <Clock3 size={21} />
              </div>

              <strong>No recent activity</strong>

              <span>
                Activity updates will appear here when supported by your
                activity feed.
              </span>
            </div>
          </div>
        </div>

        {/* MATCH OVERVIEW */}

        <div className="dashboard-panel overview-panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">
                <Trophy size={17} />
                Match Overview
              </div>

              <div className="panel-subtitle">Current match status summary</div>
            </div>
          </div>

          <div className="overview-stat-row">
            <div className="overview-stat">
              <strong>{loading ? "—" : matchOverview.live}</strong>
              <span>Live</span>
            </div>

            <div className="overview-stat">
              <strong>{loading ? "—" : matchOverview.upcoming}</strong>
              <span>Upcoming</span>
            </div>

            <div className="overview-stat">
              <strong>{loading ? "—" : matchOverview.completed}</strong>
              <span>Completed</span>
            </div>
          </div>

          <div className="progress-section">
            <div className="progress-header">
              <span>Match Completion</span>

              <strong>{loading ? "—" : `${matchOverview.progress}%`}</strong>
            </div>

            <div className="progress-bar">
              <span
                style={{
                  width: `${matchOverview.progress}%`,
                }}
              />
            </div>

            <div className="progress-footer">
              <span>{matchOverview.completed} completed</span>

              <span>{matchOverview.remaining} remaining</span>
            </div>
          </div>

          <button
            className="overview-button"
            onClick={() => navigate("/matches")}
          >
            Manage Matches
            <ArrowUpRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
