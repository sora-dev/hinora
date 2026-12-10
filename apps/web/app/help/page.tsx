import type { Metadata } from "next";
import { HelpHome } from "../../components/help-center/help-home";

export const metadata: Metadata = {
  title: "Help Center | Hinora",
  description: "Guides for reading policies, taking assessments, and administering Hinora.",
};

export default function HelpCenterPage() {
  return <HelpHome />;
}
