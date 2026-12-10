export const THEME_STORAGE_KEY = "theme";

export const themeScript = `(() => {
  let stored = null;
  try {
    stored = localStorage.getItem("${THEME_STORAGE_KEY}");
  } catch {
    stored = null;
  }
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = stored === "dark" || (stored !== "light" && prefersDark);
  document.documentElement.classList.toggle("dark", dark);
})();`;
