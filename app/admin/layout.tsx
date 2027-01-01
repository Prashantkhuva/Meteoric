import { Suspense } from "react";
import { AdminShell } from "./admin-shell";
import { HomeSkeleton } from "./components/Skeleton";
import "./admin.css";
import type { ReactNode } from "react";

interface AdminLayoutProps {
  children: ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  return (
    <div data-admin className="font-a-body">
      <Suspense
        fallback={
          <div className="h-dvh overflow-hidden bg-a-background p-5 lg:pl-[280px]">
            <HomeSkeleton />
          </div>
        }
      >
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </div>
  );
}
