import { ROLES, type Role } from '@adforge/core';

/** What the shared visitor account (sign-in off) may not do, in one place so it can be tested. */

type GuestScope = 'read' | 'write' | 'generate' | 'publish' | 'ads';

/**
 * A guest is at most an editor, whatever its membership row says. With full access (GUEST_LIMITS
 * not set) it acts as an admin instead: everything but deleting the owner's workspace.
 */
export function guestRole(role: Role, full = false): Role {
  if (full) return 'admin';
  return ROLES.indexOf(role) < ROLES.indexOf('editor') ? 'editor' : role;
}

/**
 * Whether a route is closed to the guest: routes marked noGuests (account, keys, team, public
 * pages), anything that publishes or changes ad accounts and campaigns (reading them is fine), and
 * anything above the guest's role.
 */
export function closedToGuests(opts: { noGuests?: boolean | 'always'; scope?: GuestScope }, role: Role, minRole: Role, read = false, full = false): boolean {
  // Full access opens everything except the shared account's own profile and deletion.
  if (full) return opts.noGuests === 'always' || ROLES.indexOf(role) > ROLES.indexOf(minRole);
  return !!opts.noGuests || ((opts.scope === 'publish' || opts.scope === 'ads') && !read) || ROLES.indexOf(role) > ROLES.indexOf(minRole);
}
