import type { Metadata } from "next";
import EmployeeDashboard from "../../../components/dashboard/employee-dashboard";

export const metadata: Metadata = {
  title: "Hinora | Employee Dashboard",
  description: "Employee dashboard for Hinora AI Policy Library",
};

export default function EmployeeDashboardPage() {
  return <EmployeeDashboard />;
}
