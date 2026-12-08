import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { mcp } from "@better-auth/mcp";
import { cimd } from "@better-auth/cimd";
import { organization, jwt } from "better-auth/plugins";
import { fetchClientMetadataResource } from "./cimd-fetch";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../auth-schema";

export interface AuthEnv {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
}

async function createPersonalCompany(
  env: AuthEnv,
  user: { id: string; name?: string | null; email?: string | null },
): Promise<void> {
  const existing = await env.DB
    .prepare("SELECT id FROM member WHERE user_id = ? LIMIT 1")
    .bind(user.id)
    .first<{ id: string }>();
  if (existing) {
    return;
  }

  const now = Date.now();
  const organizationId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const label = user.name?.trim() || user.email?.split("@")[0] || "New user";
  const name = `${label}'s company`.slice(0, 100);
  const slug = `personal-${user.id}`.slice(0, 100);

  await env.DB.batch([
    env.DB
      .prepare("INSERT INTO organization (id, name, slug, created_at) VALUES (?, ?, ?, ?)")
      .bind(organizationId, name, slug, now),
    env.DB
      .prepare(
        "INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(memberId, organizationId, user.id, "admin", now),
  ]);
}

export function createAuth(env: AuthEnv) {
  const baseURL = env.BETTER_AUTH_URL;
  const db = drizzle(env.DB);

  const auth = betterAuth({
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema,
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL,
    basePath: "/",
    disabledPaths: ["/token"],
    emailAndPassword: {
      enabled: true,
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await createPersonalCompany(env, user);
          },
        },
      },
    },
    plugins: [
      jwt({
        jwt: {
          issuer: baseURL,
          audience: baseURL,
          expirationTime: "15m",
        },
        disableSettingJwtHeader: true,
      }),
      mcp({
        resource: `${baseURL}/mcp`,
        loginPage: "/auth/sign-in",
        consentPage: "/auth/consent",
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: "infer",
      }),
      cimd({
        fetchClientMetadataResource,
        metadataProfile: "mcp-2026-07-28",
      }),
      organization({
        allowUserToCreateOrganization: true,
        organizationLimit: 5,
        creatorRole: "admin",
        membershipLimit: 100,
        defaultRole: "member",
      }),
    ],
    trustHost: true,
  });

  return auth;
}
