import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";

import { ROLES, normalizeRole } from "./constants/roles";

// ============================================================
// PUBLIC PAGES
// ============================================================

import Login from "./pages/Login";
import Signup from "./pages/Signup";

// ============================================================
// MAIN PAGES
// ============================================================

import Dashboard from "./pages/Dashboard";
import Tournaments from "./pages/Tournament";
import Teams from "./pages/Teams";
import Players from "./pages/Players";
import Matches from "./pages/Matches";
import Scoreboard from "./pages/Scoreboard";

// ============================================================
// ADMIN PAGES
// ============================================================

import AdminDashboard from "./pages/admin/AdminDashboard";
import Users from "./pages/Users";

// ============================================================
// GET STORED USER
// ============================================================

function getStoredUser() {
  try {
    const storedUser = localStorage.getItem("user");

    if (!storedUser) {
      return null;
    }

    return JSON.parse(storedUser);
  } catch (error) {
    console.error("Failed to read stored user:", error);
    return null;
  }
}

// ============================================================
// GET USER ROLE
// ============================================================

function getUserRole() {
  const user = getStoredUser();

  return normalizeRole(user?.role);
}

// ============================================================
// GET DEFAULT ROUTE
// ============================================================

function getDefaultRoute() {
  const role = getUserRole();

  switch (role) {
    case ROLES.ADMIN:
      return "/admin";

    case ROLES.ORGANIZER:
      return "/organizer";

    case ROLES.SCORER:
      return "/scorer";

    case ROLES.USER:
    default:
      return "/dashboard";
  }
}

// ============================================================
// CHECK AUTHENTICATION
// ============================================================

function checkAuthentication() {
  try {
    const token = localStorage.getItem("token");
    const user = localStorage.getItem("user");

    return Boolean(token?.trim()) && Boolean(user);
  } catch (error) {
    console.error("Authentication check failed:", error);
    return false;
  }
}

// ============================================================
// APP
// ============================================================

function App() {
  const isAuthenticated = checkAuthentication();

  return (
    <Routes>
      {/* ======================================================
          PUBLIC ROUTES
          ====================================================== */}

      <Route
        path="/login"
        element={
          isAuthenticated ? (
            <Navigate to={getDefaultRoute()} replace />
          ) : (
            <Login />
          )
        }
      />

      <Route
        path="/signup"
        element={
          isAuthenticated ? (
            <Navigate to={getDefaultRoute()} replace />
          ) : (
            <Signup />
          )
        }
      />

      {/* ======================================================
          ADMIN ROUTES
          ADMIN ONLY
          ====================================================== */}

      <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMIN]} />}>
        <Route element={<Layout />}>
          <Route path="/admin" element={<AdminDashboard />} />

          <Route path="/admin/users" element={<Users />} />
        </Route>
      </Route>

      {/* ======================================================
          ORGANIZER ROUTES
          ORGANIZER ONLY
          ====================================================== */}

      <Route element={<ProtectedRoute allowedRoles={[ROLES.ORGANIZER]} />}>
        <Route element={<Layout />}>
          <Route path="/organizer" element={<Dashboard />} />
        </Route>
      </Route>

      {/* ======================================================
          SCORER ROUTES
          SCORER ONLY
          ====================================================== */}

      <Route element={<ProtectedRoute allowedRoles={[ROLES.SCORER]} />}>
        <Route element={<Layout />}>
          <Route path="/scorer" element={<Dashboard />} />
        </Route>
      </Route>

      {/* ======================================================
          NORMAL USER DASHBOARD
          USER ONLY
          ====================================================== */}

      <Route element={<ProtectedRoute allowedRoles={[ROLES.USER]} />}>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<Dashboard />} />
        </Route>
      </Route>

      {/* ======================================================
          COMMON AUTHENTICATED PAGES
          
          ADMIN
          ORGANIZER
          SCORER
          USER
          ====================================================== */}

      <Route
        element={
          <ProtectedRoute
            allowedRoles={[
              ROLES.ADMIN,
              ROLES.ORGANIZER,
              ROLES.SCORER,
              ROLES.USER,
            ]}
          />
        }
      >
        <Route element={<Layout />}>
          <Route path="/tournaments" element={<Tournaments />} />

          <Route path="/teams" element={<Teams />} />

          <Route path="/players" element={<Players />} />

          <Route path="/matches" element={<Matches />} />

          <Route path="/scoreboard" element={<Scoreboard />} />
        </Route>
      </Route>

      {/* ======================================================
          ROOT
          ====================================================== */}

      <Route
        path="/"
        element={
          <Navigate
            to={isAuthenticated ? getDefaultRoute() : "/login"}
            replace
          />
        }
      />

      {/* ======================================================
          404
          ====================================================== */}

      <Route
        path="*"
        element={
          <Navigate
            to={isAuthenticated ? getDefaultRoute() : "/login"}
            replace
          />
        }
      />
    </Routes>
  );
}

export default App;
