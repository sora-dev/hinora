import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  BackupStatus,
  PolicyAnalysisStatus,
  PolicyAssignmentScope,
  PolicyAssignmentStatus,
  PolicyStatus,
  UserStatus,
} from '@prisma/client';
import { PolicyAssignmentsService } from '../policy-assignments/policy-assignments.service';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;

const STATUS_ORDER: PolicyStatus[] = [
  PolicyStatus.PUBLISHED,
  PolicyStatus.UNDER_REVIEW,
  PolicyStatus.DRAFT,
  PolicyStatus.ARCHIVED,
];

const STATUS_LABEL: Record<PolicyStatus, string> = {
  PUBLISHED: 'Published',
  UNDER_REVIEW: 'Under Review',
  DRAFT: 'Draft',
  ARCHIVED: 'Archived',
};

type Assignee = {
  id: string;
  department: string;
  departmentId: string | null;
  locationId: string | null;
  roleTitle: string;
  departmentRef: { id: string; name: string } | null;
  locationRef: { id: string; name: string } | null;
};

type AssignmentRow = {
  policyId: string;
  scopeKind: PolicyAssignmentScope;
  scopeTarget: string;
  scopeLabel: string;
  userIds: string[];
  status: PolicyAssignmentStatus;
};

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyAssignments: PolicyAssignmentsService,
  ) {}

  async adminOverview() {
    const now = new Date();
    const startOfToday = startOfDay(now);
    const last30 = new Date(now.getTime() - 30 * DAY_MS);
    const prev30 = new Date(now.getTime() - 60 * DAY_MS);
    const trendStart = startOfDay(new Date(now.getTime() - 6 * DAY_MS));

    const [
      policyGroups,
      policiesRecent,
      policiesPrevious,
      usersTotal,
      usersActive,
      usersRecent,
      usersPrevious,
      assignments,
      activeUsers,
      completedReads,
      passedTests,
      openedToday,
      openedRecent,
      openedPrevious,
      completionsRecent,
      completionsPrevious,
      passesRecent,
      passesPrevious,
      recentReads,
      weekReads,
      auditLogs,
      reviewPolicies,
      lastBackup,
      analysisGroups,
    ] = await Promise.all([
      this.prisma.policy.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.policy.count({ where: { createdAt: { gte: last30 } } }),
      this.prisma.policy.count({
        where: { createdAt: { gte: prev30, lt: last30 } },
      }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { createdAt: { gte: last30 } } }),
      this.prisma.user.count({
        where: { createdAt: { gte: prev30, lt: last30 } },
      }),
      this.prisma.policyAssignment.findMany({
        where: {
          startAt: { lte: now },
          status: {
            in: [PolicyAssignmentStatus.ACTIVE, PolicyAssignmentStatus.COMPLETED],
          },
        },
        select: {
          policyId: true,
          scopeKind: true,
          scopeTarget: true,
          scopeLabel: true,
          userIds: true,
          status: true,
        },
      }),
      this.prisma.user.findMany({
        where: { status: UserStatus.ACTIVE },
        select: {
          id: true,
          department: true,
          departmentId: true,
          locationId: true,
          roleTitle: true,
          departmentRef: { select: { id: true, name: true } },
          locationRef: { select: { id: true, name: true } },
        },
      }),
      this.prisma.policyReadingProgress.findMany({
        where: { completedAt: { not: null } },
        select: { userId: true, policyId: true },
      }),
      this.prisma.testResult.findMany({
        where: { passed: true },
        select: { userId: true, policyId: true },
      }),
      this.prisma.policyReadingProgress.count({
        where: { lastAccessedAt: { gte: startOfToday } },
      }),
      this.prisma.policyReadingProgress.count({
        where: { lastAccessedAt: { gte: last30 } },
      }),
      this.prisma.policyReadingProgress.count({
        where: { lastAccessedAt: { gte: prev30, lt: last30 } },
      }),
      this.prisma.policyReadingProgress.count({
        where: { completedAt: { gte: last30 } },
      }),
      this.prisma.policyReadingProgress.count({
        where: { completedAt: { gte: prev30, lt: last30 } },
      }),
      this.prisma.testResult.count({
        where: { passed: true, submittedAt: { gte: last30 } },
      }),
      this.prisma.testResult.count({
        where: { passed: true, submittedAt: { gte: prev30, lt: last30 } },
      }),
      this.prisma.policyReadingProgress.groupBy({
        by: ['policyId'],
        where: { lastAccessedAt: { gte: last30 } },
        _count: { _all: true },
      }),
      this.prisma.policyReadingProgress.findMany({
        where: { lastAccessedAt: { gte: trendStart } },
        select: { lastAccessedAt: true },
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          createdAt: true,
          userName: true,
          action: true,
          resource: true,
          details: true,
        },
      }),
      this.prisma.policy.findMany({
        where: { status: PolicyStatus.UNDER_REVIEW },
        orderBy: { updatedAt: 'desc' },
        take: 4,
        select: {
          id: true,
          title: true,
          version: true,
          department: true,
          updatedAt: true,
          createdBy: true,
        },
      }),
      this.prisma.backupRecord.findFirst({
        orderBy: { createdAt: 'desc' },
        select: {
          status: true,
          createdAt: true,
          completedAt: true,
        },
      }),
      this.prisma.policy.groupBy({
        by: ['analysisStatus'],
        _count: { _all: true },
      }),
    ]);

    const policyCounts = new Map(policyGroups.map((row) => [row.status, row._count._all]));
    const policyTotal = [...policyCounts.values()].reduce((sum, count) => sum + count, 0);
    const published = policyCounts.get(PolicyStatus.PUBLISHED) ?? 0;
    const compliance = this.complianceTotals(assignments, activeUsers, completedReads, passedTests);
    const readPolicyIds = recentReads
      .slice()
      .sort((left, right) => right._count._all - left._count._all)
      .slice(0, 5);
    const readPolicies =
      readPolicyIds.length === 0
        ? []
        : await this.prisma.policy.findMany({
            where: { id: { in: readPolicyIds.map((row) => row.policyId) } },
            select: { id: true, title: true },
          });
    const titleById = new Map(readPolicies.map((policy) => [policy.id, policy.title]));

    return {
      data: {
        generatedAt: now.toISOString(),
        stats: {
          policies: {
            total: policyTotal,
            published,
            trendPct: percentChange(policiesRecent, policiesPrevious),
          },
          users: {
            total: usersTotal,
            active: usersActive,
            trendPct: percentChange(usersRecent, usersPrevious),
          },
          acknowledgement: {
            ratePct: compliance.ratePct,
            completed: compliance.completed,
            pending: compliance.pending,
            assigned: compliance.assigned,
            trendPct: percentChange(
              completionsRecent + passesRecent,
              completionsPrevious + passesPrevious,
            ),
          },
          reads: {
            today: openedToday,
            last30Days: openedRecent,
            trendPct: percentChange(openedRecent, openedPrevious),
          },
        },
        policyStatus: STATUS_ORDER.map((status) => {
          const count = policyCounts.get(status) ?? 0;
          return {
            status,
            label: STATUS_LABEL[status],
            count,
            percent: policyTotal === 0 ? 0 : (count / policyTotal) * 100,
          };
        }),
        mostRead: readPolicyIds.map((row) => ({
          policyId: row.policyId,
          title: titleById.get(row.policyId) ?? 'Untitled policy',
          readers: row._count._all,
        })),
        readTrend: bucketDays(trendStart, 7, weekReads.map((row) => row.lastAccessedAt)),
        activity: auditLogs.map((row) => ({
          id: row.id,
          at: row.createdAt.toISOString(),
          action: row.action,
          text: activityText(row),
        })),
        approvals: reviewPolicies.map((policy) => ({
          id: policy.id,
          title: `${policy.title} v${policy.version}`,
          meta: policy.department || policy.createdBy || 'Unassigned',
          at: policy.updatedAt.toISOString(),
          status: 'UNDER_REVIEW' as const,
        })),
        health: {
          database: { label: 'Database', meta: 'Queries are succeeding', badge: 'Healthy' as const },
          ai: this.aiHealth(analysisGroups),
          storage: this.storageHealth(),
          backup: this.backupHealth(lastBackup),
          uptime: {
            label: 'API uptime',
            meta: formatUptime(process.uptime()),
            badge: 'Healthy' as const,
          },
        },
      },
    };
  }

  async employeeOverview(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        preferredName: true,
        roleTitle: true,
        department: true,
        status: true,
      },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException(`User ${userId} was not found.`);
    }

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const assignments = await this.policyAssignments.assignmentsForUser(user.id);
    const policyIds = [...new Set(assignments.map((row) => row.policyId))];

    const [progressRows, bookmarkCount, publishedPolicies, openedThisMonth, announcements] =
      await Promise.all([
        policyIds.length > 0
          ? this.prisma.policyReadingProgress.findMany({
              where: { userId: user.id, policyId: { in: policyIds } },
              select: { policyId: true, completedAt: true },
            })
          : Promise.resolve([] as Array<{ policyId: string; completedAt: Date | null }>),
        this.prisma.policyBookmark.count({ where: { userId: user.id } }),
        policyIds.length > 0
          ? this.prisma.policy.findMany({
              where: { status: PolicyStatus.PUBLISHED, id: { in: policyIds } },
              orderBy: { updatedAt: 'desc' },
              select: { id: true, title: true, updatedAt: true },
            })
          : Promise.resolve([] as Array<{ id: string; title: string; updatedAt: Date }>),
        this.prisma.policyReadingProgress.count({
          where: { userId: user.id, lastAccessedAt: { gte: monthStart } },
        }),
        this.prisma.notificationMessage.findMany({
          where: { userId: user.id, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 4,
          select: {
            id: true,
            title: true,
            body: true,
            createdAt: true,
            policyId: true,
            batch: { select: { audience: true, createdByUserId: true } },
          },
        }),
      ]);

    const completed = new Set(
      progressRows.filter((row) => row.completedAt).map((row) => row.policyId),
    );
    const dueByPolicy = new Map<
      string,
      { title: string; dueAt: Date; policyId: string }
    >();
    for (const assignment of assignments) {
      const title = assignment.policy?.title ?? 'Policy';
      const existing = dueByPolicy.get(assignment.policyId);
      if (!existing || assignment.dueAt < existing.dueAt) {
        dueByPolicy.set(assignment.policyId, {
          policyId: assignment.policyId,
          title,
          dueAt: assignment.dueAt,
        });
      }
    }

    const publishedIds = new Set(publishedPolicies.map((policy) => policy.id));
    const pendingAll = [...dueByPolicy.values()]
      .filter((row) => publishedIds.has(row.policyId) && !completed.has(row.policyId))
      .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
    const pendingAcknowledgments = pendingAll.slice(0, 4).map((row) => {
      const days = Math.ceil((row.dueAt.getTime() - now.getTime()) / DAY_MS);
      const overdue = days < 0;
      const dueSoon = days >= 0 && days <= 7;
      return {
        policyId: row.policyId,
        title: row.title,
        dueAt: row.dueAt.toISOString(),
        dueLabel: overdue
          ? `Overdue ${formatDate(row.dueAt)}`
          : `Due ${formatDate(row.dueAt)}`,
        badge: overdue ? 'Overdue' : dueSoon ? 'Due Soon' : 'Not Due Yet',
        tone: overdue ? 'overdue' : dueSoon ? 'soon' : 'open',
      };
    });

    const posterIds = [
      ...new Set(
        announcements
          .map((row) => row.batch?.createdByUserId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const posters =
      posterIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: posterIds } },
            select: { id: true, firstName: true, lastName: true, preferredName: true },
          })
        : [];
    const posterName = new Map(
      posters.map((row) => [
        row.id,
        row.preferredName?.trim() ||
          `${row.firstName} ${row.lastName}`.trim() ||
          'Admin',
      ]),
    );

    return {
      data: {
        generatedAt: now.toISOString(),
        user: {
          firstName: user.preferredName?.trim() || user.firstName,
          fullName: `${user.firstName} ${user.lastName}`.trim(),
          roleTitle: user.roleTitle || user.department || 'Employee',
        },
        stats: {
          policiesAvailable: publishedPolicies.length,
          pendingAcknowledgments: pendingAll.length,
          bookmarks: bookmarkCount,
          openedThisMonth,
        },
        recentlyUpdated: publishedPolicies.slice(0, 4).map((policy) => ({
          policyId: policy.id,
          title: policy.title,
          updatedAt: policy.updatedAt.toISOString(),
        })),
        pendingAcknowledgments,
        announcements: announcements.map((row) => ({
          id: row.id,
          title: row.title,
          body: row.body,
          createdAt: row.createdAt.toISOString(),
          policyId: row.policyId,
          postedBy: row.batch?.createdByUserId
            ? posterName.get(row.batch.createdByUserId) ?? 'Admin'
            : 'Hinora',
        })),
      },
    };
  }

  private complianceTotals(
    assignments: AssignmentRow[],
    users: Assignee[],
    completedReads: Array<{ userId: string; policyId: string }>,
    passedTests: Array<{ userId: string; policyId: string }>,
  ) {
    const completed = new Set<string>();
    for (const row of completedReads) completed.add(`${row.userId}:${row.policyId}`);
    for (const row of passedTests) completed.add(`${row.userId}:${row.policyId}`);

    const byPolicy = new Map<string, AssignmentRow[]>();
    for (const assignment of assignments) {
      const rows = byPolicy.get(assignment.policyId) ?? [];
      rows.push(assignment);
      byPolicy.set(assignment.policyId, rows);
    }

    let assigned = 0;
    let done = 0;
    for (const [policyId, rows] of byPolicy) {
      const assignedIds = new Set<string>();
      const completedIds = new Set<string>();
      for (const assignment of rows) {
        for (const user of users) {
          if (!assignmentApplies(assignment, user)) continue;
          assignedIds.add(user.id);
          if (
            completed.has(`${user.id}:${policyId}`) ||
            assignment.status === PolicyAssignmentStatus.COMPLETED
          ) {
            completedIds.add(user.id);
          }
        }
      }
      assigned += assignedIds.size;
      done += completedIds.size;
    }

    return {
      assigned,
      completed: done,
      pending: Math.max(0, assigned - done),
      ratePct: assigned === 0 ? 0 : Math.round((done / assigned) * 1000) / 10,
    };
  }

  private aiHealth(
    groups: Array<{ analysisStatus: PolicyAnalysisStatus; _count: { _all: number } }>,
  ) {
    const counts = new Map(groups.map((row) => [row.analysisStatus, row._count._all]));
    const completed = counts.get(PolicyAnalysisStatus.COMPLETED) ?? 0;
    const failed = counts.get(PolicyAnalysisStatus.FAILED) ?? 0;
    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key) {
      return {
        label: 'AI analysis',
        meta: 'OpenAI key is not set',
        badge: 'Not configured' as const,
      };
    }
    if (failed > 0) {
      return {
        label: 'AI analysis',
        meta: `${failed} ${failed === 1 ? 'analysis' : 'analyses'} failed`,
        badge: 'Warning' as const,
      };
    }
    return {
      label: 'AI analysis',
      meta: `${completed} ${completed === 1 ? 'policy' : 'policies'} analyzed`,
      badge: 'Healthy' as const,
    };
  }

  private storageHealth() {
    const configured = Boolean(
      process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    );
    return {
      label: 'File storage',
      meta: configured ? 'Supabase storage is configured' : 'Supabase storage is not configured',
      badge: configured ? ('Healthy' as const) : ('Not configured' as const),
    };
  }

  private backupHealth(
    backup: { status: BackupStatus; createdAt: Date; completedAt: Date | null } | null,
  ) {
    if (!backup) {
      return { label: 'Last backup', meta: 'No backups yet', badge: 'None' as const };
    }
    const when = formatTimestamp(backup.completedAt ?? backup.createdAt);
    if (backup.status === BackupStatus.SUCCESS) {
      return { label: 'Last backup', meta: when, badge: 'Success' as const };
    }
    if (backup.status === BackupStatus.RUNNING) {
      return { label: 'Last backup', meta: `Running since ${when}`, badge: 'Running' as const };
    }
    return { label: 'Last backup', meta: `Failed ${when}`, badge: 'Failed' as const };
  }
}

function assignmentApplies(assignment: AssignmentRow, user: Assignee) {
  if (assignment.scopeKind === PolicyAssignmentScope.ORGANIZATION) return true;
  if (assignment.scopeKind === PolicyAssignmentScope.USER) {
    return assignment.userIds.includes(user.id);
  }
  if (assignment.scopeKind === PolicyAssignmentScope.DEPARTMENT) {
    return (
      user.departmentId === assignment.scopeTarget ||
      user.department === assignment.scopeTarget ||
      user.departmentRef?.id === assignment.scopeTarget ||
      user.departmentRef?.name === assignment.scopeLabel
    );
  }
  if (assignment.scopeKind === PolicyAssignmentScope.LOCATION) {
    return (
      user.locationId === assignment.scopeTarget ||
      user.locationRef?.id === assignment.scopeTarget ||
      user.locationRef?.name === assignment.scopeLabel
    );
  }
  return user.roleTitle === assignment.scopeTarget || user.roleTitle === assignment.scopeLabel;
}

function percentChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Math.round(((current - previous) / previous) * 100);
}

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function dayKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function bucketDays(start: Date, count: number, stamps: Date[]) {
  const days = Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
  const counts = new Map(days.map((date) => [dayKey(date), 0]));
  for (const stamp of stamps) {
    const key = dayKey(stamp);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return days.map((date) => ({
    date: date.toISOString(),
    label: new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date),
    count: counts.get(dayKey(date)) ?? 0,
  }));
}

function activityText(row: {
  userName: string;
  action: AuditAction;
  resource: string;
  details: string;
}) {
  const who = row.userName.trim() || 'Someone';
  const resource = row.resource.trim();
  const detail = row.details.trim();
  if (detail && resource && !detail.includes(resource)) return `${who} · ${detail} · ${resource}`;
  if (detail) return `${who} · ${detail}`;
  if (resource) return `${who} · ${resource}`;
  return `${who} · ${row.action.toLowerCase().replaceAll('_', ' ')}`;
}

function formatUptime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatTimestamp(date: Date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}
