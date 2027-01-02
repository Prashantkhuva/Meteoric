import { Button, EmailLayout, P, Rows, Strong, firstName } from "./layout";

interface InvitationEmailProps {
  name?: string | null;
  role?: string | null;
  email?: string | null;
  password?: string | null;
  loginUrl?: string;
}

const ROLES: Record<string, string> = {
  superadmin: "Super Admin",
  admin: "Admin",
  speaker: "Speaker",
};

export default function InvitationEmail({
  name,
  role,
  email,
  password,
  loginUrl,
}: InvitationEmailProps) {
  const first = firstName(name);
  return (
    <EmailLayout
      preview="Your sign-in details are inside."
      title={first ? `You're invited, ${first}.` : "You're invited."}
    >
      <P>
        You can now use Meteoric Admin. Your role is{" "}
        <Strong>{ROLES[role || ""] || role}</Strong>. Sign in with these
        details. You choose your own password right after.
      </P>
      <Rows
        rows={[
          ["Email", email],
          [
            "Password",
            <span
              style={{
                fontFamily: "Consolas, Menlo, monospace",
                fontSize: "18px",
                letterSpacing: "1px",
              }}
            >
              {password}
            </span>,
          ],
        ]}
      />
      <Button href={loginUrl}>Sign in</Button>
    </EmailLayout>
  );
}
