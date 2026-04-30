/**
 * v2 Inbox is intentionally a pass-through over the legacy Inbox in v1.
 *
 * Why: the 2026-04-21 plan already shipped the four-tab Inbox structure
 * (Mine / Recent / Unread / All) with the right filtering. Re-rendering rows
 * with v2 row components is a polish task that lands via /design-review,
 * not a structural rework.
 *
 * What this enables: toggling the newUi flag on still routes Inbox traffic
 * through the existing legacy implementation, so flag-on does not regress
 * inbox functionality. When polish lands, it can edit InboxLegacyExport in
 * place and delete this shell, or replace this body with a true v2 page.
 */
import { InboxLegacyExport } from "../Inbox";

export function InboxV2() {
  return <InboxLegacyExport />;
}
