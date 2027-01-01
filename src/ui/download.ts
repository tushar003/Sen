import { CSV_BOM, entriesToCsv } from '../domain/csv';
import type { Entry, Household } from '../domain/types';

/** All entries as a CSV file that Excel and Google Sheets open as UTF-8. */
export function csvBlob(entries: readonly Entry[], h: Household): Blob {
  return new Blob([CSV_BOM + entriesToCsv(entries, h)], { type: 'text/csv;charset=utf-8' });
}
