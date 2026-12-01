import { describe, expect, it } from "vitest";

import { ApiError, problemCode, problemFields, problemMessage } from "./api";

describe("problemMessage", () => {
  it("uses string detail", () => {
    expect(problemMessage({ detail: "Nope" }, "fallback")).toBe("Nope");
  });

  it("joins FastAPI 422 detail arrays with field locations", () => {
    const error = {
      detail: [
        { loc: ["body", "title"], msg: "field required", type: "missing" },
        {
          loc: ["body", "owner"],
          msg: "String should have at least 1 character",
          type: "string_too_short",
        },
      ],
    };
    expect(problemMessage(error, "fallback")).toBe(
      "title: field required; owner: String should have at least 1 character",
    );
  });

  it("falls back to title / message", () => {
    expect(problemMessage({ title: "Not permitted" }, "fallback")).toBe("Not permitted");
    expect(problemMessage({ message: "boom" }, "fallback")).toBe("boom");
  });

  it("does not leak generic 'Cannot read properties' noise", () => {
    expect(
      problemMessage(
        new TypeError("Cannot read properties of null (reading 'answer')"),
        "fallback",
      ),
    ).toBe("fallback");
  });

  it("uses ApiError message + problem code", () => {
    const err = new ApiError(403, { detail: "Denied", code: "sod_violation" }, "fallback");
    expect(problemMessage(err, "fallback")).toBe("Denied");
    expect(problemCode(err.body)).toBe("sod_violation");
    expect(err.isForbidden).toBe(true);
  });

  it("returns fallback for unknown shapes", () => {
    expect(problemMessage(null, "fallback")).toBe("fallback");
    expect(problemMessage("nope", "fallback")).toBe("fallback");
    expect(problemMessage({}, "fallback")).toBe("fallback");
  });
});

describe("problemFields", () => {
  it("extracts per-field messages from 422 arrays", () => {
    const fields = problemFields({
      detail: [
        { loc: ["body", "name"], msg: "field required" },
        { loc: ["body", "owner"], msg: "required" },
      ],
    });
    expect(fields).toEqual({ name: "field required", owner: "required" });
  });

  it("reads `errors` lists", () => {
    expect(problemFields({ errors: [{ field: "title", message: "bad" }] })).toEqual({
      title: "bad",
    });
  });
});
