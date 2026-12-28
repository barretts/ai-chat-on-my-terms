import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import * as Device from "expo-device";
import { Text } from "react-native-paper";
import {
  NativeButton,
  NativeInput,
  NativeSurface,
  NativeText,
  useWorkspaceLayout,
} from "@locallab/ui/primitives";
import type { JobScheduler } from "@locallab/storage/jobs";
import {
  MediaSettingsSchema,
  type MediaJobService,
  type MediaReviewStore,
  type MediaSettingsStore,
} from "@locallab/media/engine";
import { ImageGenerationScreen } from "./image-screen";
import {
  defaultImageForm,
  generationBlock,
  imagePlatform,
  promptFromStyle,
  ramGigabytes,
  reviewOnce,
  workflowForRequest,
  type GalleryImage,
  type ImageForm,
} from "./image-generation";
import {
  DEFAULT_WORKFLOW,
  galleryAssets,
  mediaJobViews,
  outcomeNote,
  reviewRows,
  type GalleryScope,
  type MediaJobView,
  type ReviewRow,
} from ".";
import { useAnnouncedState } from "../feedback/notice";

export interface MediaPanelProps {
  service: MediaJobService;
  scheduler: JobScheduler;
  settings: MediaSettingsStore;
  /** Keeps the image settings form between visits; session-only when absent. */
  imageForm?: {
    load(): Promise<ImageForm>;
    save(form: ImageForm): Promise<void>;
  };
  reviews: MediaReviewStore;
  workflows: readonly { name: string; definition: Record<string, unknown> }[];
  conversationId: string;
  onOpenInChat?(target: { conversationId: string; messageId: string }): void;
  personaWorkflow?: {
    name: string;
    definition: Record<string, unknown>;
  } | null;
  ramGb?: number;
}

export function MediaPanel(props: MediaPanelProps) {
  const { phone } = useWorkspaceLayout();
  const [settings, setSettings] = useState(() =>
    MediaSettingsSchema.parse({
      enabled: false,
      promptReview: false,
      autoGenerate: false,
    }),
  );
  const [form, setForm] = useState<ImageForm>(defaultImageForm);
  const [views, setViews] = useState<MediaJobView[]>([]);
  const [drafts, setDrafts] = useState<ReviewRow[]>([]);
  const [prompt, setPrompt] = useState("");
  const [reviewDraft, setReviewDraft] = useState<string | null>(null);
  const [hiddenIds, setHiddenIds] = useState<readonly string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useAnnouncedState("", "error");

  const refresh = useCallback(async () => {
    const [loaded, draftsNow] = await Promise.all([
      props.settings.load(),
      props.reviews.list(),
    ]);
    setSettings(loaded);
    setViews(mediaJobViews(await props.scheduler.list()));
    setDrafts(reviewRows(draftsNow));
  }, [props.settings, props.reviews, props.scheduler]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Restore the saved image settings once; an edit made first is kept.
  const formEdited = useRef(false);
  const imageFormStore = props.imageForm;
  useEffect(() => {
    if (!imageFormStore) return;
    let mounted = true;
    void imageFormStore
      .load()
      .then((saved) => {
        if (mounted && !formEdited.current) setForm(saved);
      })
      .catch((problem: unknown) => {
        if (mounted)
          setError(
            problem instanceof Error ? problem.message : String(problem),
          );
      });
    return () => {
      mounted = false;
    };
  }, [imageFormStore]);
  const changeForm = (next: ImageForm) => {
    formEdited.current = true;
    setForm(next);
    void imageFormStore?.save(next).catch((problem: unknown) => {
      setError(problem instanceof Error ? problem.message : String(problem));
    });
  };

  const saveSettings = async (patch: Partial<typeof settings>) => {
    const next = MediaSettingsSchema.parse({ ...settings, ...patch });
    setSettings(next);
    setError("");
    try {
      await props.settings.save(next);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
  };

  const generate = async () => {
    const written = promptFromStyle({
      scene: prompt,
      style: form.promptStyle,
      backend: form.backend,
    });
    const step = reviewOnce({
      review: settings.promptReview,
      filled: written.text,
      draft: reviewDraft,
      accepted: reviewDraft !== null,
    });
    if (step.send === null) {
      setReviewDraft(step.draft);
      return;
    }
    if (step.send.trim() === "") return;
    setReviewDraft(null);
    const block = generationBlock({
      enabled: settings.enabled,
      backend: form.backend,
      url: form.url,
      tested: form.urlTested,
      answered: form.urlAnswered,
    });
    if (block) {
      setError(block);
      return;
    }
    setError("");
    const selected =
      props.workflows.find((entry) => entry.name === form.workflowName) ??
      DEFAULT_WORKFLOW;
    const workflow = workflowForRequest({
      form,
      personaWorkflow: props.personaWorkflow ?? null,
      selected,
      random: () => Math.floor(Math.random() * 2 ** 31),
    });
    try {
      const outcome = await props.service.requestGeneration({
        conversationId: props.conversationId,
        prompt: step.send,
        requestedBy: "button",
        workflow: workflow.workflow,
      });
      setNote(outcomeNote(outcome));
      setPrompt("");
      await refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
  };

  const approve = async (draftId: string) => {
    setError("");
    try {
      await props.service.approveReview(draftId);
      setNote("Approved. Added to the media queue.");
      await refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
  };

  const discard = async (draftId: string) => {
    setError("");
    try {
      await props.service.cancelReview(draftId);
      await refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
  };

  const cancel = async (jobId: string) => {
    setError("");
    try {
      await props.service.cancelJob(jobId);
      await refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    }
  };

  const galleryScope: GalleryScope = {
    kind: "conversation",
    conversationId: props.conversationId,
  };
  const gallery: GalleryImage[] = galleryAssets(views, galleryScope)
    .filter((asset) => !hiddenIds.includes(`${asset.jobId}:${asset.ref}`))
    .map((asset) => ({
      id: `${asset.jobId}:${asset.ref}`,
      conversationId: asset.conversationId,
      messageId: "",
      prompt: asset.prompt,
    }));
  const queue = views.filter(
    (view) => view.state === "queued" || view.state === "running",
  );
  const done = views.filter(
    (view) => view.state === "completed" || view.state === "failed",
  );

  return (
    <ScrollView style={{ flex: 1 }} accessibilityLabel="Media generation panel">
      <View style={{ padding: phone ? 12 : 18, gap: 14 }}>
        <ImageGenerationScreen
          platform={imagePlatform(Platform.OS)}
          form={form}
          onChange={changeForm}
          enabled={settings.enabled}
          promptReview={settings.promptReview}
          autoGenerate={settings.autoGenerate}
          onEnabled={(value) => void saveSettings({ enabled: value })}
          onPromptReview={(value) => void saveSettings({ promptReview: value })}
          onAutoGenerate={(value) => void saveSettings({ autoGenerate: value })}
          ramGb={props.ramGb ?? ramGigabytes(Device.totalMemory)}
          gallery={gallery}
          onDeleteGallery={(id) =>
            setHiddenIds((current) =>
              current.includes(id) ? current : [...current, id],
            )
          }
          {...(props.onOpenInChat ? { onOpenInChat: props.onOpenInChat } : {})}
          workflows={props.workflows}
        />

        {drafts.length > 0 && (
          <NativeSurface accessibilityLabel="Prompt review queue">
            <Text variant="titleMedium">Waiting for approval</Text>
            {drafts.map((draft) => (
              <View key={draft.draftId} style={{ gap: 6, paddingVertical: 8 }}>
                <NativeText accessibilityLabel={`Draft prompt ${draft.prompt}`}>
                  {draft.prompt}
                </NativeText>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <NativeButton
                    accessibilityLabel={`Approve draft ${draft.prompt}`}
                    mode="contained"
                    onPress={() => void approve(draft.draftId)}
                  >
                    Approve
                  </NativeButton>
                  <NativeButton
                    tone="danger"
                    accessibilityLabel={`Discard draft ${draft.prompt}`}
                    onPress={() => void discard(draft.draftId)}
                  >
                    Discard
                  </NativeButton>
                </View>
              </View>
            ))}
          </NativeSurface>
        )}

        <NativeSurface accessibilityLabel="Image settings">
          <NativeInput
            accessibilityLabel="Image prompt"
            label="Prompt"
            value={reviewDraft ?? prompt}
            onChangeText={(text) =>
              reviewDraft === null ? setPrompt(text) : setReviewDraft(text)
            }
            multiline
          />
          {reviewDraft !== null ? (
            <NativeText accessibilityLabel="Review image prompt">
              {reviewDraft}
            </NativeText>
          ) : null}
          <NativeButton
            accessibilityLabel={
              reviewDraft === null ? "Generate image now" : "Send prompt"
            }
            mode="contained"
            onPress={() => void generate()}
            disabled={
              !settings.enabled ||
              (reviewDraft === null
                ? prompt.trim() === ""
                : reviewDraft.trim() === "")
            }
          >
            {reviewDraft === null ? "Generate" : "Send prompt"}
          </NativeButton>
          {note !== "" && (
            <NativeText accessibilityLabel="Last generation result">
              {note}
            </NativeText>
          )}
          {error !== "" && (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
        </NativeSurface>

        <NativeSurface accessibilityLabel="Media job queue">
          <Text variant="titleMedium">Queue</Text>
          {queue.length === 0 && (
            <NativeText accessibilityLabel="Queue is empty">
              Nothing queued.
            </NativeText>
          )}
          {queue.map((view) => (
            <View key={view.jobId} style={{ gap: 6, paddingVertical: 8 }}>
              <NativeText accessibilityLabel={`Queued prompt ${view.prompt}`}>
                {view.prompt}
                {view.state === "running" && view.progress !== null
                  ? ` · ${Math.round(view.progress * 100)}%`
                  : ""}
              </NativeText>
              <NativeButton
                accessibilityLabel={`Cancel job ${view.prompt}`}
                onPress={() => void cancel(view.jobId)}
              >
                Cancel
              </NativeButton>
            </View>
          ))}
          {done.map((view) => (
            <View key={view.jobId} style={{ paddingVertical: 6 }}>
              <NativeText
                accessibilityLabel={`Job ${view.state}: ${view.prompt}`}
              >
                {view.state === "failed"
                  ? `${view.prompt} — ${view.errorMessage ?? "failed"}`
                  : `${view.prompt} — done`}
              </NativeText>
            </View>
          ))}
        </NativeSurface>
      </View>
    </ScrollView>
  );
}
