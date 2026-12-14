
package mycric.dto;

import mycric.entity.Role;
import java.util.List;

public class UserRequest {

    private String name;
    private String email;
    private String password;
    private Role role;
    private String status;
    private List<Long> tournamentIds;

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    public Role getRole() {
        return role;
    }

    public void setRole(Role role) {
        this.role = role;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public List<Long> getTournamentIds() {
        return tournamentIds;
    }

    public void setTournamentIds(List<Long> tournamentIds) {
        this.tournamentIds = tournamentIds;
    }
}
