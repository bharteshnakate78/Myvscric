import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { normalizeRole } from "../constants/roles";

const ProtectedRoute = ({ allowedRoles = [] }) => {
  const location = useLocation();

  let user = null;

  try {
    const storedUser = localStorage.getItem("user");

    if (storedUser) {
      user = JSON.parse(storedUser);
    }
  } catch (error) {
    console.error("Failed to read stored user:", error);
    user = null;
  }

  const token = localStorage.getItem("token");

  // Authentication check
  if (!token || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Normalize role
  const userRole = normalizeRole(user.role);

  // Role authorization
  if (allowedRoles.length > 0) {
    const normalizedAllowedRoles = allowedRoles.map(normalizeRole);

    const hasPermission = normalizedAllowedRoles.includes(userRole);

    if (!hasPermission) {
      console.warn(`Access denied. User role: ${userRole}`);

      return (
        <Navigate
          to="/dashboard"
          replace
          state={{
            accessDenied: true,
            role: userRole,
          }}
        />
      );
    }
  }

  return <Outlet />;
};

export default ProtectedRoute;
