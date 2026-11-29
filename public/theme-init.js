(function () {
  const storageKey = "suddhavayum.theme.v1";
  let stored = null;

  try {
    stored = window.localStorage.getItem(storageKey);
  } catch {
    // Storage may be blocked (for example, strict privacy settings).
    // The explicit fallback is the system preference.
    stored = null;
  }

  const systemPrefersDark = window.matchMedia(
    "(prefers-color-scheme: dark)",
  ).matches;
  const theme =
    stored === "dark" || stored === "light"
      ? stored
      : systemPrefersDark
        ? "dark"
        : "light";

  document.documentElement.classList.toggle("dark", theme === "dark");
})();
