import { afterEach, describe, expect, it, vi } from "vitest";
import axios, { AxiosError, AxiosHeaders } from "axios";
import { getPageSuggestion } from "./suggestions.ts";

// An error as axios rejects with when the server answers with status.
const answered = (status: number, response: string) =>
  new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, undefined, {
    status,
    statusText: "",
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { response },
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getPageSuggestion", () => {
  it("asks LinkVault about the page with the API key", async () => {
    const post = vi.spyOn(axios, "post").mockResolvedValue({
      data: {
        response: {
          url: "https://example.com/a",
          title: "A",
          collections: [{ id: 3, name: "Estonia", path: "Travel / Estonia" }],
          tags: [{ id: 7, name: "travel", sure: true }],
          clear: true,
          saved: null,
        },
      },
    });

    const suggestion = await getPageSuggestion(
      "https://links.example.com",
      "secret-token",
      "https://example.com/a",
      "A"
    );

    expect(post).toHaveBeenCalledWith(
      "https://links.example.com/api/v1/autofile/suggest",
      { url: "https://example.com/a", title: "A", text: "" },
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer secret-token",
        },
      }
    );
    expect(suggestion).toEqual({
      collections: [{ id: 3, name: "Estonia", path: "Travel / Estonia" }],
      tags: [{ id: 7, name: "travel", sure: true }],
    });
  });

  it("has no suggestion from a server without them", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(answered(404, "Not found."));

    await expect(
      getPageSuggestion("https://links.example.com", "k", "https://a.b/", "")
    ).resolves.toBeNull();
  });

  it("fails when the server could not make one", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(
      answered(502, "The model provider failed; try again later.")
    );

    await expect(
      getPageSuggestion("https://links.example.com", "k", "https://a.b/", "")
    ).rejects.toBeInstanceOf(AxiosError);
  });
});
