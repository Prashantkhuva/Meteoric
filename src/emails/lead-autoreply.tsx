import { safeChoices } from "@/lib/enquiry-form";
import {
  Button,
  EmailLayout,
  P,
  Rows,
  SITE_URL,
  Subtitle,
  firstName,
} from "./layout";

interface LeadAutoReplyProps {
  name?: string | null;
  services?: string | null;
  budget?: string | null;
}

export default function LeadAutoReply(props: LeadAutoReplyProps) {
  const name = firstName(props.name);
  const { services, budget } = safeChoices(props);
  return (
    <EmailLayout
      signed
      preview="We usually reply within one working day."
      title={name ? `We have your enquiry, ${name}.` : "We have your enquiry."}
    >
      <P>
        Thank you for writing to us. It went straight to Prashant, who builds
        the websites.
      </P>
      <P>
        We usually reply within one working day. If you would rather talk, pick
        a time now.
      </P>
      <Button href={`${SITE_URL}/booking`}>Book a call</Button>
      {(services || budget) && <Subtitle>What you sent</Subtitle>}
      <Rows
        rows={[
          ["You need", services],
          ["Budget", budget],
        ]}
      />
    </EmailLayout>
  );
}
