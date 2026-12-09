import type { Metadata } from "next";
import { Suspense } from "react";
import ProfileExperience from "../../../components/profile/profile-experience";

export const metadata: Metadata = {
  title: "Hinora | Profile",
  description: "Manage your personal information, security, and preferences",
};

export default function EmployeeProfilePage() {
  return (
    <Suspense>
      <ProfileExperience variant="employee" />
    </Suspense>
  );
}
