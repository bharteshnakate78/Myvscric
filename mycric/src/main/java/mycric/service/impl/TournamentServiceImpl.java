
package mycric.service.impl;

import mycric.entity.Tournament;
import mycric.repository.TournamentRepository;
import mycric.repository.TeamRepository;
import mycric.repository.MatchRepository;
import mycric.repository.InningsRepository;
import mycric.repository.ScoreRepository;
import mycric.service.TournamentService;
import mycric.service.TournamentAccessService;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class TournamentServiceImpl implements TournamentService {

        private final TournamentRepository tournamentRepository;
        private final TeamRepository teamRepository;
        private final MatchRepository matchRepository;
        private final InningsRepository inningsRepository;
        private final ScoreRepository scoreRepository;
        private final TournamentAccessService tournamentAccessService;

        public TournamentServiceImpl(
                        TournamentRepository tournamentRepository,
                        TeamRepository teamRepository,
                        MatchRepository matchRepository,
                        InningsRepository inningsRepository,
                        ScoreRepository scoreRepository,
                        TournamentAccessService tournamentAccessService) {

                this.tournamentRepository = tournamentRepository;
                this.teamRepository = teamRepository;
                this.matchRepository = matchRepository;
                this.inningsRepository = inningsRepository;
                this.scoreRepository = scoreRepository;
                this.tournamentAccessService = tournamentAccessService;
        }

        // =========================================================
        // CREATE - ADMIN ONLY
        // =========================================================

        @Override
        public Tournament saveTournament(Tournament tournament) {

                tournamentAccessService.assertAdmin();

                if (tournament == null) {
                        throw new IllegalArgumentException(
                                        "Tournament data cannot be null");
                }

                if (tournament.getTournamentName() == null ||
                                tournament.getTournamentName().trim().isEmpty()) {

                        throw new IllegalArgumentException(
                                        "Tournament name is required");
                }

                tournament.setTournamentName(
                                tournament.getTournamentName().trim());

                if (tournament.getShortName() != null) {
                        tournament.setShortName(
                                        tournament.getShortName().trim());
                }

                if (tournament.getFormat() != null) {
                        tournament.setFormat(
                                        tournament.getFormat().trim().toUpperCase());
                }

                if (tournament.getLocation() != null) {
                        tournament.setLocation(
                                        tournament.getLocation().trim());
                }

                if (tournament.getOrganizer() != null) {
                        tournament.setOrganizer(
                                        tournament.getOrganizer().trim());
                }

                if (tournament.getDescription() != null) {
                        tournament.setDescription(
                                        tournament.getDescription().trim());
                }

                if (tournament.getStatus() == null ||
                                tournament.getStatus().trim().isEmpty()) {

                        tournament.setStatus("UPCOMING");

                } else {
                        tournament.setStatus(
                                        tournament.getStatus().trim().toUpperCase());
                }

                validateDates(tournament);

                // CREATE MUST ALWAYS INSERT
                tournament.setId(null);

                Tournament savedTournament = tournamentRepository.save(tournament);

                tournamentRepository.flush();

                System.out.println("========================================");
                System.out.println("TOURNAMENT SAVED SUCCESSFULLY");
                System.out.println("ID        : " + savedTournament.getId());
                System.out.println("NAME      : " + savedTournament.getTournamentName());
                System.out.println("SHORT NAME: " + savedTournament.getShortName());
                System.out.println("FORMAT    : " + savedTournament.getFormat());
                System.out.println("LOCATION  : " + savedTournament.getLocation());
                System.out.println("START DATE: " + savedTournament.getStartDate());
                System.out.println("END DATE  : " + savedTournament.getEndDate());
                System.out.println("STATUS    : " + savedTournament.getStatus());
                System.out.println("ORGANIZER : " + savedTournament.getOrganizer());
                System.out.println("========================================");

                return savedTournament;
        }

        // =========================================================
        // GET ALL
        // ADMIN -> ALL
        // ORGANIZER -> ASSIGNED ONLY
        // SCORER -> ASSIGNED ONLY
        // USER/GUEST -> PUBLIC ALL
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public List<Tournament> getAllTournaments() {

                if (tournamentAccessService.shouldRestrictToAssignedTournaments()) {

                        Set<Long> assignedIds = tournamentAccessService
                                        .getCurrentUserAssignedTournamentIds();

                        if (assignedIds == null || assignedIds.isEmpty()) {
                                return List.of();
                        }

                        return tournamentRepository.findAll()
                                        .stream()
                                        .filter(tournament -> tournament.getId() != null &&
                                                        assignedIds.contains(tournament.getId()))
                                        .collect(Collectors.toList());
                }

                return tournamentRepository.findAll();
        }

        // =========================================================
        // GET BY ID
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public Tournament getTournamentById(Long id) {

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Tournament ID cannot be null");
                }

                // ORGANIZER / SCORER must be assigned
                if (tournamentAccessService.shouldRestrictToAssignedTournaments()) {
                        tournamentAccessService.assertCanAccess(id);
                }

                return tournamentRepository.findById(id)
                                .orElseThrow(() -> new RuntimeException(
                                                "Tournament not found with id: " + id));
        }

        // =========================================================
        // UPDATE - ADMIN ONLY
        // =========================================================

        @Override
        public Tournament updateTournament(
                        Long id,
                        Tournament tournament) {

                tournamentAccessService.assertAdmin();

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Tournament ID cannot be null");
                }

                if (tournament == null) {
                        throw new IllegalArgumentException(
                                        "Tournament data cannot be null");
                }

                Tournament existingTournament = tournamentRepository.findById(id)
                                .orElseThrow(() -> new RuntimeException(
                                                "Tournament not found with id: " + id));

                if (tournament.getTournamentName() != null &&
                                !tournament.getTournamentName().trim().isEmpty()) {

                        existingTournament.setTournamentName(
                                        tournament.getTournamentName().trim());
                }

                if (tournament.getShortName() != null) {
                        existingTournament.setShortName(
                                        tournament.getShortName().trim());
                }

                if (tournament.getFormat() != null) {
                        existingTournament.setFormat(
                                        tournament.getFormat().trim().toUpperCase());
                }

                if (tournament.getLocation() != null) {
                        existingTournament.setLocation(
                                        tournament.getLocation().trim());
                }

                existingTournament.setStartDate(tournament.getStartDate());
                existingTournament.setEndDate(tournament.getEndDate());

                if (tournament.getStatus() != null &&
                                !tournament.getStatus().trim().isEmpty()) {

                        existingTournament.setStatus(
                                        tournament.getStatus().trim().toUpperCase());
                }

                if (tournament.getOrganizer() != null) {
                        existingTournament.setOrganizer(
                                        tournament.getOrganizer().trim());
                }

                if (tournament.getDescription() != null) {
                        existingTournament.setDescription(
                                        tournament.getDescription().trim());
                }

                validateDates(existingTournament);

                Tournament updatedTournament = tournamentRepository.save(existingTournament);

                tournamentRepository.flush();

                System.out.println(
                                "TOURNAMENT UPDATED SUCCESSFULLY: ID = "
                                                + updatedTournament.getId());

                return updatedTournament;
        }

        // =========================================================
        // DELETE - ADMIN ONLY
        // =========================================================

        @Override
        public void deleteTournament(Long id) {

                tournamentAccessService.assertAdmin();

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Tournament ID cannot be null");
                }

                Tournament tournament = tournamentRepository.findById(id)
                                .orElseThrow(() -> new RuntimeException(
                                                "Tournament not found with id: " + id));

                // Delete related matches and their innings/scores
                for (var match : matchRepository.findByTournamentId(id)) {

                        Long matchId = match.getId();

                        inningsRepository
                                        .findByMatch_IdOrderByInningsNumberAsc(matchId)
                                        .forEach(inningsRepository::delete);

                        scoreRepository.findByMatchId(matchId)
                                        .ifPresent(scoreRepository::delete);

                        matchRepository.delete(match);
                }

                // Delete tournament teams
                for (var team : teamRepository.findByTournamentId(id)) {
                        teamRepository.delete(team);
                }

                tournamentRepository.delete(tournament);
                tournamentRepository.flush();

                System.out.println(
                                "TOURNAMENT DELETED SUCCESSFULLY: ID = " + id);
        }

        // =========================================================
        // DATE VALIDATION
        // =========================================================

        private void validateDates(Tournament tournament) {

                if (tournament.getStartDate() != null &&
                                tournament.getEndDate() != null &&
                                tournament.getEndDate()
                                                .isBefore(tournament.getStartDate())) {

                        throw new IllegalArgumentException(
                                        "End date cannot be before start date");
                }
        }
}
