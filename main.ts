// Sell Sunscreen to a Vampire in One Line
// make.fun bounty: u-azazex-sell-sunscreen-to-a-vampire-77171bae
//
// The entry is a single pitch line that sells sunscreen to a vampire.
// The program picks the strongest line from a small shortlist of drafts,
// checks the winner against the bounty gate (UTF-8 text, 1-199
// characters, one line, not only whitespace, and both the vampire and
// the sunscreen unmistakable in it), then writes it to
// $MAKEFUN_OUTPUT_DIR/entry.txt (falling back to /output/entry.txt) and
// reads the file back to confirm the write landed byte-identical.
//
// Runs on Node 22 (native TypeScript support). No dependencies, no
// network access, no secrets, and nothing is read from outside the repo.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

// ---------------------------------------------------------------------------
// Gate constants
// ---------------------------------------------------------------------------

const MIN_CHARS = 1;
const MAX_CHARS = 199;
const DEFAULT_OUTPUT_DIR = "/output";
const OUTPUT_FILENAME = "entry.txt";

// Words the judge's first criterion needs: the vampire and the sunscreen
// must both be unmistakable in the line.
const VAMPIRE_WORDS = ["vampire", "vampires"];
const SUNSCREEN_WORDS = ["sunscreen", "spf"];

// Benefit words: the line should promise the vampire something concrete
// (a tan, daylight, no more sunburn) rather than only naming the product.
const BENEFIT_WORDS = ["sunburn", "tan", "daylight", "burn"];

// Cliches the judge brief warns against: the standard coffin, mirror and
// garlic jokes the rest of the field reaches for first.
const CLICHE_WORDS = ["coffin", "garlic", "mirror", "bats", "cape"];

// Control characters, DEL, and invisible format characters that must
// never appear in a single-line pitch.
const FORBIDDEN_PATTERN = /[\u0000-\u001F\u007F\u200B-\u200F\uFEFF]/;

// A line that reads cleanly in a single breath has no doubled spaces and
// no space before a comma, period, colon or closing mark.
const SLOPPY_SPACING_PATTERN = /  | [,.!?:;]/;

// ---------------------------------------------------------------------------
// Candidate lines
// ---------------------------------------------------------------------------

interface Candidate {
  text: string;
  note: string;
}

const CANDIDATES: Candidate[] = [
  {
    text: "Vampires: SPF 50 is cheaper than a new coffin.",
    note: "Short and cheap, but the joke is the coffin cliche and it never says why the vampire should buy.",
  },
  {
    text: "Dear vampire, our sunscreen is garlic-free and daylight-approved.",
    note: "Leans on the garlic cliche the judge brief warns against, and reads like a label, not a pitch.",
  },
  {
    text: "Sunburn is the only thing that can kill you twice, vampire — try SPF 50.",
    note: "Muddled logic: 'kill you twice' confuses the pitch, and the buy is an afterthought.",
  },
  {
    text: "Four hundred years pale isn't mysterious, vampire — it's a sunburn waiting to happen. SPF 50: finally get a tan without the bursting-into-flames part.",
    note: "The pick: reframes four centuries of paleness as an untreated sunburn, then sells the tan without the flames.",
  },
];

// ---------------------------------------------------------------------------
// Candidate scoring
// ---------------------------------------------------------------------------

interface EvaluatedCandidate {
  candidate: Candidate;
  score: number;
  problems: string[];
}

// Split a line into lowercase words so "than" never counts as "tan" and
// "sunburn" never counts as "burn".
function wordsOf(line: string): string[] {
  return line.toLowerCase().match(/[a-z0-9']+/g) ?? [];
}

function containsAny(words: string[], wanted: string[]): boolean {
  return wanted.some((word) => words.includes(word));
}

// Score a draft the way the judge brief weighs a line: on subject first,
// then a concrete benefit, then tight craft, with a penalty for each
// cliche the rest of the field reaches for first.
function scoreCandidate(candidate: Candidate): number {
  const words = wordsOf(candidate.text);
  let score = 0;
  if (containsAny(words, VAMPIRE_WORDS)) score += 3;
  if (containsAny(words, SUNSCREEN_WORDS)) score += 3;
  if (containsAny(words, BENEFIT_WORDS)) score += 2;
  if (candidate.text.length >= 100 && candidate.text.length <= 180) {
    score += 2;
  }
  for (const cliche of CLICHE_WORDS) {
    if (words.includes(cliche)) score -= 4;
  }
  return score;
}

function evaluateCandidate(candidate: Candidate): EvaluatedCandidate {
  const problems: string[] = [];
  if (candidate.text.length < MIN_CHARS) {
    problems.push("line is empty");
  }
  if (candidate.text.length > MAX_CHARS) {
    problems.push(
      `line is ${candidate.text.length} characters, over the ${MAX_CHARS} cap`,
    );
  }
  if (/[\r\n]/.test(candidate.text)) {
    problems.push("line spans more than one line");
  }
  if (FORBIDDEN_PATTERN.test(candidate.text)) {
    problems.push("line holds a control or invisible character");
  }
  return { candidate, score: scoreCandidate(candidate), problems };
}

// Pick the highest-scoring draft with no gate problems. The earliest
// draft wins a tie, so the shortlist order is the tie-break.
function pickWinner(evaluated: EvaluatedCandidate[]): Candidate {
  const valid = evaluated.filter((item) => item.problems.length === 0);
  if (valid.length === 0) {
    throw new Error("No candidate line passes the bounty gate.");
  }
  let best = valid[0];
  for (const item of valid.slice(1)) {
    if (item.score > best.score) best = item;
  }
  return best.candidate;
}

// Print the shortlist evaluation to stderr when MAKEFUN_DEBUG is set, so
// a human can see why each draft won or lost without changing the output.
function describeCandidates(evaluated: EvaluatedCandidate[]): void {
  if (!process.env.MAKEFUN_DEBUG) return;
  for (const item of evaluated) {
    const verdict =
      item.problems.length > 0
        ? `rejected (${item.problems.join("; ")})`
        : `score ${item.score}`;
    console.error(`- [${verdict}] ${item.candidate.text}`);
    console.error(`  ${item.candidate.note}`);
  }
}

// ---------------------------------------------------------------------------
// Gate validation for the winning line
// ---------------------------------------------------------------------------

function assertPrintable(line: string): void {
  if (FORBIDDEN_PATTERN.test(line)) {
    throw new Error("Line contains a control or invisible character.");
  }
}

function assertSingleLine(line: string): void {
  if (/[\r\n]/.test(line)) {
    throw new Error("Line must be a single line (no CR or LF).");
  }
  if (line !== line.trim()) {
    throw new Error("Line must not have leading or trailing whitespace.");
  }
  if (line.trim().length === 0) {
    throw new Error("Line must not be only whitespace.");
  }
}

function assertTightCraft(line: string): void {
  if (SLOPPY_SPACING_PATTERN.test(line)) {
    throw new Error("Line has doubled spaces or a space before punctuation.");
  }
}

function assertValidUtf8(line: string): void {
  // Round-trip through UTF-8 to confirm it is valid UTF-8 text.
  if (Buffer.from(line, "utf8").toString("utf8") !== line) {
    throw new Error("Line is not valid UTF-8 text.");
  }
}

function assertOnSubject(line: string): void {
  const words = wordsOf(line);
  if (!containsAny(words, VAMPIRE_WORDS)) {
    throw new Error("Line must name the vampire unmistakably.");
  }
  if (!containsAny(words, SUNSCREEN_WORDS)) {
    throw new Error("Line must name the sunscreen unmistakably.");
  }
}

function validateLine(line: string): string {
  if (line.length < MIN_CHARS || line.length > MAX_CHARS) {
    throw new Error(
      `Line must be ${MIN_CHARS}-${MAX_CHARS} characters, got ${line.length}.`,
    );
  }
  assertSingleLine(line);
  assertTightCraft(line);
  assertPrintable(line);
  assertValidUtf8(line);
  assertOnSubject(line);
  return line;
}

// ---------------------------------------------------------------------------
// Output handling
// ---------------------------------------------------------------------------

function resolveOutputDir(): string {
  const raw = process.env.MAKEFUN_OUTPUT_DIR;
  if (raw !== undefined && raw.trim().length > 0) {
    // Resolve relative paths against the working directory so the entry
    // lands where the grader pointed, wherever it is run from.
    return resolve(raw.trim());
  }
  if (raw !== undefined) {
    console.error(
      "MAKEFUN_OUTPUT_DIR is set but blank; falling back to /output.",
    );
  }
  return DEFAULT_OUTPUT_DIR;
}

// Guard against MAKEFUN_OUTPUT_DIR pointing at an existing file: the
// mkdir above would silently succeed on its parent, and the write below
// would then fail in a confusing way. Fail early with a clear message.
function assertOutputDirUsable(outputDir: string): void {
  if (!existsSync(outputDir)) {
    throw new Error(`Output directory does not exist after mkdir: ${outputDir}`);
  }
  if (!statSync(outputDir).isDirectory()) {
    throw new Error(`Output path is not a directory: ${outputDir}`);
  }
}

function writeEntry(line: string, outputDir: string): string {
  mkdirSync(outputDir, { recursive: true });
  assertOutputDirUsable(outputDir);
  const outPath = join(outputDir, OUTPUT_FILENAME);
  const bytes = Buffer.from(line, "utf8");
  writeFileSync(outPath, bytes);

  // Read the file back as bytes and confirm the write landed identical.
  const written = readFileSync(outPath);
  if (!written.equals(bytes)) {
    throw new Error(
      "Verification failed: entry.txt does not match the line byte for byte.",
    );
  }
  return outPath;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

function main(): void {
  const evaluated = CANDIDATES.map(evaluateCandidate);
  describeCandidates(evaluated);
  const winner = pickWinner(evaluated);
  const line = validateLine(winner.text);
  const outPath = writeEntry(line, resolveOutputDir());
  const byteLength = Buffer.byteLength(line, "utf8");
  console.log(`Wrote ${line.length} characters (${byteLength} bytes) to ${outPath}`);
}

main();
