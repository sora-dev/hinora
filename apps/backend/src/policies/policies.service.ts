import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PolicyAnalysisStatus,
  PolicyDocumentType,
  PolicyStatus,
  Prisma,
  Role,
} from '@prisma/client';
import type { AuthUser } from '../auth/auth-user';
import { assertPolicyFileContents } from './policy-upload';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { PolicyAnalysisService } from './policy-analysis.service';
import { PolicyContentExtractorService } from './policy-content-extractor.service';
import { PolicyAssignmentsService } from '../policy-assignments/policy-assignments.service';
import { OrganizationSettingsService } from '../organization-settings/organization-settings.service';
import { PrismaService } from '../prisma/prisma.service';
import { SupabaseStorageService } from '../storage/supabase-storage.service';

type ListPoliciesQuery = Record<string, string | undefined>;

const policyInclude = {
  category: {
    select: {
      id: true,
      name: true,
      code: true,
      color: true,
    },
  },
} satisfies Prisma.PolicyInclude;

type PolicyWithCategory = Prisma.PolicyGetPayload<{
  include: typeof policyInclude;
}>;

@Injectable()
export class PoliciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyContentExtractor: PolicyContentExtractorService,
    private readonly policyAnalysisService: PolicyAnalysisService,
    private readonly storage: SupabaseStorageService,
    private readonly policyAssignments: PolicyAssignmentsService,
    private readonly organizationSettings: OrganizationSettingsService,
  ) {}

  async listPolicies(query: ListPoliciesQuery, actor: AuthUser) {
    const page = this.parsePositiveInt(query.page, 1);
    const pageSize = this.parsePositiveInt(query.pageSize, 10);
    const search = this.normalizeOptionalString(query.search);
    const categoryId = this.normalizeOptionalString(query.categoryId);
    const status = this.parseOptionalPolicyStatus(query.status);
    const assignedPolicyIds = await this.resolveAssignedPolicyIds(query, actor);

    if (assignedPolicyIds && assignedPolicyIds.length === 0) {
      const categories = await this.prisma.category.findMany({
        select: {
          id: true,
          name: true,
          code: true,
        },
        orderBy: [{ name: 'asc' }],
      });

      return {
        data: [],
        stats: {
          totalPolicies: 0,
          publishedPolicies: 0,
          draftPolicies: 0,
          underReviewPolicies: 0,
        },
        categoryCounts: {} as Record<string, number>,
        filters: {
          categories,
          statuses: Object.values(PolicyStatus),
        },
        pagination: {
          page,
          pageSize,
          total: 0,
          totalPages: 1,
        },
      };
    }

    const assignedWhere: Prisma.PolicyWhereInput = assignedPolicyIds
      ? { id: { in: assignedPolicyIds } }
      : {};

    const where: Prisma.PolicyWhereInput = {
      AND: [
        assignedWhere,
        search
          ? {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { content: { contains: search, mode: 'insensitive' } },
                { department: { contains: search, mode: 'insensitive' } },
                {
                  category: {
                    name: { contains: search, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {},
        categoryId ? { categoryId } : {},
        status ? { status } : {},
      ],
    };

    const [policies, total, scopedPolicies, categories] = await Promise.all([
      this.prisma.policy.findMany({
        where,
        include: policyInclude,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.policy.count({ where }),
      this.prisma.policy.findMany({
        where: assignedWhere,
        select: {
          status: true,
          categoryId: true,
        },
      }),
      this.prisma.category.findMany({
        select: {
          id: true,
          name: true,
          code: true,
        },
        orderBy: [{ name: 'asc' }],
      }),
    ]);

    const categoryCounts = scopedPolicies.reduce<Record<string, number>>(
      (counts, policy) => {
        if (!policy.categoryId) {
          return counts;
        }

        counts[policy.categoryId] = (counts[policy.categoryId] ?? 0) + 1;
        return counts;
      },
      {},
    );

    return {
      data: policies.map((policy) => this.toPolicyResponse(policy)),
      stats: {
        totalPolicies: scopedPolicies.length,
        publishedPolicies: scopedPolicies.filter(
          (policy) => policy.status === PolicyStatus.PUBLISHED,
        ).length,
        draftPolicies: scopedPolicies.filter(
          (policy) => policy.status === PolicyStatus.DRAFT,
        ).length,
        underReviewPolicies: scopedPolicies.filter(
          (policy) => policy.status === PolicyStatus.UNDER_REVIEW,
        ).length,
      },
      categoryCounts,
      filters: {
        categories,
        statuses: Object.values(PolicyStatus),
      },
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  async extractPreview(file: Express.Multer.File | undefined) {
    if (!file) {
      throw new BadRequestException('file is required.');
    }
    if (!file.buffer?.length) {
      throw new BadRequestException(
        'file buffer is missing. Policy uploads must use memory storage.',
      );
    }
    file.mimetype = assertPolicyFileContents(file);

    const now = new Date();
    const review = new Date(now);
    review.setFullYear(review.getFullYear() + 1);
    const fileTitle = titleFromFileName(file.originalname);
    const version = versionFromFileName(file.originalname) ?? '1.0';

    const [{ text, pageCount }, departmentRows, categoryRows] = await Promise.all([
      this.policyContentExtractor.extractDocumentFromUploadedFile(file),
      this.prisma.department.findMany({
        where: { status: 'ACTIVE' },
        select: { name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.category.findMany({
        where: { status: 'ACTIVE' },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const departmentNames = departmentRows.map((row) => row.name);
    const contentTitle = headingFromText(text) ?? fileTitle;
    const localDescription = descriptionFromText(text);
    const localKeywords = keywordsFromText(text);
    const localDepartment = matchLabel(text, departmentNames) ?? matchLabel(fileTitle, departmentNames);
    const matchedCategory =
      categoryRows.find((row) =>
        `${contentTitle} ${text ?? ''}`.toLowerCase().includes(row.name.toLowerCase()),
      ) ?? null;
    const localType = typeFromText(`${contentTitle} ${text ?? ''}`);

    let source: 'ai' | 'document' | 'filename' = text ? 'document' : 'filename';
    let title = contentTitle;
    let description = localDescription;
    let department = localDepartment ?? '';
    let keywords = localKeywords;
    let type = localType;
    let categoryId = matchedCategory?.id ?? '';

    if (text && (await this.isAiPolicyAnalysisEnabled())) {
      const ai = await this.policyAnalysisService.extractUploadPreview({
        fileTitle,
        content: text,
        departments: departmentNames,
      });
      if (ai) {
        source = 'ai';
        title = ai.title || title;
        description = ai.description || description;
        department = ai.department ?? department;
        keywords = ai.keywords.length > 0 ? ai.keywords : keywords;
        type = ai.type;
      }
    }

    if (!description) {
      description = `Review and complete this description for ${title}.`;
    }

    return {
      data: {
        title,
        description: description.slice(0, 500),
        version,
        department,
        pages: pageCount ? String(pageCount) : '',
        language: detectLanguage(text),
        keywords,
        categoryId,
        type,
        source,
        extractedTextChars: text?.length ?? 0,
        effectiveDate: toDateInputValue(now),
        reviewDate: toDateInputValue(review),
      },
    };
  }

  async uploadPolicy(file: Express.Multer.File | undefined, body: Record<string, unknown>) {
    if (!file) {
      throw new BadRequestException('file is required.');
    }

    if (!file.buffer?.length) {
      throw new BadRequestException(
        'file buffer is missing. Policy uploads must use memory storage.',
      );
    }
    file.mimetype = assertPolicyFileContents(file);

    const title = this.readRequiredString(body.title, 'title');
    const description = this.normalizeOptionalString(body.description);
    const categoryId = this.readRequiredString(body.categoryId, 'categoryId');
    const department = this.readRequiredString(body.department, 'department');
    const type = this.parsePolicyDocumentType(body.type);
    const status = this.parsePolicyStatus(body.status);
    const createdBy =
      this.normalizeOptionalString(body.createdBy) ?? 'John Dela Cruz';

    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      throw new NotFoundException(`Category ${categoryId} was not found.`);
    }

    const uploaded = await this.storage.uploadPolicyFile(file);
    const analyze = await this.isAiPolicyAnalysisEnabled();

    try {
      const extractedContent =
        await this.policyContentExtractor.extractFromUploadedFile(file);

      const createdPolicy = await this.prisma.policy.create({
        data: {
          title,
          description,
          fileName: file.originalname,
          filePath: uploaded.filePath,
          fileType: file.mimetype,
          department,
          type,
          status,
          createdBy,
          categoryId,
          content: extractedContent,
          analysisStatus: analyze
            ? PolicyAnalysisStatus.IN_PROGRESS
            : PolicyAnalysisStatus.NOT_STARTED,
          analysisRequestedAt: analyze ? new Date() : null,
          isActive: status !== PolicyStatus.ARCHIVED,
        },
        include: policyInclude,
      });

      const policy = analyze
        ? await this.persistPolicyAnalysis(createdPolicy.id, createdBy)
        : createdPolicy;

      return {
        data: this.toPolicyResponse(policy),
      };
    } catch (error: unknown) {
      this.handlePrismaError(error);
    }
  }

  async updatePolicy(
    id: string,
    file: Express.Multer.File | undefined,
    body: Record<string, unknown>,
  ) {
    const existing = await this.findPolicyById(id);

    if (!existing) {
      throw new NotFoundException(`Policy ${id} was not found.`);
    }

    if (file && !file.buffer?.length) {
      throw new BadRequestException(
        'file buffer is missing. Policy uploads must use memory storage.',
      );
    }
    if (file) {
      file.mimetype = assertPolicyFileContents(file);
    }

    const title = this.readRequiredString(body.title, 'title');
    const description = this.normalizeOptionalString(body.description);
    const categoryId = this.readRequiredString(body.categoryId, 'categoryId');
    const department = this.readRequiredString(body.department, 'department');
    const type = this.parsePolicyDocumentType(body.type);
    const status = this.parsePolicyStatus(body.status);
    const updatedBy =
      this.normalizeOptionalString(body.updatedBy) ??
      this.normalizeOptionalString(body.createdBy) ??
      'Admin User';

    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!category) {
      throw new NotFoundException(`Category ${categoryId} was not found.`);
    }

    const data: Prisma.PolicyUncheckedUpdateInput = {
      title,
      description,
      department,
      type,
      status,
      categoryId,
      version: existing.version,
      isActive: status !== PolicyStatus.ARCHIVED,
    };

    const analyze = file ? await this.isAiPolicyAnalysisEnabled() : false;

    if (file) {
      const uploaded = await this.storage.uploadPolicyFile(file);
      const extractedContent =
        await this.policyContentExtractor.extractFromUploadedFile(file);
      data.version = existing.version + 1;
      data.fileName = file.originalname;
      data.filePath = uploaded.filePath;
      data.fileType = file.mimetype;
      data.content = extractedContent;
      data.analysisStatus = analyze
        ? PolicyAnalysisStatus.IN_PROGRESS
        : PolicyAnalysisStatus.NOT_STARTED;
      data.analysisProvider = null;
      data.analysisModel = null;
      data.analysisError = null;
      data.analysisRequestedAt = analyze ? new Date() : null;
      data.analysisCompletedAt = null;
    }

    try {
      const updatedPolicy = await this.prisma.policy.update({
        where: { id },
        data,
        include: policyInclude,
      });

      if (file && analyze) {
        const analyzed = await this.persistPolicyAnalysis(
          updatedPolicy.id,
          updatedBy,
          true,
        );

        return {
          data: this.toPolicyResponse(analyzed),
        };
      }

      return {
        data: this.toPolicyResponse(updatedPolicy),
      };
    } catch (error: unknown) {
      this.handlePrismaError(error);
    }
  }

  async getPolicyFile(
    id: string,
    query: ListPoliciesQuery = {},
    actor: AuthUser,
  ) {
    await this.assertLibraryAccess(id, query, actor);
    const policy = await this.findPolicyById(id);

    if (!policy) {
      throw new NotFoundException(`Policy ${id} was not found.`);
    }

    if (this.storage.isStorageFilePath(policy.filePath)) {
      const url = await this.storage.createSignedUrl(policy.filePath);
      return { kind: 'redirect' as const, url };
    }

    if (this.storage.isLegacyLocalFilePath(policy.filePath)) {
      const absolutePath = this.resolveLegacyLocalPath(policy.filePath);

      if (!absolutePath || !fs.existsSync(absolutePath)) {
        throw new NotFoundException(
          'This policy file is missing from local storage. Re-upload the PDF so it is stored in Supabase Storage.',
        );
      }

      return {
        kind: 'buffer' as const,
        buffer: fs.readFileSync(absolutePath),
        contentType: policy.fileType || 'application/pdf',
        fileName: policy.fileName,
      };
    }

    // Fallback: treat unknown paths as storage object keys.
    const url = await this.storage.createSignedUrl(policy.filePath);
    return { kind: 'redirect' as const, url };
  }

  async getPolicyById(
    id: string,
    query: ListPoliciesQuery = {},
    actor: AuthUser,
  ) {
    const assignedPolicyIds = await this.assertLibraryAccess(id, query, actor);
    const foundPolicy = await this.findPolicyById(id);

    if (!foundPolicy) {
      throw new NotFoundException(`Policy ${id} was not found.`);
    }

    const policy = await this.ensurePolicyContent(foundPolicy);

    const relatedPolicies = await this.prisma.policy.findMany({
      where: {
        AND: [
          { id: { not: policy.id } },
          assignedPolicyIds ? { id: { in: assignedPolicyIds } } : {},
          { categoryId: policy.categoryId ?? undefined },
          { status: PolicyStatus.PUBLISHED },
        ],
      },
      include: policyInclude,
      orderBy: [{ updatedAt: 'desc' }],
      take: 4,
    });

    return {
      data: {
        ...this.toPolicyResponse(policy),
        content: policy.content,
        version: policy.version,
        isActive: policy.isActive,
        summaryShort: policy.summaryShort,
        summaryLong: policy.summaryLong,
        keyPoints: this.readStringArray(policy.keyPoints),
        suggestedQuestions: this.readStringArray(policy.suggestedQuestions),
      },
      relatedPolicies: relatedPolicies.map((relatedPolicy) =>
        this.toPolicyResponse(relatedPolicy),
      ),
    };
  }

  async reanalyzePolicy(id: string, body: Record<string, unknown>) {
    if (!(await this.isAiPolicyAnalysisEnabled())) {
      throw new BadRequestException(
        'AI policy analysis is disabled in System Settings.',
      );
    }

    const requestedBy =
      this.normalizeOptionalString(body.requestedBy) ?? 'John Dela Cruz';

    const policy = await this.findPolicyById(id);

    if (!policy) {
      throw new NotFoundException(`Policy ${id} was not found.`);
    }

    const analyzedPolicy = await this.persistPolicyAnalysis(
      policy.id,
      requestedBy,
      true,
    );

    return {
      data: this.toPolicyResponse(analyzedPolicy),
      message: 'Policy analysis refreshed successfully.',
    };
  }

  private isAssignedLibraryQuery(query: ListPoliciesQuery) {
    const flag = (
      query.assignedToMe ??
      query.visibility ??
      ''
    ).toLowerCase();

    return flag === '1' || flag === 'true' || flag === 'assigned';
  }

  private async resolveAssignedPolicyIds(
    query: ListPoliciesQuery,
    actor: AuthUser,
  ) {
    const restrictToAssigned = actor.role === Role.EMPLOYEE;
    if (!restrictToAssigned && !this.isAssignedLibraryQuery(query)) {
      return null;
    }

    return this.policyAssignments.assignedPolicyIdsForUser(actor.id);
  }

  private async assertLibraryAccess(
    policyId: string,
    query: ListPoliciesQuery,
    actor: AuthUser,
  ) {
    const assignedPolicyIds = await this.resolveAssignedPolicyIds(query, actor);

    if (!assignedPolicyIds) {
      return null;
    }

    if (!assignedPolicyIds.includes(policyId)) {
      throw new ForbiddenException('This policy is not assigned to you.');
    }

    return assignedPolicyIds;
  }

  private findPolicyById(id: string) {
    return this.prisma.policy.findUnique({
      where: { id },
      include: policyInclude,
    });
  }

  private toPolicyResponse(policy: PolicyWithCategory) {
    return {
      id: policy.id,
      title: policy.title,
      description: policy.description,
      fileName: policy.fileName,
      filePath: policy.filePath,
      fileType: policy.fileType,
      department: policy.department,
      type: policy.type,
      status: policy.status,
      version: policy.version,
      isActive: policy.isActive,
      createdAt: policy.createdAt,
      updatedAt: policy.updatedAt,
      createdBy: policy.createdBy,
      category: policy.category,
      analysisStatus: policy.analysisStatus,
      analysisProvider: policy.analysisProvider,
      analysisModel: policy.analysisModel,
      analysisError: policy.analysisError,
      analysisRequestedAt: policy.analysisRequestedAt,
      analysisCompletedAt: policy.analysisCompletedAt,
      summaryShort: policy.summaryShort,
      summaryLong: policy.summaryLong,
      keyPoints: this.readStringArray(policy.keyPoints),
      suggestedQuestions: this.readStringArray(policy.suggestedQuestions),
    };
  }

  private async ensurePolicyContent(policy: PolicyWithCategory) {
    if (policy.content) {
      return policy;
    }

    let extractedContent: string | null = null;

    if (this.storage.isStorageFilePath(policy.filePath)) {
      try {
        const buffer = await this.storage.downloadFile(policy.filePath);
        extractedContent = await this.policyContentExtractor.extractFromBuffer(
          buffer,
          policy.fileType,
          policy.fileName,
        );
      } catch {
        extractedContent = null;
      }
    } else {
      extractedContent = await this.policyContentExtractor.extractFromStoredFile(
        policy.filePath,
        policy.fileType,
      );
    }

    if (!extractedContent) {
      return policy;
    }

    return this.prisma.policy.update({
      where: { id: policy.id },
      data: {
        content: extractedContent,
      },
      include: policyInclude,
    });
  }

  private resolveLegacyLocalPath(filePath: string) {
    const normalizedPath = filePath.replace(/^\/+/, '');
    const candidates = [
      join(process.cwd(), normalizedPath),
      join(process.cwd(), 'apps', 'backend', normalizedPath),
    ];

    return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
  }

  private async isAiPolicyAnalysisEnabled() {
    const settings = await this.organizationSettings.getSystemSettings();
    return settings.aiPolicyAnalysis;
  }

  private async persistPolicyAnalysis(
    policyId: string,
    requestedBy: string,
    refreshRequestedAt = false,
  ) {
    if (!(await this.isAiPolicyAnalysisEnabled())) {
      const foundPolicy = await this.findPolicyById(policyId);
      if (!foundPolicy) {
        throw new NotFoundException(`Policy ${policyId} was not found.`);
      }
      return foundPolicy;
    }

    const foundPolicy = await this.findPolicyById(policyId);

    if (!foundPolicy) {
      throw new NotFoundException(`Policy ${policyId} was not found.`);
    }

    const policy = await this.ensurePolicyContent(foundPolicy);

    const requestedAt = new Date();

    await this.prisma.policy.update({
      where: { id: policy.id },
      data: {
        analysisStatus: PolicyAnalysisStatus.IN_PROGRESS,
        analysisRequestedAt: refreshRequestedAt ? requestedAt : policy.analysisRequestedAt ?? requestedAt,
        analysisCompletedAt: null,
        analysisError: null,
      },
    });

    try {
      const analysis = await this.policyAnalysisService.analyzePolicy({
        id: policy.id,
        title: policy.title,
        description: policy.description,
        department: policy.department,
        type: policy.type,
        status: policy.status,
        createdBy: policy.createdBy,
        categoryName: policy.category?.name ?? null,
        content: policy.content,
      });

      return this.prisma.policy.update({
        where: { id: policy.id },
        data: {
          analysisStatus: PolicyAnalysisStatus.COMPLETED,
          analysisProvider: analysis.analysisProvider,
          analysisModel: analysis.analysisModel,
          analysisError: null,
          analysisCompletedAt: new Date(),
          summaryShort: analysis.summaryShort,
          summaryLong: analysis.summaryLong,
          keyPoints: analysis.keyPoints,
          suggestedQuestions: analysis.suggestedQuestions,
        },
        include: policyInclude,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Policy analysis failed.';

      const failedPolicy = await this.prisma.policy.update({
        where: { id: policy.id },
        data: {
          analysisStatus: PolicyAnalysisStatus.FAILED,
          analysisProvider: null,
          analysisModel: null,
          analysisError: message,
          analysisCompletedAt: null,
        },
        include: policyInclude,
      });

      return failedPolicy;
    }
  }

  private readStringArray(value: Prisma.JsonValue | null) {
    if (!Array.isArray(value)) {
      return [];
    }

    return value.filter((item): item is string => typeof item === 'string');
  }

  private parsePositiveInt(value: string | undefined, fallback: number) {
    const parsed = Number.parseInt(value ?? '', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }

  private parsePolicyStatus(value: unknown) {
    if (value === undefined || value === null || value === '') {
      return PolicyStatus.DRAFT;
    }

    if (!Object.values(PolicyStatus).includes(value as PolicyStatus)) {
      throw new BadRequestException(
        'status must be DRAFT, UNDER_REVIEW, PUBLISHED, or ARCHIVED.',
      );
    }

    return value as PolicyStatus;
  }

  private parseOptionalPolicyStatus(value: unknown) {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    return this.parsePolicyStatus(value);
  }

  private parsePolicyDocumentType(value: unknown) {
    if (value === undefined || value === null || value === '') {
      return PolicyDocumentType.POLICY;
    }

    if (!Object.values(PolicyDocumentType).includes(value as PolicyDocumentType)) {
      throw new BadRequestException(
        'type must be POLICY, GUIDELINE, or PROCEDURE.',
      );
    }

    return value as PolicyDocumentType;
  }

  private readRequiredString(value: unknown, fieldName: string) {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException(`${fieldName} is required.`);
    }

    return value.trim();
  }

  private normalizeOptionalString(value: unknown) {
    if (typeof value !== 'string') {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private handlePrismaError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new BadRequestException(
          'A policy with the same unique value already exists.',
        );
      }
    }

    throw error;
  }
}

function titleFromFileName(fileName: string) {
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const cleaned = baseName
    .replace(/\bv?\d+(?:\.\d+)*\b/gi, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Untitled Policy';
}

function versionFromFileName(fileName: string) {
  const match = fileName.match(/\bv?(\d+(?:\.\d+)*)\b/i);
  return match?.[1] ?? null;
}

function headingFromText(text: string | null) {
  if (!text) {
    return null;
  }

  const lines = text
    .split(/\n|(?<=[.!?])\s+/)
    .map((line) => line.trim().replace(/[.]+$/, ''))
    .filter((line) => line.length >= 8 && line.length <= 90 && /[A-Za-z]/.test(line));

  const heading = lines.find(
    (line) =>
      /policy|procedure|guideline|manual|standard/i.test(line) &&
      !/^(page|table of contents|confidential)/i.test(line),
  );
  return heading ?? lines[0] ?? null;
}

function descriptionFromText(text: string | null) {
  if (!text) {
    return '';
  }

  const sentences = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 40);

  return sentences.slice(0, 2).join(' ').slice(0, 500);
}

function keywordsFromText(text: string | null) {
  if (!text) {
    return [];
  }

  const stop = new Set([
    'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were',
    'will', 'shall', 'must', 'have', 'has', 'been', 'not', 'any', 'all', 'may',
    'can', 'into', 'their', 'they', 'them', 'our', 'its', 'also', 'such',
    'including', 'under', 'over', 'each', 'other', 'than', 'when', 'where',
    'which', 'who', 'what', 'how', 'should', 'would', 'could', 'policy',
    'document', 'section', 'page',
  ]);

  const counts = new Map<string, number>();
  for (const raw of text.toLowerCase().match(/[a-z][a-z-]{3,24}/g) ?? []) {
    if (stop.has(raw)) continue;
    counts.set(raw, (counts.get(raw) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 8)
    .map(([word]) => word.replace(/^\w/, (letter) => letter.toUpperCase()));
}

function matchLabel(haystack: string | null, labels: string[]) {
  if (!haystack) {
    return null;
  }
  const lower = haystack.toLowerCase();
  return labels.find((label) => lower.includes(label.toLowerCase())) ?? null;
}

function typeFromText(haystack: string) {
  const lower = haystack.toLowerCase();
  if (lower.includes('procedure')) return PolicyDocumentType.PROCEDURE;
  if (lower.includes('guideline')) return PolicyDocumentType.GUIDELINE;
  return PolicyDocumentType.POLICY;
}

function detectLanguage(text: string | null) {
  if (!text) {
    return 'English';
  }
  const letters = text.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letters.length < 20) {
    return 'English';
  }
  const ascii = letters.replace(/[^A-Za-z]/g, '').length;
  return ascii / letters.length > 0.85 ? 'English' : 'Undetermined';
}

function toDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}
