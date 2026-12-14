
package mycric.service.impl;

import mycric.dto.MatchRequest;
import mycric.dto.StartMatchRequest;

import mycric.entity.Innings;
import mycric.entity.Match;
import mycric.entity.MatchBallRecord;
import mycric.entity.Player;
import mycric.entity.Team;
import mycric.entity.Tournament;

import mycric.repository.InningsRepository;
import mycric.repository.MatchBallRecordRepository;
import mycric.repository.MatchRepository;
import mycric.repository.PlayerRepository;
import mycric.repository.ScoreRepository;
import mycric.repository.TeamRepository;
import mycric.repository.TournamentRepository;

import mycric.service.MatchService;
import mycric.service.TournamentAccessService;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@Transactional
public class MatchServiceImpl implements MatchService {

        @Autowired
        private MatchRepository matchRepository;

        @Autowired
        private TeamRepository teamRepository;

        @Autowired
        private TournamentRepository tournamentRepository;

        @Autowired
        private InningsRepository inningsRepository;

        @Autowired
        private ScoreRepository scoreRepository;

        @Autowired
        private MatchBallRecordRepository ballRecordRepository;

        @Autowired
        private PlayerRepository playerRepository;

        @Autowired
        private TournamentAccessService tournamentAccessService;

        // =========================================================
        // ROLE CHECK
        // =========================================================

        private boolean isAssignedTournamentRole() {

                Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

                if (authentication == null
                                || !authentication.isAuthenticated()
                                || "anonymousUser".equals(authentication.getPrincipal())) {
                        return false;
                }

                return authentication.getAuthorities()
                                .stream()
                                .map(GrantedAuthority::getAuthority)
                                .map(authority -> authority == null ? "" : authority.toUpperCase())
                                .map(authority -> authority.startsWith("ROLE_")
                                                ? authority.substring(5)
                                                : authority)
                                .anyMatch(role -> "ORGANIZER".equals(role)
                                                || "SCORER".equals(role));
        }

        // =========================================================
        // TOURNAMENT ACCESS CHECKS
        // =========================================================

        private void assertCanReadTournament(Long tournamentId) {

                // if (tournamentId != null && isAssignedTournamentRole()) {
                // tournamentAccessService.assertCanAccess(tournamentId);
                if (isAssignedTournamentRole()) {
                        tournamentAccessService.assertCanAccess(tournamentId);
                }
        }

        private void assertCanManageTournament(Long tournamentId) {
                tournamentAccessService.assertCanManage(tournamentId);
        }

        private void assertCanScoreMatch(Long tournamentId) {
                tournamentAccessService.assertCanScore(tournamentId);
        }

        /*
         * IMPORTANT:
         * Do not call assertCanAccess() separately for every match
         * while filtering a list.
         *
         * Fetch assigned IDs once and filter without throwing exceptions.
         */
        private Set<Long> getReadableTournamentIds() {

                if (!isAssignedTournamentRole()) {
                        return Collections.emptySet();
                }

                return tournamentAccessService
                                .getCurrentUserAssignedTournamentIds();
        }

        private boolean belongsToAssignedTournament(
                        Match match,
                        Set<Long> assignedTournamentIds) {

                return match != null
                                && match.getTournament() != null
                                && match.getTournament().getId() != null
                                && assignedTournamentIds.contains(
                                                match.getTournament().getId());
        }

        // =========================================================
        // VALIDATE TEAM TOURNAMENT
        // =========================================================

        private void validateTeamTournament(
                        Team team,
                        Tournament tournament,
                        String label) {

                if (team == null || team.getId() == null) {
                        throw new IllegalArgumentException(label + " is required");
                }

                if (team.getTournament() == null
                                || team.getTournament().getId() == null
                                || !team.getTournament().getId()
                                                .equals(tournament.getId())) {

                        throw new IllegalArgumentException(
                                        label + " must belong to the selected tournament");
                }
        }

        // =========================================================
        // TOURNAMENT FORMAT -> MATCH OVERS
        // =========================================================

        private Integer getOversFromTournamentFormat(
                        Tournament tournament) {

                if (tournament == null) {
                        throw new IllegalArgumentException(
                                        "Tournament is required");
                }

                String format = tournament.getFormat();

                if (format == null || format.isBlank()) {
                        throw new IllegalArgumentException(
                                        "Tournament format is required. Select T5, T10, T20, T25 or T50");
                }

                format = format.trim().toUpperCase();

                switch (format) {

                        case "T5":
                                return 5;

                        case "T10":
                                return 10;

                        case "T20":
                                return 20;

                        case "T25":
                                return 25;

                        case "T50":
                                return 50;

                        default:
                                throw new IllegalArgumentException(
                                                "Invalid tournament format: " + format
                                                                + ". Allowed formats are T5, T10, T20, T25 and T50");
                }
        }

        // =========================================================
        // SAVE MATCH ENTITY
        // =========================================================

        @Override
        public Match saveMatch(Match match) {

                if (match == null) {
                        throw new IllegalArgumentException(
                                        "Match data cannot be null");
                }

                if (match.getTournament() == null
                                || match.getTournament().getId() == null) {

                        throw new IllegalArgumentException(
                                        "Tournament is required");
                }

                Long tournamentId = match.getTournament().getId();

                Tournament tournament = tournamentRepository
                                .findById(tournamentId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Tournament not found: " + tournamentId));

                assertCanManageTournament(tournament.getId());

                match.setTournament(tournament);

                validateTeamTournament(
                                match.getTeamA(), tournament, "Team A");

                validateTeamTournament(
                                match.getTeamB(), tournament, "Team B");

                match.setOvers(
                                getOversFromTournamentFormat(tournament));

                if (match.getTeamA() == null
                                || match.getTeamB() == null
                                || match.getTeamA().getId() == null
                                || match.getTeamB().getId() == null) {

                        throw new IllegalArgumentException(
                                        "Team A and Team B are required");
                }

                if (match.getTeamA().getId()
                                .equals(match.getTeamB().getId())) {

                        throw new IllegalArgumentException(
                                        "Team A and Team B must be different");
                }

                return matchRepository.save(match);
        }

        // =========================================================
        // CREATE MATCH FROM REQUEST
        // =========================================================

        @Override
        public Match saveMatch(MatchRequest request) {

                if (request == null) {
                        throw new IllegalArgumentException(
                                        "Match request cannot be null");
                }

                Match match = toMatch(request);

                return matchRepository.save(match);
        }

        // =========================================================
        // CONVERT REQUEST TO MATCH
        // =========================================================

        private Match toMatch(MatchRequest request) {

                if (request.getTournamentId() == null
                                || request.getTeamAId() == null
                                || request.getTeamBId() == null) {

                        throw new IllegalArgumentException(
                                        "Tournament, Team A and Team B are required");
                }

                if (request.getTeamAId().equals(request.getTeamBId())) {

                        throw new IllegalArgumentException(
                                        "Team A and Team B must be different");
                }

                Tournament tournament = tournamentRepository
                                .findById(request.getTournamentId())
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Tournament not found: "
                                                                + request.getTournamentId()));

                Team teamA = teamRepository
                                .findById(request.getTeamAId())
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Team A not found: "
                                                                + request.getTeamAId()));

                Team teamB = teamRepository
                                .findById(request.getTeamBId())
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Team B not found: "
                                                                + request.getTeamBId()));

                assertCanManageTournament(tournament.getId());

                validateTeamTournament(teamA, tournament, "Team A");
                validateTeamTournament(teamB, tournament, "Team B");

                Integer tournamentOvers = getOversFromTournamentFormat(tournament);

                Match match = new Match();

                match.setName(request.getName());
                match.setTournament(tournament);
                match.setTeamA(teamA);
                match.setTeamB(teamB);
                match.setMatchDate(request.getMatchDate());
                match.setTime(request.getTime());
                match.setVenue(request.getVenue());
                match.setMatchType(request.getMatchType());
                match.setOvers(tournamentOvers);

                match.setStatus(
                                request.getStatus() == null
                                                || request.getStatus().isBlank()
                                                                ? "SCHEDULED"
                                                                : request.getStatus().trim().toUpperCase());

                match.setTeam1Score(request.getTeam1Score());
                match.setTeam2Score(request.getTeam2Score());
                match.setResult(request.getResult());
                match.setToss(request.getToss());
                match.setWinner(request.getWinner());

                return match;
        }

        // =========================================================
        // GET ALL MATCHES
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public List<Match> getAllMatches() {

                List<Match> matches = matchRepository.findAll();

                // Public users, USER and ADMIN retain public read access.
                if (!isAssignedTournamentRole()) {
                        return matches;
                }

                // Fetch assigned IDs only once.
                Set<Long> assignedTournamentIds = getReadableTournamentIds();

                return matches.stream()
                                .filter(match -> belongsToAssignedTournament(
                                                match,
                                                assignedTournamentIds))
                                .toList();
        }

        // =========================================================
        // GET MATCH BY ID
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public Match getMatchById(Long id) {

                Match match = matchRepository
                                .findById(id)
                                .orElse(null);

                if (match != null) {

                        assertCanReadTournament(
                                        match.getTournament() == null
                                                        ? null
                                                        : match.getTournament().getId());
                }

                return match;
        }

        // =========================================================
        // GET MATCHES BY STATUS
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public List<Match> getMatchesByStatus(String status) {

                List<Match> matches = matchRepository.findByStatusIgnoreCase(status);

                if (!isAssignedTournamentRole()) {
                        return matches;
                }

                Set<Long> assignedTournamentIds = getReadableTournamentIds();

                return matches.stream()
                                .filter(match -> belongsToAssignedTournament(
                                                match,
                                                assignedTournamentIds))
                                .toList();
        }

        // =========================================================
        // GET MATCHES BY TOURNAMENT
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public List<Match> getMatchesByTournament(
                        Long tournamentId) {

                assertCanReadTournament(tournamentId);

                return matchRepository.findByTournamentId(tournamentId);
        }

        // =========================================================
        // UPDATE MATCH ENTITY
        // =========================================================

        @Override
        public Match updateMatch(Long id, Match match) {

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Match ID is required");
                }

                Match existingMatch = matchRepository
                                .findById(id)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Match not found: " + id));

                if (match == null) {
                        throw new IllegalArgumentException(
                                        "Match data cannot be null");
                }

                assertCanManageTournament(
                                existingMatch.getTournament().getId());

                if (match.getTournament() != null
                                && match.getTournament().getId() != null) {

                        assertCanManageTournament(
                                        match.getTournament().getId());
                }

                existingMatch.setName(match.getName());

                if (match.getTeamA() != null) {
                        existingMatch.setTeamA(match.getTeamA());
                }

                if (match.getTeamB() != null) {
                        existingMatch.setTeamB(match.getTeamB());
                }

                existingMatch.setVenue(match.getVenue());
                existingMatch.setMatchDate(match.getMatchDate());
                existingMatch.setStatus(match.getStatus());
                existingMatch.setWinner(match.getWinner());

                // Preserve existing tournament unless a new one is provided.
                if (match.getTournament() != null
                                && match.getTournament().getId() != null) {

                        Tournament tournament = tournamentRepository
                                        .findById(match.getTournament().getId())
                                        .orElseThrow(() -> new IllegalArgumentException(
                                                        "Tournament not found: "
                                                                        + match.getTournament().getId()));

                        existingMatch.setTournament(tournament);
                }

                validateTeamTournament(
                                existingMatch.getTeamA(),
                                existingMatch.getTournament(),
                                "Team A");

                validateTeamTournament(
                                existingMatch.getTeamB(),
                                existingMatch.getTournament(),
                                "Team B");

                existingMatch.setOvers(
                                getOversFromTournamentFormat(
                                                existingMatch.getTournament()));

                return matchRepository.save(existingMatch);
        }

        // =========================================================
        // UPDATE MATCH FROM REQUEST
        // =========================================================

        @Override
        public Match updateMatch(
                        Long id,
                        MatchRequest request) {

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Match ID is required");
                }

                if (request == null) {
                        throw new IllegalArgumentException(
                                        "Match request cannot be null");
                }

                Match existing = matchRepository
                                .findById(id)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Match not found: " + id));

                assertCanManageTournament(
                                existing.getTournament().getId());

                // A tied match is marked COMPLETED first and re-opened
                // for a Super Over. Avoid counting player stats twice.
                boolean previouslyTied = existing.getResult() != null
                                && existing.getResult()
                                                .toLowerCase()
                                                .contains("tied");

                boolean completingNow = !"COMPLETED".equalsIgnoreCase(existing.getStatus())
                                && request.getStatus() != null
                                && "COMPLETED".equalsIgnoreCase(
                                                request.getStatus())
                                && !previouslyTied;

                Match updated = toMatch(request);

                existing.setName(updated.getName());
                existing.setTournament(updated.getTournament());
                existing.setTeamA(updated.getTeamA());
                existing.setTeamB(updated.getTeamB());
                existing.setMatchDate(updated.getMatchDate());
                existing.setTime(updated.getTime());
                existing.setVenue(updated.getVenue());
                existing.setMatchType(updated.getMatchType());
                existing.setOvers(updated.getOvers());
                existing.setStatus(updated.getStatus());
                existing.setTeam1Score(updated.getTeam1Score());
                existing.setTeam2Score(updated.getTeam2Score());
                existing.setResult(updated.getResult());
                existing.setToss(updated.getToss());
                existing.setWinner(updated.getWinner());

                Match saved = matchRepository.save(existing);

                if (completingNow) {
                        updateRegisteredPlayerStats(saved.getId());
                }

                return saved;
        }

        // =========================================================
        // UPDATE REGISTERED PLAYER STATISTICS
        // =========================================================

        private void updateRegisteredPlayerStats(Long matchId) {

                List<MatchBallRecord> deliveries = ballRecordRepository.findByMatchId(matchId);

                Map<Long, PlayerMatchDelta> deltas = new LinkedHashMap<>();

                for (MatchBallRecord delivery : deliveries) {

                        if (delivery.getInningsNumber() == null
                                        || delivery.getInningsNumber() > 2) {
                                continue;
                        }

                        // BATTER
                        Player batter = findRegisteredPlayer(
                                        delivery.getStrikerName(),
                                        delivery.getBattingTeamId());

                        if (batter != null) {

                                PlayerMatchDelta delta = deltas.computeIfAbsent(
                                                batter.getId(),
                                                ignored -> new PlayerMatchDelta(batter));

                                delta.appeared = true;

                                if (delivery.getBatsmanRuns() != null) {
                                        delta.runs += delivery.getBatsmanRuns();
                                }
                        }

                        // NON STRIKER
                        Player nonStriker = findRegisteredPlayer(
                                        delivery.getNonStrikerName(),
                                        delivery.getBattingTeamId());

                        if (nonStriker != null) {

                                PlayerMatchDelta delta = deltas.computeIfAbsent(
                                                nonStriker.getId(),
                                                ignored -> new PlayerMatchDelta(nonStriker));

                                delta.appeared = true;
                        }

                        // BOWLER
                        Player bowler = findRegisteredPlayer(
                                        delivery.getBowlerName(),
                                        delivery.getBowlingTeamId());

                        if (bowler != null) {

                                PlayerMatchDelta delta = deltas.computeIfAbsent(
                                                bowler.getId(),
                                                ignored -> new PlayerMatchDelta(bowler));

                                delta.appeared = true;

                                if (delivery.isWicket()
                                                && isBowlerCreditedWicket(
                                                                delivery.getWicketType())) {

                                        delta.wickets++;
                                }
                        }
                }

                // SAVE PLAYER STATISTICS
                for (PlayerMatchDelta delta : deltas.values()) {

                        if (!delta.appeared) {
                                continue;
                        }

                        Player player = delta.player;

                        player.setMatches(player.getMatches() + 1);
                        player.setRuns(player.getRuns() + delta.runs);
                        player.setWickets(player.getWickets() + delta.wickets);

                        playerRepository.save(player);
                }
        }

        // =========================================================
        // FIND REGISTERED PLAYER
        // =========================================================

        private Player findRegisteredPlayer(
                        String name,
                        Long teamId) {

                if (name == null
                                || name.isBlank()
                                || teamId == null) {

                        return null;
                }

                return playerRepository
                                .findByPlayerNameIgnoreCaseAndTeam_Id(
                                                name.trim(),
                                                teamId)
                                .stream()
                                .findFirst()
                                .orElse(null);
        }

        // =========================================================
        // CHECK BOWLER CREDITED WICKET
        // =========================================================

        private boolean isBowlerCreditedWicket(String wicketType) {

                if (wicketType == null || wicketType.isBlank()) {
                        return true;
                }

                String type = wicketType
                                .toUpperCase()
                                .replace('_', ' ')
                                .replace('-', ' ');

                return !type.contains("RUN OUT")
                                && !type.contains("RETIRED HURT")
                                && !type.contains("OBSTRUCTING THE FIELD");
        }

        // =========================================================
        // PLAYER MATCH DELTA
        // =========================================================

        private static class PlayerMatchDelta {

                private final Player player;

                private int runs;

                private int wickets;

                private boolean appeared;

                private PlayerMatchDelta(Player player) {
                        this.player = player;
                }
        }

        // =========================================================
        // START MATCH WITHOUT TOSS REQUEST
        // =========================================================

        @Override
        public Match startMatch(Long matchId) {

                return startMatch(matchId, null);
        }

        // =========================================================
        // START MATCH WITH TOSS SELECTION
        // =========================================================

        @Override
        @Transactional
        public Match startMatch(
                        Long matchId,
                        StartMatchRequest request) {

                if (matchId == null) {
                        throw new IllegalArgumentException(
                                        "Match ID is required");
                }

                if (request == null) {
                        throw new IllegalArgumentException(
                                        "Toss selection is required before starting the match");
                }

                Match match = matchRepository
                                .findById(matchId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Match not found: " + matchId));

                assertCanScoreMatch(match.getTournament().getId());

                Team teamA = match.getTeamA();
                Team teamB = match.getTeamB();

                if (teamA == null || teamB == null
                                || teamA.getId() == null
                                || teamB.getId() == null) {

                        throw new IllegalStateException(
                                        "Both teams must be assigned before starting the match");
                }

                if (teamA.getId().equals(teamB.getId())) {
                        throw new IllegalStateException(
                                        "Team A and Team B must be different");
                }

                // TOSS WINNER
                Long tossWinnerTeamId = request.getTossWinnerTeamId();

                if (tossWinnerTeamId == null) {
                        throw new IllegalArgumentException(
                                        "Please select the team that won the toss");
                }

                // TOSS DECISION
                String tossDecision = request.getTossDecision();

                if (tossDecision == null || tossDecision.isBlank()) {
                        throw new IllegalArgumentException(
                                        "Please select BAT or BOWL");
                }

                tossDecision = tossDecision.trim().toUpperCase();

                if (!"BAT".equals(tossDecision)
                                && !"BOWL".equals(tossDecision)) {

                        throw new IllegalArgumentException(
                                        "Invalid toss decision. Use BAT or BOWL");
                }

                // VERIFY TOSS WINNER
                Team tossWinner;

                if (tossWinnerTeamId.equals(teamA.getId())) {

                        tossWinner = teamA;

                } else if (tossWinnerTeamId.equals(teamB.getId())) {

                        tossWinner = teamB;

                } else {

                        throw new IllegalArgumentException(
                                        "Toss winner must be one of the two teams in this match");
                }

                // DETERMINE BATTING AND BOWLING TEAMS
                Team battingTeam;
                Team bowlingTeam;

                if ("BAT".equals(tossDecision)) {

                        battingTeam = tossWinner;

                        bowlingTeam = tossWinner.getId().equals(teamA.getId())
                                        ? teamB
                                        : teamA;

                } else {

                        bowlingTeam = tossWinner;

                        battingTeam = tossWinner.getId().equals(teamA.getId())
                                        ? teamB
                                        : teamA;
                }

                // FIND OR CREATE FIRST INNINGS
                Innings innings1 = inningsRepository
                                .findByMatch_IdAndInningsNumber(matchId, 1)
                                .orElse(null);

                if (innings1 == null) {

                        innings1 = new Innings();

                        innings1.setMatch(match);
                        innings1.setInningsNumber(1);
                        innings1.setRuns(0);
                        innings1.setWickets(0);
                        innings1.setOvers(0);
                        innings1.setBalls(0);
                        innings1.setTarget(0);

                } else {

                        boolean scoringStarted = (innings1.getRuns() != null
                                        && innings1.getRuns() > 0)
                                        || (innings1.getBalls() != null
                                                        && innings1.getBalls() > 0)
                                        || (innings1.getWickets() != null
                                                        && innings1.getWickets() > 0);

                        boolean teamsChanged = innings1.getBattingTeam() == null
                                        || innings1.getBowlingTeam() == null
                                        || !Objects.equals(
                                                        innings1.getBattingTeam().getId(),
                                                        battingTeam.getId())
                                        || !Objects.equals(
                                                        innings1.getBowlingTeam().getId(),
                                                        bowlingTeam.getId());

                        if (scoringStarted && teamsChanged) {
                                throw new IllegalStateException(
                                                "Cannot change toss selection after scoring has started");
                        }

                        if (innings1.getTarget() == null) {
                                innings1.setTarget(0);
                        }
                }

                // SAVE TOSS TEAMS IN FIRST INNINGS
                innings1.setBattingTeam(battingTeam);
                innings1.setBowlingTeam(bowlingTeam);
                innings1.setStatus("LIVE");

                Innings savedInnings = inningsRepository.saveAndFlush(innings1);

                // CREATE INITIAL SCORE
                if (scoreRepository.findByMatchId(matchId).isEmpty()) {

                        mycric.entity.Score score = new mycric.entity.Score();

                        score.setMatch(match);
                        score.setRuns(0);
                        score.setWickets(0);
                        score.setOvers(0);

                        scoreRepository.saveAndFlush(score);
                }

                // SAVE TOSS INFORMATION
                String tossInfo = request.getToss();

                if (tossInfo == null || tossInfo.isBlank()) {

                        tossInfo = tossWinner.getTeamName()
                                        + " won the toss and elected to "
                                        + ("BAT".equals(tossDecision) ? "bat" : "bowl")
                                        + " first";
                }

                match.setToss(tossInfo.trim());
                match.setStatus("LIVE");

                Match savedMatch = matchRepository.saveAndFlush(match);

                // DEBUG LOG
                System.out.println("========== TOSS RESULT ==========");
                System.out.println("Match ID: " + matchId);

                System.out.println(
                                "Toss Winner: "
                                                + tossWinner.getTeamName()
                                                + " | ID: "
                                                + tossWinner.getId());

                System.out.println("Decision: " + tossDecision);

                System.out.println(
                                "First Innings ID: " + savedInnings.getId());

                System.out.println(
                                "Batting Team: "
                                                + battingTeam.getTeamName()
                                                + " | ID: "
                                                + battingTeam.getId());

                System.out.println(
                                "Bowling Team: "
                                                + bowlingTeam.getTeamName()
                                                + " | ID: "
                                                + bowlingTeam.getId());

                System.out.println("=================================");

                return savedMatch;
        }

        // =========================================================
        // DELETE MATCH
        // =========================================================

        @Override
        @Transactional
        public void deleteMatch(Long id) {

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Match ID is required");
                }

                Match match = matchRepository
                                .findById(id)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Match not found: " + id));

                assertCanManageTournament(
                                match.getTournament().getId());

                // Delete innings first.
                inningsRepository
                                .findByMatch_IdOrderByInningsNumberAsc(id)
                                .forEach(inningsRepository::delete);

                // Delete score.
                scoreRepository
                                .findByMatchId(id)
                                .ifPresent(scoreRepository::delete);

                // Delete match.
                matchRepository.delete(match);
        }
}
