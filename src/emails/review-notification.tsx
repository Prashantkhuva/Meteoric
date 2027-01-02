import { Button, EmailLayout, MailLink, Quote, Rows, SITE_URL } from "./layout";

interface ReviewNotificationProps {
  name?: string | null;
  email?: string | null;
  role?: string | null;
  company?: string | null;
  project?: string | null;
  rating: number;
  content?: string | null;
  siteUrl?: string;
}

export default function ReviewNotification({
  name,
  email,
  role,
  company,
  project,
  rating,
  content,
  siteUrl = SITE_URL,
}: ReviewNotificationProps) {
  return (
    <EmailLayout
      preview={`${rating} out of 5 stars.`}
      title={`${rating} ${rating === 1 ? "star" : "stars"} from ${name}.`}
    >
      <Quote>{content}</Quote>
      <Rows
        rows={[
          ["Role", role],
          ["Company", company],
          ["Project", project],
          [
            "Email",
            email && <MailLink href={`mailto:${email}`}>{email}</MailLink>,
          ],
        ]}
      />
      <Button href={`${siteUrl}/admin`}>Approve or reject</Button>
    </EmailLayout>
  );
}
