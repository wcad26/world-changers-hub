import { createFileRoute, useLocation } from "@tanstack/react-router";
import Page from "@/pages/admin/super/DCG";
import SuperAdminSessionRoute from "@/components/auth/SuperAdminSessionRoute";
import SuperAdminLayout from "@/components/admin/SuperAdminLayout";
import SuperAdminErrorBoundary from "@/components/auth/SuperAdminErrorBoundary";

function RoutePage() {
  const location = useLocation();
  return (<SuperAdminSessionRoute><SuperAdminLayout><SuperAdminErrorBoundary resetKey={location.pathname}><Page /></SuperAdminErrorBoundary></SuperAdminLayout></SuperAdminSessionRoute>);
}

export const Route = createFileRoute("/admin/super/dcg")({
  component: RoutePage,
  head: () => ({
    meta: [
      { title: "Global DCG Network | WCA Super Admin" },
      { name: "description", content: "View WCA Deeper Christian Groups, leaders and membership across all regions." },
      { property: "og:title", content: "Global DCG Network | WCA Super Admin" },
      { property: "og:description", content: "View WCA Deeper Christian Groups, leaders and membership across all regions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
