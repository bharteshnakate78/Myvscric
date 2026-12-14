import React from "react";
import { NavLink, useNavigate } from "react-router-dom";

import {
  LayoutDashboard,
  Trophy,
  Users,
  UserRound,
  Swords,
  Radio,
  ShieldCheck,
  LogOut,
  X,
  Activity,
  ChevronRight,
} from "lucide-react";

import { ROLES, getStoredRole } from "../constants/roles";
import "./Sidebar.css";

function Sidebar({ mobileOpen, setMobileOpen }) {
  const navigate = useNavigate();

  let user = null;

  try {
    user = JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    user = null;
  }

  const role = getStoredRole();

  // Correct dashboard route according to role
  const dashboardPath =
    {
      [ROLES.ADMIN]: "/admin",
      [ROLES.ORGANIZER]: "/organizer",
      [ROLES.SCORER]: "/scorer",
      [ROLES.USER]: "/dashboard",
    }[role] || "/dashboard";

  const menuItems = [
    {
      label: "Dashboard",
      path: dashboardPath,
      icon: LayoutDashboard,
      roles: [ROLES.ADMIN, ROLES.ORGANIZER, ROLES.SCORER, ROLES.USER],
    },
    {
      label: "Tournaments",
      path: "/tournaments",
      icon: Trophy,
      roles: [ROLES.ADMIN, ROLES.ORGANIZER, ROLES.USER],
    },
    {
      label: "Teams",
      path: "/teams",
      icon: Users,
      roles: [ROLES.ADMIN, ROLES.ORGANIZER, ROLES.USER],
    },
    {
      label: "Players",
      path: "/players",
      icon: UserRound,
      roles: [ROLES.ADMIN, ROLES.ORGANIZER, ROLES.USER],
    },
    {
      label: "Matches",
      path: "/matches",
      icon: Swords,
      roles: [ROLES.ADMIN, ROLES.ORGANIZER, ROLES.SCORER, ROLES.USER],
    },
    {
      label: "Scoreboard",
      path: "/scoreboard",
      icon: Radio,
      roles: [ROLES.ADMIN, ROLES.ORGANIZER, ROLES.SCORER, ROLES.USER],
    },
    {
      label: "Users",
      path: "/admin/users",
      icon: ShieldCheck,
      roles: [ROLES.ADMIN],
    },
  ];

  const visibleItems = menuItems.filter((item) => item.roles.includes(role));

  const handleNavigation = () => {
    setMobileOpen?.(false);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setMobileOpen?.(false);

    navigate("/login", { replace: true });
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-overlay active"
          onClick={() => setMobileOpen?.(false)}
        />
      )}

      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        {/* LOGO */}
        <div className="sidebar-logo">
          <div className="logo-mark">
            <Trophy size={22} strokeWidth={2.5} />
          </div>

          <div className="logo-text">
            <strong>MYVS</strong>
            <span>CRIC</span>
          </div>

          <button
            type="button"
            className="sidebar-close"
            onClick={() => setMobileOpen?.(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        {/* LIVE STATUS */}
        <div className="sidebar-live">
          <span className="live-dot"></span>

          <div>
            <strong>System Live</strong>
            <small>All services operational</small>
          </div>

          <Activity size={16} />
        </div>

        {/* NAVIGATION */}
        <div className="sidebar-section-title">MAIN MENU</div>

        <nav className="sidebar-nav">
          {visibleItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.label === "Dashboard"}
                onClick={handleNavigation}
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={19} strokeWidth={2} />

                <span>{item.label}</span>

                <ChevronRight className="sidebar-arrow" size={15} />
              </NavLink>
            );
          })}
        </nav>

        {/* BOTTOM */}
        <div className="sidebar-bottom">
          {/* PROFILE */}
          <div className="sidebar-profile">
            <div className="profile-avatar">
              {user?.name?.charAt(0)?.toUpperCase() || "U"}
            </div>

            <div className="profile-info">
              <strong>{user?.name || "User"}</strong>
              <span>{role || "USER"}</span>
            </div>
          </div>

          {/* LOGOUT */}
          <button
            type="button"
            className="sidebar-logout"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
