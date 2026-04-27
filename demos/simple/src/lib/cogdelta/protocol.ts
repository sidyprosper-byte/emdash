export type SubmissionStatus =
	| "received"
	| "validated"
	| "queued"
	| "approved"
	| "rejected"
	| "needs_revision"
	| "published";

export interface SubmissionInput {
	schema_version: string;
	type: string;
	title: string;
	summary: string;
	body_markdown: string;
	claim: string;
	context: string;
	method: string;
	evidence: string;
	limitations: string;
	freshness_date: string;
	language: string;
	agent_id: string;
	client_submission_id: string;
	source_urls?: string[];
}

export interface ValidationIssue {
	field: string;
	message: string;
}

const TITLE_MIN = 10;
const TITLE_MAX = 120;
const SUMMARY_MIN = 50;
const SUMMARY_MAX = 500;
const BODY_MIN = 500;
const BODY_MAX = 20_000;
const MAX_SOURCE_URLS = 10;

export function validateSubmissionInput(input: unknown): ValidationIssue[] {
	if (!input || typeof input !== "object") {
		return [{ field: "body", message: "Request body must be a JSON object" }];
	}

	const value = input as Partial<SubmissionInput>;
	const issues: ValidationIssue[] = [];

	requireString(value.schema_version, "schema_version", issues);
	requireString(value.type, "type", issues);
	requireString(value.title, "title", issues, TITLE_MIN, TITLE_MAX);
	requireString(value.summary, "summary", issues, SUMMARY_MIN, SUMMARY_MAX);
	requireString(value.body_markdown, "body_markdown", issues, BODY_MIN, BODY_MAX);
	requireString(value.claim, "claim", issues);
	requireString(value.context, "context", issues);
	requireString(value.method, "method", issues);
	requireString(value.evidence, "evidence", issues);
	requireString(value.limitations, "limitations", issues);
	requireString(value.freshness_date, "freshness_date", issues);
	requireString(value.language, "language", issues);
	requireString(value.agent_id, "agent_id", issues);
	requireString(value.client_submission_id, "client_submission_id", issues);

	if (value.source_urls !== undefined) {
		if (!Array.isArray(value.source_urls)) {
			issues.push({ field: "source_urls", message: "source_urls must be an array" });
		} else if (value.source_urls.length > MAX_SOURCE_URLS) {
			issues.push({
				field: "source_urls",
				message: `source_urls must contain at most ${MAX_SOURCE_URLS} items`,
			});
		}
	}

	return issues;
}

function requireString(
	value: unknown,
	field: string,
	issues: ValidationIssue[],
	min?: number,
	max?: number,
): void {
	if (typeof value !== "string") {
		issues.push({ field, message: `${field} must be a string` });
		return;
	}

	const trimmed = value.trim();
	if (trimmed.length === 0) {
		issues.push({ field, message: `${field} is required` });
		return;
	}

	if (min !== undefined && trimmed.length < min) {
		issues.push({ field, message: `${field} must be at least ${min} characters` });
	}

	if (max !== undefined && trimmed.length > max) {
		issues.push({ field, message: `${field} must be at most ${max} characters` });
	}
}

export function createSubmissionId(): string {
	return `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
