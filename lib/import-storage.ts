import type { ImportedBackup } from "./backup";
import { MIXED_CHECKPOINT } from "./practice-session.ts";
import { EXAM_CHECKPOINT } from "./exam-checkpoint.ts";
import { CASE_PROGRESS_PREFIX } from "./case-study-progress.ts";
import { caseStudies } from "./case-study.ts";

export const RECOVERY_KEY = "constitution-import-recovery-v1";
const IMPORT_PENDING = "constitution-import-pending-v1";
const recoveryKeys = new Set([
  "constitution-progress", "constitution-marks", "constitution-annotations",
  "constitution-amendment-reflection-v1", "constitution-read-v1", "pokklong-progress",
  "constitution-blind-v1", MIXED_CHECKPOINT, EXAM_CHECKPOINT,
  ...caseStudies.map(({ id }) => CASE_PROGRESS_PREFIX + id),
]);
type StorageValues = Record<string, string | null>;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export class ImportStorageError extends Error {
  recovered: boolean;
  constructor(recovered: boolean) {
    super("Import could not be stored");
    this.recovered = recovered;
  }
}
/** Preserve a recovery copy before mutations; adopt React state only after success. */
export function persistImport(storage: Store, backup: ImportedBackup) {
  const values: Record<string, string | null> = {
    "constitution-progress": JSON.stringify(backup.progress),
  };
  if (backup.marks !== null)
    values["constitution-marks"] = JSON.stringify(backup.marks);
  if (backup.annotations !== null)
    values["constitution-annotations"] = JSON.stringify(backup.annotations);
  if (backup.reflection !== undefined)
    values["constitution-amendment-reflection-v1"] =
      backup.reflection === null ? null : JSON.stringify(backup.reflection);
  if (backup.read !== undefined)
    values["constitution-read-v1"] = JSON.stringify(backup.read);
  if (backup.pokklong !== undefined)
    values["pokklong-progress"] = JSON.stringify(backup.pokklong);
  if (backup.blind !== undefined) values["constitution-blind-v1"] = backup.blind;
  if (backup.mixed !== undefined) values[MIXED_CHECKPOINT] = backup.mixed;
  if (backup.timed !== undefined) values[EXAM_CHECKPOINT] = backup.timed;
  if (backup.cases) {
    for (const { id } of caseStudies) {
      const record = backup.cases[id];
      values[CASE_PROGRESS_PREFIX + id] = record === null ? null : JSON.stringify(record);
    }
  }
  writeImport(storage, values);
}

/** Existing recovery downloads use this raw map. Restore only notebook keys. */
export function parseRecovery(input: unknown): StorageValues | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const entries = Object.entries(input);
  if (!entries.length || entries.some(([key, value]) =>
    !recoveryKeys.has(key) || (value !== null && (typeof value !== "string" || value.length > 2_000_000))
  )) return null;
  return Object.fromEntries(entries);
}

function writeValue(storage: Store, key: string, value: string | null) {
  if (value === null) storage.removeItem(key);
  else storage.setItem(key, value);
}

export function recoverInterruptedImport(storage: Store) {
  if (storage.getItem(IMPORT_PENDING) !== "1") return;
  const previous = parseRecovery(JSON.parse(storage.getItem(RECOVERY_KEY) ?? "null"));
  if (!previous) throw new ImportStorageError(false);
  for (const [key, value] of Object.entries(previous)) writeValue(storage, key, value);
  storage.removeItem(IMPORT_PENDING);
}

export function restoreRecovery(storage: Store, values: StorageValues) {
  const checked = parseRecovery(values);
  if (!checked) throw new Error("Invalid recovery file");
  writeImport(storage, checked);
}

function writeImport(storage: Store, values: StorageValues) {
  recoverInterruptedImport(storage);
  const previous: StorageValues = {};
  try {
    for (const key of Object.keys(values)) previous[key] = storage.getItem(key);
    storage.setItem(RECOVERY_KEY, JSON.stringify(previous));
    storage.setItem(IMPORT_PENDING, "1");
  } catch {
    throw new ImportStorageError(true);
  }
  try {
    for (const [key, value] of Object.entries(values)) writeValue(storage, key, value);
    storage.removeItem(IMPORT_PENDING);
  } catch {
    try { recoverInterruptedImport(storage); }
    catch { throw new ImportStorageError(false); }
    throw new ImportStorageError(true);
  }
}
