import EmployeeMaintenanceGate from "../../components/dashboard/employee-maintenance-gate";

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  return <EmployeeMaintenanceGate>{children}</EmployeeMaintenanceGate>;
}
