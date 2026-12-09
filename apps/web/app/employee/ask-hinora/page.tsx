import type { Metadata } from "next";
import AskHinoraExperience from "../../../components/ask-hinora/ask-hinora-experience";

export const metadata: Metadata = {
  title: "Hinora | Ask Hinora AI",
  description: "Ask questions about company policies",
};

export default function EmployeeAskHinoraPage() {
  return <AskHinoraExperience variant="employee" />;
}
