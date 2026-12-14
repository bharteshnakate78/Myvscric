
package mycric.service;

import mycric.dto.UserRequest;
import mycric.dto.UserResponse;

import java.util.List;

public interface UserService {

    // CREATE
    UserResponse createUser(UserRequest request);

    // READ
    List<UserResponse> getAllUsers();

    UserResponse getUserResponseById(Long id);

    UserResponse getUserResponseByEmail(String email);

    // UPDATE
    UserResponse updateUser(Long id, UserRequest request);

    // STATUS
    UserResponse toggleStatus(Long id);

    // DELETE
    void deleteUser(Long id);
}
