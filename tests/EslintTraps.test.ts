/**
 * Smoke tests that verify ESLint trap rules are enabled and firing.
 */
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';
const PROBE = 'scripts/__lint_probe__.ts';
const LINT_TIMEOUT_MS = 30000;
const PROGRAM_WARMUP_TIMEOUT_MS = 180000;
const eslint = new ESLint({
  overrideConfig: {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: [PROBE] } },
    },
  },
});
async function lintProbe(code: string) {
  const [result] = await eslint.lintText(code, { filePath: PROBE });
  return result.messages;
}
describe('lint trap configuration', () => {
  it('enables the floating-promise trap for app source', async () => {
    const config = await eslint.calculateConfigForFile('src/Main.ts');
    expect(config!.rules!['@typescript-eslint/no-floating-promises']?.[0]).toBe(2);
  });
  it('enables the await-in-loop guard for build tooling', async () => {
    const config = await eslint.calculateConfigForFile('scripts/BuildApp.mjs');
    expect(config!.rules!['no-await-in-loop']?.[0]).toBe(2);
  });
  it('exempts test files from the await-in-loop guard', async () => {
    const config = await eslint.calculateConfigForFile('tests/render/Sun.test.ts');
    expect(config!.rules!['no-await-in-loop']?.[0]).toBe(0);
  });
});
describe('lint traps bite', () => {
  beforeAll(async () => {
    await lintProbe('export const probe = 1;\n');
  }, PROGRAM_WARMUP_TIMEOUT_MS);
  it(
    'flags a promise that is neither awaited, caught nor voided',
    async () => {
      const messages = await lintProbe('async function run(): Promise<void> {}\nrun();\n');
      expect(
        messages.some((message) => message.ruleId === '@typescript-eslint/no-floating-promises'),
      ).toBe(true);
    },
    LINT_TIMEOUT_MS,
  );
  it(
    'flags a serial await inside a loop',
    async () => {
      const messages = await lintProbe(
        'async function each(xs: string[]): Promise<void> {\n  for (const x of xs) {\n    await Promise.resolve(x);\n  }\n}\nvoid each([]);\n',
      );
      expect(messages.some((message) => message.ruleId === 'no-await-in-loop')).toBe(true);
    },
    LINT_TIMEOUT_MS,
  );
});
