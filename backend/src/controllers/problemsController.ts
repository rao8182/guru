import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../utils/prisma";
import { trackAnalytics } from "../services/analyticsService";
import { runCsvIngestion } from "../services/csvIngestion";

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  category: z.string().optional(),
  search: z.string().optional()
});

const searchQuerySchema = z.object({
  q: z.string().min(1)
});

function formatProblem(problem: {
  id: string;
  title: string;
  category: string;
  rawPrescription: string;
  aiScriptJSON: unknown;
  images: { id: string; imageUrl: string }[];
  createdAt: Date;
  engagement: { likes: number; comments: number } | null;
}) {
  return {
    id: problem.id,
    title: problem.title,
    category: problem.category,
    rawPrescription: problem.rawPrescription,
    aiScriptJSON: problem.aiScriptJSON,
    images: problem.images,
    likes: problem.engagement?.likes ?? 0,
    comments: problem.engagement?.comments ?? 0,
    createdAt: problem.createdAt
  };
}

export async function getProblems(req: Request, res: Response): Promise<void> {
  const parsedResult = listQuerySchema.safeParse(req.query);
  if (!parsedResult.success) {
    res.status(400).json({ error: "Invalid query parameters" });
    return;
  }

  const parsed = parsedResult.data;
  const where = {
    ...(parsed.category && parsed.category !== "All" ? { category: parsed.category } : {}),
    ...(parsed.search
      ? {
          title: {
            contains: parsed.search,
            mode: "insensitive" as const
          }
        }
      : {})
  };

  const [items, total] = await Promise.all([
    prisma.problem.findMany({
      where,
      include: { images: true, engagement: true },
      orderBy: { createdAt: "desc" },
      skip: (parsed.page - 1) * parsed.limit,
      take: parsed.limit
    }),
    prisma.problem.count({ where })
  ]);

  res.json({
    data: items.map(formatProblem),
    pagination: {
      page: parsed.page,
      limit: parsed.limit,
      total,
      totalPages: Math.ceil(total / parsed.limit)
    }
  });
}

export async function getProblemById(req: Request, res: Response): Promise<void> {
  const { id } = req.params;

  const problem = await prisma.problem.findUnique({
    where: { id },
    include: { images: true, engagement: true }
  });

  if (!problem) {
    res.status(404).json({ error: "Problem not found" });
    return;
  }

  trackAnalytics("problem_viewed", { problemId: id });
  res.json({ data: formatProblem(problem) });
}

export async function likeProblem(req: Request, res: Response): Promise<void> {
  const { id } = req.params;

  const existingProblem = await prisma.problem.findUnique({ where: { id }, select: { id: true } });
  if (!existingProblem) {
    res.status(404).json({ error: "Problem not found" });
    return;
  }

  const engagement = await prisma.engagement.upsert({
    where: { problemId: id },
    update: { likes: { increment: 1 } },
    create: { problemId: id, likes: 1 }
  });

  trackAnalytics("liked", { problemId: id, likes: engagement.likes });
  res.json({ data: { problemId: id, likes: engagement.likes } });
}

export async function searchProblems(req: Request, res: Response): Promise<void> {
  const parsed = searchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Missing or invalid q query parameter" });
    return;
  }

  const q = parsed.data.q;
  const items = await prisma.problem.findMany({
    where: {
      title: {
        contains: q,
        mode: "insensitive"
      }
    },
    include: { images: true, engagement: true },
    take: 20,
    orderBy: { createdAt: "desc" }
  });

  trackAnalytics("searched", { query: q, results: items.length });

  res.json({ data: items.map(formatProblem) });
}

export async function triggerIngestion(req: Request, res: Response): Promise<void> {
  const filePath = typeof req.body?.filePath === "string" ? req.body.filePath : undefined;
  const summary = await runCsvIngestion({ filePath });

  res.json({
    message: "Ingestion completed",
    summary
  });
}
