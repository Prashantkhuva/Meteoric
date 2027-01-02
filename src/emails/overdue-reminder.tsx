import { Button, EmailLayout, P, Rows, Strong, firstName } from "./layout";
import { formatMoney } from "./money";

interface OverdueReminderProps {
  name?: string | null;
  invoiceNumber?: string | number | null;
  /** Still owed. */
  total: number | string;
  received?: number;
  currency?: string | null;
  dueDate?: string | null;
  daysOverdue: number;
  previewUrl?: string;
}

export default function OverdueReminder({
  name,
  invoiceNumber,
  total,
  received,
  currency,
  dueDate,
  daysOverdue,
  previewUrl,
}: OverdueReminderProps) {
  const money = formatMoney(total, currency);
  return (
    <EmailLayout
      signed
      big
      preview={dueDate ? `${money} was due on ${dueDate}.` : money}
      title={money}
    >
      <P>
        Hi {firstName(name) || "there"}, a short reminder. This invoice
        {dueDate && ` was due on ${dueDate} and`} is now{" "}
        <Strong late>
          {daysOverdue} {daysOverdue === 1 ? "day" : "days"} late
        </Strong>
        .
      </P>
      <Button href={previewUrl}>View invoice and pay</Button>
      <Rows
        rows={[
          ["Invoice", invoiceNumber],
          ["Due", dueDate],
          [
            "Received so far",
            received ? formatMoney(received, currency) : null,
          ],
        ]}
      />
      <P>
        Already paid? Then please ignore this. If something is holding it up,
        reply and we sort it out.
      </P>
    </EmailLayout>
  );
}
