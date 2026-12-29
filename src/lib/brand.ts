/** The product name in its two wordmark parts; the second is drawn in the brand colour. */
export const APP_NAME_PARTS = ["Rack", "Lane"] as const;

export const APP_NAME = APP_NAME_PARTS.join("");

/** What the app offers, for search results and link previews. Only things that exist today. */
export const APP_DESCRIPTION =
  "Memberships with a free first day, freezes on longer plans, and every receipt in your account.";
