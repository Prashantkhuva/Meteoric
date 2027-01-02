import { Button, EmailLayout, Rows, SITE_URL } from "./layout";

interface FollowUpReminderProps {
  leadName?: string | null;
  company?: string | null;
  when: string;
  minutes: number;
  note?: string | null;
}

export default function FollowUpReminder({
  leadName,
  company,
  when,
  minutes,
  note,
}: FollowUpReminderProps) {
  return (
    <EmailLayout
      preview={when}
      title={`${leadName || "A lead"} in ${minutes} minutes.`}
    >
      <Rows
        rows={[
          ["When", when],
          ["Company", company],
          ["Note", note],
        ]}
      />
      <Button href={`${SITE_URL}/admin/follow-ups`}>Open follow-ups</Button>
    </EmailLayout>
  );
}
