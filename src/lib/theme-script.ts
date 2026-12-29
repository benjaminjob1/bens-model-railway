export const THEME_KEY = "railway-theme";

/** Runs before the page is painted, so night visitors never see a white flash. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}")}catch(e){}document.documentElement.dataset.theme=t||(matchMedia("(prefers-color-scheme: dark)").matches?"night":"day")`;
