import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import "./ThemeToggle.css";

const STORAGE_KEY = "myvscric:theme";

const readInitialTheme = () => {
  let theme = "dark";

  try {
    const savedTheme = localStorage.getItem(STORAGE_KEY);

    if (savedTheme === "light" || savedTheme === "dark") {
      theme = savedTheme;
    }
  } catch (error) {
    console.error("Unable to read saved color theme:", error);
  }

  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
  }

  return theme;
};

function ThemeToggle({ floating = false }) {
  const [theme, setTheme] = useState(readInitialTheme);

  const isDark = theme === "dark";
  const nextThemeLabel = isDark ? "Light" : "Dark";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;

    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (error) {
      console.error("Unable to save color theme preference:", error);
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  };

  return (
    <button
      type="button"
      className={`theme-toggle ${isDark ? "is-dark" : "is-light"} ${
        floating ? "theme-toggle-floating" : ""
      }`}
      onClick={toggleTheme}
      aria-label={`Switch to ${nextThemeLabel.toLowerCase()} mode`}
      aria-pressed={isDark}
      title={`Switch to ${nextThemeLabel.toLowerCase()} mode`}
    >
      <span className="theme-toggle-track">
        <span className="theme-toggle-thumb">
          {isDark ? (
            <Sun size={16} strokeWidth={2.2} />
          ) : (
            <Moon size={16} strokeWidth={2.2} />
          )}
        </span>
      </span>

      <span className="theme-toggle-label">{isDark ? "Light" : "Dark"}</span>
    </button>
  );
}

export default ThemeToggle;
