import { EmailLayout, P, Steps, firstName } from "./layout";

interface ClientWelcomeProps {
  name?: string | null;
}

export default function ClientWelcome({ name }: ClientWelcomeProps) {
  const first = firstName(name);
  return (
    <EmailLayout
      signed
      preview="Here is what happens next."
      title={
        first
          ? `Good to have you with us, ${first}.`
          : "Good to have you with us."
      }
    >
      <P>Your project is set up. Here is what happens next.</P>
      <Steps
        steps={[
          [
            "A call",
            "We go through what you make, who buys it and what the website must do.",
          ],
          [
            "A working preview",
            "You get a link and see your website taking shape.",
          ],
          ["Launch", "We put it live and show you how to use it."],
        ]}
      />
      <P>Questions? Reply to this email.</P>
    </EmailLayout>
  );
}
