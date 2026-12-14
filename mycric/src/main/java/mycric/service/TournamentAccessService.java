
package mycric.service;

import mycric.entity.Role;
import mycric.entity.Tournament;
import mycric.entity.User;
import mycric.repository.TournamentRepository;
import mycric.repository.UserRepository;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class TournamentAccessService {

    private final UserRepository userRepository;
    private final TournamentRepository tournamentRepository;

    public TournamentAccessService(
            UserRepository userRepository,
            TournamentRepository tournamentRepository) {
        this.userRepository = userRepository;
        this.tournamentRepository = tournamentRepository;
    }

    public boolean isAuthenticatedUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();

        return auth != null
                && auth.isAuthenticated()
                && auth.getPrincipal() != null
                && !"anonymousUser".equals(
                        String.valueOf(auth.getPrincipal()));
    }

    public User currentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();

        if (auth == null
                || !auth.isAuthenticated()
                || auth.getPrincipal() == null
                || "anonymousUser".equals(
                        String.valueOf(auth.getPrincipal()))) {
            throw new AccessDeniedException("Authentication required");
        }

        return userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("User not found"));
    }

    /*
     * ADMIN, USER and anonymous requests are not
     * restricted by tournament assignment.
     */
    public boolean shouldRestrictToAssignedTournaments() {
        if (!isAuthenticatedUser()) {
            return false;
        }

        Role role = currentUser().getRole();

        return role == Role.ORGANIZER || role == Role.SCORER;
    }

    public Set<Long> getCurrentUserAssignedTournamentIds() {
        User user = currentUser();

        if (user.getRole() == Role.ADMIN) {
            return tournamentRepository.findAll()
                    .stream()
                    .map(Tournament::getId)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toSet());
        }

        if (user.getRole() != Role.ORGANIZER
                && user.getRole() != Role.SCORER) {
            return Set.of();
        }

        if (user.getAssignedTournaments() == null) {
            return Set.of();
        }

        return user.getAssignedTournaments()
                .stream()
                .map(Tournament::getId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }

    public boolean isAssignedToTournament(Long tournamentId) {
        if (tournamentId == null) {
            return false;
        }

        User user = currentUser();

        if (user.getRole() == Role.ADMIN) {
            return true;
        }

        if (user.getRole() != Role.ORGANIZER
                && user.getRole() != Role.SCORER) {
            return false;
        }

        return user.getAssignedTournaments() != null
                && user.getAssignedTournaments()
                        .stream()
                        .anyMatch(t -> Objects.equals(t.getId(), tournamentId));
    }

    /*
     * Only ADMIN can create, update or delete
     * tournament master details.
     */
    public void assertAdmin() {
        User user = currentUser();

        if (user.getRole() != Role.ADMIN) {
            throw new AccessDeniedException(
                    "Only ADMIN can manage tournament details");
        }
    }

    public void assertCanAccess(Long tournamentId) {
        if (tournamentId == null) {
            throw new AccessDeniedException("Tournament ID is required");
        }

        User user = currentUser();

        if (user.getRole() == Role.ADMIN) {
            return;
        }

        if (user.getRole() != Role.ORGANIZER
                && user.getRole() != Role.SCORER) {
            throw new AccessDeniedException(
                    "You do not have permission to access this tournament");
        }

        if (!isAssignedToTournament(tournamentId)) {
            throw new AccessDeniedException(
                    "You are not assigned to this tournament");
        }
    }

    public void assertCanManage(Long tournamentId) {
        User user = currentUser();

        if (user.getRole() == Role.ADMIN) {
            return;
        }

        if (user.getRole() != Role.ORGANIZER) {
            throw new AccessDeniedException(
                    "Only ADMIN or assigned ORGANIZER can manage this data");
        }

        assertCanAccess(tournamentId);
    }

    public void assertCanScore(Long tournamentId) {
        User user = currentUser();

        if (user.getRole() == Role.ADMIN) {
            return;
        }

        if (user.getRole() != Role.ORGANIZER
                && user.getRole() != Role.SCORER) {
            throw new AccessDeniedException(
                    "You do not have permission to score this match");
        }

        assertCanAccess(tournamentId);
    }

    public Tournament getAccessibleTournament(Long tournamentId) {
        assertCanAccess(tournamentId);

        return tournamentRepository.findById(tournamentId)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Tournament not found"));
    }
}
