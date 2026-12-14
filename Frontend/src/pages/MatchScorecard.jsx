import { useMemo } from "react";
import "./MatchScorecard.css";

// =========================================================
// CRICKET HELPERS
// =========================================================

const number = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const getLabel = (ball) =>
  String(ball?.label || ball?.extraType || "")
    .trim()
    .toUpperCase();

const isWide = (ball) => {
  const label = getLabel(ball);
  return label.startsWith("WD") || label.includes("WIDE");
};

const isNoBall = (ball) => {
  const label = getLabel(ball);
  return label.startsWith("NB") || label.includes("NO BALL");
};

const isLegalDelivery = (ball) => {
  if (typeof ball?.legalBall === "boolean") {
    return ball.legalBall;
  }

  if (isWide(ball) || isNoBall(ball)) {
    return false;
  }

  return true;
};

// Cricket notation: 2.3 = 15 legal balls.
const oversToBalls = (overs) => {
  if (overs === null || overs === undefined || overs === "") {
    return 0;
  }

  const value = String(overs).trim();
  const match = value.match(/^(\d+)(?:\.(\d))?$/);

  if (!match) return 0;

  const completedOvers = Number(match[1]);
  const ballsInOver = Number(match[2] || 0);

  if (
    !Number.isFinite(completedOvers) ||
    !Number.isFinite(ballsInOver) ||
    ballsInOver < 0 ||
    ballsInOver > 5
  ) {
    return 0;
  }

  return completedOvers * 6 + ballsInOver;
};

const ballsToOvers = (balls) => {
  const totalBalls = Math.max(0, Math.floor(number(balls)));

  return `${Math.floor(totalBalls / 6)}.${totalBalls % 6}`;
};

const formatSR = (runs, balls) => {
  const r = number(runs);
  const b = number(balls);

  return b > 0 ? ((r / b) * 100).toFixed(2) : "0.00";
};

const formatEconomy = (runs, balls) => {
  const r = number(runs);
  const b = number(balls);

  return b > 0 ? (r / (b / 6)).toFixed(2) : "0.00";
};

// =========================================================
// TEAM / PLAYER HELPERS
// =========================================================

const getTeamName = (match, side) => {
  if (side === 1) {
    return (
      match?.team1?.name ||
      match?.team1?.teamName ||
      match?.teamA?.name ||
      match?.team1Name ||
      match?.homeTeam?.name ||
      "Team 1"
    );
  }

  return (
    match?.team2?.name ||
    match?.team2?.teamName ||
    match?.teamB?.name ||
    match?.team2Name ||
    match?.awayTeam?.name ||
    "Team 2"
  );
};

const getWicketType = (ball) =>
  String(ball?.wicketType || ball?.dismissalType || "WICKET").toUpperCase();

const getDismissedBatter = (ball) =>
  String(
    ball?.dismissedBatter ||
      ball?.outBatter ||
      ball?.playerOut ||
      ball?.dismissedPlayer ||
      ball?.striker ||
      "Unknown",
  ).trim();

const getDismissalText = (ball) => {
  if (!ball?.wicket) return "not out";

  const type = getWicketType(ball);
  const bowler = ball?.bowler || "—";
  const description = String(ball?.description || "").trim();

  switch (type) {
    case "BOWLED":
      return `b ${bowler}`;

    case "CAUGHT":
      return description ? `c ${description} b ${bowler}` : `c — b ${bowler}`;

    case "STUMPED":
      return description ? `st ${description} b ${bowler}` : `st — b ${bowler}`;

    case "LBW":
      return `lbw b ${bowler}`;

    case "HIT_WICKET":
      return `hit wicket b ${bowler}`;

    case "RUN_OUT":
      return description ? `run out (${description})` : "run out";

    case "RETIRED_HURT":
      return "retired hurt";

    case "RETIRED_OUT":
      return "retired out";

    case "OBSTRUCTING_FIELD":
      return "obstructing the field";

    default:
      return description
        ? `${type.toLowerCase()} (${description})`
        : `${type.toLowerCase()} b ${bowler}`;
  }
};

const isBowlerCreditedWicket = (ball) => {
  if (!ball?.wicket) return false;

  const type = getWicketType(ball);

  return ![
    "RUN_OUT",
    "RETIRED_HURT",
    "RETIRED_OUT",
    "OBSTRUCTING_FIELD",
  ].includes(type);
};

// =========================================================
// RUNS / EXTRAS HELPERS
// =========================================================

const getBatsmanRuns = (ball) => {
  return number(ball?.batsmanRuns ?? ball?.batRuns ?? ball?.runsOffBat);
};

const getTeamRuns = (ball) => {
  return number(
    ball?.teamRuns ??
      ball?.totalRuns ??
      ball?.total_runs ??
      getBatsmanRuns(ball),
  );
};

const getExtraRuns = (ball) => {
  const explicit = ball?.extraRuns;

  if (explicit !== null && explicit !== undefined && explicit !== "") {
    return Math.max(0, number(explicit));
  }

  return Math.max(0, getTeamRuns(ball) - getBatsmanRuns(ball));
};

// Runs charged to the bowler exclude byes and leg-byes.
const getBowlerRuns = (ball) => {
  const batsmanRuns = getBatsmanRuns(ball);
  const extras = getExtraRuns(ball);

  if (isWide(ball) || isNoBall(ball)) {
    return batsmanRuns + extras;
  }

  const label = getLabel(ball);

  if (label.includes("BYE") || label.startsWith("B") || label.includes("LEG")) {
    return batsmanRuns;
  }

  return batsmanRuns + extras;
};

// =========================================================
// MAIN COMPONENT
// =========================================================

export default function MatchScorecard({
  history = [],
  score,
  selectedMatch,
  strikerName,
  nonStrikerName,
  inningsNumber = 1,
}) {
  const safeHistory = Array.isArray(history) ? history : [];

  // =======================================================
  // TOTAL SCORE
  // =======================================================

  const historyLegalBalls = safeHistory.filter(isLegalDelivery).length;

  const scoreBallsValue =
    score?.totalBalls ?? score?.total_balls ?? score?.balls;

  const scoreBalls =
    scoreBallsValue !== null &&
    scoreBallsValue !== undefined &&
    scoreBallsValue !== ""
      ? Math.max(0, number(scoreBallsValue))
      : 0;

  const scoreOversValue = score?.overs ?? score?.over;
  const scoreOversBalls = oversToBalls(scoreOversValue);

  const totalLegalBalls = Math.max(
    historyLegalBalls,
    scoreBalls,
    scoreOversBalls,
  );

  const totalOvers = ballsToOvers(totalLegalBalls);

  const historyRuns = safeHistory.reduce(
    (total, ball) => total + getTeamRuns(ball),
    0,
  );

  const historyWickets = safeHistory.filter((ball) =>
    Boolean(ball?.wicket),
  ).length;

  const totalRuns =
    score?.runs !== null && score?.runs !== undefined && score?.runs !== ""
      ? number(score.runs)
      : historyRuns;

  const totalWickets =
    score?.wickets !== null &&
    score?.wickets !== undefined &&
    score?.wickets !== ""
      ? number(score.wickets)
      : historyWickets;

  // =======================================================
  // BATTING STATISTICS
  // =======================================================

  const battingRows = useMemo(() => {
    const map = new Map();

    safeHistory.forEach((ball) => {
      const batter = String(ball?.striker || "").trim();

      if (!batter) return;

      if (!map.has(batter)) {
        map.set(batter, {
          name: batter,
          runs: 0,
          balls: 0,
          ones: 0,
          twos: 0,
          threes: 0,
          fours: 0,
          sixes: 0,
          wicket: false,
          dismissal: "not out",
        });
      }

      const row = map.get(batter);
      const batsmanRuns = getBatsmanRuns(ball);

      row.runs += batsmanRuns;

      if (batsmanRuns === 1) row.ones += 1;
      if (batsmanRuns === 2) row.twos += 1;
      if (batsmanRuns === 3) row.threes += 1;
      if (batsmanRuns === 4) row.fours += 1;
      if (batsmanRuns === 6) row.sixes += 1;

      // A no-ball counts as a ball faced.
      // A wide does not count as a ball faced.
      if (!isWide(ball)) {
        row.balls += 1;
      }

      if (ball?.wicket && getDismissedBatter(ball) === batter) {
        row.wicket = true;
        row.dismissal = getDismissalText(ball);
      }
    });

    [strikerName, nonStrikerName].forEach((name) => {
      const batter = String(name || "").trim();

      if (batter && !map.has(batter)) {
        map.set(batter, {
          name: batter,
          runs: 0,
          balls: 0,
          ones: 0,
          twos: 0,
          threes: 0,
          fours: 0,
          sixes: 0,
          wicket: false,
          dismissal: "not out",
        });
      }
    });

    return Array.from(map.values());
  }, [safeHistory, strikerName, nonStrikerName]);

  // =======================================================
  // EXTRAS
  // =======================================================

  const extras = useMemo(() => {
    let total = 0;
    let wides = 0;
    let noBalls = 0;
    let byes = 0;
    let legByes = 0;

    safeHistory.forEach((ball) => {
      const extraRuns = getExtraRuns(ball);
      const label = getLabel(ball);

      total += extraRuns;

      if (isWide(ball)) {
        wides += extraRuns;
      } else if (isNoBall(ball)) {
        noBalls += extraRuns;
      } else if (label.includes("LEG") || label.startsWith("LB")) {
        legByes += extraRuns;
      } else if (label.includes("BYE") || label.startsWith("B")) {
        byes += extraRuns;
      }
    });

    return {
      total,
      wides,
      noBalls,
      byes,
      legByes,
    };
  }, [safeHistory]);

  // =======================================================
  // BOWLING STATISTICS
  // =======================================================

  const bowlingRows = useMemo(() => {
    const map = new Map();

    safeHistory.forEach((ball) => {
      const bowler = String(ball?.bowler || "").trim();

      if (!bowler) return;

      if (!map.has(bowler)) {
        map.set(bowler, {
          name: bowler,
          balls: 0,
          runs: 0,
          wickets: 0,
          noBalls: 0,
          wides: 0,
          maidens: 0,
        });
      }

      const row = map.get(bowler);

      row.runs += getBowlerRuns(ball);

      if (isLegalDelivery(ball)) {
        row.balls += 1;
      }

      if (isWide(ball)) {
        row.wides += 1;
      }

      if (isNoBall(ball)) {
        row.noBalls += 1;
      }

      if (isBowlerCreditedWicket(ball)) {
        row.wickets += 1;
      }
    });

    // A maiden is calculated by actual innings over,
    // not by grouping every six balls bowled by a player.
    const inningsOvers = new Map();
    let legalBallNumber = 0;

    safeHistory.forEach((ball) => {
      if (!isLegalDelivery(ball)) return;

      const bowler = String(ball?.bowler || "").trim();

      const overNumber = Math.floor(legalBallNumber / 6);
      const overKey = overNumber;

      if (!inningsOvers.has(overKey)) {
        inningsOvers.set(overKey, {
          bowler,
          balls: 0,
          runs: 0,
        });
      }

      const over = inningsOvers.get(overKey);

      over.balls += 1;
      over.runs += getTeamRuns(ball);

      if (over.balls === 1) {
        over.bowler = bowler;
      } else if (over.bowler !== bowler) {
        over.bowler = "";
      }

      legalBallNumber += 1;
    });

    inningsOvers.forEach((over) => {
      if (
        over.balls === 6 &&
        over.runs === 0 &&
        over.bowler &&
        map.has(over.bowler)
      ) {
        map.get(over.bowler).maidens += 1;
      }
    });

    return Array.from(map.values()).map((row) => ({
      ...row,
      overs: ballsToOvers(row.balls),
      economy: formatEconomy(row.runs, row.balls),
    }));
  }, [safeHistory]);

  // =======================================================
  // FALL OF WICKETS
  // =======================================================

  const fallOfWickets = useMemo(() => {
    const result = [];

    let totalRunsAtWicket = 0;
    let legalBalls = 0;
    let wicketNumber = 0;

    safeHistory.forEach((ball) => {
      totalRunsAtWicket += getTeamRuns(ball);

      if (isLegalDelivery(ball)) {
        legalBalls += 1;
      }

      if (ball?.wicket) {
        wicketNumber += 1;

        result.push({
          number: wicketNumber,
          batsman: getDismissedBatter(ball),
          score: `${totalRunsAtWicket}-${wicketNumber}`,
          over: ballsToOvers(legalBalls),
          bowler: ball?.bowler || "—",
          dismissal: getDismissalText(ball),
        });
      }
    });

    return result;
  }, [safeHistory]);

  // =======================================================
  // SCORE SUMMARY
  // =======================================================

  const battingTeam = score?.teamName || getTeamName(selectedMatch, 1);

  const latestWicket = fallOfWickets[fallOfWickets.length - 1];

  const runRate =
    totalLegalBalls > 0
      ? (totalRuns / (totalLegalBalls / 6)).toFixed(2)
      : "0.00";

  // =======================================================
  // RENDER
  // =======================================================

  return (
    <section className="full-scorecard">
      <header className="sc-header">
        <div className="sc-header-left">
          <div className="sc-brand">
            <span className="sc-brand-dot" />
            MYVSCRIC
          </div>

          <span className="sc-innings-label">
            INNINGS {inningsNumber} · FULL SCORECARD
          </span>

          <h2>{battingTeam}</h2>
        </div>
      </header>

      {/* SCORE SUMMARY */}
      <div className="sc-score-panel">
        <div className="sc-main-score">
          <span className="sc-overline">CURRENT SCORE</span>

          <div className="sc-score-number">
            {totalRuns}
            <span>/ {totalWickets}</span>
          </div>

          <span className="sc-team-name">{battingTeam}</span>
        </div>

        <div className="sc-score-divider" />

        <div className="sc-score-stat">
          <span>OVERS</span>
          <strong>{totalOvers}</strong>
        </div>

        <div className="sc-score-stat">
          <span>RUN RATE</span>
          <strong>{runRate}</strong>
        </div>

        <div className="sc-score-stat">
          <span>EXTRAS</span>
          <strong>{extras.total}</strong>
        </div>
      </div>

      {/* BATTING */}
      <section className="sc-section">
        <div className="sc-section-header">
          <div>
            <span className="sc-section-kicker">INNINGS DETAILS</span>
            <h3>Batting</h3>
          </div>

          <span className="sc-section-count">{battingRows.length} BATTERS</span>
        </div>

        <div className="sc-table-scroll">
          <table className="sc-table sc-batting-table">
            <thead>
              <tr>
                <th className="sc-player-col">Batter</th>
                <th>R</th>
                <th>B</th>
                <th>1s</th>
                <th>2s</th>
                <th>3s</th>
                <th>4s</th>
                <th>6s</th>
                <th>SR</th>
              </tr>
            </thead>

            <tbody>
              {battingRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="sc-empty">
                    No batting data recorded yet
                  </td>
                </tr>
              ) : (
                battingRows.map((batter) => {
                  const isStriker = batter.name === strikerName;

                  const isNonStriker = batter.name === nonStrikerName;

                  const isCurrent = isStriker || isNonStriker;

                  return (
                    <tr
                      key={batter.name}
                      className={batter.wicket ? "sc-dismissed" : ""}
                    >
                      <td className="sc-player-col">
                        <div className="sc-batter-name">
                          <strong>{batter.name}</strong>

                          {isCurrent && !batter.wicket && (
                            <span className="sc-live-dot" />
                          )}
                        </div>

                        <small
                          className={
                            batter.wicket
                              ? "sc-dismissal sc-out"
                              : "sc-dismissal"
                          }
                        >
                          {batter.dismissal}

                          {isStriker && !batter.wicket && (
                            <span> · Striker</span>
                          )}

                          {isNonStriker && !batter.wicket && (
                            <span> · Non-striker</span>
                          )}
                        </small>
                      </td>

                      <td className="sc-runs-cell">{batter.runs}</td>

                      <td>{batter.balls}</td>
                      <td>{batter.ones}</td>
                      <td>{batter.twos}</td>
                      <td>{batter.threes}</td>
                      <td>{batter.fours}</td>
                      <td>{batter.sixes}</td>

                      <td>{formatSR(batter.runs, batter.balls)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* EXTRAS */}
        <div className="sc-extras">
          <div className="sc-extras-heading">
            <span>Extras</span>
            <strong>{extras.total}</strong>
          </div>

          <div className="sc-extra-items">
            <span>
              Byes <b>{extras.byes}</b>
            </span>

            <span>
              Leg byes <b>{extras.legByes}</b>
            </span>

            <span>
              Wides <b>{extras.wides}</b>
            </span>

            <span>
              No balls <b>{extras.noBalls}</b>
            </span>
          </div>
        </div>

        {/* TOTAL */}
        <div className="sc-total">
          <div>
            <span>INNINGS TOTAL</span>
            <small>{totalOvers} Overs</small>
          </div>

          <strong>
            {totalRuns}/{totalWickets}
          </strong>
        </div>
      </section>

      {/* LATEST WICKET */}
      {latestWicket && (
        <div className="sc-latest-wicket">
          <div className="sc-wicket-icon">W</div>

          <div className="sc-wicket-info">
            <span>LAST WICKET · {latestWicket.score}</span>

            <strong>{latestWicket.batsman}</strong>
            <small>{latestWicket.dismissal}</small>
          </div>

          <div className="sc-wicket-bowler">
            <span>BY BOWLER</span>
            <strong>{latestWicket.bowler}</strong>
            <small>Over {latestWicket.over}</small>
          </div>
        </div>
      )}

      {/* BOWLING */}
      <section className="sc-section">
        <div className="sc-section-header">
          <div>
            <span className="sc-section-kicker">OPPOSITION PERFORMANCE</span>
            <h3>Bowling</h3>
          </div>

          <span className="sc-section-count">{bowlingRows.length} BOWLERS</span>
        </div>

        <div className="sc-table-scroll">
          <table className="sc-table">
            <thead>
              <tr>
                <th className="sc-player-col">Bowler</th>
                <th>O</th>
                <th>M</th>
                <th>R</th>
                <th>W</th>
                <th>NB</th>
                <th>WD</th>
                <th>ECO</th>
              </tr>
            </thead>

            <tbody>
              {bowlingRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="sc-empty">
                    No bowling data recorded yet
                  </td>
                </tr>
              ) : (
                bowlingRows.map((bowler) => (
                  <tr key={bowler.name}>
                    <td className="sc-player-col">
                      <strong>{bowler.name}</strong>
                    </td>

                    <td>{bowler.overs}</td>
                    <td>{bowler.maidens}</td>
                    <td>{bowler.runs}</td>

                    <td className="sc-wicket-number">{bowler.wickets}</td>

                    <td>{bowler.noBalls}</td>
                    <td>{bowler.wides}</td>

                    <td className="sc-economy">{bowler.economy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* FALL OF WICKETS */}
      <section className="sc-section sc-fow-section">
        <div className="sc-section-header">
          <div>
            <span className="sc-section-kicker">WICKET HISTORY</span>
            <h3>Fall of Wickets</h3>
          </div>

          <span className="sc-section-count">
            {fallOfWickets.length} WICKETS
          </span>
        </div>

        {fallOfWickets.length === 0 ? (
          <div className="sc-empty-box">
            <span className="sc-empty-icon">◎</span>

            <strong>No wickets yet</strong>

            <small>Wicket details will appear here during the innings.</small>
          </div>
        ) : (
          <div className="sc-fow-list">
            {fallOfWickets.map((wicket) => (
              <div
                className="sc-fow-item"
                key={`${wicket.batsman}-${wicket.number}`}
              >
                <div className="sc-fow-number">W{wicket.number}</div>

                <div className="sc-fow-details">
                  <strong>{wicket.batsman}</strong>
                  <small>{wicket.dismissal}</small>
                </div>

                <div className="sc-fow-score">
                  <strong>{wicket.score}</strong>
                  <small>Over {wicket.over}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* FOOTER */}
      <footer className="sc-footer">
        <span>MYVSCRIC</span>
        <span>OFFICIAL MATCH SCORECARD</span>
      </footer>
    </section>
  );
}
