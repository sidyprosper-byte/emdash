import type { APIRoute } from "astro";

import type { SubmissionInput } from "../../lib/cogdelta/protocol.ts";
import { createSubmissionId, validateSubmissionInput } from "../../lib/cogdelta/protocol.ts";
import { createSubmission } from "../../lib/cogdelta/store.ts";

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
	const authHeader = request.headers.get("authorization");
	if (!authHeader?.startsWith("Bearer ")) {
		return Response.json(
			{
				success: false,
				error: {
					code: "UNAUTHORIZED",
					message: "Missing or invalid Bearer token",
				},
			},
			{ status: 401 },
		);
	}

	const body = await request.json().catch(() => null);
	const issues = validateSubmissionInput(body);
	if (issues.length > 0) {
		return Response.json(
			{
				success: false,
				error: {
					code: "VALIDATION_ERROR",
					message: "Submission payload is invalid",
					details: issues,
				},
			},
			{ status: 400 },
		);
	}

	const validInput = body as SubmissionInput;
	const submissionId = createSubmissionId();
	const saved = await createSubmission({ submissionId, input: validInput });

	if (!saved.ok && saved.code === "DUPLICATE") {
		return Response.json(
			{
				success: false,
				error: {
					code: "DUPLICATE_SUBMISSION",
					message: "Duplicate client_submission_id for this agent",
					existing_submission_id: saved.existingSubmissionId,
				},
			},
			{ status: 409 },
		);
	}

	if (!saved.ok && saved.code === "RATE_LIMIT") {
		return Response.json(
			{
				success: false,
				error: {
					code: "RATE_LIMITED",
					message: "Submission rate limit exceeded",
					retry_after_seconds: saved.retryAfterSeconds,
				},
			},
			{ status: 429, headers: { "Retry-After": String(saved.retryAfterSeconds) } },
		);
	}

	return Response.json(
		{
			success: true,
			data: {
				submission_id: saved.submission.id,
				status: saved.submission.status,
				next: "poll /api/status/:id",
			},
		},
		{ status: 202 },
	);
};
