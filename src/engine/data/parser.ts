import Papa from "papaparse";
import type { RawDataset } from "../types.ts";

/**
 * Parse CSV file into a RawDataset using Papa Parse.
 */
export function parseCSV(file: File): Promise<RawDataset> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
      complete(results) {
        if (results.errors.length > 0 && results.data.length === 0) {
          reject(new Error(`CSV parse error: ${results.errors[0].message}`));
          return;
        }

        const rows = results.data as Record<string, string | number>[];
        const columns = results.meta.fields ?? [];

        if (rows.length === 0 || columns.length === 0) {
          reject(new Error("CSV file is empty or has no columns"));
          return;
        }

        // Limit to 50K rows
        const limitedRows = rows.slice(0, 50_000);

        // Classify columns
        const numericColumns: string[] = [];
        const categoricalColumns: string[] = [];

        for (const col of columns) {
          const values = limitedRows
            .map((r) => r[col])
            .filter((v) => v !== null && v !== undefined && v !== "");
          const numericCount = values.filter(
            (v) => typeof v === "number" && !isNaN(v as number)
          ).length;
          if (numericCount / values.length > 0.8) {
            numericColumns.push(col);
          } else {
            categoricalColumns.push(col);
          }
        }

        resolve({
          columns,
          rows: limitedRows,
          numericColumns,
          categoricalColumns,
        });
      },
      error(err: Error) {
        reject(err);
      },
    });
  });
}

/** Get column values as number array (NaN for non-numeric) */
export function getNumericColumn(
  dataset: RawDataset,
  column: string
): number[] {
  return dataset.rows.map((r) => {
    const v = r[column];
    return typeof v === "number" ? v : Number(v);
  });
}

/** Get unique values for a column */
export function getUniqueValues(
  dataset: RawDataset,
  column: string
): (string | number)[] {
  const seen = new Set<string | number>();
  for (const row of dataset.rows) {
    const v = row[column];
    if (v !== null && v !== undefined && v !== "") {
      seen.add(v);
    }
  }
  return [...seen];
}
