package mycric.controller;

import mycric.dto.InningsRequest;
import mycric.dto.ScoreUpdateRequest;
import mycric.entity.Innings;
import mycric.entity.Match;
import mycric.entity.Team;
import mycric.repository.InningsRepository;
import mycric.repository.MatchRepository;
import mycric.repository.TeamRepository;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/innings")
@CrossOrigin(origins = {
                "http://localhost:5173",
                "http://localhost:5174"
})
public class InningsController {

        private final InningsRepository inningsRepository;
        private final MatchRepository matchRepository;
        private final TeamRepository teamRepository;

        public InningsController(
                        InningsRepository inningsRepository,
                        MatchRepository matchRepository,
                        TeamRepository teamRepository) {

                this.inningsRepository = inningsRepository;
                this.matchRepository = matchRepository;
                this.teamRepository = teamRepository;
        }

        // =========================================================
        // GET ALL INNINGS
        // =========================================================

        @GetMapping
        public ResponseEntity<List<Innings>> getAllInnings() {

                return ResponseEntity.ok(
                                inningsRepository.findAll());
        }

        // =========================================================
        // GET INNINGS BY ID
        // =========================================================

        @GetMapping("/{id}")
        public ResponseEntity<?> getInningsById(
                        @PathVariable Long id) {

                return inningsRepository.findById(id)
                                .map(ResponseEntity::ok)
                                .orElseGet(() -> ResponseEntity.notFound().build());
        }

        // =========================================================
        // GET INNINGS BY MATCH
        // =========================================================

        @GetMapping("/match/{matchId}")
        public ResponseEntity<?> getInningsByMatch(
                        @PathVariable Long matchId) {

                if (!matchRepository.existsById(matchId)) {
                        return ResponseEntity
                                        .status(HttpStatus.NOT_FOUND)
                                        .body("Match not found: " + matchId);
                }

                List<Innings> inningsList = inningsRepository.findByMatch_IdOrderByInningsNumberAsc(
                                matchId);

                return ResponseEntity.ok(inningsList);
        }

        // =========================================================
        // GET CURRENT INNINGS
        // =========================================================

        @GetMapping("/current/{matchId}")
        public ResponseEntity<?> getCurrentInnings(
                        @PathVariable Long matchId) {

                if (!matchRepository.existsById(matchId)) {
                        return ResponseEntity
                                        .status(HttpStatus.NOT_FOUND)
                                        .body("Match not found: " + matchId);
                }

                List<Innings> inningsList = inningsRepository.findByMatch_IdOrderByInningsNumberAsc(
                                matchId);

                if (inningsList.isEmpty()) {
                        return ResponseEntity
                                        .status(HttpStatus.NOT_FOUND)
                                        .body("No innings found for this match");
                }

                // Find the latest LIVE innings.
                Innings currentInnings = inningsList.stream()
                                .filter(innings -> "LIVE".equalsIgnoreCase(innings.getStatus()))
                                .max(Comparator.comparing(
                                                Innings::getInningsNumber))
                                .orElse(null);

                // If no innings is LIVE, return the latest innings.
                if (currentInnings == null) {
                        currentInnings = inningsList.get(
                                        inningsList.size() - 1);
                }

                return ResponseEntity.ok(currentInnings);
        }

        // =========================================================
        // CREATE INNINGS
        // =========================================================

        @PostMapping
        public ResponseEntity<?> createInnings(
                        @RequestBody InningsRequest request) {

                try {

                        // -------------------------------------------------
                        // VALIDATION
                        // -------------------------------------------------

                        if (request == null) {
                                return ResponseEntity.badRequest()
                                                .body("Request body is required");
                        }

                        if (request.getMatchId() == null) {
                                return ResponseEntity.badRequest()
                                                .body("matchId is required");
                        }

                        if (request.getBattingTeamId() == null) {
                                return ResponseEntity.badRequest()
                                                .body("battingTeamId is required");
                        }

                        if (request.getBowlingTeamId() == null) {
                                return ResponseEntity.badRequest()
                                                .body("bowlingTeamId is required");
                        }

                        if (request.getBattingTeamId().equals(
                                        request.getBowlingTeamId())) {

                                return ResponseEntity.badRequest()
                                                .body("Batting team and bowling team cannot be the same");
                        }

                        // -------------------------------------------------
                        // FIND MATCH
                        // -------------------------------------------------

                        Match match = matchRepository.findById(
                                        request.getMatchId()).orElse(null);

                        if (match == null) {
                                return ResponseEntity.badRequest()
                                                .body("Match not found");
                        }

                        if (match.getTeamA() == null ||
                                        match.getTeamB() == null) {

                                return ResponseEntity.badRequest()
                                                .body("Both teams must be assigned to the match");
                        }

                        // -------------------------------------------------
                        // FIND BATTING TEAM
                        // -------------------------------------------------

                        Team battingTeam = teamRepository.findById(
                                        request.getBattingTeamId()).orElse(null);

                        if (battingTeam == null) {
                                return ResponseEntity.badRequest()
                                                .body("Batting team not found");
                        }

                        // -------------------------------------------------
                        // FIND BOWLING TEAM
                        // -------------------------------------------------

                        Team bowlingTeam = teamRepository.findById(
                                        request.getBowlingTeamId()).orElse(null);

                        if (bowlingTeam == null) {
                                return ResponseEntity.badRequest()
                                                .body("Bowling team not found");
                        }

                        // -------------------------------------------------
                        // VERIFY TEAMS BELONG TO MATCH
                        // -------------------------------------------------

                        Long teamAId = match.getTeamA().getId();
                        Long teamBId = match.getTeamB().getId();

                        Long battingTeamId = battingTeam.getId();
                        Long bowlingTeamId = bowlingTeam.getId();

                        boolean validPair = (battingTeamId.equals(teamAId)
                                        && bowlingTeamId.equals(teamBId))
                                        ||
                                        (battingTeamId.equals(teamBId)
                                                        && bowlingTeamId.equals(teamAId));

                        if (!validPair) {
                                return ResponseEntity.badRequest()
                                                .body("Selected teams must belong to this match");
                        }

                        // -------------------------------------------------
                        // INNINGS NUMBER
                        // -------------------------------------------------

                        int inningsNumber = request.getInningsNumber() != null
                                        ? request.getInningsNumber()
                                        : 1;

                        if (inningsNumber < 1) {
                                return ResponseEntity.badRequest()
                                                .body("Innings number must be at least 1");
                        }

                        // -------------------------------------------------
                        // SUPER OVER GUARD (innings 3+)
                        // Innings 3 only when innings 1 and 2 ended level;
                        // later pairs only when the previous super over was level.
                        // -------------------------------------------------

                        if (inningsNumber >= 3) {
                                String superOverError = validateSuperOverInnings(
                                                request.getMatchId(),
                                                inningsNumber);
                                if (superOverError != null) {
                                        return ResponseEntity.badRequest()
                                                        .body(superOverError);
                                }
                        }

                        // -------------------------------------------------
                        // PREVENT DUPLICATE INNINGS
                        // -------------------------------------------------

                        if (inningsRepository
                                        .findByMatch_IdAndInningsNumber(
                                                        request.getMatchId(),
                                                        inningsNumber)
                                        .isPresent()) {

                                return ResponseEntity.badRequest()
                                                .body("Innings " + inningsNumber
                                                                + " already exists for this match");
                        }

                        // -------------------------------------------------
                        // CREATE INNINGS
                        // -------------------------------------------------

                        Innings innings = new Innings();

                        innings.setMatch(match);
                        innings.setBattingTeam(battingTeam);
                        innings.setBowlingTeam(bowlingTeam);

                        innings.setInningsNumber(inningsNumber);

                        innings.setBalls(0);
                        innings.setOvers(0);
                        innings.setRuns(0);
                        innings.setWickets(0);

                        innings.setTarget(
                                        request.getTarget() != null
                                                        ? request.getTarget()
                                                        : 0);

                        innings.setStatus("LIVE");

                        Innings saved = inningsRepository.saveAndFlush(innings);

                        return ResponseEntity
                                        .status(HttpStatus.CREATED)
                                        .body(saved);

                } catch (Exception e) {

                        e.printStackTrace();

                        return ResponseEntity
                                        .status(HttpStatus.INTERNAL_SERVER_ERROR)
                                        .body("Failed to create innings: " + e.getMessage());
                }
        }

        // =========================================================
        // UPDATE SCORE
        // =========================================================

        @PutMapping("/{id}/score")
        public ResponseEntity<?> updateScore(
                        @PathVariable Long id,
                        @RequestBody ScoreUpdateRequest request) {

                try {

                        Innings innings = inningsRepository.findById(id)
                                        .orElse(null);

                        if (innings == null) {
                                return ResponseEntity.notFound().build();
                        }

                        if (request == null) {
                                return ResponseEntity.badRequest()
                                                .body("Score update request is required");
                        }

                        // -------------------------------------------------
                        // CURRENT VALUES
                        // -------------------------------------------------

                        int currentRuns = innings.getRuns() != null
                                        ? innings.getRuns()
                                        : 0;

                        int currentWickets = innings.getWickets() != null
                                        ? innings.getWickets()
                                        : 0;

                        int currentBalls = innings.getBalls() != null
                                        ? innings.getBalls()
                                        : 0;

                        // -------------------------------------------------
                        // NEW VALUES
                        // -------------------------------------------------

                        int addedRuns = request.getRuns() != null
                                        ? request.getRuns()
                                        : 0;

                        int addedWickets = request.getWickets() != null
                                        ? request.getWickets()
                                        : 0;

                        boolean legalBall = Boolean.TRUE.equals(
                                        request.getLegalBall());

                        // -------------------------------------------------
                        // UPDATE RUNS
                        // -------------------------------------------------

                        int newRuns = currentRuns + addedRuns;

                        innings.setRuns(newRuns);

                        // -------------------------------------------------
                        // UPDATE WICKETS
                        // -------------------------------------------------

                        int newWickets = currentWickets + addedWickets;

                        innings.setWickets(newWickets);

                        // -------------------------------------------------
                        // UPDATE BALLS
                        // -------------------------------------------------

                        int newBalls = currentBalls;

                        if (legalBall) {
                                newBalls++;
                        }

                        innings.setBalls(newBalls);

                        // -------------------------------------------------
                        // COMPLETED OVERS
                        // -------------------------------------------------

                        int completedOvers = newBalls / 6;

                        innings.setOvers(completedOvers);

                        // -------------------------------------------------
                        // CHECK INNINGS END
                        // -------------------------------------------------

                        Integer target = innings.getTarget();

                        // Super over: 1 over (6 legal balls) and 2 wickets maximum.
                        boolean superOver = isSuperOverInnings(innings);
                        int maxWickets = superOver ? SUPER_OVER_MAX_WICKETS : 10;

                        if (target != null &&
                                        target > 0 &&
                                        newRuns >= target) {

                                innings.setStatus("COMPLETED");

                        } else if (newWickets >= maxWickets) {

                                innings.setStatus("COMPLETED");

                        } else if (superOver &&
                                        newBalls >= SUPER_OVER_MAX_BALLS) {

                                innings.setStatus("COMPLETED");

                        } else {

                                innings.setStatus("LIVE");
                        }

                        // -------------------------------------------------
                        // SAVE
                        // -------------------------------------------------

                        Innings updated = inningsRepository.saveAndFlush(innings);

                        return ResponseEntity.ok(updated);

                } catch (Exception e) {

                        e.printStackTrace();

                        return ResponseEntity
                                        .status(HttpStatus.INTERNAL_SERVER_ERROR)
                                        .body("Score update failed: " + e.getMessage());
                }
        }

        // =========================================================
        // COMPLETE INNINGS
        // =========================================================

        @PutMapping("/{id}/complete")
        public ResponseEntity<?> completeInnings(
                        @PathVariable Long id) {

                Innings innings = inningsRepository.findById(id)
                                .orElse(null);

                if (innings == null) {
                        return ResponseEntity.notFound().build();
                }

                innings.setStatus("COMPLETED");

                return ResponseEntity.ok(
                                inningsRepository.saveAndFlush(innings));
        }

        // =========================================================
        // DELETE INNINGS
        // =========================================================

        @DeleteMapping("/{id}")
        public ResponseEntity<?> deleteInnings(
                        @PathVariable Long id) {

                if (!inningsRepository.existsById(id)) {
                        return ResponseEntity.notFound().build();
                }

                inningsRepository.deleteById(id);

                return ResponseEntity.ok(
                                "Innings deleted successfully");
        }

        // =========================================================
        // SUPER OVER HELPERS
        // =========================================================

        private static final int SUPER_OVER_MAX_WICKETS = 2;
        private static final int SUPER_OVER_MAX_BALLS = 6;

        private boolean isSuperOverInnings(Innings innings) {
                return innings.getInningsNumber() != null
                                && innings.getInningsNumber() >= 3;
        }

        /**
         * Returns an error message, or null when the super over innings may be created.
         */
        private String validateSuperOverInnings(Long matchId, int inningsNumber) {

                Innings previous = inningsRepository
                                .findByMatch_IdAndInningsNumber(matchId, inningsNumber - 1)
                                .orElse(null);

                if (previous == null) {
                        return "Innings " + (inningsNumber - 1)
                                        + " must exist before innings " + inningsNumber;
                }

                // First innings of a pair (3, 5, 7 ...): the previous pair must be level.
                if (inningsNumber % 2 == 1) {
                        Innings earlier = inningsRepository
                                        .findByMatch_IdAndInningsNumber(matchId, inningsNumber - 2)
                                        .orElse(null);

                        if (earlier == null
                                        || earlier.getRuns() == null
                                        || previous.getRuns() == null) {
                                return "Previous innings are missing, cannot start Super Over";
                        }

                        if (!earlier.getRuns().equals(previous.getRuns())) {
                                return "Super Over is only allowed when the scores are level";
                        }
                }

                return null;
        }
}
