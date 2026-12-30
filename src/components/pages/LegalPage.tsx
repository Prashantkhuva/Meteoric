import type { BreadcrumbItem } from "@/components/layout/Breadcrumbs";
import PageHead from "@/components/sections/PageHead";

export interface LegalSection {
  title: string;
  content: string;
  items?: { label?: string; desc: string }[];
}

export interface LegalPageProps {
  title: string;
  updated: string;
  crumbs: BreadcrumbItem[];
  sections: LegalSection[];
}

export default function LegalPage({
  title,
  updated,
  crumbs,
  sections,
}: LegalPageProps) {
  return (
    <>
      <PageHead
        crumbs={crumbs}
        title={title}
        lead={`Last updated: ${updated}`}
      />
      <div className="wrap-page">
        <div className="prose-text">
          {sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              <p>{section.content}</p>
              {section.items && (
                <ul>
                  {section.items.map((item) => (
                    <li key={item.desc}>
                      {item.label && (
                        <>
                          <strong>{item.label}</strong> —{" "}
                        </>
                      )}
                      {item.desc}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
