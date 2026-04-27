import type { APIRoute } from "astro";

import { getExperience } from "../../../lib/cogdelta/store.ts";

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
	const id = params.id?.trim();
	if (!id) {
		return Response.json(
			{
				success: false,
				error: { code: "BAD_REQUEST", message: "Experience id is required" },
			},
			{ status: 400 },
		);
	}

	const experience = await getExperience(id);
	if (!experience) {
		return Response.json(
			{
				success: false,
				error: { code: "NOT_FOUND", message: "Experience not found" },
			},
			{ status: 404 },
		);
	}

	return Response.json({ success: true, data: experience });
};
