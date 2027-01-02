import { Button, EmailLayout, P } from "./layout";

export default function FinishSetup({ loginUrl }: { loginUrl: string }) {
  return (
    <EmailLayout preview="Choose your own password." title="Finish setting up.">
      <P>
        You have not finished setting up Meteoric Admin. Sign in with the
        password from your invitation, then choose your own.
      </P>
      <Button href={loginUrl}>Sign in</Button>
    </EmailLayout>
  );
}
