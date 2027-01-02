import {
  Attached,
  Button,
  EmailLayout,
  MailLink,
  P,
  Rows,
  Strong,
  Subtitle,
  firstName,
} from "./layout";
import { formatMoney, payLinks } from "./money";

interface BankAccount {
  bank_name?: string | null;
  account_holder?: string | null;
  account_number?: string | null;
  iban?: string | null;
  swift_bic?: string | null;
  routing_number?: string | null;
  ifsc?: string | null;
  currency?: string | null;
  country?: string | null;
}

interface InvoiceEmailProps {
  name?: string | null;
  invoiceNumber?: string | number | null;
  total: number | string;
  currency?: string | null;
  dueDate?: string | null;
  previewUrl?: string;
  bankAccount?: BankAccount | null;
  attachment: string;
}

export default function InvoiceEmail({
  name,
  invoiceNumber,
  total,
  currency,
  dueDate,
  previewUrl,
  bankAccount: bank,
  attachment,
}: InvoiceEmailProps) {
  const code = currency || "USD";
  const money = formatMoney(total, code);
  const links = payLinks(total, code);
  return (
    <EmailLayout
      signed
      big
      preview={dueDate ? `${money}, due ${dueDate}.` : `${money}.`}
      title={money}
    >
      <P>
        Hi {firstName(name) || "there"}, here is your invoice.
        {dueDate && (
          <>
            {" "}
            Please pay by <Strong>{dueDate}</Strong>.
          </>
        )}
      </P>
      <Button href={previewUrl}>View invoice</Button>
      <Rows
        rows={[
          ["Invoice", invoiceNumber],
          ["Due", dueDate],
        ]}
      />
      {bank && (
        <>
          <Subtitle>Pay by bank transfer</Subtitle>
          <Rows
            rows={[
              ["Bank", bank.bank_name],
              ["Account name", bank.account_holder],
              ["Account number", bank.account_number],
              ["IFSC", bank.ifsc],
              ["IBAN", bank.iban],
              ["SWIFT/BIC", bank.swift_bic],
              ["Routing number", bank.routing_number],
              ["Currency", bank.currency],
              ["Country", bank.country],
            ]}
          />
        </>
      )}
      {code !== "INR" && (
        <>
          <Subtitle>{bank ? "Or pay online" : "Ways to pay"}</Subtitle>
          <Rows
            rows={[
              ["Wise", <MailLink href={links.wise}>Pay with Wise</MailLink>],
              [
                "PayPal",
                <MailLink href={links.paypal}>Pay with PayPal</MailLink>,
              ],
            ]}
          />
        </>
      )}
      <Attached name={attachment} />
      <P>Questions about this invoice? Reply to this email.</P>
    </EmailLayout>
  );
}
