import {
  Attached,
  Button,
  EmailLayout,
  P,
  Rows,
  Strong,
  firstName,
} from "./layout";

interface ProposalEmailProps {
  title?: string | null;
  timeline?: string | null;
  terms?: string | null;
  previewUrl?: string;
  name?: string | null;
  attachment: string;
}

export default function ProposalEmail({
  title,
  timeline,
  terms,
  previewUrl,
  name,
  attachment,
}: ProposalEmailProps) {
  return (
    <EmailLayout
      signed
      preview="The full plan and price are inside."
      title="Your proposal is ready."
    >
      <P>
        Hi {firstName(name) || "there"}, here is our proposal for{" "}
        <Strong>{title}</Strong>. It has the plan and the full price.
      </P>
      <Button href={previewUrl}>Open the proposal</Button>
      <Rows
        rows={[
          ["Timeline", timeline],
          ["Terms", terms],
        ]}
      />
      <Attached name={attachment} />
      <P>Want to change something? Reply and tell us.</P>
    </EmailLayout>
  );
}
