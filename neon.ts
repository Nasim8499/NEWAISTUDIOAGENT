import { defineConfig } from "@neon/config/v1";

/**
 * Neon backend for N Space · AI Agents.
 *
 * Every branch always has Postgres, so DATABASE_URL is injected without being
 * declared here. The services below are what the app actually needs:
 *
 *   auth      Neon Auth (Managed Better Auth) for portal sign-in
 *   aiGateway one endpoint + one key for the agent model calls
 *   buckets   Object Storage (S3-compatible) for visa documents and avatars
 *   functions long-running server work (agent runs, PDF compose)
 *   realtime  live updates for the agent run and document status views
 *   dataApi   REST access for the client-side reads that do not go through SSR
 */
export default defineConfig({
  auth: true,
  aiGateway: true,
  buckets: true,
  functions: true,
  dataApi: true,
  preview: {
    realtime: true,
  },
  branch: (branch) => {
    // The default branch is the production backend: keep project defaults.
    if (branch.isDefault) return {};

    // Preview branches (PRs, feature work) auto-expire so they do not pile up.
    if (!branch.exists) return { ttl: "7d" };

    return {};
  },
});
