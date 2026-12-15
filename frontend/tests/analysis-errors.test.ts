import assert from "node:assert/strict";
import { test } from "node:test";
import { analysisErrorMessage, INVALID_PR_URL } from "../src/app/analysis-errors.ts";

test("validation details become a readable URL hint", () => {
  assert.equal(
    analysisErrorMessage(422, { detail: [{ loc: ["body", "pr_url"], msg: "Invalid URL" }] }),
    INVALID_PR_URL,
  );
});

test("plain API errors remain actionable", () => {
  assert.equal(
    analysisErrorMessage(404, { detail: "Public pull request not found." }),
    "Public pull request not found.",
  );
});

test("unexpected error payloads are never stringified", () => {
  for (const payload of [null, { detail: { message: "error" } }, { detail: " " }]) {
    assert.equal(
      analysisErrorMessage(502, payload),
      "Could not analyze this pull request. Please try again.",
    );
  }
});
