import { env } from "cloudflare:workers";
import type { JWTPayload } from "jose";

export interface CallerIdentity {
  userId: string;
  orgId: string;
  role: "admin" | "member";
}

function toRole(value: string): "admin" | "member" {
  return value === "admin" ? "admin" : "member";
}

async function findMembership(
  userId: string,
  organizationId: string,
): Promise<CallerIdentity | null> {
  const membership = await env.DB
    .prepare("SELECT role FROM member WHERE organization_id = ? AND user_id = ?")
    .bind(organizationId, userId)
    .first<{ role: string }>();
  if (!membership) {
    return null;
  }
  return { userId, orgId: organizationId, role: toRole(membership.role) };
}

async function findAnyMembership(userId: string): Promise<CallerIdentity | null> {
  const membership = await env.DB
    .prepare(
      "SELECT organization_id, role FROM member WHERE user_id = ? ORDER BY created_at ASC LIMIT 1",
    )
    .bind(userId)
    .first<{ organization_id: string; role: string }>();
  if (!membership) {
    return null;
  }
  return {
    userId,
    orgId: membership.organization_id,
    role: toRole(membership.role),
  };
}

/**
 * The organization comes from the session the access token was minted from
 * (`sid`), re-checked against the membership table on every request, so a
 * removed or demoted user loses access on their next call. If the session has
 * no active company (or the row was revoked), fall back to the user's oldest
 * membership.
 */
export async function resolveCallerIdentityFromClaims(
  accessTokenClaims: JWTPayload,
): Promise<CallerIdentity | null> {
  const userId = accessTokenClaims.sub;
  if (typeof userId !== "string" || userId.length === 0) {
    return null;
  }

  const sessionId = typeof accessTokenClaims.sid === "string" ? accessTokenClaims.sid : null;
  if (sessionId) {
    const session = await env.DB
      .prepare("SELECT active_organization_id FROM session WHERE id = ? AND user_id = ?")
      .bind(sessionId, userId)
      .first<{ active_organization_id: string | null }>();
    if (session?.active_organization_id) {
      const identity = await findMembership(userId, session.active_organization_id);
      if (identity) {
        return identity;
      }
    }
  }

  return findAnyMembership(userId);
}
