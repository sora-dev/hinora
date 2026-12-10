import EmployeeMaintenanceGate from "../../components/dashboard/employee-maintenance-gate";
import { PortalAccessGate } from "../../components/dashboard/portal-access-gate";

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortalAccessGate requiredPortal="employee">
      <EmployeeMaintenanceGate>{children}</EmployeeMaintenanceGate>
    </PortalAccessGate>
  );
}
