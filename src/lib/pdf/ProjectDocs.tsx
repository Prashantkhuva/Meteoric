import { Document, View, StyleSheet } from "@react-pdf/renderer";
import {
  Body,
  Bullets,
  Col,
  Cols3,
  DocPage,
  Section,
  SignLines,
  clientLines,
  dmy,
  money,
} from "./doc-kit";
import type { Client } from "@/lib/types";

export interface DocProject {
  id: number;
  name: string;
  description?: string | null;
  services?: string | null;
  start_date?: string | null;
  deadline?: string | null;
  budget?: number | string | null;
  currency?: string | null;
}

interface ProjectDocProps {
  logo?: string | null;
  project: DocProject;
  client?: Client | null;
  invoiceNumbers?: string[];
  /** Sent for electronic signature: no ink lines; the certificate page is appended after signing. */
  esign?: boolean;
}

const PROVIDER = [
  "Meteoric",
  "Email: contact@withmeteoric.com",
  "Web: withmeteoric.com",
];

const s = StyleSheet.create({
  intro: { marginTop: 6 },
  introTop: { marginTop: 14 },
});

// `services` is free text; split on commas/new lines into deliverable bullets.
export function serviceList(services?: string | null): string[] {
  return (services || "")
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function timeline(p: DocProject): string | null {
  if (p.start_date && p.deadline)
    return `Work starts on ${dmy(p.start_date)} with delivery targeted for ${dmy(p.deadline)}.`;
  if (p.deadline) return `Delivery is targeted for ${dmy(p.deadline)}.`;
  if (p.start_date) return `Work starts on ${dmy(p.start_date)}.`;
  return null;
}

export function AgreementPDF({
  logo,
  project,
  client,
  esign,
}: ProjectDocProps) {
  const fee = Number(project.budget) || 0;
  const services = serviceList(project.services);
  const when = timeline(project);
  const clientName = client?.name || "the Client";
  return (
    <Document title={`Agreement: ${project.name}`} author="Meteoric">
      <DocPage tone="blue" logo={logo} display="Agreement">
        <Cols3>
          <Col label="Provider" lines={PROVIDER} />
          <Col label="Client" lines={clientLines(client)} />
          <Col
            label="Project"
            lines={[
              project.name,
              project.start_date && `Start: ${dmy(project.start_date)}`,
            ]}
          />
        </Cols3>
        <View style={s.intro}>
          <Section label="Client agreement">
            <Body>
              This Agreement is entered into between Meteoric
              (&quot;Provider&quot;) and {clientName} (&quot;Client&quot;) for
              the project &quot;
              {project.name}&quot;. It defines scope, responsibilities, payment
              terms and conditions for the services.
            </Body>
          </Section>
        </View>
        <Section label="Scope of services">
          {project.description ? <Body>{project.description}</Body> : null}
          {services.length > 0 ? <Bullets items={services} /> : null}
          <Body>
            Only the deliverables in the approved proposal or this scope are
            included. Additional work is billed separately after written
            approval.
          </Body>
        </Section>
        {when ? (
          <Section label="Timeline">
            <Body>
              {when} Delays in client content or feedback may move this date.
            </Body>
          </Section>
        ) : null}
        <Section label="Payment terms">
          {fee > 0 ? (
            <Body bold>Total fee: {money(fee, project.currency || "INR")}</Body>
          ) : null}
          <Body>
            Client pays fees per the approved proposal and invoice schedule.
            Provider may pause work if a payment is late. Final deliverables and
            transferable files are released after full payment.
          </Body>
        </Section>
        <Section label="Client responsibilities">
          <Body>
            Client provides the content, assets, access and feedback needed to
            complete the project.
          </Body>
        </Section>
        <Section label="Revisions">
          <Body>
            Revisions within the agreed scope are included. Extra rounds or
            changes are charged as change requests.
          </Body>
        </Section>
        <Section label="Ownership">
          <Body>
            Approved deliverables transfer to Client on receipt of full payment.
            Provider&apos;s pre-existing tools, code libraries and know-how
            remain Provider&apos;s property.
          </Body>
        </Section>
        <Section label="Cancellation and termination">
          <Body>
            Either party may end the project with written notice. Client pays
            for work completed up to that date. Payments for started work are
            non-refundable.
          </Body>
        </Section>
        <Section label="Confidentiality">
          <Body>
            Both parties keep each other&apos;s business information,
            credentials and unreleased work confidential, during and after the
            project.
          </Body>
        </Section>
        <Section label="Governing law">
          <Body>
            This Agreement is governed by the laws of India. Disputes fall under
            the courts with jurisdiction over Provider&apos;s place of business.
          </Body>
        </Section>
        {esign ? (
          <Section label="Signature">
            <Body>
              Signed electronically. The signature certificate is the last page
              of the signed copy.
            </Body>
          </Section>
        ) : (
          <SignLines
            tone="blue"
            left="Provider signature & date"
            right="Client signature & date"
          />
        )}
      </DocPage>
    </Document>
  );
}

export function WelcomePDF({ logo, project, client }: ProjectDocProps) {
  const services = serviceList(project.services);
  const when = timeline(project);
  return (
    <Document title={`Welcome: ${project.name}`} author="Meteoric">
      <DocPage tone="blue" logo={logo} display="Welcome">
        <View style={s.introTop}>
          <Section label="Welcome">
            <Body>
              {client?.name ? `Hi ${client.name}, thank you` : "Thank you"} for
              choosing to work together. This brief covers the project scope,
              process, expectations and next steps, so the work runs smoothly
              from kickoff to handover.
            </Body>
          </Section>
        </View>
        <Section label="Project overview">
          <Body>
            {project.description ||
              `Design and development of ${project.name}, based on the approved proposal.`}
          </Body>
        </Section>
        <Section label="Objectives">
          <Bullets
            items={[
              "Create a clean, modern, user-focused design",
              "Ensure responsiveness across desktop, tablet and mobile",
              "Deliver a scalable, maintainable structure",
              "Align the design with your brand and business goals",
              "Prepare the product for production",
            ]}
          />
        </Section>
        <Section label="Project scope">
          <Bullets
            items={
              services.length > 0
                ? services
                : [
                    "Website or product design",
                    "Development and implementation",
                    "Responsive optimisation",
                    "Revisions within the agreed scope",
                    "Final delivery and handover",
                  ]
            }
          />
          <Body bold>
            Features outside the defined scope are added separately.
          </Body>
        </Section>
        {when ? (
          <Section label="Timeline">
            <Body>{when}</Body>
          </Section>
        ) : null}
        <Section label="Communication">
          <Body>
            Through the agreed channel (email, WhatsApp or Slack). Please send
            feedback as one consolidated list per round.
          </Body>
        </Section>
      </DocPage>
    </Document>
  );
}

export function AcceptancePDF({
  logo,
  project,
  client,
  invoiceNumbers = [],
}: ProjectDocProps) {
  const services = serviceList(project.services);
  const refs = [
    `Project: ${project.name}`,
    invoiceNumbers.length > 0 && `Invoice No.: ${invoiceNumbers.join(", ")}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Document title={`Thank you: ${project.name}`} author="Meteoric">
      <DocPage logo={logo} display="Thank you">
        <Cols3>
          <Col label="Provider" lines={PROVIDER} />
          <Col label="Client" lines={clientLines(client)} />
          <Col
            label="Project"
            lines={[
              project.name,
              project.deadline && `Deadline: ${dmy(project.deadline)}`,
            ]}
          />
        </Cols3>
        <View style={s.intro}>
          <Section label="Thank you">
            <Body>
              Thank you for the opportunity to work together. The project is
              complete and the final deliverables are listed below for your
              review.
            </Body>
          </Section>
        </View>
        <Section label="Project completion">
          <Body>
            The agreed scope has been delivered. Future updates, new pages or
            ongoing support can be provided as separate services.
          </Body>
        </Section>
        <Section label="Final deliverables">
          <Bullets
            items={
              services.length > 0
                ? services
                : [
                    "Final design files",
                    "Website or product implementation",
                    "Exported assets and images",
                    "Source files (if in scope)",
                  ]
            }
          />
        </Section>
        <Section label="No objection & acceptance">
          <Body>
            I have reviewed the deliverables above and accept them. I have no
            objection to the work delivered. Reference: {refs}.
          </Body>
        </Section>
        <Section label="Ownership and usage">
          <Body>
            Full ownership of approved deliverables transfers on completion of
            payment.
          </Body>
        </Section>
        <SignLines left="Client signature & date" right="Name / designation" />
      </DocPage>
    </Document>
  );
}
