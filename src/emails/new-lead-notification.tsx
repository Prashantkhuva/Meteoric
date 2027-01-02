import { Button, EmailLayout, MailLink, Quote, Rows, SITE_URL } from "./layout";

interface NewLeadNotificationProps {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  services?: string | null;
  details?: string | null;
  budget?: string | null;
}

export default function NewLeadNotification({
  name,
  email,
  phone,
  services,
  details,
  budget,
}: NewLeadNotificationProps) {
  return (
    <EmailLayout
      preview={[services, budget].filter(Boolean).join(". ") || "New enquiry."}
      title={name || email || "New lead"}
    >
      {details && <Quote>{details}</Quote>}
      <Rows
        rows={[
          ["Needs", services],
          ["Budget", budget],
          [
            "Phone",
            phone && <MailLink href={`tel:${phone}`}>{phone}</MailLink>,
          ],
          [
            "Email",
            email && <MailLink href={`mailto:${email}`}>{email}</MailLink>,
          ],
        ]}
      />
      <Button href={`${SITE_URL}/admin/leads`}>Open the lead</Button>
    </EmailLayout>
  );
}
