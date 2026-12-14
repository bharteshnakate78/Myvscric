package mycric.controller;

import mycric.dto.ScoreRequest;
import mycric.entity.Score;
import mycric.entity.MatchBallRecord;
import mycric.service.ScoreService;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/scores")
public class ScoreController {

        @Autowired
        private ScoreService scoreService;

        // =========================================================
        // CREATE SCORE
        // =========================================================

        @PostMapping
        public ResponseEntity<Score> saveScore(
                        @RequestBody Score score) {

                return ResponseEntity.ok(
                                scoreService.saveScore(score));
        }

        // =========================================================
        // GET ALL
        // =========================================================

        @GetMapping
        public ResponseEntity<List<Score>> getAllScores() {

                return ResponseEntity.ok(
                                scoreService.getAllScores());
        }

        // =========================================================
        // GET SCORE BY MATCH
        // =========================================================

        @GetMapping("/match/{id}")
        public ResponseEntity<Score> getScoreByMatch(
                        @PathVariable Long id) {

                Optional<Score> score = scoreService.getScoreByMatch(id);

                return score
                                .map(ResponseEntity::ok)
                                .orElseGet(() -> ResponseEntity
                                                .status(HttpStatus.NOT_FOUND)
                                                .build());
        }

        // =========================================================
        // SAVED DELIVERY HISTORY FOR A MATCH
        // =========================================================

        @GetMapping("/match/{matchId}/history")
        public ResponseEntity<List<MatchBallRecord>> getBallHistory(
                        @PathVariable Long matchId) {
                return ResponseEntity.ok(scoreService.getBallHistory(matchId));
        }

        // =========================================================
        // CREATE SCORE FOR MATCH
        // =========================================================

        @PostMapping("/match/{matchId}")
        public ResponseEntity<Score> createScore(
                        @PathVariable Long matchId,
                        @RequestBody ScoreRequest request) {

                request.setMatchId(matchId);

                return ResponseEntity.ok(
                                scoreService.createScore(
                                                matchId,
                                                request));
        }

        // =========================================================
        // SAVE ACTIVE BATTERS AND BOWLER
        // =========================================================
        // This endpoint deliberately updates only player names. It does not
        // reset runs, wickets, overs or delivery history.

        // @PutMapping("/match/{matchId}/active-players")
        // public ResponseEntity<Score> updateActivePlayers(
        // @PathVariable Long matchId,
        // @RequestBody ScoreRequest request) {

        // request.setMatchId(matchId);
        // return ResponseEntity.ok(scoreService.createScore(matchId, request));
        // }
        @PutMapping("/match/{matchId}/active-players")
        public ResponseEntity<Score> updateActivePlayers(
                        @PathVariable Long matchId,
                        @RequestBody ScoreRequest request) {

                return ResponseEntity.ok(
                                scoreService.updateActivePlayers(matchId, request));
        }

        // =========================================================
        // UPDATE SCORE
        // =========================================================

        @PutMapping("/{scoreId}")
        public ResponseEntity<Score> updateScore(
                        @PathVariable Long scoreId,
                        @RequestBody ScoreRequest request) {

                return ResponseEntity.ok(
                                scoreService.updateScore(
                                                scoreId,
                                                request));
        }

        // =========================================================
        // RECORD BALL
        // =========================================================

        @PostMapping("/ball")
        public ResponseEntity<Score> recordBall(
                        @RequestBody ScoreRequest request) {

                return ResponseEntity.ok(
                                scoreService.recordBall(request));
        }

        // =========================================================
        // UNDO
        // =========================================================

        @PostMapping("/match/{matchId}/undo")
        public ResponseEntity<Score> undoLastBall(
                        @PathVariable Long matchId) {

                return ResponseEntity.ok(
                                scoreService.undoLastBall(matchId));
        }

        // =========================================================
        // START NEW INNINGS
        // =========================================================

        @PostMapping("/match/{matchId}/start-innings")
        public ResponseEntity<Score> startInnings(
                        @PathVariable Long matchId) {

                return ResponseEntity.ok(
                                scoreService.resetForNewInnings(
                                                matchId));
        }

        // =========================================================
        // DELETE
        // =========================================================

        @DeleteMapping("/{scoreId}")
        public ResponseEntity<Void> deleteScore(
                        @PathVariable Long scoreId) {

                scoreService.deleteScore(scoreId);

                return ResponseEntity.noContent().build();
        }

        // =========================================================
        // RESET
        // =========================================================

        @PostMapping("/{scoreId}/reset")
        public ResponseEntity<Score> resetScore(
                        @PathVariable Long scoreId) {

                return ResponseEntity.ok(
                                scoreService.resetScore(scoreId));
        }
}