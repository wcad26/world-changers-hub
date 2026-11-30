import { createFileRoute, useLocation } from "@tanstack/react-router";
import Page from "@/pages/admin/super/Events";
import SuperAdminSessionRoute from "@/components/auth/SuperAdminSessionRoute";
import SuperAdminLayout from "@/components/admin/SuperAdminLayout";
import SuperAdminErrorBoundary from "@/components/auth/SuperAdminErrorBoundary";

function RoutePage() {
  const location = useLocation();
  return (<SuperAdminSessionRoute><SuperAdminLayout><SuperAdminErrorBoundary resetKey={location.pathname}><Page /></SuperAdminErrorBoundary></SuperAdminLayout></SuperAdminSessionRoute>);
}

export const Route = createFileRoute("/admin/super/events/")({
  component: RoutePage,
  head: () => ({
    meta: [
      { title: "Global Events | WCA Super Admin" },
      { name: "description", content: "Manage WCA regional, DCG and special events across all regions." },
      { property: "og:title", content: "Global Events | WCA Super Admin" },
      { property: "og:description", content: "Manage WCA regional, DCG and special events across all regions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
