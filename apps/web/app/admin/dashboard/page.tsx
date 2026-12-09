import type { Metadata } from "next";
import AdminDashboard from "../../../components/dashboard/admin-dashboard";

export const metadata: Metadata = {
  title: "Hinora | Admin Dashboard",
  description: "Administrative overview for Hinora AI Policy Library",
};

export default function AdminDashboardPage() {
  return <AdminDashboard />;
}
