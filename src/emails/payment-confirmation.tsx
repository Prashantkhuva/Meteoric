import { Attached, EmailLayout, P, Rows, firstName } from "./layout";
import { formatDate, formatMoney } from "./money";

interface PaymentConfirmationProps {
  name?: string | null;
  invoiceNumber?: string | number | null;
  total: number | string;
  currency?: string;
  paidAt?: string | null;
  attachment: string;
}

export default function PaymentConfirmation({
  name,
  invoiceNumber,
  total,
  currency = "USD",
  paidAt,
  attachment,
}: PaymentConfirmationProps) {
  const first = firstName(name);
  return (
    <EmailLayout
      signed
      big
      preview="Thank you. Your receipt is attached."
      title={`${formatMoney(total, currency)} received.`}
    >
      <P>
        Thank you{first && `, ${first}`}. Your payment reached us and the
        invoice is closed.
      </P>
      <Rows
        rows={[
          ["Invoice", invoiceNumber],
          ["Paid on", formatDate(paidAt, currency)],
        ]}
      />
      <Attached name={attachment} />
    </EmailLayout>
  );
}
