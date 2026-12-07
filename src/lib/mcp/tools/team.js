// team_list: wrapper over getUsersWithRoles (ctx.deps.read.listTeam). The action reads with the service
// role and returns more columns than we expose, so the fields are picked here. Read only: no role changes.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed } from "../shape.js";
import { untrusted } from "../untrusted.js";

export const teamList = defineTool({
  name: "team_list",
  tier: "read",
  description:
    "List the admin team: id, email, name, role, email and user-management flags, onboarding status. Needs the manage_users permission.",
  inputSchema: z.object({}),
  async handler(_args, ctx) {
    const r = await ctx.deps.read.listTeam();
    if (failed(r)) return { error: "Could not load the team." };
    return {
      users: r.users.map((u) => ({
        id: u.id,
        email: u.email,
        // Auth users can set their own display name, so it is untrusted text.
        full_name: untrusted(u.full_name, "users.full_name"),
        role: u.role,
        can_manage_users: u.can_manage_users,
        can_send_emails: u.can_send_emails,
        onboarding_completed: u.onboarding_completed,
      })),
    };
  },
});
