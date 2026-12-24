/**
 * Helper to derive initials from a name or email string.
 * Examples:
 * - "Marc Gallagher" -> "MG"
 * - "Marc" -> "MA"
 * - "m" -> "M"
 * - "mg@example.invalid" -> "MG"
 * - "test.user@example.com" -> "TU"
 */
export function getUserInitials(nameOrEmail?: string | null): string {
  if (!nameOrEmail) {
    return "U";
  }
  const trimmed = nameOrEmail.trim();
  if (!trimmed) {
    return "U";
  }

  // An email address without its domain, split on spaces and the usual separators (._-).
  const [text = ""] = trimmed.split("@");
  const parts = text.split(/[\s._-]+/).filter(Boolean);
  const first = parts[0];
  const last = parts.at(-1);
  if (first === undefined || last === undefined) {
    return "U";
  }
  const initials = parts.length > 1 ? first.charAt(0) + last.charAt(0) : first.slice(0, 2);
  return initials.toUpperCase();
}

/**
 * Resolves user initials by checking firstName/lastName, full name, and email in priority order.
 */
export function resolveUserInitials(options: {
  firstName?: string | null;
  lastName?: string | null;
  user?: {
    firstName?: string | null;
    lastName?: string | null;
    name?: string | null;
    email?: string | null;
    user_metadata?: {
      full_name?: string | null;
      name?: string | null;
      first_name?: string | null;
      last_name?: string | null;
    };
  } | null;
}): string {
  const { firstName: optFirst, lastName: optLast, user } = options;

  const explicitFirst = optFirst?.trim();
  const explicitLast = optLast?.trim();
  if (explicitFirst || explicitLast) {
    if (explicitFirst && explicitLast) {
      return `${explicitFirst[0]}${explicitLast[0]}`.toUpperCase();
    }
    if (explicitFirst) {
      return getUserInitials(explicitFirst);
    }
    if (explicitLast) {
      return getUserInitials(explicitLast);
    }
  }

  if (user) {
    const firstName = user.firstName || user.user_metadata?.first_name;
    const lastName = user.lastName || user.user_metadata?.last_name;

    if (firstName || lastName) {
      const f = (firstName || "").trim();
      const l = (lastName || "").trim();
      if (f && l) {
        return `${f[0]}${l[0]}`.toUpperCase();
      }
      if (f) {
        return getUserInitials(f);
      }
      if (l) {
        return getUserInitials(l);
      }
    }

    const name = user.name || user.user_metadata?.full_name || user.user_metadata?.name;
    if (name?.trim()) {
      return getUserInitials(name);
    }

    if (user.email?.trim()) {
      return getUserInitials(user.email);
    }
  }

  return "U";
}
