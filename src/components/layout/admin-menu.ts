/** How the admin menu beside the page was left: with its words, or shrunk to its icons. */
export type AdminMenuChoice = "full" | "icons";

/** Keeps the choice for the next page load. Not personal data, and never read for anything but the menu's width. */
export const ADMIN_MENU_COOKIE = "fitgate-admin-menu";

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/** Without a choice the menu shows its words from here on; `menu-icons` in `globals.css` has the same width. */
export const MENU_WIDE_QUERY = "(width >= 1000px)";

/** The cookie's value as a choice; anything but the two words is no choice. */
export function parseAdminMenu(value: string | undefined): AdminMenuChoice | null {
  return value === "full" || value === "icons" ? value : null;
}

/** The cookie as `document.cookie` takes it, sent only with admin pages. */
export function adminMenuCookie(choice: AdminMenuChoice): string {
  return `${ADMIN_MENU_COOKIE}=${choice}; Path=/admin; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
}
