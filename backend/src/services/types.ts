export interface CanonicalCsvRow {
  rowNumber: number;
  problemTitle: string;
  category: string;
  prescriptionText: string;
  medicineName?: string;
  dosage?: string;
  notes?: string;
  imageUrl?: string;
  raw: Record<string, string>;
}

export interface ColumnMapping {
  problem_title?: string;
  category?: string;
  prescription_text?: string;
  medicine_name?: string;
  dosage?: string;
  notes?: string;
  image_url?: string;
}

export interface IngestionSummary {
  csvPath: string;
  totalRows: number;
  validRows: number;
  processedRows: number;
  successRows: number;
  skippedDuplicates: number;
  malformedRows: number;
  failedRows: number;
  missingColumns: string[];
}

export type AnalyticsEvent =
  | "problem_viewed"
  | "audio_played"
  | "liked"
  | "searched";
