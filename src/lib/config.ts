/** Largest single attachment in MB. */
const configured = Number(import.meta.env.VITE_MAX_UPLOAD_MB);
export const MAX_UPLOAD_MB = Number.isFinite(configured) && configured > 0 ? configured : 100;

/** Where the site is served from: "/" normally, "/repo-name/" on a GitHub project page. */
export const BASE = import.meta.env.BASE_URL;
