import { Suspense } from "react";
import { ListSkeleton } from "../components/Skeleton";
import PageContent from "./PageContent";

export default function Page() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <PageContent />
    </Suspense>
  );
}
