import type { Metadata } from "next";
import EmployeeSupportExperience from "../../../components/dashboard/employee-support-experience";

export const metadata: Metadata = {
  title: "Hinora | Help & Support",
  description: "Contact IT Support or open the ticketing system",
};

export default function EmployeeSupportPage() {
  return <EmployeeSupportExperience />;
}
