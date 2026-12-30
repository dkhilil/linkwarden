import { useForm } from "react-hook-form";
import {
  bookmarkFormSchema,
  bookmarkFormValues,
} from "../lib/validators/bookmarkForm.ts";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./ui/Form.tsx";
import { Input } from "./ui/Input.tsx";
import { Button } from "./ui/Button.tsx";
import TagInput from "./TagInput.tsx";
import CollectionInput from "./CollectionInput.tsx";
import { Textarea } from "./ui/Textarea.tsx";
import {
  getCurrentTabInfo,
  getStorageItem,
  setStorageItem,
  updateBadge,
} from "../lib/utils.ts";
import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { getConfig, isConfigured as getIsConfigured } from "../lib/config.ts";
import { checkLinkExists, postLink } from "../lib/actions/links.ts";
import { AxiosError } from "axios";
import { toast } from "../../hooks/useToast.ts";
import { Toaster } from "./ui/Toaster.tsx";
import { getCollections } from "../lib/actions/collections.ts";
import { getShouldUseTagSearch, getTags } from "../lib/actions/tags.ts";
import {
  getPageSuggestion,
  SuggestedCollection,
} from "../lib/actions/suggestions.ts";
import { ExternalLink, Sparkles } from "lucide-react";
import { Checkbox } from "./ui/CheckBox.tsx";
import { Label } from "./ui/Label.tsx";

// The popup is torn down every time it loses focus, so remember whether the
// user had the extra options expanded and bring them back that way.
const MORE_OPTIONS_KEY = "lw_more_options_open";

// "Travel / Estonia" rather than the whole path, whose top levels are
// usually the same for every suggestion and would push the rest out of view.
const shortPath = (collection: SuggestedCollection) =>
  collection.path.split(" / ").slice(-2).join(" / ");

const BookmarkForm = () => {
  const [openOptions, setOpenOptions] = useState<boolean>(false);
  const [openCollections, setOpenCollections] = useState<boolean>(false);
  const [uploadImage, setUploadImage] = useState<boolean>(false);
  const [state, setState] = useState<"capturing" | "uploading" | null>(null);
  const [tagSearch, setTagSearch] = useState<string>("");

  const [isConfigured, setIsConfigured] = useState(false);
  const [isDuplicate, setIsDuplicate] = useState(false);
  // What the user chose themselves; a suggestion asked for later keeps it.
  const [picked, setPicked] = useState({ collection: false, tags: false });

  const [config, setConfig] = useState<{
    baseUrl: string;
    defaultCollection: string;
    apiKey: string;
    syncBookmarks: boolean;
  }>();
  const [tabInfo, setTabInfo] = useState<{
    id: number | undefined;
    title: string | undefined;
    url: string | undefined;
  }>();

  const handleCheckedChange = (s: boolean | "indeterminate") => {
    if (s === "indeterminate") return;
    setUploadImage(s);
    form.setValue("image", s ? "png" : undefined);
  };

  const handleOptionsToggle = () => {
    const next = !openOptions;
    setOpenOptions(next);
    void setStorageItem(MORE_OPTIONS_KEY, next ? "true" : "false");
  };

  const form = useForm<bookmarkFormValues>({
    resolver: zodResolver(bookmarkFormSchema),
    defaultValues: {
      url: "",
      name: "",
      collection: {
        name: "Unorganized",
      },
      tags: [],
      description: "",
      image: undefined,
    },
  });

  const { mutate: onSubmit, isPending } = useMutation({
    mutationFn: async (values: bookmarkFormValues) => {
      await postLink(
        config?.baseUrl as string,
        uploadImage,
        values,
        setState,
        config?.apiKey as string
      );

      return;
    },
    onError: (error) => {
      console.error(error);
      if (error instanceof AxiosError) {
        toast({
          title: "Error",
          description:
            error.response?.data.response ||
            "There was an error while trying to save the link. Please try again.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error",
          description:
            "There was an error while trying to save the link. Please try again.",
          variant: "destructive",
        });
      }
      return;
    },
    onSuccess: () => {
      // Update badge to show link is saved
      updateBadge(tabInfo?.id, true);
      setTimeout(() => {
        window.close();
        // I want to show some confirmation before it's closed...
      }, 3500);
      toast({
        title: "Success",
        description: "Link saved successfully!",
        variant: "success",
      });
    },
  });

  useEffect(() => {
    const setTabInformation = async () => {
      setOpenOptions((await getStorageItem(MORE_OPTIONS_KEY)) === "true");

      const t = await getCurrentTabInfo();
      const c = await getConfig();

      setTabInfo(t);
      setConfig(c);

      form.setValue("url", t.url ? t.url : "");
      form.setValue("name", t.title ? t.title : "");
      form.setValue("collection", {
        name: c.defaultCollection,
      });

      const configured = await getIsConfigured();
      setIsConfigured(configured);

      if (!configured) return;

      const duplicate = await checkLinkExists(c.baseUrl, c.apiKey, t.url);
      setIsDuplicate(duplicate);
      updateBadge(t.id, duplicate);
    };

    setTabInformation();
  }, []);

  const { handleSubmit, control } = form;

  // useEffect(() => {
  //   const syncBookmarks = async () => {
  //     try {
  //       const { syncBookmarks, baseUrl, defaultCollection } = await getConfig();
  //       form.setValue('collection', {
  //         name: defaultCollection,
  //       });
  //       if (!syncBookmarks) {
  //         return;
  //       }
  //       if (await isConfigured()) {
  //         await saveLinksInCache(baseUrl);
  //         await syncLocalBookmarks(baseUrl);
  //       }
  //     } catch (error) {
  //       console.error(error);
  //     }
  //   };
  //   syncBookmarks();
  // }, [form]);

  const {
    isLoading: loadingCollections,
    data: collections,
    error: collectionError,
  } = useQuery({
    queryKey: ["collections"],
    queryFn: async () => {
      const response = await getCollections(
        config?.baseUrl as string,
        config?.apiKey as string
      );

      return response.data.response.sort((a, b) => {
        return a.pathname.localeCompare(b.pathname);
      });
    },
    enabled: isConfigured,
  });

  const { data: shouldUseTagSearch = false } = useQuery({
    queryKey: ["tag-search-support", config?.baseUrl, config?.apiKey],
    queryFn: async () =>
      await getShouldUseTagSearch(
        config?.baseUrl as string,
        config?.apiKey as string
      ),
    enabled: isConfigured && openOptions,
  });
  const effectiveTagSearch = shouldUseTagSearch ? tagSearch : "";
  const {
    isLoading: loadingTags,
    data: tagsData,
    error: tagsError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ["tags", config?.baseUrl, config?.apiKey, effectiveTagSearch],
    queryFn: async ({ pageParam }) => {
      return await getTags(
        config?.baseUrl as string,
        config?.apiKey as string,
        pageParam,
        effectiveTagSearch
      );
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: isConfigured && openOptions,
  });

  const tags = useMemo(() => {
    return (
      tagsData?.pages
        .flatMap((page) => page.tags)
        .sort((a, b) => a.name.localeCompare(b.name)) ?? []
    );
  }, [tagsData]);

  // On the user's request, as each one is a paid call to a chat model:
  // LinkVault suggests where to file the page, in about 5 seconds.
  const {
    mutate: suggest,
    data: suggestion,
    isPending: loadingSuggestion,
    isError: suggestionFailed,
    isSuccess: suggestionDone,
  } = useMutation({
    mutationFn: async () =>
      await getPageSuggestion(
        config?.baseUrl as string,
        config?.apiKey as string,
        tabInfo?.url as string,
        tabInfo?.title ?? ""
      ),
  });

  // Until the user picks, the first collection and the likely tags.
  useEffect(() => {
    if (!suggestion) return;
    const first = suggestion.collections[0];
    if (first && !picked.collection) {
      form.setValue("collection", { id: first.id, name: first.name });
    }
    if (!picked.tags) {
      form.setValue(
        "tags",
        suggestion.tags
          .filter((tag) => tag.sure)
          .map(({ id, name }) => ({ id, name }))
      );
    }
  }, [suggestion, picked.collection, picked.tags, form]);

  const selectedTags = form.watch("tags") ?? [];
  const toggleTag = (tag: { id: number; name: string }) => {
    setPicked((p) => ({ ...p, tags: true }));
    form.setValue(
      "tags",
      selectedTags.some((t) => t.id === tag.id)
        ? selectedTags.filter((t) => t.id !== tag.id)
        : [...selectedTags, tag]
    );
  };

  return (
    <div className="flex flex-col min-h-0">
      <Form {...form}>
        <form
          onSubmit={handleSubmit((e) => onSubmit(e))}
          className="flex flex-col min-h-0"
        >
          {/* Only the fields scroll, with room at the sides for their focus
              rings; the buttons below stay at the popup's bottom. */}
          <div className="min-h-0 overflow-y-auto -mx-1 px-1 pt-1 pb-1 space-y-5">
            {collectionError instanceof AxiosError &&
            collectionError.response?.status === 401 ? (
              <p className="text-red-600">
                The server didn't accept the extension's sign-in (
                {collectionError.response.data?.response ?? "401"}). Sign in
                again in the extension's options.
              </p>
            ) : collectionError ? (
              <p className="text-red-600">
                There was an error, please make sure the website is available.
              </p>
            ) : null}
            <FormField
              control={control}
              name="collection"
              render={({ field }) => (
                <FormItem className={`my-2`}>
                  <FormLabel>Collection</FormLabel>
                  <CollectionInput
                    value={field.value}
                    onChange={(collection) => {
                      setPicked((p) => ({ ...p, collection: true }));
                      field.onChange(collection);
                    }}
                    collections={collections}
                    isLoading={loadingCollections}
                    open={openCollections}
                    onOpenChange={setOpenCollections}
                    fullScreen={!openOptions}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs gap-1"
                    disabled={
                      loadingSuggestion || !isConfigured || !tabInfo?.url
                    }
                    onClick={() => suggest()}
                  >
                    <Sparkles size={14} />
                    {loadingSuggestion ? "Finding a collection…" : "Suggest"}
                  </Button>
                  {suggestionFailed && (
                    <p className="text-xs text-neutral-500">
                      No suggestions right now; try again later.
                    </p>
                  )}
                  {suggestionDone && !suggestion?.collections.length && (
                    <p className="text-xs text-neutral-500">
                      No suggestions for this link.
                    </p>
                  )}
                  {suggestion && suggestion.collections.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {suggestion.collections.map((collection) => (
                        <Button
                          key={collection.id}
                          type="button"
                          size="sm"
                          variant={
                            field.value?.id === collection.id
                              ? "default"
                              : "outline"
                          }
                          className="h-7 max-w-full px-2 text-xs"
                          title={collection.path}
                          onClick={() => {
                            setPicked((p) => ({ ...p, collection: true }));
                            field.onChange({
                              id: collection.id,
                              name: collection.name,
                            });
                          }}
                        >
                          <span className="truncate">
                            {shortPath(collection)}
                          </span>
                        </Button>
                      ))}
                    </div>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            {suggestion && suggestion.tags.length > 0 && (
              <div className="space-y-1">
                <p className="text-sm font-medium">Suggested tags</p>
                <div className="flex flex-wrap gap-1">
                  {suggestion.tags.map((tag) => (
                    <Button
                      key={tag.id}
                      type="button"
                      size="sm"
                      variant={
                        selectedTags.some((t) => t.id === tag.id)
                          ? "default"
                          : "outline"
                      }
                      className="h-7 px-2 text-xs"
                      onClick={() => toggleTag({ id: tag.id, name: tag.name })}
                    >
                      {tag.name}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {!openOptions && (
              <Label className="flex items-center gap-2 w-fit cursor-pointer">
                <Checkbox
                  checked={uploadImage}
                  onCheckedChange={handleCheckedChange}
                />
                Upload image from browser
              </Label>
            )}

            {openOptions && (
              <>
                {tagsError ? <p>There was an error...</p> : null}
                <FormField
                  control={control}
                  name="tags"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tags</FormLabel>
                      {loadingTags ? (
                        <TagInput
                          onChange={field.onChange}
                          value={[{ name: "Loading tags..." }]}
                          tags={[{ id: 1, name: "Loading tags..." }]}
                          hasNextPage={false}
                          isFetchingNextPage={false}
                        />
                      ) : tagsError ? (
                        <TagInput
                          onChange={field.onChange}
                          value={[{ name: "Not found" }]}
                          tags={[{ id: 1, name: "Not found" }]}
                          hasNextPage={false}
                          isFetchingNextPage={false}
                        />
                      ) : (
                        <TagInput
                          onChange={(value) => {
                            setPicked((p) => ({ ...p, tags: true }));
                            field.onChange(value);
                          }}
                          value={field.value ?? []}
                          tags={tags}
                          hasNextPage={hasNextPage}
                          isFetchingNextPage={isFetchingNextPage}
                          onSearchChange={setTagSearch}
                          onReachEnd={() => {
                            if (!hasNextPage || isFetchingNextPage) return;
                            void fetchNextPage();
                          }}
                        />
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Google..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Description..."
                          className="resize-none"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {openOptions && (
                  <Label className="flex items-center gap-2 w-fit cursor-pointer">
                    <Checkbox
                      checked={uploadImage}
                      onCheckedChange={handleCheckedChange}
                    />
                    Upload image from browser
                  </Label>
                )}
              </>
            )}
          </div>

          <div className="shrink-0 mt-4 py-2 space-y-1">
            <div className="flex justify-between items-center">
              <Button
                variant="ghost"
                type="button"
                onClick={handleOptionsToggle}
              >
                {openOptions ? "Hide" : "More"} Options
              </Button>

              <Button disabled={isPending} type="submit">
                Save
              </Button>
            </div>

            {isDuplicate && (
              <div className="w-fit ml-auto">
                <a
                  className="text-muted text-xs font-bold text-zinc-600 dark:text-zinc-400 hover:underline cursor-pointer"
                  onClick={(e) => {
                    e.preventDefault();
                    window.open(
                      config?.baseUrl +
                        "/search?q=" +
                        encodeURIComponent(`url:${tabInfo?.url}`),
                      "_blank"
                    );
                    window.close();
                  }}
                >
                  Note: You've already saved this link{" "}
                  <ExternalLink size={16} className="inline-block mb-1" />
                </a>
              </div>
            )}
          </div>
        </form>
      </Form>
      <Toaster />
      {state && (
        <div className="fixed inset-0 bg-black backdrop-blur-md bg-opacity-50 flex items-center justify-center">
          <div className="text-white p-4 rounded-md flex flex-col items-center w-fit">
            <svg
              className="animate-spin h-10 w-10"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>

            <p className="text-xl mt-1">
              {state === "capturing"
                ? "Capturing the page..."
                : "Uploading image..."}
            </p>
            <p className="text-xs text-center max-w-xs">
              Please do not close this window, this may take a few seconds
              depending on the size of the page.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default BookmarkForm;
