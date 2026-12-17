/**
 * Answer-bank audits: per-question additions from the review passes (see docs/QUESTION_BANK.md).
 * Each file in this folder exports `AUDIT`, keyed by question id:
 *   add:    answers, one per string: "Name | alias | alias" (aliases cover nicknames,
 *           abbreviations, other spellings and common misspellings)
 *   reject: recognised but wrong answers: "Name | alias — reason"
 * Additions to a list-based (legacy) question either extend an existing answer's aliases (when a
 * name matches it) or add a new answer.
 */
export interface AuditEntry {
  add?: string[];
  reject?: string[];
  /** Answers that are the same thing: each group becomes one answer (named by its first name). */
  same?: string[][];
  /** Wrong aliases to remove from whichever answer has them ("black pepper" is not a bell pepper). */
  unalias?: string[];
}
export type Audit = Record<string, AuditEntry>;

const files = import.meta.glob<{ AUDIT: Audit }>('./*.ts', { eager: true });

/** Every audit, merged by question id. */
export const AUDITS: Audit = {};
for (const [path, mod] of Object.entries(files)) {
  if (path.endsWith('/index.ts') || !mod.AUDIT) continue;
  for (const [id, e] of Object.entries(mod.AUDIT)) {
    const into = (AUDITS[id] ??= {});
    if (e.add) into.add = [...(into.add ?? []), ...e.add];
    if (e.reject) into.reject = [...(into.reject ?? []), ...e.reject];
    if (e.same) into.same = [...(into.same ?? []), ...e.same];
    if (e.unalias) into.unalias = [...(into.unalias ?? []), ...e.unalias];
  }
}
