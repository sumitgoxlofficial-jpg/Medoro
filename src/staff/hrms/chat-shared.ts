// Team Chat values both the server and the chat screen need (chat.ts is server-only).

/** How long after sending a text message its sender may still edit it. */
export const EDIT_WINDOW_MS = 5 * 60_000;

/** Naina's automatic posts in team channels (e.g. welcoming a new joiner). Not a person: shown under this name. */
export const NAINA_SENDER = "system:naina";
export const NAINA_SENDER_NAME = "Naina (AI assistant)";
