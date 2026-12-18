import axios from "axios";

// Where LinkVault suggests filing a page about to be saved: some of the
// user's collections and existing tags. Only LinkVault, a Linkwarden fork,
// has this; Linkwarden answers 404, and so does LinkVault without a chat
// model configured.

export type SuggestedCollection = {
  id: number;
  name: string;
  // With its parents, "Travel / Estonia".
  path: string;
};

export type SuggestedTag = {
  id: number;
  name: string;
  // Also on the most similar saved links, so likely right.
  sure?: boolean;
};

export type PageSuggestion = {
  collections: SuggestedCollection[];
  tags: SuggestedTag[];
};

// null when the server makes no suggestions.
export async function getPageSuggestion(
  baseUrl: string,
  apiKey: string,
  url: string,
  title: string
): Promise<PageSuggestion | null> {
  try {
    const response = await axios.post(
      `${baseUrl}/api/v1/autofile/suggest`,
      { url, title, text: "" },
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
      }
    );
    const { collections, tags } = response.data.response as PageSuggestion;
    return { collections, tags };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      return null;
    }
    throw error;
  }
}
