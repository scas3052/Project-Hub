/** Largest single attachment in MB. Files are stored in Firestore, so keep this modest. */
const configured = Number(import.meta.env.VITE_MAX_UPLOAD_MB);
export const MAX_UPLOAD_MB = Number.isFinite(configured) && configured > 0 ? configured : 10;

/** Where the site is served from: "/" normally, "/repo-name/" on a GitHub project page. */
export const BASE = import.meta.env.BASE_URL;
