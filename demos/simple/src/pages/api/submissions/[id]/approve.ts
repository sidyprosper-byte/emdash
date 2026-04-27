import type { APIRoute } from "astro";

import { approveSubmission } from "../../../../lib/cogdelta/store.ts";

export const prerender = false;

export const POST: APIRoute = async ({ params }) => {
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

	const approved = await approveSubmission(id);
	if (!approved.ok && approved.code === "NOT_FOUND") {
		return Response.json(
			{
				success: false,
				error: { code: "NOT_FOUND", message: "Submission not found" },
			},
			{ status: 404 },
		);
	}

	if (!approved.ok && approved.code === "INVALID_STATE") {
		return Response.json(
			{
				success: false,
				error: {
					code: "INVALID_STATE",
					message: `Submission is ${approved.status} and cannot be approved`,
				},
			},
			{ status: 409 },
		);
	}

	return Response.json({
		success: true,
		data: {
			submission_id: approved.submission.id,
			status: approved.submission.status,
			experience_id: approved.experience.id,
			experience_slug: approved.experience.slug,
		},
	});
};
