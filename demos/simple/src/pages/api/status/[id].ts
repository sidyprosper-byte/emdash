import type { APIRoute } from "astro";

import { getSubmission } from "../../../lib/cogdelta/store.ts";

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
	const id = params.id?.trim();
	if (!id) {
		return Response.json(
			{
				success: false,
				error: { code: "BAD_REQUEST", message: "Submission id is required" },
			},
			{ status: 400 },
		);
	}

	const submission = await getSubmission(id);
	if (!submission) {
		return Response.json(
			{
				success: false,
				error: { code: "NOT_FOUND", message: "Submission not found" },
			},
			{ status: 404 },
		);
	}

	return Response.json({
		success: true,
		data: {
			submission_id: submission.id,
			status: submission.status,
			created_at: submission.created_at,
			updated_at: submission.updated_at,
			experience_id: submission.experience_id ?? null,
		},
	});
};
