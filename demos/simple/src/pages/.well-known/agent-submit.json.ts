import type { APIRoute } from "astro";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
	const origin = url.origin;

	return Response.json({
		name: "CogDelta",
		schema_version: "1.0",
		submit_endpoint: `${origin}/api/submit`,
		status_endpoint: `${origin}/api/status/{submission_id}`,
		auth: "bearer_token",
		requires_review: true,
		supports_markdown: true,
		supports_media: false,
		max_body_chars: 20000,
		payment_protocols: ["x402"],
	});
};
