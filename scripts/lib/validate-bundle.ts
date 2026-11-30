// Runs every semantic rule over an in-memory SourceBundle. Used by the CLI and by tests.
import type { SourceBundle } from '../../src/core/dataset/index';
import { buildContext } from './context';
import { IssueList } from './issues';
import { checkIds } from './rules-ids';
import { checkReachability, type ReachReport } from './rules-reach';
import { checkStructure } from './rules-structure';

export interface BundleValidation {
  issues: IssueList;
  reach: ReachReport;
}

export function validateBundle(bundle: SourceBundle, issues = new IssueList()): BundleValidation {
  const ctx = buildContext(bundle);
  checkIds(ctx, issues);
  checkStructure(ctx, issues);
  const reach = checkReachability(ctx, issues);
  return { issues, reach };
}
