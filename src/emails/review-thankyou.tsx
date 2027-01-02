import { EmailLayout, P, firstName } from "./layout";

interface ReviewThankYouProps {
  name?: string | null;
}

export default function ReviewThankYou({ name }: ReviewThankYouProps) {
  const first = firstName(name);
  return (
    <EmailLayout
      signed
      preview="We read every one."
      title={first ? `Thank you, ${first}.` : "Thank you."}
    >
      <P>
        Your review reached us. It helps other businesses decide, and it helps
        us get better.
      </P>
      <P>We read it first, then it can appear on our website.</P>
    </EmailLayout>
  );
}
