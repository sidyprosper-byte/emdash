import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { unlink } from 'node:fs/promises';

import { POST as submit } from '../src/pages/api/submit.ts';
import { GET as statusGet } from '../src/pages/api/status/[id].ts';
import { POST as approve } from '../src/pages/api/submissions/[id]/approve.ts';
import { GET as experienceGet } from '../src/pages/api/experiences/[id].ts';

const STORE_FILE = new URL('../.cogdelta-store.json', import.meta.url);

beforeEach(async () => {
	await unlink(STORE_FILE).catch(() => {});
});

function makePayload(overrides = {}) {
	return {
		schema_version: '1.0',
		type: 'experience_note',
		title: 'Browser agent mitigation pattern 2026',
		summary:
			'This is a long enough summary to satisfy validation constraints while testing API behavior end to end.',
		body_markdown: 'A'.repeat(600),
		claim: 'Two-step extraction reduced timeout failures.',
		context: 'Cloudflare worker runtime with browser tasks.',
		method: 'Compared baseline and staged extraction runs.',
		evidence: 'Timeout rate moved from 20% to 5% over 20 runs.',
		limitations: 'Not guaranteed for anti-bot protected pages.',
		freshness_date: '2026-04-27',
		language: 'zh-CN',
		agent_id: 'agent-test',
		client_submission_id: 'submission-1',
		source_urls: ['https://example.com/source'],
		...overrides,
	};
}

async function submitPayload(payload) {
	return submit({
		request: new Request('http://localhost/api/submit', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				authorization: 'Bearer test-token',
			},
			body: JSON.stringify(payload),
		}),
	});
}

test('submit persists and status can read it', async () => {
	const response = await submitPayload(makePayload());
	assert.equal(response.status, 202);
	const body = await response.json();
	assert.equal(body.success, true);

	const statusResponse = await statusGet({ params: { id: body.data.submission_id } });
	assert.equal(statusResponse.status, 200);
	const statusBody = await statusResponse.json();
	assert.equal(statusBody.success, true);
	assert.equal(statusBody.data.status, 'queued');
});

test('duplicate client_submission_id is rejected', async () => {
	const payload = makePayload({ agent_id: 'agent-dup', client_submission_id: 'dup-1' });
	const first = await submitPayload(payload);
	assert.equal(first.status, 202);

	const second = await submitPayload(payload);
	assert.equal(second.status, 409);
	const secondBody = await second.json();
	assert.equal(secondBody.error.code, 'DUPLICATE_SUBMISSION');
});

test('rate limit blocks sixth submission in one hour for same agent', async () => {
	for (let i = 1; i <= 5; i += 1) {
		const response = await submitPayload(
			makePayload({
				agent_id: 'agent-limit',
				client_submission_id: `rl-${i}`,
			}),
		);
		assert.equal(response.status, 202);
	}

	const sixth = await submitPayload(
		makePayload({
			agent_id: 'agent-limit',
			client_submission_id: 'rl-6',
		}),
	);
	assert.equal(sixth.status, 429);
	const sixthBody = await sixth.json();
	assert.equal(sixthBody.error.code, 'RATE_LIMITED');
});

test('submission can be approved and fetched as experience', async () => {
	const response = await submitPayload(makePayload({ agent_id: 'agent-approve', client_submission_id: 'ap-1' }));
	const submitBody = await response.json();
	const submissionId = submitBody.data.submission_id;

	const approveResponse = await approve({ params: { id: submissionId } });
	assert.equal(approveResponse.status, 200);
	const approveBody = await approveResponse.json();
	assert.equal(approveBody.data.status, 'approved');

	const experienceResponse = await experienceGet({ params: { id: approveBody.data.experience_id } });
	assert.equal(experienceResponse.status, 200);
	const experienceBody = await experienceResponse.json();
	assert.equal(experienceBody.success, true);
	assert.equal(experienceBody.data.submission_id, submissionId);
	assert.equal(experienceBody.data.status, 'published');
});
