
package mycric.controller;

import mycric.entity.Player;
import mycric.entity.Team;
import mycric.entity.Match;
import mycric.entity.MatchBallRecord;

import mycric.service.PlayerService;
import mycric.service.TournamentAccessService;

import mycric.repository.PlayerRepository;
import mycric.repository.TeamRepository;
import mycric.repository.MatchRepository;
import mycric.repository.MatchBallRecordRepository;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/players")
public class PlayerController {

    private final PlayerService service;
    private final PlayerRepository players;
    private final TeamRepository teams;
    private final MatchRepository matchRepository;
    private final MatchBallRecordRepository ballRecordRepository;
    private final TournamentAccessService tournamentAccessService;

    public PlayerController(
            PlayerService service,
            PlayerRepository players,
            TeamRepository teams,
            MatchRepository matchRepository,
            MatchBallRecordRepository ballRecordRepository,
            TournamentAccessService tournamentAccessService) {

        this.service = service;
        this.players = players;
        this.teams = teams;
        this.matchRepository = matchRepository;
        this.ballRecordRepository = ballRecordRepository;
        this.tournamentAccessService = tournamentAccessService;
    }

    // =====================================================
    // PLAYER CRUD
    // =====================================================

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Player create(@RequestBody Map<String, Object> r) {
        return service.savePlayer(toEntity(r));
    }

    @GetMapping
    public List<Player> all() {
        return service.getAllPlayers();
    }

    // =====================================================
    // PLAYER STATS
    // =====================================================

    @GetMapping("/stats")
    public Map<String, Object> stats() {

        // Uses service-level filtering for ORGANIZER / SCORER.
        List<Player> p = service.getAllPlayers();

        return Map.of(
                "players", p.size(),
                "runs", p.stream()
                        .mapToInt(Player::getRuns)
                        .sum(),
                "wickets", p.stream()
                        .mapToInt(Player::getWickets)
                        .sum(),
                "active", p.stream()
                        .filter(x -> !"INACTIVE".equalsIgnoreCase(x.getStatus()))
                        .count());
    }

    // =====================================================
    // GET TEAMS
    // =====================================================

    @GetMapping("/teams")
    public List<Team> teams() {

        List<Team> allTeams = teams.findAll();

        if (!isRestrictedUser()) {
            return allTeams;
        }

        Set<Long> allowedTeamIds = getAccessibleTeamIds();

        return allTeams.stream()
                .filter(team -> team.getId() != null &&
                        allowedTeamIds.contains(team.getId()))
                .collect(Collectors.toList());
    }

    // =====================================================
    // GET PLAYERS BY TEAM
    // =====================================================

    @GetMapping("/team/{id}")
    public List<Player> byTeam(@PathVariable Long id) {
        return service.getPlayersByTeam(id);
    }

    // =====================================================
    // GET PLAYER BY ID
    // =====================================================

    @GetMapping("/{id}")
    public Player byId(@PathVariable Long id) {
        return service.getPlayerById(id);
    }

    // =====================================================
    // UPDATE PLAYER
    // =====================================================

    @PutMapping("/{id}")
    public Player update(
            @PathVariable Long id,
            @RequestBody Map<String, Object> r) {

        return service.updatePlayer(id, toEntity(r));
    }

    // =====================================================
    // DELETE PLAYER
    // =====================================================

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {

        service.deletePlayer(id);

        return ResponseEntity.noContent().build();
    }

    // =====================================================
    // PLAYER MATCH PERFORMANCE
    // =====================================================

    @GetMapping("/{id}/match-performance")
    public ResponseEntity<Map<String, Object>> getMatchPerformance(
            @PathVariable Long id) {

        Player player = players.findById(id)
                .orElseThrow(() -> new RuntimeException("Player not found"));

        boolean restricted = isRestrictedUser();

        Set<Long> allowedTeamIds = restricted
                ? getAccessibleTeamIds()
                : Collections.emptySet();

        // Do not expose performance of a player outside assigned tournaments.
        if (restricted) {

            if (player.getTeam() == null ||
                    player.getTeam().getId() == null ||
                    !allowedTeamIds.contains(player.getTeam().getId())) {

                throw new AccessDeniedException(
                        "You are not assigned to this player's tournament");
            }
        }

        String playerName = clean(player.getPlayerName());

        List<MatchBallRecord> allRecords = ballRecordRepository.findAll();

        Map<Long, List<MatchBallRecord>> recordsByMatch = new LinkedHashMap<>();

        for (MatchBallRecord record : allRecords) {

            if (record.getMatchId() == null) {
                continue;
            }

            // For ORGANIZER / SCORER, both teams in a delivery
            // must belong to accessible tournaments.
            if (restricted) {

                Long battingTeamId = record.getBattingTeamId();
                Long bowlingTeamId = record.getBowlingTeamId();

                if (battingTeamId == null ||
                        bowlingTeamId == null ||
                        !allowedTeamIds.contains(battingTeamId) ||
                        !allowedTeamIds.contains(bowlingTeamId)) {

                    continue;
                }
            }

            boolean isPlayer = sameName(record.getStrikerName(), playerName)
                    || sameName(record.getNonStrikerName(), playerName)
                    || sameName(record.getBowlerName(), playerName);

            if (!isPlayer) {
                continue;
            }

            recordsByMatch
                    .computeIfAbsent(
                            record.getMatchId(),
                            key -> new ArrayList<>())
                    .add(record);
        }

        // Overall summary

        int totalMatches = 0;
        int totalRuns = 0;
        int totalWickets = 0;
        int totalBallsFaced = 0;
        int totalFours = 0;
        int totalSixes = 0;
        int totalLegalBalls = 0;
        int totalRunsConceded = 0;

        List<Map<String, Object>> matchDetails = new ArrayList<>();

        Map<String, Map<String, Object>> opponentMap = new LinkedHashMap<>();

        // Process each match

        for (Map.Entry<Long, List<MatchBallRecord>> entry : recordsByMatch.entrySet()) {

            Long matchId = entry.getKey();

            List<MatchBallRecord> records = entry.getValue();

            if (records.isEmpty()) {
                continue;
            }

            Match match = matchRepository.findById(matchId)
                    .orElse(null);

            // Exclude unplayed matches if master record exists.

            if (match != null) {

                String status = clean(match.getStatus())
                        .toUpperCase(Locale.ROOT);

                if (Arrays.asList(
                        "SCHEDULED",
                        "UPCOMING",
                        "CANCELLED",
                        "ABANDONED",
                        "NOT_STARTED").contains(status)) {

                    continue;
                }

                // Extra master-record validation.
                if (restricted) {

                    Long teamAId = match.getTeamA() != null
                            ? match.getTeamA().getId()
                            : null;

                    Long teamBId = match.getTeamB() != null
                            ? match.getTeamB().getId()
                            : null;

                    if (teamAId == null ||
                            teamBId == null ||
                            !allowedTeamIds.contains(teamAId) ||
                            !allowedTeamIds.contains(teamBId)) {

                        continue;
                    }
                }
            }

            int matchRuns = 0;
            int matchWickets = 0;
            int matchBallsFaced = 0;
            int matchFours = 0;
            int matchSixes = 0;
            int matchLegalBalls = 0;
            int matchRunsConceded = 0;

            Long playerTeamId = null;

            List<String> appearedAs = new ArrayList<>();

            Set<Long> matchTeamIds = new LinkedHashSet<>();

            // Process deliveries

            for (MatchBallRecord record : records) {

                boolean isStriker = sameName(record.getStrikerName(), playerName);

                boolean isNonStriker = sameName(record.getNonStrikerName(), playerName);

                boolean isBowler = sameName(record.getBowlerName(), playerName);

                if (!isStriker && !isNonStriker && !isBowler) {
                    continue;
                }

                Long battingTeamId = record.getBattingTeamId();
                Long bowlingTeamId = record.getBowlingTeamId();

                if (battingTeamId != null) {
                    matchTeamIds.add(battingTeamId);
                }

                if (bowlingTeamId != null) {
                    matchTeamIds.add(bowlingTeamId);
                }

                // Player team identification

                if ((isStriker || isNonStriker)
                        && battingTeamId != null) {

                    if (!appearedAs.contains("BATTER")) {
                        appearedAs.add("BATTER");
                    }

                    if (playerTeamId == null) {
                        playerTeamId = battingTeamId;
                    }
                }

                if (isBowler && bowlingTeamId != null) {

                    if (!appearedAs.contains("BOWLER")) {
                        appearedAs.add("BOWLER");
                    }

                    if (playerTeamId == null) {
                        playerTeamId = bowlingTeamId;
                    }
                }

                // ---------------------------------------------
                // BATTING
                // ---------------------------------------------

                if (isStriker) {

                    int runs = number(record.getBatsmanRuns());

                    matchRuns += runs;

                    String ballType = clean(record.getBallType())
                            .toUpperCase(Locale.ROOT);

                    // Wide is not a ball faced.
                    // No-ball counts as a ball faced.

                    if (!isWide(ballType)) {
                        matchBallsFaced++;
                    }

                    if (runs == 4) {
                        matchFours++;
                    }

                    if (runs == 6) {
                        matchSixes++;
                    }
                }

                // ---------------------------------------------
                // BOWLING
                // ---------------------------------------------

                if (isBowler) {

                    if (record.isLegalBall()) {
                        matchLegalBalls++;
                    }

                    String ballType = clean(record.getBallType())
                            .toUpperCase(Locale.ROOT);

                    // Byes and leg-byes are not charged
                    // to the bowler.

                    if (!isByeOrLegBye(ballType)) {
                        matchRunsConceded += number(record.getTeamRuns());
                    }

                    // Bowler wicket attribution

                    if (record.isWicket()) {

                        String wicketType = clean(record.getWicketType())
                                .toUpperCase(Locale.ROOT)
                                .replace(" ", "_")
                                .replace("-", "_");

                        if (isBowlerWicket(wicketType)) {
                            matchWickets++;
                        }
                    }
                }
            }

            // Registered team fallback

            if (playerTeamId == null &&
                    player.getTeam() != null) {

                playerTeamId = player.getTeam().getId();
            }

            // ---------------------------------------------
            // TEAM INFORMATION
            // ---------------------------------------------

            Long teamAId = null;
            Long teamBId = null;

            String teamAName = "Unknown Team";
            String teamBName = "Unknown Team";

            if (match != null) {

                if (match.getTeamA() != null) {

                    teamAId = match.getTeamA().getId();
                    teamAName = match.getTeamA().getTeamName();
                }

                if (match.getTeamB() != null) {

                    teamBId = match.getTeamB().getId();
                    teamBName = match.getTeamB().getTeamName();
                }
            }

            // Fallback when match master is missing.

            if (teamAId == null && !matchTeamIds.isEmpty()) {

                for (Long teamId : matchTeamIds) {

                    if (teamAId == null) {

                        teamAId = teamId;
                        teamAName = getTeamName(teamId);

                    } else if (!teamId.equals(teamAId)) {

                        teamBId = teamId;
                        teamBName = getTeamName(teamId);

                        break;
                    }
                }
            }

            // Opponent identification

            String opponentName = "Unknown";
            Long opponentId = null;

            if (playerTeamId != null &&
                    playerTeamId.equals(teamAId)) {

                opponentName = teamBName;
                opponentId = teamBId;

            } else if (playerTeamId != null &&
                    playerTeamId.equals(teamBId)) {

                opponentName = teamAName;
                opponentId = teamAId;
            }

            // ---------------------------------------------
            // OVERALL TOTALS
            // ---------------------------------------------

            totalMatches++;

            totalRuns += matchRuns;
            totalWickets += matchWickets;
            totalBallsFaced += matchBallsFaced;
            totalFours += matchFours;
            totalSixes += matchSixes;
            totalLegalBalls += matchLegalBalls;
            totalRunsConceded += matchRunsConceded;

            // ---------------------------------------------
            // OPPONENT SUMMARY
            // ---------------------------------------------

            String opponentKey = opponentId != null
                    ? "ID:" + opponentId
                    : "NAME:" + opponentName;

            Map<String, Object> opponent = opponentMap.get(opponentKey);

            if (opponent == null) {

                opponent = new LinkedHashMap<>();

                opponent.put("opponentTeamId", opponentId);
                opponent.put("opponentTeam", opponentName);
                opponent.put("matches", 0);
                opponent.put("runs", 0);
                opponent.put("wickets", 0);

                opponentMap.put(opponentKey, opponent);
            }

            opponent.put(
                    "matches",
                    number(opponent.get("matches")) + 1);

            opponent.put(
                    "runs",
                    number(opponent.get("runs")) + matchRuns);

            opponent.put(
                    "wickets",
                    number(opponent.get("wickets")) + matchWickets);

            // ---------------------------------------------
            // BATTING DETAILS
            // ---------------------------------------------

            Map<String, Object> batting = new LinkedHashMap<>();

            batting.put("runs", matchRuns);
            batting.put("balls", matchBallsFaced);
            batting.put("fours", matchFours);
            batting.put("sixes", matchSixes);

            // ---------------------------------------------
            // BOWLING DETAILS
            // ---------------------------------------------

            Map<String, Object> bowling = new LinkedHashMap<>();

            bowling.put("overs", formatOvers(matchLegalBalls));
            bowling.put("legalBalls", matchLegalBalls);
            bowling.put("runs", matchRunsConceded);
            bowling.put("wickets", matchWickets);

            // ---------------------------------------------
            // MATCH DETAILS
            // ---------------------------------------------

            Map<String, Object> matchItem = new LinkedHashMap<>();

            matchItem.put("matchId", matchId);

            matchItem.put(
                    "matchName",
                    match != null &&
                            match.getName() != null &&
                            !match.getName().isBlank()
                                    ? match.getName()
                                    : teamAName + " vs " + teamBName);

            matchItem.put(
                    "matchDate",
                    match != null && match.getMatchDate() != null
                            ? String.valueOf(match.getMatchDate())
                            : null);

            matchItem.put(
                    "venue",
                    match != null ? match.getVenue() : null);

            matchItem.put("teamA", teamAName);
            matchItem.put("teamB", teamBName);
            matchItem.put("opponentTeam", opponentName);

            matchItem.put(
                    "status",
                    match != null ? match.getStatus() : "RECORDED");

            matchItem.put("batting", batting);
            matchItem.put("bowling", bowling);
            matchItem.put("appearedAs", appearedAs);

            matchDetails.add(matchItem);
        }

        // ---------------------------------------------
        // FINAL SUMMARY
        // ---------------------------------------------

        Map<String, Object> summary = new LinkedHashMap<>();

        summary.put("matches", totalMatches);
        summary.put("runs", totalRuns);
        summary.put("wickets", totalWickets);
        summary.put("ballsFaced", totalBallsFaced);
        summary.put("fours", totalFours);
        summary.put("sixes", totalSixes);
        summary.put("legalBallsBowled", totalLegalBalls);
        summary.put("overs", formatOvers(totalLegalBalls));
        summary.put("runsConceded", totalRunsConceded);

        // ---------------------------------------------
        // PLAYER INFORMATION
        // ---------------------------------------------

        Map<String, Object> playerInfo = new LinkedHashMap<>();

        playerInfo.put("id", player.getId());
        playerInfo.put("name", player.getPlayerName());

        playerInfo.put(
                "team",
                player.getTeam() != null
                        ? player.getTeam().getTeamName()
                        : "");

        playerInfo.put("role", player.getRole());
        playerInfo.put("city", player.getCity());
        playerInfo.put("battingStyle", player.getBattingStyle());
        playerInfo.put("bowlingStyle", player.getBowlingStyle());

        // ---------------------------------------------
        // RESPONSE
        // ---------------------------------------------

        Map<String, Object> response = new LinkedHashMap<>();

        response.put("player", playerInfo);
        response.put("summary", summary);

        response.put(
                "opponentSummary",
                new ArrayList<>(opponentMap.values()));

        response.put("matches", matchDetails);

        return ResponseEntity.ok(response);
    }

    // =====================================================
    // ACCESS HELPERS
    // =====================================================

    private boolean isRestrictedUser() {

        return tournamentAccessService
                .shouldRestrictToAssignedTournaments();
    }

    private Set<Long> getAccessibleTeamIds() {

        Set<Long> assignedTournamentIds = tournamentAccessService
                .getCurrentUserAssignedTournamentIds();

        if (assignedTournamentIds == null ||
                assignedTournamentIds.isEmpty()) {

            return Collections.emptySet();
        }

        return teams.findAll()
                .stream()
                .filter(team -> team.getTournament() != null &&
                        team.getTournament().getId() != null &&
                        assignedTournamentIds.contains(
                                team.getTournament().getId()))
                .map(Team::getId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }

    // =====================================================
    // HELPER METHODS
    // =====================================================

    private String getTeamName(Long teamId) {

        if (teamId == null) {
            return "Unknown Team";
        }

        return teams.findById(teamId)
                .map(Team::getTeamName)
                .orElse("Team " + teamId);
    }

    private String clean(String value) {
        return value == null ? "" : value.trim();
    }

    private boolean sameName(String first, String second) {

        return first != null &&
                second != null &&
                first.trim().equalsIgnoreCase(second.trim());
    }

    private int number(Object value) {

        if (value instanceof Number) {
            return ((Number) value).intValue();
        }

        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (Exception ignored) {
            return 0;
        }
    }

    private String formatOvers(int legalBalls) {
        return (legalBalls / 6) + "." + (legalBalls % 6);
    }

    private boolean isWide(String ballType) {

        String value = ballType.replace(" ", "")
                .replace("_", "");

        return value.contains("WIDE") ||
                value.startsWith("WD");
    }

    private boolean isByeOrLegBye(String ballType) {

        String value = ballType.replace(" ", "")
                .replace("_", "");

        return value.contains("BYE") ||
                value.contains("LEGBYE");
    }

    private boolean isBowlerWicket(String wicketType) {

        return !wicketType.equals("RUN_OUT")
                && !wicketType.equals("RETIRED_HURT")
                && !wicketType.equals("RETIRED_OUT")
                && !wicketType.equals("OBSTRUCTING_THE_FIELD");
    }

    // =====================================================
    // PLAYER REQUEST MAPPING
    // =====================================================

    private Player toEntity(Map<String, Object> r) {

        Player p = new Player();

        Object name = r.get("name");

        if (name == null) {
            name = r.get("playerName");
        }

        p.setPlayerName(
                name == null ? null : name.toString());

        p.setRole(str(r, "role"));
        p.setBattingStyle(str(r, "battingStyle"));
        p.setBowlingStyle(str(r, "bowlingStyle"));
        p.setNationality(str(r, "nationality"));
        p.setCity(str(r, "city"));

        p.setStatus(
                str(r, "status") == null
                        ? "ACTIVE"
                        : str(r, "status"));

        p.setAge(intVal(r, "age"));
        p.setRuns(intVal(r, "runs"));
        p.setWickets(intVal(r, "wickets"));
        p.setMatches(intVal(r, "matches"));

        Object tid = r.get("teamId");

        if (tid == null) {
            tid = r.get("team");
        }

        if (tid != null) {

            try {

                Long teamId = Long.valueOf(tid.toString());

                p.setTeam(
                        teams.findById(teamId)
                                .orElseThrow(
                                        () -> new IllegalArgumentException(
                                                "Team not found: " + teamId)));

            } catch (NumberFormatException ex) {

                String teamName = tid.toString().trim();

                p.setTeam(
                        teams.findByTeamNameIgnoreCase(teamName)
                                .orElseThrow(
                                        () -> new IllegalArgumentException(
                                                "Team not found: " + teamName)));
            }
        }

        return p;
    }

    private String str(Map<String, Object> r, String k) {

        Object v = r.get(k);

        return v == null ? null : v.toString();
    }

    private int intVal(Map<String, Object> r, String k) {

        Object v = r.get(k);

        if (v == null) {
            return 0;
        }

        try {
            return Integer.parseInt(v.toString());
        } catch (Exception e) {
            return 0;
        }
    }
}

// package mycric.controller;

// import mycric.entity.Player;
// import mycric.entity.Team;
// import mycric.entity.Match;
// import mycric.entity.MatchBallRecord;

// import mycric.service.PlayerService;
// import mycric.repository.PlayerRepository;
// import mycric.repository.TeamRepository;
// import mycric.repository.MatchRepository;
// import mycric.repository.MatchBallRecordRepository;

// import org.springframework.http.HttpStatus;
// import org.springframework.http.ResponseEntity;
// import org.springframework.web.bind.annotation.*;

// import java.util.*;

// @RestController
// @RequestMapping("/api/players")
// public class PlayerController {

// private final PlayerService service;
// private final PlayerRepository players;
// private final TeamRepository teams;
// private final MatchRepository matchRepository;
// private final MatchBallRecordRepository ballRecordRepository;

// public PlayerController(
// PlayerService service,
// PlayerRepository players,
// TeamRepository teams,
// MatchRepository matchRepository,
// MatchBallRecordRepository ballRecordRepository) {

// this.service = service;
// this.players = players;
// this.teams = teams;
// this.matchRepository = matchRepository;
// this.ballRecordRepository = ballRecordRepository;
// }

// // =====================================================
// // PLAYER CRUD
// // =====================================================

// @PostMapping
// @ResponseStatus(HttpStatus.CREATED)
// public Player create(@RequestBody Map<String, Object> r) {
// return service.savePlayer(toEntity(r));
// }

// @GetMapping
// public List<Player> all() {
// return service.getAllPlayers();
// }

// @GetMapping("/stats")
// public Map<String, Object> stats() {

// List<Player> p = players.findAll();

// return Map.of(
// "players", p.size(),
// "runs", p.stream().mapToInt(Player::getRuns).sum(),
// "wickets", p.stream().mapToInt(Player::getWickets).sum(),
// "active", p.stream()
// .filter(x -> !"INACTIVE".equalsIgnoreCase(x.getStatus()))
// .count());
// }

// @GetMapping("/teams")
// public List<Team> teams() {
// return teams.findAll();
// }

// @GetMapping("/team/{id}")
// public List<Player> byTeam(@PathVariable Long id) {
// return service.getPlayersByTeam(id);
// }

// @GetMapping("/{id}")
// public Player byId(@PathVariable Long id) {
// return service.getPlayerById(id);
// }

// @PutMapping("/{id}")
// public Player update(
// @PathVariable Long id,
// @RequestBody Map<String, Object> r) {

// return service.updatePlayer(id, toEntity(r));
// }

// @DeleteMapping("/{id}")
// public ResponseEntity<Void> delete(@PathVariable Long id) {

// service.deletePlayer(id);

// return ResponseEntity.noContent().build();
// }

// // =====================================================
// // PLAYER MATCH PERFORMANCE
// // =====================================================

// @GetMapping("/{id}/match-performance")
// public ResponseEntity<Map<String, Object>> getMatchPerformance(
// @PathVariable Long id) {

// Player player = players.findById(id)
// .orElseThrow(() -> new RuntimeException("Player not found"));

// String playerName = clean(player.getPlayerName());

// // Get all ball records, including records whose match
// // master entry is missing from the matches table.

// List<MatchBallRecord> allRecords = ballRecordRepository.findAll();

// Map<Long, List<MatchBallRecord>> recordsByMatch = new LinkedHashMap<>();

// for (MatchBallRecord record : allRecords) {

// if (record.getMatchId() == null) {
// continue;
// }

// boolean isPlayer = sameName(record.getStrikerName(), playerName)
// || sameName(record.getNonStrikerName(), playerName)
// || sameName(record.getBowlerName(), playerName);

// if (!isPlayer) {
// continue;
// }

// recordsByMatch
// .computeIfAbsent(
// record.getMatchId(),
// key -> new ArrayList<>())
// .add(record);
// }

// // Overall summary

// int totalMatches = 0;
// int totalRuns = 0;
// int totalWickets = 0;
// int totalBallsFaced = 0;
// int totalFours = 0;
// int totalSixes = 0;
// int totalLegalBalls = 0;
// int totalRunsConceded = 0;

// List<Map<String, Object>> matchDetails = new ArrayList<>();

// Map<String, Map<String, Object>> opponentMap = new LinkedHashMap<>();

// // Process each match

// for (Map.Entry<Long, List<MatchBallRecord>> entry :
// recordsByMatch.entrySet()) {

// Long matchId = entry.getKey();

// List<MatchBallRecord> records = entry.getValue();

// if (records.isEmpty()) {
// continue;
// }

// Match match = matchRepository.findById(matchId)
// .orElse(null);

// // Exclude unplayed matches if master record exists.

// if (match != null) {

// String status = clean(match.getStatus())
// .toUpperCase(Locale.ROOT);

// if (Arrays.asList(
// "SCHEDULED",
// "UPCOMING",
// "CANCELLED",
// "ABANDONED",
// "NOT_STARTED").contains(status)) {
// continue;
// }
// }

// int matchRuns = 0;
// int matchWickets = 0;
// int matchBallsFaced = 0;
// int matchFours = 0;
// int matchSixes = 0;
// int matchLegalBalls = 0;
// int matchRunsConceded = 0;

// Long playerTeamId = null;

// List<String> appearedAs = new ArrayList<>();

// Set<Long> matchTeamIds = new LinkedHashSet<>();

// // Process deliveries

// for (MatchBallRecord record : records) {

// boolean isStriker = sameName(record.getStrikerName(), playerName);

// boolean isNonStriker = sameName(record.getNonStrikerName(), playerName);

// boolean isBowler = sameName(record.getBowlerName(), playerName);

// if (!isStriker && !isNonStriker && !isBowler) {
// continue;
// }

// Long battingTeamId = record.getBattingTeamId();
// Long bowlingTeamId = record.getBowlingTeamId();

// if (battingTeamId != null) {
// matchTeamIds.add(battingTeamId);
// }

// if (bowlingTeamId != null) {
// matchTeamIds.add(bowlingTeamId);
// }

// // Player team identification

// if ((isStriker || isNonStriker)
// && battingTeamId != null) {

// if (!appearedAs.contains("BATTER")) {
// appearedAs.add("BATTER");
// }

// if (playerTeamId == null) {
// playerTeamId = battingTeamId;
// }
// }

// if (isBowler && bowlingTeamId != null) {

// if (!appearedAs.contains("BOWLER")) {
// appearedAs.add("BOWLER");
// }

// if (playerTeamId == null) {
// playerTeamId = bowlingTeamId;
// }
// }

// // ---------------------------------------------
// // BATTING
// // ---------------------------------------------

// if (isStriker) {

// int runs = number(record.getBatsmanRuns());

// matchRuns += runs;

// String ballType = clean(record.getBallType())
// .toUpperCase(Locale.ROOT);

// // Wide is not a ball faced.
// // No-ball counts as a ball faced.

// if (!isWide(ballType)) {
// matchBallsFaced++;
// }

// if (runs == 4) {
// matchFours++;
// }

// if (runs == 6) {
// matchSixes++;
// }
// }

// // ---------------------------------------------
// // BOWLING
// // ---------------------------------------------

// if (isBowler) {

// if (record.isLegalBall()) {
// matchLegalBalls++;
// }

// String ballType = clean(record.getBallType())
// .toUpperCase(Locale.ROOT);

// // Byes and leg-byes are not charged
// // to the bowler.

// if (!isByeOrLegBye(ballType)) {

// matchRunsConceded += number(record.getTeamRuns());
// }

// // Bowler wicket attribution

// if (record.isWicket()) {

// String wicketType = clean(record.getWicketType())
// .toUpperCase(Locale.ROOT)
// .replace(" ", "_")
// .replace("-", "_");

// if (isBowlerWicket(wicketType)) {
// matchWickets++;
// }
// }
// }
// }

// // Registered team fallback

// if (playerTeamId == null
// && player.getTeam() != null) {

// playerTeamId = player.getTeam().getId();
// }

// // ---------------------------------------------
// // TEAM INFORMATION
// // ---------------------------------------------

// Long teamAId = null;
// Long teamBId = null;

// String teamAName = "Unknown Team";
// String teamBName = "Unknown Team";

// if (match != null) {

// if (match.getTeamA() != null) {

// teamAId = match.getTeamA().getId();

// teamAName = match.getTeamA().getTeamName();
// }

// if (match.getTeamB() != null) {

// teamBId = match.getTeamB().getId();

// teamBName = match.getTeamB().getTeamName();
// }
// }

// // Fallback when match master is missing.

// if (teamAId == null && !matchTeamIds.isEmpty()) {

// for (Long teamId : matchTeamIds) {

// if (teamAId == null) {

// teamAId = teamId;
// teamAName = getTeamName(teamId);

// } else if (!teamId.equals(teamAId)) {

// teamBId = teamId;
// teamBName = getTeamName(teamId);

// break;
// }
// }
// }

// // Opponent identification

// String opponentName = "Unknown";
// Long opponentId = null;

// if (playerTeamId != null
// && playerTeamId.equals(teamAId)) {

// opponentName = teamBName;
// opponentId = teamBId;

// } else if (playerTeamId != null
// && playerTeamId.equals(teamBId)) {

// opponentName = teamAName;
// opponentId = teamAId;
// }

// // ---------------------------------------------
// // OVERALL TOTALS
// // ---------------------------------------------

// totalMatches++;

// totalRuns += matchRuns;
// totalWickets += matchWickets;
// totalBallsFaced += matchBallsFaced;
// totalFours += matchFours;
// totalSixes += matchSixes;
// totalLegalBalls += matchLegalBalls;
// totalRunsConceded += matchRunsConceded;

// // ---------------------------------------------
// // OPPONENT SUMMARY
// // ---------------------------------------------

// String opponentKey = opponentId != null
// ? "ID:" + opponentId
// : "NAME:" + opponentName;

// // No Lambda here: opponentName and opponentId
// // are modified variables.

// Map<String, Object> opponent = opponentMap.get(opponentKey);

// if (opponent == null) {

// opponent = new LinkedHashMap<>();

// opponent.put("opponentTeamId", opponentId);
// opponent.put("opponentTeam", opponentName);
// opponent.put("matches", 0);
// opponent.put("runs", 0);
// opponent.put("wickets", 0);

// opponentMap.put(opponentKey, opponent);
// }

// opponent.put(
// "matches",
// number(opponent.get("matches")) + 1);

// opponent.put(
// "runs",
// number(opponent.get("runs")) + matchRuns);

// opponent.put(
// "wickets",
// number(opponent.get("wickets")) + matchWickets);

// // ---------------------------------------------
// // BATTING DETAILS
// // ---------------------------------------------

// Map<String, Object> batting = new LinkedHashMap<>();

// batting.put("runs", matchRuns);
// batting.put("balls", matchBallsFaced);
// batting.put("fours", matchFours);
// batting.put("sixes", matchSixes);

// // ---------------------------------------------
// // BOWLING DETAILS
// // ---------------------------------------------

// Map<String, Object> bowling = new LinkedHashMap<>();

// bowling.put("overs", formatOvers(matchLegalBalls));
// bowling.put("legalBalls", matchLegalBalls);
// bowling.put("runs", matchRunsConceded);
// bowling.put("wickets", matchWickets);

// // ---------------------------------------------
// // MATCH DETAILS
// // ---------------------------------------------

// Map<String, Object> matchItem = new LinkedHashMap<>();

// matchItem.put("matchId", matchId);

// matchItem.put(
// "matchName",
// match != null
// && match.getName() != null
// && !match.getName().isBlank()
// ? match.getName()
// : teamAName + " vs " + teamBName);

// matchItem.put(
// "matchDate",
// match != null && match.getMatchDate() != null
// ? String.valueOf(match.getMatchDate())
// : null);

// matchItem.put(
// "venue",
// match != null ? match.getVenue() : null);

// matchItem.put("teamA", teamAName);
// matchItem.put("teamB", teamBName);
// matchItem.put("opponentTeam", opponentName);

// matchItem.put(
// "status",
// match != null ? match.getStatus() : "RECORDED");

// matchItem.put("batting", batting);
// matchItem.put("bowling", bowling);
// matchItem.put("appearedAs", appearedAs);

// matchDetails.add(matchItem);
// }

// // ---------------------------------------------
// // FINAL SUMMARY
// // ---------------------------------------------

// Map<String, Object> summary = new LinkedHashMap<>();

// summary.put("matches", totalMatches);
// summary.put("runs", totalRuns);
// summary.put("wickets", totalWickets);
// summary.put("ballsFaced", totalBallsFaced);
// summary.put("fours", totalFours);
// summary.put("sixes", totalSixes);
// summary.put("legalBallsBowled", totalLegalBalls);
// summary.put("overs", formatOvers(totalLegalBalls));
// summary.put("runsConceded", totalRunsConceded);

// // ---------------------------------------------
// // PLAYER INFORMATION
// // ---------------------------------------------

// Map<String, Object> playerInfo = new LinkedHashMap<>();

// playerInfo.put("id", player.getId());
// playerInfo.put("name", player.getPlayerName());

// playerInfo.put(
// "team",
// player.getTeam() != null
// ? player.getTeam().getTeamName()
// : "");

// playerInfo.put("role", player.getRole());
// playerInfo.put("city", player.getCity());
// playerInfo.put("battingStyle", player.getBattingStyle());
// playerInfo.put("bowlingStyle", player.getBowlingStyle());

// // ---------------------------------------------
// // RESPONSE
// // ---------------------------------------------

// Map<String, Object> response = new LinkedHashMap<>();

// response.put("player", playerInfo);
// response.put("summary", summary);

// response.put(
// "opponentSummary",
// new ArrayList<>(opponentMap.values()));

// response.put("matches", matchDetails);

// return ResponseEntity.ok(response);
// }

// // =====================================================
// // HELPER METHODS
// // =====================================================

// private String getTeamName(Long teamId) {

// if (teamId == null) {
// return "Unknown Team";
// }

// return teams.findById(teamId)
// .map(Team::getTeamName)
// .orElse("Team " + teamId);
// }

// private String clean(String value) {
// return value == null ? "" : value.trim();
// }

// private boolean sameName(String first, String second) {

// return first != null
// && second != null
// && first.trim().equalsIgnoreCase(second.trim());
// }

// private int number(Object value) {

// if (value instanceof Number) {
// return ((Number) value).intValue();
// }

// try {
// return Integer.parseInt(String.valueOf(value));
// } catch (Exception ignored) {
// return 0;
// }
// }

// private String formatOvers(int legalBalls) {
// return (legalBalls / 6) + "." + (legalBalls % 6);
// }

// private boolean isWide(String ballType) {

// String value = ballType.replace(" ", "")
// .replace("_", "");

// return value.contains("WIDE")
// || value.startsWith("WD");
// }

// private boolean isByeOrLegBye(String ballType) {

// String value = ballType.replace(" ", "")
// .replace("_", "");

// return value.contains("BYE")
// || value.contains("LEGBYE");
// }

// private boolean isBowlerWicket(String wicketType) {

// return !wicketType.equals("RUN_OUT")
// && !wicketType.equals("RETIRED_HURT")
// && !wicketType.equals("RETIRED_OUT")
// && !wicketType.equals("OBSTRUCTING_THE_FIELD");
// }

// // =====================================================
// // PLAYER REQUEST MAPPING
// // =====================================================

// private Player toEntity(Map<String, Object> r) {

// Player p = new Player();

// Object name = r.get("name");

// if (name == null) {
// name = r.get("playerName");
// }

// p.setPlayerName(
// name == null ? null : name.toString());

// p.setRole(str(r, "role"));
// p.setBattingStyle(str(r, "battingStyle"));
// p.setBowlingStyle(str(r, "bowlingStyle"));
// p.setNationality(str(r, "nationality"));
// p.setCity(str(r, "city"));

// p.setStatus(
// str(r, "status") == null
// ? "ACTIVE"
// : str(r, "status"));

// p.setAge(intVal(r, "age"));
// p.setRuns(intVal(r, "runs"));
// p.setWickets(intVal(r, "wickets"));
// p.setMatches(intVal(r, "matches"));

// Object tid = r.get("teamId");

// if (tid == null) {
// tid = r.get("team");
// }

// if (tid != null) {

// try {

// Long teamId = Long.valueOf(tid.toString());

// p.setTeam(
// teams.findById(teamId)
// .orElseThrow(
// () -> new IllegalArgumentException(
// "Team not found: " + teamId)));

// } catch (NumberFormatException ex) {

// String teamName = tid.toString().trim();

// p.setTeam(
// teams.findByTeamNameIgnoreCase(teamName)
// .orElseThrow(
// () -> new IllegalArgumentException(
// "Team not found: " + teamName)));
// }
// }

// return p;
// }

// private String str(Map<String, Object> r, String k) {

// Object v = r.get(k);

// return v == null ? null : v.toString();
// }

// private int intVal(Map<String, Object> r, String k) {

// Object v = r.get(k);

// if (v == null) {
// return 0;
// }

// try {
// return Integer.parseInt(v.toString());
// } catch (Exception e) {
// return 0;
// }
// }
// }
