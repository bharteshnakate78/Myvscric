package mycric.service.impl;

import mycric.dto.ScoreRequest;
import mycric.entity.Innings;
import mycric.entity.Match;
import mycric.entity.MatchBallRecord;
import mycric.entity.Score;
import mycric.repository.InningsRepository;
import mycric.repository.MatchBallRecordRepository;
import mycric.repository.MatchRepository;
import mycric.repository.ScoreRepository;
import mycric.service.ScoreService;
import mycric.service.TournamentAccessService;

import org.springframework.stereotype.Service;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class ScoreServiceImpl implements ScoreService {

        private final ScoreRepository scoreRepository;
        private final MatchRepository matchRepository;
        private final InningsRepository inningsRepository;
        private final MatchBallRecordRepository ballRecordRepository;
        private final TournamentAccessService tournamentAccessService;

        public ScoreServiceImpl(
                        ScoreRepository scoreRepository,
                        MatchRepository matchRepository,
                        InningsRepository inningsRepository,
                        MatchBallRecordRepository ballRecordRepository,
                        TournamentAccessService tournamentAccessService) {

                this.scoreRepository = scoreRepository;
                this.matchRepository = matchRepository;
                this.inningsRepository = inningsRepository;
                this.ballRecordRepository = ballRecordRepository;
                this.tournamentAccessService = tournamentAccessService;
        }

        /*
         * Keep anonymous/public scoreboard reads available. Authenticated
         * ORGANIZER / SCORER accounts may only read their assigned tournaments.
         */
        private boolean isAssignedTournamentRole() {
                Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

                if (authentication == null || !authentication.isAuthenticated()
                                || "anonymousUser".equals(authentication.getPrincipal())) {
                        return false;
                }

                return authentication.getAuthorities().stream()
                                .map(GrantedAuthority::getAuthority)
                                .map(authority -> authority == null ? "" : authority.toUpperCase())
                                .map(authority -> authority.startsWith("ROLE_")
                                                ? authority.substring(5)
                                                : authority)
                                .anyMatch(role -> "ORGANIZER".equals(role)
                                                || "SCORER".equals(role));
        }

        private void assertCanReadMatch(Long matchId) {
                Match match = findMatch(matchId);
                if (isAssignedTournamentRole()) {
                        if (match.getTournament() == null
                                        || match.getTournament().getId() == null) {
                                throw new AccessDeniedException("Match has no tournament");
                        }
                        tournamentAccessService.assertCanAccess(
                                        match.getTournament().getId());
                }
        }

        private void assertCanScoreMatch(Long matchId) {
                Match match = findMatch(matchId);
                if (match.getTournament() == null
                                || match.getTournament().getId() == null) {
                        throw new AccessDeniedException("Match has no tournament");
                }
                tournamentAccessService.assertCanScore(
                                match.getTournament().getId());
        }

        private boolean canReadScore(Score score) {
                if (score == null || score.getMatch() == null
                                || score.getMatch().getTournament() == null
                                || score.getMatch().getTournament().getId() == null) {
                        return false;
                }
                try {
                        if (isAssignedTournamentRole()) {
                                tournamentAccessService.assertCanAccess(
                                                score.getMatch().getTournament().getId());
                        }
                        return true;
                } catch (AccessDeniedException denied) {
                        return false;
                }
        }

        // =========================================================
        // BASIC CRUD
        // =========================================================

        @Override
        public Score saveScore(Score score) {
                if (score == null || score.getMatch() == null
                                || score.getMatch().getId() == null) {
                        throw new IllegalArgumentException("Score must have a match");
                }
                assertCanScoreMatch(score.getMatch().getId());
                return scoreRepository.save(score);
        }

        @Override
        @Transactional(readOnly = true)
        public List<Score> getAllScores() {
                List<Score> scores = scoreRepository.findAll();
                if (!isAssignedTournamentRole()) {
                        return scores;
                }
                return scores.stream()
                                .filter(this::canReadScore)
                                .collect(Collectors.toList());
        }

        @Override
        @Transactional(readOnly = true)
        public Optional<Score> getScoreByMatch(Long matchId) {
                requireId(matchId, "Match ID is required");
                assertCanReadMatch(matchId);
                return scoreRepository.findByMatchId(matchId);
        }

        @Override
        public void deleteScore(Long scoreId) {
                requireId(scoreId, "Score ID is required");
                Score score = scoreRepository.findById(scoreId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Score not found: " + scoreId));
                if (score.getMatch() == null || score.getMatch().getId() == null) {
                        throw new IllegalArgumentException("Score has no match");
                }
                assertCanScoreMatch(score.getMatch().getId());
                scoreRepository.delete(score);
        }

        // =========================================================
        // BALL HISTORY (used when a live match is reopened)
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public List<MatchBallRecord> getBallHistory(Long matchId) {
                requireId(matchId, "Match ID is required");
                assertCanReadMatch(matchId);
                return ballRecordRepository.findByMatchIdOrderByIdAsc(matchId);
        }

        // =========================================================
        // ACTIVE PLAYERS
        // =========================================================

        @Override
        public Score updateActivePlayers(Long matchId, ScoreRequest request) {
                requireId(matchId, "Match ID is required");
                if (request == null) {
                        throw new IllegalArgumentException("Player details are required");
                }

                assertCanScoreMatch(matchId);
                Score score = findOrCreateScore(matchId);

                score.setStriker(cleanName(request.getStriker()));
                score.setNonStriker(cleanName(request.getNonStriker()));
                score.setBowler(cleanName(request.getBowler()));

                return scoreRepository.save(score);
        }

        // =========================================================
        // CREATE / UPDATE SCORE
        // =========================================================

        @Override
        public Score createScore(Long matchId, ScoreRequest request) {
                requireId(matchId, "Match ID is required");
                if (request == null) {
                        throw new IllegalArgumentException("Score request cannot be null");
                }

                assertCanScoreMatch(matchId);
                Match match = findMatch(matchId);

                // Make sure innings 1 exists.
                getOrCreateInnings(match, 1);

                Score score = findOrCreateScore(matchId);
                applyRequest(score, request);

                return scoreRepository.save(score);
        }

        @Override
        public Score updateScore(Long scoreId, ScoreRequest request) {
                requireId(scoreId, "Score ID is required");
                if (request == null) {
                        throw new IllegalArgumentException("Score request cannot be null");
                }

                Score score = scoreRepository.findById(scoreId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Score not found: " + scoreId));

                if (score.getMatch() == null || score.getMatch().getId() == null) {
                        throw new IllegalArgumentException("Score has no match");
                }
                assertCanScoreMatch(score.getMatch().getId());

                applyRequest(score, request);

                return scoreRepository.save(score);
        }

        // =========================================================
        // RECORD BALL
        // =========================================================

        @Override
        public Score recordBall(ScoreRequest request) {

                if (request == null) {
                        throw new IllegalArgumentException("Score request cannot be null");
                }
                if (request.getMatchId() == null) {
                        throw new IllegalArgumentException("Match ID is required");
                }

                Long matchId = request.getMatchId();
                assertCanScoreMatch(matchId);
                Match match = findMatch(matchId);

                Innings innings = inningsRepository
                                .findTopByMatch_IdOrderByInningsNumberDesc(matchId)
                                .orElseGet(() -> getOrCreateInnings(match, 1));

                // ---- rules: bowler / batter restrictions (per innings) ----
                List<MatchBallRecord> inningsBalls = getInningsBalls(matchId, innings.getInningsNumber());
                validateBowler(innings, inningsBalls, request.getBowler());
                validateBatters(inningsBalls, request);

                Score score = findOrCreateScore(matchId);

                // ---- runs ----
                int runs = request.getRuns();
                score.setRuns(safeInt(score.getRuns()) + runs);
                innings.setRuns(safeInt(innings.getRuns()) + runs);

                // ---- wicket ----
                if (request.isWicket()) {
                        score.setWickets(safeInt(score.getWickets()) + 1);
                        innings.setWickets(safeInt(innings.getWickets()) + 1);
                }

                // ---- legal ball (wide / no-ball are NOT legal) ----
                boolean legalBall = request.getLegalBall() != null
                                ? request.getLegalBall()
                                : !isExtraBall(request.getBallType());

                if (legalBall) {
                        int balls = safeInt(innings.getBalls()) + 1;

                        if (balls >= 6) {
                                innings.setOvers(safeInt(innings.getOvers()) + 1);
                                innings.setBalls(0);
                        } else {
                                innings.setBalls(balls);
                        }
                }

                innings.setStatus("LIVE");

                // Keep Score entity compatible with existing frontend (2.3 = 2 overs 3 balls).
                score.setOvers(toOversNotation(innings.getOvers(), innings.getBalls()));

                // Current players on the Score entity
                score.setStriker(cleanName(request.getStriker()));
                score.setNonStriker(cleanName(request.getNonStriker()));
                score.setBowler(cleanName(request.getBowler()));

                inningsRepository.save(innings);

                // ---- persist the delivery (needed for stats and undo) ----
                MatchBallRecord delivery = new MatchBallRecord();
                delivery.setMatchId(matchId);
                delivery.setInningsNumber(
                                innings.getInningsNumber() == null ? 1 : innings.getInningsNumber());
                delivery.setStrikerName(cleanName(request.getStriker()));
                delivery.setNonStrikerName(cleanName(request.getNonStriker()));
                delivery.setBowlerName(cleanName(request.getBowler()));
                delivery.setBattingTeamId(
                                innings.getBattingTeam() == null ? null : innings.getBattingTeam().getId());
                delivery.setBowlingTeamId(
                                innings.getBowlingTeam() == null ? null : innings.getBowlingTeam().getId());

                int batterRuns = request.getBatsmanRuns() == null
                                ? (isExtraBall(request.getBallType()) ? 0 : Math.max(0, runs))
                                : Math.max(0, request.getBatsmanRuns());

                delivery.setBatsmanRuns(batterRuns);
                delivery.setTeamRuns(Math.max(0, runs));
                delivery.setBallType(request.getBallType());
                delivery.setLegalBall(legalBall);
                delivery.setDescription(request.getDescription());
                delivery.setWicket(request.isWicket());
                delivery.setWicketType(request.getWicketType());
                delivery.setDismissedBatter(
                                request.isWicket() ? resolveDismissedBatter(request) : null);

                ballRecordRepository.save(delivery);

                return scoreRepository.save(score);
        }

        @Override
        public Score recordWicket(ScoreRequest request) {
                request.setWicket(true);
                return recordBall(request);
        }

        @Override
        public Score recordWide(ScoreRequest request) {
                request.setBallType("WIDE");
                return recordBall(request);
        }

        @Override
        public Score recordNoBall(ScoreRequest request) {
                request.setBallType("NO_BALL");
                return recordBall(request);
        }

        @Override
        public Score recordWideWicket(ScoreRequest request) {
                request.setBallType("WIDE");
                request.setWicket(true);
                return recordBall(request);
        }

        @Override
        public Score recordNoBallWicket(ScoreRequest request) {
                request.setBallType("NO_BALL");
                request.setWicket(true);
                return recordBall(request);
        }

        // =========================================================
        // UNDO LAST BALL
        // =========================================================

        @Override
        public Score undoLastBall(Long matchId) {
                requireId(matchId, "Match ID is required");
                assertCanScoreMatch(matchId);

                Innings innings = inningsRepository
                                .findTopByMatch_IdOrderByInningsNumberDesc(matchId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Innings not found for match: " + matchId));

                List<MatchBallRecord> records = ballRecordRepository.findByMatchIdOrderByIdAsc(matchId);

                if (records == null || records.isEmpty()) {
                        throw new IllegalArgumentException("No delivery available to undo");
                }

                MatchBallRecord lastBall = records.get(records.size() - 1);

                // Never undo a delivery from an earlier innings.
                if (lastBall.getInningsNumber() == null
                                || !lastBall.getInningsNumber().equals(innings.getInningsNumber())) {
                        throw new IllegalArgumentException(
                                        "No delivery available to undo in the current innings");
                }

                // ---- restore innings ----
                int restoredRuns = Math.max(0,
                                safeInt(innings.getRuns()) - safeInt(lastBall.getTeamRuns()));
                int restoredWickets = Math.max(0,
                                safeInt(innings.getWickets()) - (lastBall.isWicket() ? 1 : 0));

                int totalLegalBalls = safeInt(innings.getOvers()) * 6 + safeInt(innings.getBalls());
                if (lastBall.isLegalBall()) {
                        totalLegalBalls = Math.max(0, totalLegalBalls - 1);
                }
                int restoredOvers = totalLegalBalls / 6;
                int restoredBalls = totalLegalBalls % 6;

                innings.setRuns(restoredRuns);
                innings.setWickets(restoredWickets);
                innings.setOvers(restoredOvers);
                innings.setBalls(restoredBalls);
                innings.setStatus("LIVE");
                inningsRepository.save(innings);

                // ---- restore score ----
                Score score = scoreRepository.findByMatchId(matchId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Score not found for match: " + matchId));

                score.setRuns(restoredRuns);
                score.setWickets(restoredWickets);
                score.setOvers(toOversNotation(restoredOvers, restoredBalls));
                score.setStriker(cleanName(lastBall.getStrikerName()));
                score.setNonStriker(cleanName(lastBall.getNonStrikerName()));
                score.setBowler(cleanName(lastBall.getBowlerName()));

                // ---- delete the delivery ----
                ballRecordRepository.delete(lastBall);
                ballRecordRepository.flush();

                return scoreRepository.save(score);
        }

        // =========================================================
        // RESET
        // =========================================================

        @Override
        public Score resetScore(Long scoreId) {
                requireId(scoreId, "Score ID is required");

                Score score = scoreRepository.findById(scoreId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Score not found: " + scoreId));

                if (score.getMatch() == null || score.getMatch().getId() == null) {
                        throw new IllegalArgumentException("Score has no match");
                }
                assertCanScoreMatch(score.getMatch().getId());

                score.setRuns(0);
                score.setWickets(0);
                score.setOvers(0);

                // Reset corresponding innings as well.
                if (score.getMatch() != null && score.getMatch().getId() != null) {
                        inningsRepository
                                        .findTopByMatch_IdOrderByInningsNumberDesc(score.getMatch().getId())
                                        .ifPresent(innings -> {
                                                innings.setRuns(0);
                                                innings.setWickets(0);
                                                innings.setOvers(0);
                                                innings.setBalls(0);
                                                innings.setStatus("LIVE");
                                                inningsRepository.save(innings);
                                        });
                }

                return scoreRepository.save(score);
        }

        @Override
        public Score resetForNewInnings(Long matchId) {
                requireId(matchId, "Match ID is required");
                assertCanScoreMatch(matchId);

                Score score = findOrCreateScore(matchId);

                score.setRuns(0);
                score.setWickets(0);
                score.setOvers(0);
                score.setStriker(null);
                score.setNonStriker(null);
                score.setBowler(null);

                return scoreRepository.save(score);
        }

        // =========================================================
        // PRIVATE HELPERS
        // =========================================================

        private Match findMatch(Long matchId) {
                return matchRepository.findById(matchId)
                                .orElseThrow(() -> new IllegalArgumentException(
                                                "Match not found: " + matchId));
        }

        private Score findOrCreateScore(Long matchId) {
                return scoreRepository.findByMatchId(matchId).orElseGet(() -> {
                        Score created = new Score();
                        created.setMatch(findMatch(matchId));
                        created.setRuns(0);
                        created.setWickets(0);
                        created.setOvers(0);
                        return created;
                });
        }

        private Innings getOrCreateInnings(Match match, int inningsNumber) {

                Optional<Innings> existing = inningsRepository
                                .findByMatch_IdAndInningsNumber(match.getId(), inningsNumber);

                if (existing.isPresent()) {
                        return existing.get();
                }

                Innings innings = new Innings();
                innings.setMatch(match);
                innings.setInningsNumber(inningsNumber);

                if (inningsNumber == 1) {
                        innings.setBattingTeam(match.getTeamA());
                        innings.setBowlingTeam(match.getTeamB());
                } else {
                        innings.setBattingTeam(match.getTeamB());
                        innings.setBowlingTeam(match.getTeamA());
                }

                innings.setRuns(0);
                innings.setWickets(0);
                innings.setOvers(0);
                innings.setBalls(0);
                innings.setTarget(null);
                innings.setStatus("LIVE");

                return inningsRepository.save(innings);
        }

        private void applyRequest(Score score, ScoreRequest request) {
                if (request.getStriker() != null) {
                        score.setStriker(request.getStriker());
                }
                if (request.getNonStriker() != null) {
                        score.setNonStriker(request.getNonStriker());
                }
                if (request.getBowler() != null) {
                        score.setBowler(request.getBowler());
                }
        }

        // =========================================================
        // CRICKET RULE VALIDATION
        // =========================================================

        private List<MatchBallRecord> getInningsBalls(Long matchId, Integer inningsNumber) {
                int no = inningsNumber == null ? 1 : inningsNumber;
                return ballRecordRepository.findByMatchIdOrderByIdAsc(matchId).stream()
                                .filter(r -> r.getInningsNumber() != null && r.getInningsNumber() == no)
                                .collect(Collectors.toList());
        }

        /**
         * The same bowler cannot bowl two consecutive overs.
         * Compares against the bowler of the last legal ball of the previous over.
         */
        private void validateBowler(Innings innings, List<MatchBallRecord> balls, String bowlerName) {
                String bowler = cleanName(bowlerName);
                int completedOvers = safeInt(innings.getOvers());

                if (bowler == null || completedOvers == 0) {
                        return;
                }

                int lastBallOfPreviousOver = completedOvers * 6 - 1;
                int legalCount = 0;

                for (MatchBallRecord r : balls) {
                        if (!r.isLegalBall()) {
                                continue;
                        }
                        if (legalCount == lastBallOfPreviousOver) {
                                if (bowler.equalsIgnoreCase(cleanName(r.getBowlerName()))) {
                                        throw new IllegalArgumentException(
                                                        bowler + " bowled the previous over and cannot bowl "
                                                                        + "two consecutive overs");
                                }
                                return;
                        }
                        legalCount++;
                }
        }

        /**
         * A dismissed batter cannot bat again in the same innings.
         * Super over is a separate innings, so players may bat again there.
         */
        private void validateBatters(List<MatchBallRecord> balls, ScoreRequest request) {
                String striker = cleanName(request.getStriker());
                String nonStriker = cleanName(request.getNonStriker());

                if (striker != null && striker.equalsIgnoreCase(nonStriker)) {
                        throw new IllegalArgumentException(
                                        "Striker and non-striker cannot be the same player");
                }

                Set<String> out = new HashSet<>();
                for (MatchBallRecord r : balls) {
                        if (!r.isWicket()) {
                                continue;
                        }
                        String name = cleanName(r.getDismissedBatter());
                        if (name == null) {
                                name = cleanName(r.getStrikerName()); // older records
                        }
                        if (name != null) {
                                out.add(name.toLowerCase());
                        }
                }

                if (striker != null && out.contains(striker.toLowerCase())) {
                        throw new IllegalArgumentException(
                                        striker + " is already out and cannot bat again in this innings");
                }
                if (nonStriker != null && out.contains(nonStriker.toLowerCase())) {
                        throw new IllegalArgumentException(
                                        nonStriker + " is already out and cannot bat again in this innings");
                }

                if (request.isWicket()) {
                        String dismissed = resolveDismissedBatter(request);
                        if (dismissed != null
                                        && !dismissed.equalsIgnoreCase(striker)
                                        && !dismissed.equalsIgnoreCase(nonStriker)) {
                                throw new IllegalArgumentException(
                                                "Dismissed batter must be the striker or non-striker");
                        }
                }
        }

        /**
         * Dismissed batter defaults to the striker (run-outs can name the non-striker).
         */
        private String resolveDismissedBatter(ScoreRequest request) {
                String dismissed = cleanName(request.getDismissedBatter());
                return dismissed != null ? dismissed : cleanName(request.getStriker());
        }

        private void requireId(Long id, String message) {
                if (id == null) {
                        throw new IllegalArgumentException(message);
                }
        }

        private float toOversNotation(Integer overs, Integer balls) {
                return safeInt(overs) + (safeInt(balls) / 10.0f);
        }

        private String cleanName(String value) {
                return value == null || value.isBlank() ? null : value.trim();
        }

        private boolean isExtraBall(String ballType) {
                String type = ballType == null ? "" : ballType.toUpperCase();
                return type.startsWith("WD") || type.startsWith("NB")
                                || type.startsWith("WIDE") || type.startsWith("NO_BALL");
        }

        private int safeInt(Integer value) {
                return value == null ? 0 : value;
        }
}
