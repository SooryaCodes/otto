import "./landing.css";

/**
 * Class names for the landing page. The stylesheet is plain CSS (the app's CSS
 * pipeline does not run CSS modules), so every class carries the `lp-` prefix
 * and this maps `styles.hero` to "lp-hero".
 */
const styles = new Proxy({} as Record<string, string>, {
  get: (_, key) => (typeof key === "string" ? `lp-${key}` : undefined),
});

export default styles;
