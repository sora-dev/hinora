import type { Metadata } from "next";
import AskHinoraExperience from "../../../components/ask-hinora/ask-hinora-experience";

export const metadata: Metadata = {
  title: "Hinora | Ask Hinora AI",
  description: "Ask questions across your entire policy library",
};

export default function AdminAskHinoraPage() {
  return <AskHinoraExperience variant="admin" />;
}
