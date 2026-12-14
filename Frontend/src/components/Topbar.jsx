import React, { useEffect, useRef, useState } from "react";

import {
  Menu,
  Bell,
  Search,
  CircleHelp,
  ChevronRight,
  X,
  ArrowRight,
  Trophy,
  Users,
  UserRound,
  CalendarDays,
  Keyboard,
  Info,
} from "lucide-react";

import { useLocation, useNavigate } from "react-router-dom";

import { getStoredRole, roleLabel } from "../constants/roles";

import ThemeToggle from "./ThemeToggle";
import "./Topbar.css";

function Topbar({ onMenuClick }) {
  const location = useLocation();
  const navigate = useNavigate();

  const searchRef = useRef(null);
  const panelRef = useRef(null);

  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activePanel, setActivePanel] = useState(null);

  const [searchType, setSearchType] = useState("tournaments");

  // GET USER
  let user = null;

  try {
    const storedUser = localStorage.getItem("user");
    user = storedUser ? JSON.parse(storedUser) : null;
  } catch (error) {
    console.error("Unable to read user:", error);
  }

  const role = getStoredRole();
  const displayRole = roleLabel(role);

  const userName = user?.name?.trim() || "User";
  const avatarLetter = userName.charAt(0).toUpperCase();

  // SEARCH ROUTES
  const routes = {
    tournaments: "/tournaments",
    teams: "/teams",
    players: "/players",
    matches: "/matches",
  };

  // PAGE TO SEARCH CATEGORY
  const pageToSearchType = {
    "/tournaments": "tournaments",
    "/teams": "teams",
    "/players": "players",
    "/matches": "matches",
  };

  // PAGE NAMES
  const pageNames = {
    "/admin": "Admin Dashboard",
    "/admin/users": "User Management",
    "/organizer": "Organizer Dashboard",
    "/scorer": "Scorer Dashboard",
    "/dashboard": "Dashboard",
    "/tournaments": "Tournaments",
    "/teams": "Teams",
    "/players": "Players",
    "/matches": "Matches",
    "/scoreboard": "Live Scoreboard",
  };

  const currentPage = pageNames[location.pathname] || "Command Center";

  /* =========================================================
     SYNC SEARCH WITH URL
  ========================================================= */

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlSearch = params.get("search") || "";

    setSearch(urlSearch);

    const currentType = pageToSearchType[location.pathname];

    if (currentType) {
      setSearchType(currentType);
    }
  }, [location.pathname, location.search]);

  /* =========================================================
     KEYBOARD SHORTCUT
  ========================================================= */

  useEffect(() => {
    const handleKeyboard = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();

        searchRef.current?.focus();
        setSearchOpen(true);
        setActivePanel(null);
      }

      if (event.key === "Escape") {
        setSearchOpen(false);
        setActivePanel(null);
        searchRef.current?.blur();
      }
    };

    window.addEventListener("keydown", handleKeyboard);

    return () => {
      window.removeEventListener("keydown", handleKeyboard);
    };
  }, []);

  /* =========================================================
     CLOSE PANELS ON OUTSIDE CLICK
  ========================================================= */

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setActivePanel(null);
        setSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  /* =========================================================
     GLOBAL SEARCH NAVIGATION
  ========================================================= */

  const handleSearch = (type = searchType) => {
    const targetRoute = routes[type] || "/tournaments";
    const query = search.trim();

    const params = new URLSearchParams();

    if (query) {
      params.set("search", query);
    }

    const queryString = params.toString();

    navigate(queryString ? `${targetRoute}?${queryString}` : targetRoute);

    setSearchType(type);
    setSearchOpen(false);
    setActivePanel(null);
    searchRef.current?.blur();
  };

  /* =========================================================
     ENTER SEARCH
  ========================================================= */

  const handleSearchKeyDown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleSearch(searchType);
    }
  };

  /* =========================================================
     SEARCH INPUT CHANGE
  ========================================================= */

  const handleSearchInput = (value) => {
    setSearch(value);
    setSearchOpen(true);
    setActivePanel(null);
  };

  /* =========================================================
     CLEAR SEARCH
  ========================================================= */

  const clearSearch = () => {
    setSearch("");

    const params = new URLSearchParams(location.search);
    params.delete("search");

    const queryString = params.toString();

    navigate(
      {
        pathname: location.pathname,
        search: queryString ? `?${queryString}` : "",
      },
      { replace: true },
    );

    setSearchOpen(true);
    setActivePanel(null);

    searchRef.current?.focus();
  };

  /* =========================================================
     OPEN PANEL
  ========================================================= */

  const togglePanel = (panel) => {
    setActivePanel((current) => (current === panel ? null : panel));

    setSearchOpen(false);
  };

  /* =========================================================
     QUICK NAVIGATION
  ========================================================= */

  const openPage = (path) => {
    navigate(path);

    setActivePanel(null);
    setSearchOpen(false);
  };

  /* =========================================================
     SELECT SEARCH CATEGORY
  ========================================================= */

  const selectSearchType = (type) => {
    setSearchType(type);

    // Navigate even when search text is empty.
    // If search text exists, it will be passed in the URL.
    handleSearch(type);
  };

  return (
    <header className="topbar" ref={panelRef}>
      {/* LEFT SECTION */}

      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onMenuClick}
          aria-label="Open menu"
        >
          <Menu size={21} />
        </button>

        <div className="topbar-breadcrumb">
          <span className="breadcrumb-parent">Command Center</span>

          <ChevronRight size={15} />

          <strong>{currentPage}</strong>
        </div>
      </div>

      {/* SEARCH SECTION */}

      <div className="topbar-search-wrapper">
        <div className="topbar-search">
          <Search size={18} />

          <input
            ref={searchRef}
            type="search"
            value={search}
            placeholder="Search tournaments, teams, players..."
            aria-label="Search tournaments, teams, players and matches"
            onChange={(event) => handleSearchInput(event.target.value)}
            onFocus={() => {
              setSearchOpen(true);
              setActivePanel(null);
            }}
            onKeyDown={handleSearchKeyDown}
          />

          {search && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={clearSearch}
              aria-label="Clear search"
              title="Clear search"
            >
              <X size={15} />
            </button>
          )}

          <span className="search-shortcut">CTRL K</span>
        </div>

        {/* SEARCH DROPDOWN */}

        {searchOpen && (
          <div className="topbar-dropdown search-dropdown">
            <div className="dropdown-heading">
              <span>{search.trim() ? "Search in" : "Quick navigation"}</span>

              <span className="dropdown-hint">ESC to close</span>
            </div>

            {/* TOURNAMENTS */}

            <button
              type="button"
              className={`search-option ${
                searchType === "tournaments" ? "active" : ""
              }`}
              onClick={() => selectSearchType("tournaments")}
            >
              <span className="search-option-icon">
                <Trophy size={17} />
              </span>

              <span>
                <strong>Tournaments</strong>
                <small>Search tournament names</small>
              </span>

              <ArrowRight size={16} />
            </button>

            {/* TEAMS */}

            <button
              type="button"
              className={`search-option ${
                searchType === "teams" ? "active" : ""
              }`}
              onClick={() => selectSearchType("teams")}
            >
              <span className="search-option-icon">
                <Users size={17} />
              </span>

              <span>
                <strong>Teams</strong>
                <small>Search team names</small>
              </span>

              <ArrowRight size={16} />
            </button>

            {/* PLAYERS */}

            <button
              type="button"
              className={`search-option ${
                searchType === "players" ? "active" : ""
              }`}
              onClick={() => selectSearchType("players")}
            >
              <span className="search-option-icon">
                <UserRound size={17} />
              </span>

              <span>
                <strong>Players</strong>
                <small>Search player names</small>
              </span>

              <ArrowRight size={16} />
            </button>

            {/* MATCHES */}

            <button
              type="button"
              className={`search-option ${
                searchType === "matches" ? "active" : ""
              }`}
              onClick={() => selectSearchType("matches")}
            >
              <span className="search-option-icon">
                <CalendarDays size={17} />
              </span>

              <span>
                <strong>Matches</strong>
                <small>Search matches</small>
              </span>

              <ArrowRight size={16} />
            </button>

            <div className="search-dropdown-footer">
              <Keyboard size={14} />

              <span>Press Enter to search {searchType}</span>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT SECTION */}

      <div className="topbar-right">
        <div className="topbar-live">
          <span className="live-dot" />
          <span>LIVE</span>
        </div>

        {/* HELP */}

        <div className="topbar-action-wrapper">
          <button
            type="button"
            className={`topbar-icon-btn ${
              activePanel === "help" ? "active" : ""
            }`}
            title="Help"
            aria-label="Help"
            aria-expanded={activePanel === "help"}
            onClick={() => togglePanel("help")}
          >
            <CircleHelp size={19} />
          </button>

          {activePanel === "help" && (
            <div className="topbar-dropdown help-dropdown">
              <div className="panel-title">
                <div className="panel-title-icon">
                  <Info size={18} />
                </div>

                <div>
                  <strong>Help Center</strong>
                  <small>MYVSCRIC Support</small>
                </div>
              </div>

              <div className="help-content">
                <strong>Quick Guide</strong>

                <p>
                  Use the navigation menu to access tournaments, teams, players
                  and matches.
                </p>

                <p>Your available actions depend on your account role.</p>
              </div>

              <button
                type="button"
                className="help-link"
                onClick={() => openPage("/tournaments")}
              >
                <Trophy size={16} />
                <span>Go to Tournaments</span>
                <ArrowRight size={15} />
              </button>

              <button
                type="button"
                className="help-link"
                onClick={() => openPage("/matches")}
              >
                <CalendarDays size={16} />
                <span>Go to Matches</span>
                <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>

        {/* NOTIFICATIONS */}

        <div className="topbar-action-wrapper">
          <button
            type="button"
            className={`topbar-icon-btn notification-btn ${
              activePanel === "notifications" ? "active" : ""
            }`}
            title="Notifications"
            aria-label="Notifications"
            aria-expanded={activePanel === "notifications"}
            onClick={() => togglePanel("notifications")}
          >
            <Bell size={19} />
          </button>

          {activePanel === "notifications" && (
            <div className="topbar-dropdown notification-dropdown">
              <div className="notification-header">
                <div>
                  <strong>Notifications</strong>
                  <small>Your recent updates</small>
                </div>
              </div>

              <div className="notification-empty">
                <div className="notification-empty-icon">
                  <Bell size={23} />
                </div>

                <strong>No notifications yet</strong>

                <p>
                  You will see important tournament and match updates here when
                  notifications are available.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* THEME */}

        <ThemeToggle />

        <div className="topbar-divider" />

        {/* USER PROFILE */}

        <div className="topbar-user">
          <div className="topbar-avatar">{avatarLetter}</div>

          <div className="topbar-user-info">
            <strong>{userName}</strong>
            <span>{displayRole}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Topbar;
