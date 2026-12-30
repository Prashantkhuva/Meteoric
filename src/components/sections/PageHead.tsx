import type { ReactNode } from "react";
import Breadcrumbs, {
  type BreadcrumbItem,
} from "@/components/layout/Breadcrumbs";

import LineArt from "@/components/ui/LineArt";
import type { LineArtName } from "@/data/line-art";

export interface PageHeadProps {
  title: string;
  lead?: ReactNode;
  /** Must match the page's BreadcrumbList JSON-LD. */
  crumbs?: BreadcrumbItem[];
  /** Buttons under the lead text. */
  children?: ReactNode;
  /** Line drawing beside the title. */
  art?: LineArtName;
}

export default function PageHead({
  title,
  lead,
  crumbs = [],
  children,
  art,
}: PageHeadProps) {
  return (
    <>
      <Breadcrumbs items={crumbs} />
      <header className="wrap-page page-head" data-art={art}>
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
        {children && <div className="page-head-actions">{children}</div>}
        {art && <LineArt name={art} />}
      </header>
    </>
  );
}
