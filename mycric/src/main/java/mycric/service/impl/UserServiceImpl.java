
package mycric.service.impl;

import mycric.dto.UserRequest;
import mycric.dto.UserResponse;
import mycric.entity.Role;
import mycric.entity.Tournament;
import mycric.entity.User;
import mycric.repository.TournamentRepository;
import mycric.repository.UserRepository;
import mycric.service.UserService;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final TournamentRepository tournamentRepository;
    private final PasswordEncoder passwordEncoder;

    public UserServiceImpl(
            UserRepository userRepository,
            TournamentRepository tournamentRepository,
            PasswordEncoder passwordEncoder) {

        this.userRepository = userRepository;
        this.tournamentRepository = tournamentRepository;
        this.passwordEncoder = passwordEncoder;
    }

    // =====================================================
    // CREATE USER
    // =====================================================

    @Override
    public UserResponse createUser(UserRequest request) {

        validateNameAndEmail(request);

        String email = request.getEmail().trim().toLowerCase();

        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException(
                    "Email already exists");
        }

        if (request.getPassword() == null
                || request.getPassword().isBlank()) {
            throw new IllegalArgumentException(
                    "Password is required");
        }

        User user = new User();

        user.setName(request.getName().trim());
        user.setEmail(email);
        user.setPassword(
                passwordEncoder.encode(request.getPassword()));

        Role role = parseRole(request.getRole());
        user.setRole(role);

        String status = normalizeStatus(request.getStatus());
        user.setStatus(status);
        user.setEnabled("ACTIVE".equals(status));

        user.setAssignedTournaments(
                resolveAssignments(role, request.getTournamentIds()));

        return toResponse(userRepository.save(user));
    }

    // =====================================================
    // GET ALL USERS
    // =====================================================

    @Override
    @Transactional(readOnly = true)
    public List<UserResponse> getAllUsers() {

        return userRepository.findAll()
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    // =====================================================
    // GET USER BY ID
    // =====================================================

    @Override
    @Transactional(readOnly = true)
    public UserResponse getUserResponseById(Long id) {

        User user = findUser(id);

        return toResponse(user);
    }

    // =====================================================
    // GET USER BY EMAIL
    // =====================================================

    @Override
    @Transactional(readOnly = true)
    public UserResponse getUserResponseByEmail(String email) {

        User user = userRepository.findByEmail(
                email.trim().toLowerCase()).orElseThrow(() -> new IllegalArgumentException("User not found"));

        return toResponse(user);
    }

    // =====================================================
    // UPDATE USER
    // =====================================================

    @Override
    public UserResponse updateUser(
            Long id,
            UserRequest request) {

        User user = findUser(id);

        validateNameAndEmail(request);

        String email = request.getEmail().trim().toLowerCase();

        userRepository.findByEmail(email).ifPresent(existing -> {
            if (!existing.getId().equals(id)) {
                throw new IllegalArgumentException(
                        "Email already exists");
            }
        });

        user.setName(request.getName().trim());
        user.setEmail(email);

        Role role = parseRole(request.getRole());
        user.setRole(role);

        String status = normalizeStatus(request.getStatus());
        user.setStatus(status);
        user.setEnabled("ACTIVE".equals(status));

        // Update password only when a new password is provided.
        if (request.getPassword() != null
                && !request.getPassword().isBlank()) {

            user.setPassword(
                    passwordEncoder.encode(request.getPassword()));
        }

        // Replace tournament assignments.
        user.setAssignedTournaments(
                resolveAssignments(role, request.getTournamentIds()));

        return toResponse(userRepository.save(user));
    }

    // =====================================================
    // TOGGLE STATUS
    // =====================================================

    @Override
    public UserResponse toggleStatus(Long id) {

        User user = findUser(id);

        boolean currentlyEnabled = user.getEnabled() == null || user.getEnabled();

        boolean newEnabled = !currentlyEnabled;

        user.setEnabled(newEnabled);
        user.setStatus(newEnabled ? "ACTIVE" : "INACTIVE");

        return toResponse(userRepository.save(user));
    }

    // =====================================================
    // DELETE USER
    // =====================================================

    @Override
    public void deleteUser(Long id) {

        User user = findUser(id);

        user.getAssignedTournaments().clear();

        userRepository.save(user);
        userRepository.delete(user);
    }

    // =====================================================
    // TOURNAMENT ASSIGNMENT
    // =====================================================

    private Set<Tournament> resolveAssignments(
            Role role,
            List<Long> tournamentIds) {

        Set<Tournament> assignments = new LinkedHashSet<>();

        // ADMIN and USER do not need assigned tournaments.
        if (role == Role.ADMIN || role == Role.USER) {
            return assignments;
        }

        if (tournamentIds == null || tournamentIds.isEmpty()) {
            throw new IllegalArgumentException(
                    "At least one tournament must be assigned to ORGANIZER or SCORER");
        }

        Set<Long> uniqueIds = new LinkedHashSet<>(tournamentIds);

        if (uniqueIds.contains(null)) {
            throw new IllegalArgumentException(
                    "Tournament ID cannot be null");
        }

        List<Tournament> tournaments = tournamentRepository.findAllById(uniqueIds);

        if (tournaments.size() != uniqueIds.size()) {
            throw new IllegalArgumentException(
                    "One or more tournament IDs are invalid");
        }

        assignments.addAll(tournaments);

        return assignments;
    }

    // =====================================================
    // DTO MAPPING
    // =====================================================

    private UserResponse toResponse(User user) {

        UserResponse response = new UserResponse();

        response.setId(user.getId());
        response.setName(user.getName());
        response.setEmail(user.getEmail());

        response.setRole(
                user.getRole() == null
                        ? "user"
                        : user.getRole().toValue());

        response.setStatus(user.getStatus());
        response.setEnabled(user.getEnabled());

        Set<Tournament> assigned = user.getAssignedTournaments() == null
                ? new LinkedHashSet<>()
                : user.getAssignedTournaments();

        List<Long> tournamentIds = new ArrayList<>();
        List<String> tournamentNames = new ArrayList<>();

        for (Tournament tournament : assigned) {
            tournamentIds.add(tournament.getId());
            tournamentNames.add(tournament.getTournamentName());
        }

        response.setTournamentIds(tournamentIds);
        response.setTournamentNames(tournamentNames);

        return response;
    }

    // =====================================================
    // HELPERS
    // =====================================================

    private User findUser(Long id) {

        return userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException(
                        "User not found with ID: " + id));
    }

    private void validateNameAndEmail(UserRequest request) {

        if (request == null) {
            throw new IllegalArgumentException(
                    "User request is required");
        }

        if (request.getName() == null
                || request.getName().isBlank()) {
            throw new IllegalArgumentException(
                    "Name is required");
        }

        if (request.getEmail() == null
                || request.getEmail().isBlank()) {
            throw new IllegalArgumentException(
                    "Email is required");
        }
    }

    private Role parseRole(Role role) {

        return role == null ? Role.USER : role;
    }

    private String normalizeStatus(String status) {

        if (status == null || status.isBlank()) {
            return "ACTIVE";
        }

        String normalized = status.trim().toUpperCase();

        if (!normalized.equals("ACTIVE")
                && !normalized.equals("INACTIVE")) {
            throw new IllegalArgumentException(
                    "Status must be ACTIVE or INACTIVE");
        }

        return normalized;
    }
}
