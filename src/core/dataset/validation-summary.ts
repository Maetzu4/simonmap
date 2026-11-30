// Shape of dist-data/validation.json, written by scripts/validate.ts and embedded in the build.
// Pure type: lives in core/ so app/ and ui/ can both use it.

export interface ValidationSummary {
  datasetVersion: string;
  files: number;
  errors: number;
  warnings: number;
  byCode: Record<string, number>;
  poisTotal: number;
  poisAccessible: number;
  poisAssistance: number;
  assistance: { name: string; path: string; support: string | null; reasons: string[] }[];
  warningList: { code: string; message: string }[];
}
