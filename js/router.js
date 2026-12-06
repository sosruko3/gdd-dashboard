/**
 * Parses a URL hash into a structured route object.
 * Supported routes:
 *   - "#/" or "" -> { view: "home" }
 *   - "#/mechanic/<id>" -> { view: "mechanic", id: decodeURIComponent(id) }
 */
export function parseRoute(hash) {
  const raw = typeof hash === "string" ? hash.trim() : "";
  const cleaned = raw.replace(/^#/, "");

  if (!cleaned || cleaned === "/") {
    return { view: "home" };
  }

  const mechanicMatch = cleaned.match(/^\/?mechanic\/(.+?)\/?$/);
  if (mechanicMatch) {
    const encodedId = mechanicMatch[1];
    let decodedId = encodedId;
    try {
      decodedId = decodeURIComponent(encodedId);
    } catch {
      decodedId = encodedId;
    }
    return { view: "mechanic", id: decodedId };
  }

  return { view: "home" };
}

/**
 * Navigates to a hash path such as "#/" or "#/mechanic/sample-jump".
 */
export function navigate(path) {
  const raw = typeof path === "string" ? path.trim() : "/";
  const withoutHash = raw.replace(/^#/, "");
  const normalizedPath = withoutHash.startsWith("/") ? withoutHash : `/${withoutHash}`;
  const targetHash = `#${normalizedPath}`;

  if (window.location.hash !== targetHash) {
    window.location.hash = targetHash;
  }
}

/**
 * Subscribes to hashchange events and immediately invokes onRoute with the current route.
 */
export function initRouter(onRoute) {
  const handleChange = () => {
    onRoute(parseRoute(window.location.hash));
  };

  window.addEventListener("hashchange", handleChange);
  handleChange();

  return () => {
    window.removeEventListener("hashchange", handleChange);
  };
}
