---
title: Quick Start for administrators
description: Upload and publish policies, assign them to staff, set up assessments, monitor compliance, run reports, and manage organization settings and email codes.
product: Hinora
docType: Quick start
version: TBC
lastUpdated: 2026-12-10
status: draft
audience: administrator
---

## What is Hinora? {#what-is-hinora}

Hinora helps your organization share policies with staff and keep track of who has read and acknowledged them. Staff can read policies online, listen to them, take assessments, and acknowledge the policies assigned to them. Administrators can upload and publish policies, assign them to staff, and monitor compliance.

This guide covers the basics for two groups:

- **Staff (employees):** signing in, finding and reading policies, taking assessments, and acknowledging policies.
- **Administrators:** uploading and publishing policies, assigning them, and checking who has completed them.

## Before you start {#before-you-start}

- The Hinora web address for your organization (ask your administrator).
- Your Hinora email address and password (given to you by your administrator).
- A modern web browser on a computer.

## User roles {#user-roles}

Hinora has three account types:

- **Admin**
- **Manager**
- **Employee**

The menus you see depend on the access your administrator has given to your role. This page covers the admin area. For the employee area, see [Quick Start for staff](/hinora/quick-start/staff/).

To sign in to Hinora, including the email code step, see [Sign in](/hinora/quick-start/staff/#sign-in) in the Quick Start for staff.

Administrators use the admin area of Hinora. The admin menu includes **Policy Management**, **Policy Assignments**, **Compliance Center**, **Assessment Builder**, **Reports**, **Users**, and **Settings**.

[Screenshot: Admin dashboard with left menu]

## 1. Upload and publish a policy {#upload-and-publish-a-policy}

1. In the left menu, select **Policy Management**.
2. Select **Upload Policy**. The upload wizard opens. It has four steps: **Upload Document**, **Policy Information**, **AI Processing**, and **Review & Publish**.
3. **Upload Document:** select **Browse Files** and choose the policy document (PDF, DOC, or DOCX).
4. Select **Next: Policy Information**.
5. **Policy Information:** enter the policy details, such as **Policy Title**, **Policy Type** (Policy, Guideline, or Procedure), **Category**, **Department**, **Version**, **Effective Date**, and **Review Date**.
6. Select **Next: AI Processing**.
7. **AI Processing:** choose which AI features to generate for the policy, such as a summary, key highlights, keywords, or assessment questions.
8. Select **Next: Review & Publish**.
9. **Review & Publish:** check the details.
10. Select **Publish Policy** to make the policy available, or **Save as Draft** to finish it later.

    [Screenshot: Upload policy wizard, Review & Publish step]

:::note
A policy can have one of these statuses: **Draft**, **Under Review**, **Published**, or **Archived**. Only assign policies that are published.
:::

:::caution[Important]
The maximum file size is 50 MB.
:::

:::note
PDF is recommended. Word files (DOC/DOCX) can be uploaded, but AI summaries, Listen Mode and AI questions need a PDF.
:::

## 2. Assign a policy to staff {#assign-a-policy-to-staff}

Staff only see and acknowledge policies that are assigned to them.

1. In the left menu, select **Policy Assignments**.
2. Start a new assignment. The assignment wizard has these steps: **Select Policy**, **Assignment Scope**, **Assignment Details**, **Review**, and **Confirm**.
3. **Select Policy:** choose the policy you want to assign.
4. **Assignment Scope:** choose who receives it:
   - **Organization-wide:** all active users.
   - **Department:** users in a specific department.
   - **Branch:** users in a specific branch or location.
   - **Role:** users with a specific role.
   - **Specific Users:** selected individual users.
5. Check the **Scope Preview** to see which users will be included.
6. **Assignment Details:** set the start date, due date, and priority level. Add notes if needed.
7. **Review:** check the details.
8. Select **Confirm Assignment**.

   [Screenshot: Assignment wizard, Assignment Scope step]

## 3. Set up an assessment (optional) {#set-up-an-assessment-optional}

1. In the left menu, select **Assessment Builder**.
2. Choose the policy the assessment is for.
3. Add questions yourself, or use the AI assistant to generate questions from the policy.
4. In the settings, set the **Passing Score (%)**, **Maximum Attempts**, **Time Limit**, and **Wait Between Retakes**.
5. Review the questions, then select **Save & Publish**.

   [Screenshot: Assessment Builder]

:::caution[Important]
Always review AI-generated questions before you publish them.
:::

## 4. Monitor acknowledgements and compliance {#monitor-acknowledgements-and-compliance}

1. In the left menu, select **Compliance Center**.
2. Select a policy from the list.
3. Use the tabs to check progress:
   - **Overview:** a summary for the policy.
   - **Employees:** each assigned employee and their status (**Completed**, **Pending**, **Overdue**, or **Not Started**). Filter by department, location, or status.
   - **Assessment:** average score, pass rate, and attempts.
   - **Notifications:** notification rules, templates, and history. You can also send a notification now.
   - **Certificates:** certificates issued for the policy.
   - **Activity:** a timeline of assignments, assessments, certificates, and notifications for the policy.
4. To download a copy, select **Export Report**.

   [Screenshot: Compliance Center, Employees tab]

## 5. Run reports {#run-reports}

1. In the left menu, select **Reports**.
2. Choose a report from the catalog.
3. Set the date range and filters.
4. View the report, or export it.

## 6. Set your organization's name and logo {#set-your-organizations-name-and-logo}

1. In the left menu, select **Settings**.
2. Open the **General** tab.
3. In **Organization Name**, enter the name of your organization. You can also set the **Organization Code**, **Organization Address**, and **Organization Logo**.
4. Select **Save Changes**.

   [Screenshot: Settings, General tab, Organization Name field]

The organization name and logo appear on certificates.

## 7. Require email codes (MFA) for users {#require-email-codes-mfa-for-users}

1. In the left menu, select **Settings**.
2. Open the **Security** tab.
3. Under **Multi-Factor Authentication (MFA)**, choose one option:
   - **Required for Administrators only:** only users with the **Admin** role must enter an email code after their password. This does not include Managers.
   - **Required for all users:** everyone must enter an email code after their password.
   - **Optional for all users:** users can turn on email codes themselves from **Profile > Security**. This is the default.
4. Select **Save Changes**.

   [Screenshot: Settings Security tab, MFA options]

:::caution[Important]
Email codes are sent by your organization's mail server. The mail server must be set up in **Settings > System** (SMTP settings). If it is not set up, Hinora cannot send the codes.
:::

:::note
There is no admin option to reset a user's email codes in the app yet. A user can turn off their own email codes with their password, unless the organization requires them.
:::

:::tip
Codes are sent by email, so staff can sign in from any device where they can read their email. If they lose access to their email, they should contact their administrator.
:::

---

## Getting help {#getting-help}

If you forgot your password, have trouble signing in, or cannot find a policy assigned to you, contact your administrator.

## Pending decisions (product owner) {#pending-decisions-product-owner}

- **Product version:** confirm the version for the docs. Suggested: v1.0.0.
- **Password reset:** decide the process for resetting passwords. For now, staff are told to contact their administrator.
- **SSO:** decide whether single sign-on is planned.
- **Per-client branding:** decide whether the branding can be set separately for each client.
- **Upload limit:** decide whether the limit should be 100 MB or 50 MB. The upload screen says 100 MB; the server limit is 50 MB.
- **Start Compliance:** decide where the **Start Compliance** button in the policy reader should go.
- **Roles:** confirm which roles clients use.
- **Certificates:** decide whether acknowledging a policy without an assessment should produce a certificate.
