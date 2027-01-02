import {
  Attached,
  Button,
  EmailLayout,
  MailLink,
  P,
  Strong,
  firstName,
} from "./layout";

export function ContractInvite({
  name,
  title,
  link,
  days,
}: {
  name?: string | null;
  title: string;
  link: string;
  days: number;
}) {
  return (
    <EmailLayout
      signed
      preview="It takes about two minutes."
      title="One signature and we can start."
    >
      <P>
        Hi {firstName(name) || "there"}, your <Strong>{title}</Strong> is ready
        to read and sign. It takes about two minutes on your phone or computer.
      </P>
      <Button href={link}>Read and sign</Button>
      <P>
        The link works for {days} days. If the button does not open, copy this
        link:
        <br />
        <span style={{ overflowWrap: "anywhere", wordBreak: "break-all" }}>
          <MailLink href={link}>{link}</MailLink>
        </span>
      </P>
      <P>Did not expect this? You can ignore it.</P>
    </EmailLayout>
  );
}

export function ContractCode({
  code,
  title,
  minutes,
}: {
  code: string;
  title: string;
  minutes: number;
}) {
  return (
    <EmailLayout big preview={`It works for ${minutes} minutes.`} title={code}>
      <P>
        Type this code on the signing page to sign <Strong>{title}</Strong>.
      </P>
      <P>
        It works for {minutes} minutes. Never share it. Nobody from Meteoric
        will ask you for it.
      </P>
    </EmailLayout>
  );
}

export function ContractSigned({
  name,
  title,
  attachment,
}: {
  name: string;
  title: string;
  attachment: string;
}) {
  return (
    <EmailLayout
      signed
      preview="The signed copy is attached."
      title={`Signed by ${name}.`}
    >
      <P>
        The signed copy of <Strong>{title}</Strong> is attached. When Meteoric
        has signed too, you get the finished copy.
      </P>
      <Attached name={attachment} />
    </EmailLayout>
  );
}

export function ContractCompleted({
  title,
  attachment,
}: {
  title: string;
  attachment: string;
}) {
  return (
    <EmailLayout
      signed
      preview="The finished copy is attached."
      title="Signed by both of us."
    >
      <P>
        <Strong>{title}</Strong> is complete. The finished copy is attached.
        Keep it for your records.
      </P>
      <Attached name={attachment} />
    </EmailLayout>
  );
}
