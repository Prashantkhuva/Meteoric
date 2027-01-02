import {
  Button,
  EmailLayout,
  MailLink,
  P,
  Quote,
  Rows,
  SITE_URL,
  Strong,
} from "./layout";

interface HotLeadAlertProps {
  lead: {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    company?: string | null;
    services?: string | null;
    budget?: string | null;
    details?: string | null;
  };
  score: number | string;
  category?: string | null;
  summary?: string | null;
}

export default function HotLeadAlert({
  lead,
  score,
  category,
  summary,
}: HotLeadAlertProps) {
  return (
    <EmailLayout
      preview={summary || `${score} out of 100.`}
      title={`Hot lead: ${lead.name || lead.email}`}
    >
      <P>
        <Strong>{score} out of 100.</Strong> {summary}
      </P>
      {lead.details && <Quote>{lead.details}</Quote>}
      <Rows
        rows={[
          ["Company", lead.company],
          ["Category", category],
          ["Needs", lead.services],
          ["Budget", lead.budget],
          [
            "Phone",
            lead.phone && (
              <MailLink href={`tel:${lead.phone}`}>{lead.phone}</MailLink>
            ),
          ],
          [
            "Email",
            lead.email && (
              <MailLink href={`mailto:${lead.email}`}>{lead.email}</MailLink>
            ),
          ],
        ]}
      />
      <Button href={`${SITE_URL}/admin/leads`}>Open the lead</Button>
    </EmailLayout>
  );
}
