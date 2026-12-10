import { PortalAccessGate } from "../../components/dashboard/portal-access-gate";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <PortalAccessGate requiredPortal="admin">{children}</PortalAccessGate>;
}
