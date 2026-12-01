/**
 * Masks credentials in a receiver's response before it is stored.
 *
 * This reduces leaks but cannot catch everything: an encoded secret, or a random
 * value with no recognisable name or prefix, looks like any other text.
 */
import { StringDecoder } from "node:string_decoder";

/**
 * Captured beyond the storage limit, so that a secret crossing the limit is seen
 * whole. These bytes are searched and never stored.
 */
export const REDACTION_LOOKAHEAD_BYTES = 8192;

const MARK = "[redacted]";
/** Shorter query values ("true", "v2") are too ordinary to mask everywhere. */
const MIN_URL_SECRET_LENGTH = 8;

/** A field name that ends in a sensitive word, such as `db_password` or `X-Api-Key`. */
const NAME = String.raw`[A-Za-z0-9_.-]{0,40}(?:password|passwd|secret|token|api[_-]?key|authorization|cookie)`;

/*
 * Group 1, where present, is a label to keep; the rest of the match is masked.
 * The text is attacker-controlled, so every repetition is bounded or cannot
 * overlap what follows it: matching time must stay linear.
 */
const PATTERNS: RegExp[] = [
  // Private keys. Without an END line, everything after the BEGIN line goes
  /-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,30}PRIVATE KEY-----|$)/g,
  // JSON Web Tokens
  /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g,
  // Keys with a known prefix
  /\b(?:whsec_|hf_live_|sk_live_|sk_test_|rk_live_|ghp_|github_pat_|xox[abprs]-)[A-Za-z0-9_-]{8,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  // "Bearer <token>". A digit or a later capital spares phrases like "Basic authentication"
  /\b((?:[Bb]earer|BEARER|[Bb]asic|BASIC) +)(?=[A-Za-z0-9._~+/=-][a-z._~+/=-]*[A-Z0-9])[A-Za-z0-9._~+/=-]{12,}/g,
  // The user and password in an address such as postgres://user:pass@host
  /(\b[a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/?#"'@]{1,200}(?=@)/gi,
  // "name": "value"
  new RegExp(String.raw`("${NAME}"\s{0,5}:\s{0,5}")(?:[^"\\]|\\.)+`, "gi"),
  // The same inside a JSON string: \"name\": \"value\"
  new RegExp(String.raw`(\\"${NAME}\\"\s{0,5}:\s{0,5}\\")(?:[^"\\]|\\[^"])+`, "gi"),
  // name=value in addresses, forms and environment dumps
  new RegExp(String.raw`(?<![A-Za-z0-9_.-])(${NAME}=)[^\s&"'<>;,]+`, "gi"),
  // A header or settings line: "Name: value"
  new RegExp(String.raw`^([ \t]{0,20}${NAME}:[ \t]{0,20})[^\r\n]+`, "gim"),
];

/** The query values of an endpoint's URL, as written and decoded. */
export function urlSecrets(url: string): string[] {
  const { search, searchParams } = new URL(url);
  const written = search
    .slice(1)
    .split("&")
    .map((pair) => pair.slice(pair.indexOf("=") + 1));
  return [...new Set([...written, ...searchParams.values()])].filter(
    (value) => value.length >= MIN_URL_SECRET_LENGTH
  );
}

type Range = [start: number, end: number];

function findSecrets(text: string, secrets: string[]): Range[] {
  const found: Range[] = [];
  for (const secret of secrets) {
    if (!secret) continue;
    for (let at = text.indexOf(secret); at !== -1; at = text.indexOf(secret, at + secret.length)) {
      found.push([at, at + secret.length]);
    }
  }
  for (const pattern of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      found.push([match.index + (match[1]?.length ?? 0), match.index + match[0].length]);
    }
  }
  return found.sort((a, b) => a[0] - b[0]);
}

/** Cuts to a number of bytes without leaving half a character behind. */
function truncate(text: string, maxBytes: number): string {
  return new StringDecoder("utf8").write(Buffer.from(text).subarray(0, maxBytes));
}

export interface RedactOptions {
  /** The most that may be stored. `body` may be longer: see the lookahead above. */
  maxBytes: number;
  /** Exact values to mask wherever they appear. */
  secrets?: string[];
}

export function redactResponseBody(body: string, { maxBytes, secrets = [] }: RedactOptions): string {
  // PostgreSQL text columns reject NUL
  const text = body.replaceAll("\u0000", "");
  // Where the limit falls in `text`
  const limit = truncate(body, maxBytes).replaceAll("\u0000", "").length;

  let result = "";
  /** Everything before this has been copied or masked. */
  let done = 0;
  for (const [start, end] of findSecrets(text, secrets)) {
    if (start >= limit) break;
    // Overlapping matches share one mark
    if (start >= done) result += text.slice(done, start) + MARK;
    done = Math.max(done, end);
  }
  if (done < limit) result += text.slice(done, limit);

  // A mark can be longer than what it replaced
  return truncate(result, maxBytes);
}
