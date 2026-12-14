
package mycric.service.impl;

import mycric.entity.Player;
import mycric.entity.Team;

import mycric.repository.PlayerRepository;
import mycric.repository.TeamRepository;

import mycric.service.PlayerService;
import mycric.service.TournamentAccessService;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Set;

@Service
@Transactional
public class PlayerServiceImpl implements PlayerService {

    private final PlayerRepository players;
    private final TeamRepository teams;
    private final TournamentAccessService tournamentAccessService;

    public PlayerServiceImpl(
            PlayerRepository players,
            TeamRepository teams,
            TournamentAccessService tournamentAccessService) {

        this.players = players;
        this.teams = teams;
        this.tournamentAccessService = tournamentAccessService;
    }

    // =====================================================
    // CREATE PLAYER
    // ADMIN / ASSIGNED ORGANIZER ONLY
    // =====================================================

    @Override
    public Player savePlayer(Player player) {

        validate(player);

        player.setId(null);

        resolveTeam(player);

        // ORGANIZER must create player inside assigned tournament.
        // SCORER / USER / anonymous cannot create players.
        assertCanManagePlayerTeam(player.getTeam());

        return players.save(player);
    }

    // =====================================================
    // GET ALL PLAYERS
    // ORGANIZER / SCORER -> ASSIGNED TOURNAMENTS ONLY
    // ADMIN / USER / GUEST -> PUBLIC ALL
    // =====================================================

    @Override
    @Transactional(readOnly = true)
    public List<Player> getAllPlayers() {

        List<Player> allPlayers = players.findAll();

        if (!tournamentAccessService
                .shouldRestrictToAssignedTournaments()) {

            return allPlayers;
        }

        Set<Long> assignedTournamentIds = tournamentAccessService
                .getCurrentUserAssignedTournamentIds();

        if (assignedTournamentIds == null ||
                assignedTournamentIds.isEmpty()) {

            return List.of();
        }

        return allPlayers.stream()
                .filter(player -> player.getTeam() != null &&
                        player.getTeam().getTournament() != null &&
                        player.getTeam().getTournament().getId() != null &&
                        assignedTournamentIds.contains(
                                player.getTeam().getTournament().getId()))
                .toList();
    }

    // =====================================================
    // GET PLAYER BY ID
    // =====================================================

    @Override
    @Transactional(readOnly = true)
    public Player getPlayerById(Long id) {

        if (id == null) {
            throw new IllegalArgumentException(
                    "Player ID cannot be null");
        }

        Player player = players.findById(id)
                .orElseThrow(() -> new RuntimeException("Player not found: " + id));

        assertCanReadPlayer(player);

        return player;
    }

    // =====================================================
    // GET PLAYERS BY TEAM
    // =====================================================

    @Override
    @Transactional(readOnly = true)
    public List<Player> getPlayersByTeam(Long teamId) {

        if (teamId == null) {
            throw new IllegalArgumentException(
                    "Team ID cannot be null");
        }

        if (tournamentAccessService
                .shouldRestrictToAssignedTournaments()) {

            Team team = teams.findById(teamId)
                    .orElseThrow(() -> new RuntimeException(
                            "Team not found: " + teamId));

            if (team.getTournament() == null ||
                    team.getTournament().getId() == null) {

                throw new AccessDeniedException(
                        "Team is not assigned to an accessible tournament");
            }

            tournamentAccessService.assertCanAccess(
                    team.getTournament().getId());
        }

        return players.findByTeamId(teamId);
    }

    // =====================================================
    // UPDATE PLAYER
    // ADMIN / ASSIGNED ORGANIZER ONLY
    // =====================================================

    @Override
    public Player updatePlayer(Long id, Player input) {

        if (id == null) {
            throw new IllegalArgumentException(
                    "Player ID cannot be null");
        }

        validate(input);

        Player existingPlayer = players.findById(id)
                .orElseThrow(() -> new RuntimeException("Player not found: " + id));

        // Check permission for existing player's tournament.
        assertCanManagePlayerTeam(existingPlayer.getTeam());

        // Resolve and validate new team if supplied.
        if (input.getTeam() != null) {

            resolveTeam(input);

            // Prevent moving player into an unassigned tournament.
            assertCanManagePlayerTeam(input.getTeam());

            existingPlayer.setTeam(input.getTeam());
        }

        existingPlayer.setPlayerName(input.getPlayerName());
        existingPlayer.setAge(input.getAge());
        existingPlayer.setRole(input.getRole());
        existingPlayer.setBattingStyle(input.getBattingStyle());
        existingPlayer.setBowlingStyle(input.getBowlingStyle());
        existingPlayer.setNationality(input.getNationality());
        existingPlayer.setCity(input.getCity());
        existingPlayer.setMatches(input.getMatches());
        existingPlayer.setRuns(input.getRuns());
        existingPlayer.setWickets(input.getWickets());

        existingPlayer.setStatus(
                input.getStatus() == null
                        ? "ACTIVE"
                        : input.getStatus().trim().toUpperCase());

        return players.save(existingPlayer);
    }

    // =====================================================
    // DELETE PLAYER
    // ADMIN / ASSIGNED ORGANIZER ONLY
    // =====================================================

    @Override
    public void deletePlayer(Long id) {

        if (id == null) {
            throw new IllegalArgumentException(
                    "Player ID cannot be null");
        }

        Player player = players.findById(id)
                .orElseThrow(() -> new RuntimeException("Player not found: " + id));

        assertCanManagePlayerTeam(player.getTeam());

        players.delete(player);
    }

    // =====================================================
    // READ ACCESS CHECK
    // =====================================================

    private void assertCanReadPlayer(Player player) {

        if (!tournamentAccessService
                .shouldRestrictToAssignedTournaments()) {
            return;
        }

        if (player.getTeam() == null ||
                player.getTeam().getTournament() == null ||
                player.getTeam().getTournament().getId() == null) {

            throw new AccessDeniedException(
                    "Player is not assigned to an accessible tournament");
        }

        tournamentAccessService.assertCanAccess(
                player.getTeam().getTournament().getId());
    }

    // =====================================================
    // MANAGE ACCESS CHECK
    // ADMIN / ASSIGNED ORGANIZER ONLY
    // =====================================================

    private void assertCanManagePlayerTeam(Team team) {

        if (team == null ||
                team.getTournament() == null ||
                team.getTournament().getId() == null) {

            throw new IllegalArgumentException(
                    "Player must be assigned to a valid tournament team");
        }

        tournamentAccessService.assertCanManage(
                team.getTournament().getId());
    }

    // =====================================================
    // VALIDATION
    // =====================================================

    private void validate(Player player) {

        if (player == null ||
                player.getPlayerName() == null ||
                player.getPlayerName().trim().isEmpty()) {

            throw new IllegalArgumentException(
                    "Player name is required");
        }

        player.setPlayerName(
                player.getPlayerName().trim());
    }

    // =====================================================
    // RESOLVE TEAM
    // =====================================================

    private void resolveTeam(Player player) {

        if (player.getTeam() != null &&
                player.getTeam().getId() != null) {

            Long teamId = player.getTeam().getId();

            Team team = teams.findById(teamId)
                    .orElseThrow(() -> new RuntimeException(
                            "Team not found: " + teamId));

            player.setTeam(team);
        }
    }
}
