/**
 * Dataset domain: the 60,000-record clinical sheet.
 *
 * The 60,000-row sheet is analysed in the browser, so this service always reads
 * the bundled CSV. It stays a service (rather than a fetch inside a page) so the
 * analytics screens have one data entry point.
 */
import { Dataset, DATASET_URL } from "../data/dataset";
import type { DatasetStats, VitalsInput } from "../data/dataset";


let cached: Promise<Dataset> | null = null;

/** Loads the sheet once per session and shares the parsed copy. */
export function getDataset(): Promise<Dataset> {
  if (!cached) {
    cached = (async () => {
      const response = await fetch(DATASET_URL);
      if (!response.ok) throw new Error(`The dataset could not be loaded (HTTP ${response.status}).`);
      return Dataset.parse(await response.text());
    })().catch((error: unknown) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}

/** Drops the cached sheet (used by the retry buttons). */
export function invalidateDataset(): void {
  cached = null;
}

export async function getDatasetStats(): Promise<DatasetStats> {
  return (await getDataset()).stats();
}

export async function predictVitals(vitals: VitalsInput, k = 25) {
  return (await getDataset()).predict(vitals, k);
}
