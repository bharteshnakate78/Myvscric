
package mycric.service.impl;

import mycric.dto.TeamRequest;
import mycric.dto.TeamResponse;
import mycric.entity.Team;
import mycric.entity.Tournament;
import mycric.repository.TeamRepository;
import mycric.repository.TournamentRepository;
import mycric.repository.MatchRepository;
import mycric.repository.InningsRepository;
import mycric.repository.ScoreRepository;
import mycric.service.TeamService;
import mycric.service.TournamentAccessService;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class TeamServiceImpl implements TeamService {

        private final TeamRepository teamRepository;
        private final TournamentRepository tournamentRepository;
        private final MatchRepository matchRepository;
        private final InningsRepository inningsRepository;
        private final ScoreRepository scoreRepository;
        private final TournamentAccessService tournamentAccessService;

        public TeamServiceImpl(
                        TeamRepository teamRepository,
                        TournamentRepository tournamentRepository,
                        MatchRepository matchRepository,
                        InningsRepository inningsRepository,
                        ScoreRepository scoreRepository,
                        TournamentAccessService tournamentAccessService) {

                this.teamRepository = teamRepository;
                this.tournamentRepository = tournamentRepository;
                this.matchRepository = matchRepository;
                this.inningsRepository = inningsRepository;
                this.scoreRepository = scoreRepository;
                this.tournamentAccessService = tournamentAccessService;
        }

        // =========================================================
        // CREATE TEAM - ADMIN / ASSIGNED ORGANIZER
        // =========================================================

        @Override
        public TeamResponse saveTeam(TeamRequest request) {

                if (request == null) {
                        throw new IllegalArgumentException(
                                        "Team request cannot be null");
                }

                if (request.getTeamName() == null ||
                                request.getTeamName().trim().isEmpty()) {

                        throw new IllegalArgumentException(
                                        "Team name is required");
                }

                if (request.getTournamentId() == null) {
                        throw new IllegalArgumentException(
                                        "Tournament ID is required");
                }

                Tournament tournament = tournamentRepository
                                .findById(request.getTournamentId())
                                .orElseThrow(() -> new RuntimeException(
                                                "Tournament not found with id: "
                                                                + request.getTournamentId()));

                // ADMIN can manage all; ORGANIZER only assigned tournament.
                // SCORER / USER / anonymous are denied.
                tournamentAccessService.assertCanManage(
                                tournament.getId());

                Team team = new Team();

                team.setTeamName(request.getTeamName().trim());
                team.setShortName(clean(request.getShortName()));
                team.setCaptain(clean(request.getCaptain()));
                team.setCoach(clean(request.getCoach()));
                team.setCity(clean(request.getCity()));
                team.setTournament(tournament);

                Team savedTeam = teamRepository.save(team);

                return convertToResponse(savedTeam);
        }

        // =========================================================
        // GET ALL TEAMS
        // ADMIN / USER / GUEST -> PUBLIC ALL
        // ORGANIZER / SCORER -> ASSIGNED ONLY
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public List<TeamResponse> getAllTeams() {

                List<Team> teams = teamRepository.findAllByOrderByTeamNameAsc();

                if (tournamentAccessService
                                .shouldRestrictToAssignedTournaments()) {

                        Set<Long> assignedIds = tournamentAccessService
                                        .getCurrentUserAssignedTournamentIds();

                        if (assignedIds == null || assignedIds.isEmpty()) {
                                return List.of();
                        }

                        return teams.stream()
                                        .filter(team -> team.getTournament() != null &&
                                                        team.getTournament().getId() != null &&
                                                        assignedIds.contains(
                                                                        team.getTournament().getId()))
                                        .map(this::convertToResponse)
                                        .toList();
                }

                return teams.stream()
                                .map(this::convertToResponse)
                                .toList();
        }

        // =========================================================
        // GET TEAM BY ID
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public TeamResponse getTeamById(Long id) {

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Team ID cannot be null");
                }

                Team team = teamRepository.findById(id)
                                .orElseThrow(() -> new RuntimeException(
                                                "Team not found with id: " + id));

                assertReadable(team);

                return convertToResponse(team);
        }

        // =========================================================
        // GET TEAMS BY TOURNAMENT
        // =========================================================

        @Override
        @Transactional(readOnly = true)
        public List<TeamResponse> getTeamsByTournament(
                        Long tournamentId) {

                if (tournamentId == null) {
                        throw new IllegalArgumentException(
                                        "Tournament ID cannot be null");
                }

                if (tournamentAccessService
                                .shouldRestrictToAssignedTournaments()) {

                        tournamentAccessService.assertCanAccess(tournamentId);
                }

                return teamRepository.findByTournamentId(tournamentId)
                                .stream()
                                .map(this::convertToResponse)
                                .toList();
        }

        // =========================================================
        // UPDATE TEAM - ADMIN / ASSIGNED ORGANIZER
        // =========================================================

        @Override
        public TeamResponse updateTeam(
                        Long id,
                        TeamRequest request) {

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Team ID cannot be null");
                }

                if (request == null) {
                        throw new IllegalArgumentException(
                                        "Team request cannot be null");
                }

                Team existingTeam = teamRepository.findById(id)
                                .orElseThrow(() -> new RuntimeException(
                                                "Team not found with id: " + id));

                // Verify access to the current team's tournament.
                if (existingTeam.getTournament() == null) {
                        throw new IllegalStateException(
                                        "Team is not assigned to a tournament");
                }

                tournamentAccessService.assertCanManage(
                                existingTeam.getTournament().getId());

                // Team name
                if (request.getTeamName() != null &&
                                !request.getTeamName().trim().isEmpty()) {

                        existingTeam.setTeamName(
                                        request.getTeamName().trim());
                }

                // Captain / short name
                if (request.getCaptain() != null) {

                        existingTeam.setShortName(
                                        clean(request.getShortName()));

                        existingTeam.setCaptain(
                                        clean(request.getCaptain()));
                }

                // Coach / city
                if (request.getCoach() != null) {

                        existingTeam.setCoach(
                                        clean(request.getCoach()));

                        existingTeam.setCity(
                                        clean(request.getCity()));
                }

                // Tournament change
                if (request.getTournamentId() != null) {

                        Tournament tournament = tournamentRepository
                                        .findById(request.getTournamentId())
                                        .orElseThrow(() -> new RuntimeException(
                                                        "Tournament not found with id: "
                                                                        + request.getTournamentId()));

                        // Also verify access to the destination tournament.
                        tournamentAccessService.assertCanManage(
                                        tournament.getId());

                        existingTeam.setTournament(tournament);
                }

                Team updatedTeam = teamRepository.save(existingTeam);

                return convertToResponse(updatedTeam);
        }

        // =========================================================
        // DELETE TEAM - ADMIN / ASSIGNED ORGANIZER
        // =========================================================

        @Override
        public void deleteTeam(Long id) {

                if (id == null) {
                        throw new IllegalArgumentException(
                                        "Team ID cannot be null");
                }

                Team team = teamRepository.findById(id)
                                .orElseThrow(() -> new RuntimeException(
                                                "Team not found with id: " + id));

                if (team.getTournament() == null) {
                        throw new IllegalStateException(
                                        "Team is not assigned to a tournament");
                }

                tournamentAccessService.assertCanManage(
                                team.getTournament().getId());

                // Delete related matches, innings and scores first.
                for (var match : matchRepository.findByTeamAIdOrTeamBId(id, id)) {

                        Long matchId = match.getId();

                        inningsRepository
                                        .findByMatch_IdOrderByInningsNumberAsc(matchId)
                                        .forEach(inningsRepository::delete);

                        scoreRepository.findByMatchId(matchId)
                                        .ifPresent(scoreRepository::delete);

                        matchRepository.delete(match);
                }

                teamRepository.delete(team);
        }

        // =========================================================
        // CHECK READ ACCESS
        // =========================================================

        private void assertReadable(Team team) {

                if (!tournamentAccessService
                                .shouldRestrictToAssignedTournaments()) {
                        return;
                }

                if (team.getTournament() == null ||
                                team.getTournament().getId() == null) {

                        throw new org.springframework.security.access.AccessDeniedException(
                                        "Team is not assigned to an accessible tournament");
                }

                tournamentAccessService.assertCanAccess(
                                team.getTournament().getId());
        }

        // =========================================================
        // ENTITY -> RESPONSE
        // =========================================================

        private TeamResponse convertToResponse(Team team) {

                TeamResponse response = new TeamResponse();

                response.setId(team.getId());
                response.setTeamName(team.getTeamName());
                response.setShortName(team.getShortName());
                response.setCaptain(team.getCaptain());
                response.setCoach(team.getCoach());
                response.setCity(team.getCity());

                if (team.getTournament() != null) {

                        response.setTournamentId(
                                        team.getTournament().getId());

                        response.setTournamentName(
                                        team.getTournament().getTournamentName());

                } else {

                        response.setTournamentId(null);
                        response.setTournamentName(null);
                }

                response.setPlayersCount(
                                team.getPlayers() == null
                                                ? 0
                                                : team.getPlayers().size());

                response.setMatches(0);
                response.setWins(0);
                response.setLosses(0);
                response.setStatus("ACTIVE");

                return response;
        }

        // =========================================================
        // CLEAN STRING
        // =========================================================

        private String clean(String value) {

                if (value == null) {
                        return null;
                }

                String result = value.trim();

                return result.isEmpty() ? null : result;
        }
}
