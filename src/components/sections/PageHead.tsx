import type { ReactNode } from "react";
import Breadcrumbs, {
  type BreadcrumbItem,
} from "@/components/layout/Breadcrumbs";

export interface PageHeadProps {
  title: string;
  lead?: ReactNode;
  /** Must match the page's BreadcrumbList JSON-LD. */
  crumbs?: BreadcrumbItem[];
  /** Buttons under the lead text. */
  children?: ReactNode;
}

export default function PageHead({
  title,
  lead,
  crumbs = [],
  children,
}: PageHeadProps) {
  return (
    <>
      <Breadcrumbs items={crumbs} />
      <header className="wrap-page page-head">
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
        {children && <div className="page-head-actions">{children}</div>}
      </header>
    </>
  );
}
