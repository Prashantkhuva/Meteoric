import PageTransition from "@/components/layout/PageTransition";
import "@/components/sections/sections.css";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PageTransition>{children}</PageTransition>;
}
