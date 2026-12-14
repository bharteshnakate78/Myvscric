import React, { useEffect, useState } from "react";
import { Users, UserPlus, ShieldCheck, Trash2, RefreshCw } from "lucide-react";

import { adminAPI } from "../services/api";
import { ROLES } from "../constants/roles";
import stadiumBanner from "../assets/stadium-banner.png";

const AdminUsers = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: ROLES.USER,
  });

  // LOAD USERS
  const loadUsers = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await adminAPI.getUsers();

      const data = response?.data ?? response;

      setUsers(
        Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [],
      );
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load users.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  // FORM CHANGE
  const handleFormChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // CREATE USER
  const handleCreateUser = async (e) => {
    e.preventDefault();

    try {
      setCreating(true);
      setError("");

      await adminAPI.createUser(formData);

      setFormData({
        name: "",
        email: "",
        password: "",
        role: ROLES.USER,
      });

      setShowCreate(false);

      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to create user.");
    } finally {
      setCreating(false);
    }
  };

  // CHANGE ROLE
  const handleRoleChange = async (id, role) => {
    try {
      setError("");

      await adminAPI.changeRole(id, role);

      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to change role.");
    }
  };

  // DELETE USER
  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this user?",
    );

    if (!confirmed) return;

    try {
      setError("");

      await adminAPI.deleteUser(id);

      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to delete user.");
    }
  };

  // ROLE CLASS
  const getRoleClass = (role) => {
    return String(role || "").toLowerCase();
  };

  return (
    <div className="admin-users-page">
      {/* =====================================
          STADIUM IMAGE BANNER
      ===================================== */}

      <div
        className="admin-users-banner"
        style={{
          backgroundImage: `
            linear-gradient(
              90deg,
              rgba(0, 15, 35, 0.88),
              rgba(0, 15, 35, 0.25)
            ),
            url("${stadiumBanner}")
          `,
        }}
      >
        <div className="admin-users-banner-content">
          <div className="admin-users-banner-tag">
            <ShieldCheck size={15} />
            ADMIN PANEL
          </div>

          <h1>User Management</h1>

          <p>Manage users, assign roles and control platform access.</p>
        </div>

        <div className="admin-users-banner-icon">
          <Users size={65} strokeWidth={1.3} />
        </div>
      </div>

      {/* =====================================
          PAGE HEADER
      ===================================== */}

      <div className="page-header">
        <div>
          <div className="title-icon">
            <Users size={26} />
          </div>

          <h2>User Management</h2>

          <p>Manage users and assign application roles.</p>
        </div>

        <div className="header-actions">
          <button
            className="secondary-button"
            onClick={loadUsers}
            disabled={loading}
            type="button"
          >
            <RefreshCw
              size={17}
              className={loading ? "refresh-spinning" : ""}
            />
            Refresh
          </button>

          <button
            className="primary-button"
            onClick={() => setShowCreate((prev) => !prev)}
            type="button"
          >
            <UserPlus size={17} />
            {showCreate ? "Close Form" : "Create User"}
          </button>
        </div>
      </div>

      {/* ERROR MESSAGE */}

      {error && <div className="error-box">{error}</div>}

      {/* =====================================
          CREATE USER FORM
      ===================================== */}

      {showCreate && (
        <div className="create-user-card">
          <div className="card-title">
            <ShieldCheck size={20} />
            <h2>Create User</h2>
          </div>

          <form onSubmit={handleCreateUser} className="create-user-form">
            <input
              type="text"
              name="name"
              placeholder="Full name"
              value={formData.name}
              onChange={handleFormChange}
              required
            />

            <input
              type="email"
              name="email"
              placeholder="Email"
              value={formData.email}
              onChange={handleFormChange}
              required
            />

            <input
              type="password"
              name="password"
              placeholder="Password"
              value={formData.password}
              onChange={handleFormChange}
              required
            />

            <select
              name="role"
              value={formData.role}
              onChange={handleFormChange}
            >
              <option value={ROLES.USER}>USER</option>
              <option value={ROLES.ORGANIZER}>ORGANIZER</option>
              <option value={ROLES.SCORER}>SCORER</option>
              <option value={ROLES.ADMIN}>ADMIN</option>
            </select>

            <button
              type="submit"
              disabled={creating}
              className="primary-button"
            >
              {creating ? "Creating..." : "Create User"}
            </button>
          </form>
        </div>
      )}

      {/* =====================================
          USERS TABLE
      ===================================== */}

      <div className="users-card">
        {loading ? (
          <div className="loading">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="empty">No users found.</div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>User</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>#{user.id}</td>

                    <td>
                      <div className="user-name">{user.name}</div>
                    </td>

                    <td>{user.email}</td>

                    <td>
                      <select
                        value={user.role}
                        onChange={(e) =>
                          handleRoleChange(user.id, e.target.value)
                        }
                        className={`role-select ${getRoleClass(user.role)}`}
                      >
                        <option value="USER">USER</option>
                        <option value="ORGANIZER">ORGANIZER</option>
                        <option value="SCORER">SCORER</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>

                    <td>
                      <button
                        className="delete-button"
                        onClick={() => handleDelete(user.id)}
                        type="button"
                        title="Delete User"
                        aria-label={`Delete ${user.name}`}
                      >
                        <Trash2 size={17} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {
        <style>{`
/* =========================================
   ADMIN USERS - STADIUM BANNER
========================================= */

.admin-users-banner {
  width: 100%;
  min-height: 220px;
  padding: 32px 38px;
  margin-bottom: 25px;

  background-size: cover;
  background-position: center 45%;
  background-repeat: no-repeat;

  display: flex;
  align-items: center;
  justify-content: space-between;

  position: relative;
  overflow: hidden;
  box-sizing: border-box;

  border-radius: 18px;
  color: #ffffff;
}

.admin-users-banner-content {
  position: relative;
  z-index: 2;
  max-width: 650px;
}

.admin-users-banner-tag {
  display: inline-flex;
  align-items: center;
  gap: 8px;

  padding: 7px 13px;
  margin-bottom: 14px;

  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 30px;

  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;

  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
}

.admin-users-banner-content h1 {
  margin: 0 0 10px;

  color: #ffffff;
  font-size: 34px;
  font-weight: 800;
  letter-spacing: -0.7px;
}

.admin-users-banner-content p {
  margin: 0;

  color: #e2e8f0;
  font-size: 15px;
  line-height: 1.6;
}

.admin-users-banner-icon {
  position: relative;
  z-index: 2;

  width: 110px;
  height: 110px;

  display: flex;
  align-items: center;
  justify-content: center;

  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 50%;

  color: rgba(255, 255, 255, 0.85);
  background: rgba(255, 255, 255, 0.1);

  flex-shrink: 0;
}

/* REFRESH ANIMATION */

.refresh-spinning {
  animation: adminRefreshSpin 1s linear infinite;
}

@keyframes adminRefreshSpin {
  to {
    transform: rotate(360deg);
  }
}

/* RESPONSIVE */

@media (max-width: 768px) {
  .admin-users-banner {
    min-height: 190px;
    padding: 25px;
  }

  .admin-users-banner-content h1 {
    font-size: 27px;
  }

  .admin-users-banner-icon {
    width: 75px;
    height: 75px;
  }

  .admin-users-banner-icon svg {
    width: 42px;
    height: 42px;
  }
}

@media (max-width: 480px) {
  .admin-users-banner {
    min-height: 175px;
    padding: 20px;
  }

  .admin-users-banner-content h1 {
    font-size: 23px;
  }

  .admin-users-banner-content p {
    font-size: 13px;
  }

  .admin-users-banner-icon {
    display: none;
  }
}
`}</style>
      }
    </div>
  );
};

export default AdminUsers;
