/**
 * Public Help, Documentation, and IT ticketing links.
 *
 * Paste URLs here, or set the matching NEXT_PUBLIC_* env vars
 * (.env.local / Vercel). NEXT_PUBLIC_* is baked in at build time.
 */
const HELP_URL = "https://sorajs.dev";
const DOCUMENTATION_URL = "https://sorajs.dev";
const TICKETING_URL = "https://help.sorajs.dev";

export function getHelpUrl() {
  return process.env.NEXT_PUBLIC_HELP_URL?.trim() || HELP_URL;
}

export function getDocumentationUrl() {
  return process.env.NEXT_PUBLIC_DOCS_URL?.trim() || DOCUMENTATION_URL;
}

export function getTicketingUrl() {
  return process.env.NEXT_PUBLIC_TICKETING_URL?.trim() || TICKETING_URL;
}
