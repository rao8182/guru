import fs from "fs";
import path from "path";
import crypto from "crypto";
import csv from "csv-parser";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../utils/prisma";
import { logger } from "../utils/logger";
import { generateScript } from "./aiService";
import { CanonicalCsvRow, ColumnMapping, IngestionSummary } from "./types";

const FIELD_ALIASES: Record<keyof ColumnMapping, string[]> = {
  problem_title: [
    "problem_title",
    "title",
    "problem",
    "issue",
    "disease",
    "query",
    "problem_description",
    "problemdescription"
  ],
  category: ["category", "type", "group", "problem_category", "problemcategory", "cattle_tags"],
  prescription_text: [
    "solution_steps",
    "solutionsteps",
    "prescription_text",
    "prescription",
    "advice",
    "solution",
    "treatment",
    "solution_reason",
    "solutionreason",
    "description",
    "problem_description"
  ],
  medicine_name: [
    "medicine_name",
    "medicine",
    "drug",
    "medication",
    "solution_medicine",
    "solutionmedicine"
  ],
  dosage: ["dosage", "dose", "qty", "quantity", "solution_dosage", "solutiondosage"],
  notes: [
    "notes",
    "note",
    "remarks",
    "additional_notes",
    "solution_reason",
    "meta_data",
    "meta_json"
  ],
  image_url: [
    "image_url",
    "image",
    "imageurl",
    "photo",
    "photo_url",
    "prescription_images",
    "prescription_images_arr"
  ]
};

const rowSchema = z.object({
  rowNumber: z.number().int().positive(),
  problemTitle: z.string().min(2),
  category: z.string().min(1),
  prescriptionText: z.string().min(5),
  medicineName: z.string().optional(),
  dosage: z.string().optional(),
  notes: z.string().optional(),
  imageUrl: z.string().optional(),
  raw: z.record(z.string())
});

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function detectColumnMapping(headers: string[]): ColumnMapping {
  const normalizedHeaders = headers.map((header) => ({
    raw: header,
    normalized: normalize(header)
  }));

  const mapping: ColumnMapping = {};

  for (const field of Object.keys(FIELD_ALIASES) as (keyof ColumnMapping)[]) {
    const aliases = FIELD_ALIASES[field].map(normalize);

    let match = normalizedHeaders.find((header) => aliases.includes(header.normalized));
    if (!match) {
      match = normalizedHeaders.find((header) =>
        aliases.some((alias) => header.normalized.includes(alias))
      );
    }

    if (match) {
      mapping[field] = match.raw;
    }
  }

  return mapping;
}

function toSafeString(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }

  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
}

function mapRawRow(
  row: Record<string, string>,
  mapping: ColumnMapping,
  rowNumber: number
): CanonicalCsvRow {
  const pick = (field: keyof ColumnMapping): string => {
    const mappedKey = mapping[field];
    return mappedKey ? toSafeString(row[mappedKey]) : "";
  };

  return {
    rowNumber,
    problemTitle: pick("problem_title") || pick("category") || `Problem Row ${rowNumber}`,
    category: pick("category") || "General",
    prescriptionText: pick("prescription_text") || pick("notes"),
    medicineName: pick("medicine_name") || undefined,
    dosage: pick("dosage") || undefined,
    notes: pick("notes") || undefined,
    imageUrl: pick("image_url") || undefined,
    raw: row
  };
}

function parseImageUrls(value?: string): string[] {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed
        .map((token) => toSafeString(token))
        .filter((token) => token.startsWith("http"));
    }
  } catch {
    // not a JSON array, continue with token split parsing
  }

  return value
    .split(/[,;]+/)
    .map((token) => token.trim().replace(/^[\s"'\[\]]+|[\s"'\[\]]+$/g, ""))
    .filter((token) => token.startsWith("http"));
}

function buildSourceHash(row: CanonicalCsvRow): string {
  return crypto
    .createHash("sha256")
    .update(
      [row.problemTitle, row.prescriptionText, row.medicineName ?? "", row.dosage ?? ""].join("|")
    )
    .digest("hex");
}

function resolveCsvPath(explicitPath?: string): string {
  const candidates = [
    explicitPath,
    process.env.CSV_FILE_PATH,
    "/mnt/data/New_Query_2026_02_08_12_15am (1) (1).csv",
    "/Users/anjali/Downloads/New_Query_2026_02_08_12_15am (1) (1).csv",
    path.join(process.cwd(), "New_Query_2026_02_08_12_15am (1) (1).csv")
  ].filter((value): value is string => Boolean(value));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(`CSV file not found. Checked: ${candidates.join(", ")}`);
}

async function readCsvRows(filePath: string): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  return new Promise((resolve, reject) => {
    const rows: Record<string, string>[] = [];
    let headers: string[] = [];

    fs.createReadStream(filePath)
      .pipe(csv())
      .on("headers", (headerList: string[]) => {
        headers = headerList;
      })
      .on("data", (rawRow: Record<string, unknown>) => {
        const row: Record<string, string> = {};
        for (const [key, value] of Object.entries(rawRow)) {
          row[key] = toSafeString(value);
        }
        rows.push(row);
      })
      .on("end", () => resolve({ headers, rows }))
      .on("error", reject);
  });
}

async function processRow(row: CanonicalCsvRow): Promise<"created" | "duplicate"> {
  const sourceHash = buildSourceHash(row);

  const existing = await prisma.problem.findUnique({
    where: { sourceHash },
    select: { id: true }
  });

  if (existing) {
    logger.info(`Row ${row.rowNumber} skipped: duplicate`, { problemId: existing.id });
    return "duplicate";
  }

  const script = await generateScript(row);
  const imageUrls = parseImageUrls(row.imageUrl);

  try {
    await prisma.problem.create({
      data: {
        title: row.problemTitle,
        category: row.category,
        rawPrescription: row.prescriptionText,
        aiScriptJSON: script,
        sourceHash,
        images: imageUrls.length
          ? {
              create: imageUrls.map((imageUrl) => ({ imageUrl }))
            }
          : undefined,
        engagement: { create: {} }
      }
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      logger.warn(`Row ${row.rowNumber} duplicate by DB unique constraint`);
      return "duplicate";
    }

    throw error;
  }

  logger.info(`Row ${row.rowNumber} stored`, {
    title: row.problemTitle,
    category: row.category
  });

  return "created";
}

interface IngestionOptions {
  filePath?: string;
}

export async function runCsvIngestion(
  options: IngestionOptions = {}
): Promise<IngestionSummary> {
  const csvPath = resolveCsvPath(options.filePath);
  const { headers, rows } = await readCsvRows(csvPath);
  const mapping = detectColumnMapping(headers);

  const missingColumns = (Object.keys(FIELD_ALIASES) as (keyof ColumnMapping)[]).filter(
    (field) => !mapping[field]
  );

  const missingRequiredColumns = ["problem_title", "prescription_text"].filter(
    (required) => !mapping[required as keyof ColumnMapping]
  );

  if (missingColumns.length > 0) {
    logger.warn("CSV fields missing from mapping", { missingColumns, headers, mapping });
  }

  if (missingRequiredColumns.length > 0) {
    logger.error("Missing required CSV columns", {
      missingRequiredColumns,
      headers,
      mapping
    });
    throw new Error(
      `CSV is missing required columns: ${missingRequiredColumns.join(", ")}`
    );
  }

  const summary: IngestionSummary = {
    csvPath,
    totalRows: rows.length,
    validRows: 0,
    processedRows: 0,
    successRows: 0,
    skippedDuplicates: 0,
    malformedRows: 0,
    failedRows: 0,
    missingColumns
  };

  const validRows: CanonicalCsvRow[] = [];

  rows.forEach((rawRow, index) => {
    const mapped = mapRawRow(rawRow, mapping, index + 1);
    const parsed = rowSchema.safeParse(mapped);

    if (!parsed.success) {
      summary.malformedRows += 1;
      logger.warn(`Row ${index + 1} malformed, skipping`, {
        issues: parsed.error.issues.map((issue) => issue.message)
      });
      return;
    }

    validRows.push(parsed.data);
  });

  summary.validRows = validRows.length;

  const BATCH_SIZE = 5;
  for (let index = 0; index < validRows.length; index += BATCH_SIZE) {
    const batch = validRows.slice(index, index + BATCH_SIZE);

    const results = await Promise.allSettled(
      batch.map(async (row) => {
        const status = await processRow(row);
        return { status, rowNumber: row.rowNumber };
      })
    );

    for (const result of results) {
      summary.processedRows += 1;

      if (result.status === "fulfilled") {
        if (result.value.status === "created") {
          summary.successRows += 1;
        } else {
          summary.skippedDuplicates += 1;
        }
      } else {
        summary.failedRows += 1;
        logger.error("Row failed", result.reason);
      }
    }
  }

  logger.info("CSV ingestion finished", summary);

  return summary;
}
