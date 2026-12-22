// Day and night colors follow the real sunrise and sunset in Israel.
// Loaded before the stylesheet, so the page never opens in the wrong colors.
{
  const LAT = 31.8, LON = 35, DAY = 864e5, RAD = Math.PI / 180;

  // Sunrise and sunset (ms) of the solar day around `ms`. Standard sunrise equation, within a few minutes.
  const sun = (ms) => {
    const n = Math.round(ms / DAY - 10957.5 + LON / 360);
    const noon = n - LON / 360;
    const m = (357.5291 + 0.98560028 * noon) * RAD;
    const far = (m / RAD + 1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 282.9372) * RAD;
    const transit = noon + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * far);
    const decl = Math.asin(Math.sin(far) * Math.sin(23.4397 * RAD));
    const half = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(LAT * RAD) * Math.sin(decl)) / (Math.cos(LAT * RAD) * Math.cos(decl))) / (2 * Math.PI);
    const at = (d) => (d + 10957.5) * DAY;
    return { rise: at(transit - half), set: at(transit + half) };
  };

  const themeAt = (ms) => {
    const { rise, set } = sun(ms);
    if (ms < rise) return { theme: "night", until: rise };
    if (ms < set) return { theme: "day", until: set };
    return { theme: "night", until: sun(ms + DAY).rise };
  };
  globalThis.trSun = { sun, themeAt };

  if (globalThis.document) {
    let timer;
    // Chosen in the profile: "day" or "night". Anything else follows the sun.
    const chosen = () => {
      try { return JSON.parse(sessionStorage.getItem("tr:theme") ?? localStorage.getItem("tr:theme")); } catch { return null; }
    };
    const apply = () => {
      const auto = themeAt(Date.now()), pick = chosen(), until = auto.until;
      const theme = pick === "day" || pick === "night" ? pick : auto.theme;
      document.documentElement.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]').content = theme === "night" ? "#0D1533" : "#FFFFFF";
      clearTimeout(timer);
      timer = setTimeout(apply, until - Date.now() + 1000);
    };
    globalThis.trSun.apply = apply;
    apply();
    // Phones pause timers in the background, so check again on return.
    document.addEventListener("visibilitychange", () => { if (!document.hidden) apply(); });
    addEventListener("pageshow", apply);
  }
}
