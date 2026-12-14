package mycric.controller;

import mycric.dto.UserRequest;
import mycric.dto.UserResponse;
import mycric.service.UserService;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
@PreAuthorize("hasRole('ADMIN')")
public class UserController {

        private final UserService userService;

        public UserController(UserService userService) {
                this.userService = userService;
        }

        // =========================================================
        // CREATE USER
        // POST /api/users
        // =========================================================

        @PostMapping
        public ResponseEntity<UserResponse> createUser(
                        @RequestBody UserRequest request) {

                UserResponse response = userService.createUser(request);

                return ResponseEntity
                                .status(HttpStatus.CREATED)
                                .body(response);
        }

        // =========================================================
        // GET ALL USERS
        // GET /api/users
        // =========================================================

        @GetMapping
        public ResponseEntity<List<UserResponse>> getAllUsers() {

                return ResponseEntity.ok(
                                userService.getAllUsers());
        }

        // =========================================================
        // GET USER BY ID
        // GET /api/users/id/{id}
        // =========================================================

        @GetMapping("/id/{id}")
        public ResponseEntity<UserResponse> getUserById(
                        @PathVariable Long id) {

                return ResponseEntity.ok(
                                userService.getUserResponseById(id));
        }

        // =========================================================
        // GET USER BY EMAIL
        // GET /api/users/email/{email}
        // =========================================================

        @GetMapping("/email/{email}")
        public ResponseEntity<UserResponse> getUserByEmail(
                        @PathVariable String email) {

                return ResponseEntity.ok(
                                userService.getUserResponseByEmail(email));
        }

        // =========================================================
        // UPDATE USER
        // PUT /api/users/{id}
        // =========================================================

        @PutMapping("/{id}")
        public ResponseEntity<UserResponse> updateUser(
                        @PathVariable Long id,
                        @RequestBody UserRequest request) {

                return ResponseEntity.ok(
                                userService.updateUser(id, request));
        }

        // =========================================================
        // TOGGLE USER STATUS
        // PATCH /api/users/{id}/status
        // =========================================================

        @PatchMapping("/{id}/status")
        public ResponseEntity<UserResponse> toggleStatus(
                        @PathVariable Long id) {

                return ResponseEntity.ok(
                                userService.toggleStatus(id));
        }

        // =========================================================
        // DELETE USER
        // DELETE /api/users/{id}
        // =========================================================

        @DeleteMapping("/{id}")
        public ResponseEntity<Void> deleteUser(
                        @PathVariable Long id) {

                userService.deleteUser(id);

                return ResponseEntity.noContent().build();
        }
}
