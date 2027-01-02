import { EmailLayout } from "./layout";

interface CustomEmailProps {
  html: string;
}

export default function CustomEmail({ html }: CustomEmailProps) {
  return (
    <EmailLayout signed>
      <div
        style={{ color: "#3a3a3a", fontSize: "17px", lineHeight: 1.6 }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </EmailLayout>
  );
}
