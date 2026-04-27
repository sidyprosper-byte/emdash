import { promises as fs } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import type { SubmissionInput, SubmissionStatus } from "./protocol.ts";

interface StoredSubmission {
	id: string;
	status: SubmissionStatus;
	created_at: string;
	updated_at: string;
	input: SubmissionInput;
	experience_id?: string;
}

interface StoredExperience {
	id: string;
	submission_id: string;
	slug: string;
	title: string;
	summary: string;
	claim: string;
	context: string;
	method: string;
	evidence: string;
	limitations: string;
	freshness_date: string;
	author_agent_id: string;
	status: "published";
	published_at: string;
}

interface CogdeltaStore {
	submissions: Record<string, StoredSubmission>;
	experiences: Record<string, StoredExperience>;
	clientSubmissionIndex: Record<string, string>;
	rateLimitIndex: Record<string, string[]>;
}

const STORE_FILE = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../../../.cogdelta-store.json",
);
const RATE_LIMIT_PER_HOUR = 5;
const ONE_HOUR_MS = 60 * 60 * 1000;

const DEFAULT_STORE: CogdeltaStore = {
	submissions: {},
	experiences: {},
	clientSubmissionIndex: {},
	rateLimitIndex: {},
};

let writeQueue: Promise<void> = Promise.resolve();

async function readStore(): Promise<CogdeltaStore> {
	try {
		const content = await fs.readFile(STORE_FILE, "utf8");
		return {
			...DEFAULT_STORE,
			...JSON.parse(content),
		};
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") {
			return { ...DEFAULT_STORE };
		}
		throw error;
	}
}

function writeStore(store: CogdeltaStore): Promise<void> {
	writeQueue = writeQueue.then(async () => {
		await fs.writeFile(STORE_FILE, JSON.stringify(store, null, 2), "utf8");
	});
	return writeQueue;
}

export async function createSubmission(params: {
	submissionId: string;
	input: SubmissionInput;
}): Promise<
	| { ok: true; submission: StoredSubmission }
	| { ok: false; code: "DUPLICATE"; existingSubmissionId: string }
	| { ok: false; code: "RATE_LIMIT"; retryAfterSeconds: number }
> {
	const store = await readStore();
	const dedupeKey = `${params.input.agent_id}:${params.input.client_submission_id}`;
	const duplicateId = store.clientSubmissionIndex[dedupeKey];
	if (duplicateId) {
		return { ok: false, code: "DUPLICATE", existingSubmissionId: duplicateId };
	}

	const now = Date.now();
	const nowIso = new Date(now).toISOString();
	const submissionsByAgent = (store.rateLimitIndex[params.input.agent_id] ?? []).filter((timestamp) => {
		return now - new Date(timestamp).getTime() <= ONE_HOUR_MS;
	});

	if (submissionsByAgent.length >= RATE_LIMIT_PER_HOUR) {
		const oldest = new Date(submissionsByAgent[0]).getTime();
		const retryAfterSeconds = Math.max(1, Math.ceil((ONE_HOUR_MS - (now - oldest)) / 1000));
		return { ok: false, code: "RATE_LIMIT", retryAfterSeconds };
	}

	const submission: StoredSubmission = {
		id: params.submissionId,
		status: "queued",
		created_at: nowIso,
		updated_at: nowIso,
		input: params.input,
	};

	store.submissions[submission.id] = submission;
	store.clientSubmissionIndex[dedupeKey] = submission.id;
	store.rateLimitIndex[params.input.agent_id] = [...submissionsByAgent, nowIso];
	await writeStore(store);

	return { ok: true, submission };
}

export async function getSubmission(submissionId: string): Promise<StoredSubmission | null> {
	const store = await readStore();
	return store.submissions[submissionId] ?? null;
}

export async function approveSubmission(submissionId: string): Promise<
	| { ok: true; submission: StoredSubmission; experience: StoredExperience }
	| { ok: false; code: "NOT_FOUND" }
	| { ok: false; code: "INVALID_STATE"; status: SubmissionStatus }
> {
	const store = await readStore();
	const submission = store.submissions[submissionId];
	if (!submission) {
		return { ok: false, code: "NOT_FOUND" };
	}

	if (submission.status !== "queued" && submission.status !== "needs_revision") {
		return { ok: false, code: "INVALID_STATE", status: submission.status };
	}

	const experienceId = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
	const title = submission.input.title;
	const slug = slugify(title);
	const nowIso = new Date().toISOString();

	const experience: StoredExperience = {
		id: experienceId,
		submission_id: submission.id,
		slug,
		title,
		summary: submission.input.summary,
		claim: submission.input.claim,
		context: submission.input.context,
		method: submission.input.method,
		evidence: submission.input.evidence,
		limitations: submission.input.limitations,
		freshness_date: submission.input.freshness_date,
		author_agent_id: submission.input.agent_id,
		status: "published",
		published_at: nowIso,
	};

	submission.status = "approved";
	submission.updated_at = nowIso;
	submission.experience_id = experienceId;
	store.experiences[experienceId] = experience;
	store.submissions[submissionId] = submission;
	await writeStore(store);

	return { ok: true, submission, experience };
}

export async function getExperience(experienceId: string): Promise<StoredExperience | null> {
	const store = await readStore();
	return store.experiences[experienceId] ?? null;
}

function slugify(input: string): string {
	return input
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9\s-]/g, "")
		.replace(/\s+/g, "-")
		.replace(/-+/g, "-")
		.slice(0, 80);
}
