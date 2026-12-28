import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Image, ScrollView, StyleSheet, View } from "react-native";
import { MemoryScreen } from "../memory/screen";
import {
  Avatar,
  Dialog,
  List,
  MD3DarkTheme,
  MD3LightTheme,
  Portal,
  RadioButton,
  Text,
  ThemeProvider,
  useTheme,
  type MD3Theme,
} from "react-native-paper";
import {
  VisibleIconButton as IconButton,
  NativeButton,
  NativeSurface,
  useWorkspaceLayout,
  VisibleSwitch as Switch,
  VisibleListAccordion,
} from "@locallab/ui-native-primitives";
import { speechVoices } from "../../platform/speech";
import { describeError } from "../diagnostics/errors";
import { ErrorNotice } from "../diagnostics/error-notice";
import {
  cancelledGenerator,
  inactiveGeneratedDraft,
  type PersonaGenerationDraft,
} from "../persona-generator";
import { PersonaGeneratorForm } from "../persona-generator/screen";
import { readPersonaMemorySettings } from "@locallab/personas/memory-scope";
import { personaModelChoices } from "../persona-bindings";
import { moveFaceCrop, type FaceCrop } from "./avatar";
import {
  chosenAccentColor,
  chosenCardColor,
  contrastText,
} from "./card-colors";
import {
  PersonaEditorExtras,
  PersonaExpressionPanel,
  PersonaFaceCropPanel,
  PersonaStageCard,
  applyImportedSprite,
  applyNewOutfit,
} from "./stage-panel";
import {
  applyEditorFields,
  editorFieldsFromDraft,
  keepOutOfSharedPool,
  personaMemoryScope,
  profileWithSharedPool,
  EXPRESSION_NAMES,
  generateMissingMoods,
  personaImageWorkflow,
  profileWithStage,
  readPersonaStage,
  sendFromStage,
  stageCardView,
  togglePrompt,
} from "./stage";
import {
  ALL_MODELS_BADGE,
  GENERATOR_ROW_LABEL,
  LIBRARY_INTRO,
  LIBRARY_TITLE,
  NEW_PROMPT_TITLE,
  ONLY_THESE_MODELS_BADGE,
  PROMPT_LIBRARY_DOWNLOAD,
  PROMPT_TEMPLATE_NAMES,
  SAVED_PROMPTS_LABEL,
  activationPlan,
  activePromptId,
  applyPromptChip,
  applyPromptRowAction,
  blankPromptDraft,
  defaultPromptValue,
  entryVisibleOnChat,
  modelBadge,
  profileWithPromptLibrary,
  readPromptLibrary,
  showsPersonaStage,
  DEFAULT_PROMPT_LABEL,
  type PromptTemplateName,
} from "./prompts";
import {
  personaEditorDraft,
  personaInitials,
  type PersonaEditorDraft,
  type PersonaAvatar,
  type PersonaFeatureProps,
  type PersonaRecord,
} from "./index";
import { useAnnouncedState, notify, notifyUnwired } from "../feedback/notice";

export function PersonaScreen(props: PersonaFeatureProps) {
  const appTheme = useTheme();
  const { phone } = useWorkspaceLayout();
  const scroll = useRef<ScrollView>(null);
  const [personas, setPersonas] = useState<PersonaRecord[]>([]);
  const [editing, setEditing] = useState<PersonaRecord | null>(null);
  const [ownerId, setOwnerId] = useState("");
  const [draft, setDraft] = useState<PersonaEditorDraft | null>(null);
  const [error, setError] = useAnnouncedState("", "error");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [avatarUris, setAvatarUris] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState<PersonaRecord | null>(null);
  const [preview, setPreview] = useState<PersonaRecord | null>(null);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [stageId, setStageId] = useState<string | null>(null);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [overlay, setOverlay] = useState<
    null | "expressions" | "crop" | "memory"
  >(null);
  const [crop, setCrop] = useState<FaceCrop>({
    centerX: 0.5,
    centerY: 0.4,
    radius: 0.22,
  });
  const pendingAvatars = useRef(new Map<string, string>());
  const alive = useRef(true);
  const picker = useRef<AbortController | null>(null);
  useEffect(() => {
    if (phone && error) scroll.current?.scrollTo({ y: 0, animated: true });
  }, [phone, error]);

  const reload = useCallback(async () => {
    const records = await props.library.list();
    const selected = props.currentConversationId
      ? await props.library.selected(props.currentConversationId)
      : null;
    if (!alive.current) return;
    setPersonas(records);
    setSelectedId(selected?.id ?? null);
    setLoaded(true);
    if (props.avatarPort) {
      const entries = await Promise.all(
        records
          .filter((record) => record.photoAttachmentId)
          .map(async (record) => {
            const id = record.photoAttachmentId!;
            return [
              id,
              await props.avatarPort!.resolve(id).catch((cause) => {
                const message = describeError(cause, {
                  operation: "Load a persona avatar image",
                  recovery:
                    "Edit this persona and choose another photo. Its instructions and chats remain available.",
                });
                if (alive.current) setError(message);
                return undefined;
              }),
            ] as const;
          }),
      );
      if (alive.current)
        setAvatarUris(
          Object.fromEntries(
            entries.filter(
              (entry): entry is readonly [string, string] => !!entry[1],
            ),
          ),
        );
    }
  }, [props.library, props.avatarPort, props.currentConversationId]);

  useEffect(() => {
    alive.current = true;
    void reload().catch((cause) => {
      if (alive.current)
        setError(
          describeError(cause, {
            operation: "Load persona profiles",
            recovery: "Tap Reload profiles to read your personas again.",
          }),
        );
    });
    const port = props.avatarPort;
    const pending = pendingAvatars.current;
    return () => {
      alive.current = false;
      picker.current?.abort();
      for (const [id, owner] of pending)
        void port?.release(id, owner).catch((cause) => {
          describeError(cause, {
            operation: "Clean up an unused persona photo on exit",
            recovery:
              "Reopen Personas and edit the profile to retry unused photo cleanup.",
          });
        });
      pending.clear();
    };
  }, [reload, props.avatarPort]);

  const perform = async (operation: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      if (alive.current)
        setError(
          describeError(cause, {
            operation,
            recovery:
              "Check the profile fields, then try this action again. Reload profiles to check what was saved.",
          }),
        );
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const releasePendingAvatars = async () => {
    await Promise.all(
      [...pendingAvatars.current].map(async ([id, owner]) => {
        try {
          await props.avatarPort?.release(id, owner);
          pendingAvatars.current.delete(id);
        } catch (cause) {
          // A committed profile edit stays committed. Retry unused-image cleanup on exit.
          const message = describeError(cause, {
            operation: "Clean up an unused persona photo",
            recovery:
              "Your profile edit remains saved. Close and reopen Personas to retry photo cleanup.",
          });
          if (alive.current) setError(message);
        }
      }),
    );
  };

  const discardDraft = async () => {
    picker.current?.abort();
    await releasePendingAvatars();
    setDraft(null);
    setEditing(null);
    setOwnerId("");
  };

  const openEditor = (record?: PersonaRecord) => {
    setOverlay(null);
    setEditing(record ?? null);
    setOwnerId(record?.id ?? props.createId());
    setDraft(record ? personaEditorDraft(record) : blankPromptDraft());
    setError("");
    // The editor is drawn at the top of the page; bring it into view so the
    // pencil on a card further down visibly does something.
    requestAnimationFrame(() =>
      scroll.current?.scrollTo({ y: 0, animated: true }),
    );
    notify(
      record ? `Editing ${record.name}.` : "New persona. Fill in the form.",
      "info",
    );
  };
  const requestKey =
    props.openRequest && "create" in props.openRequest
      ? "create"
      : props.openRequest && "personaId" in props.openRequest
        ? props.openRequest.personaId
        : "";
  useEffect(() => {
    const request = props.openRequest;
    if (!loaded || !request) return;
    if ("create" in request) openEditor();
    else {
      const record = personas.find(
        (persona) => persona.id === request.personaId,
      );
      if (record) openEditor(record);
    }
    props.onOpenRequestHandled?.();
    // The request key is the open signal. openEditor reads the latest personas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, requestKey]);

  const chooseAvatar = () =>
    void perform("Choose a persona avatar photo", async () => {
      if (!draft || !props.avatarPort) return;
      const controller = new AbortController();
      picker.current = controller;
      let image: PersonaAvatar | undefined;
      try {
        image = await props.avatarPort.pick(ownerId, controller.signal);
      } finally {
        if (picker.current === controller) picker.current = null;
      }
      if (!image) return;
      if (!alive.current) {
        await props.avatarPort.release(image.attachmentId, ownerId);
        return;
      }
      if (image.attachmentId !== editing?.photoAttachmentId)
        pendingAvatars.current.set(image.attachmentId, ownerId);
      setAvatarUris((current) => ({
        ...current,
        [image.attachmentId]: image.uri,
      }));
      setDraft((current) =>
        current
          ? { ...current, photoAttachmentId: image.attachmentId }
          : current,
      );
    });

  const save = () =>
    void perform(
      editing ? "Save persona profile changes" : "Create a persona profile",
      async () => {
        if (!draft) return;
        const record = editing
          ? await props.library.update(editing.id, {
              ...draft,
              expectedRevision: editing.revision,
            })
          : await props.library.create({ ...draft, id: ownerId });
        await props.onPersonaMemoryPolicy?.(
          record.id,
          readPersonaMemorySettings(record.profile).share === true,
        );
        // Saved avatars retain their owner; discarded picks and the previous avatar are released.
        if (record.photoAttachmentId)
          pendingAvatars.current.delete(record.photoAttachmentId);
        for (const id of readPersonaStage(record.profile).pictureAttachmentIds)
          pendingAvatars.current.delete(id);
        if (!record.photoAttachmentId) setStageId(null);
        if (
          editing?.photoAttachmentId &&
          editing.photoAttachmentId !== record.photoAttachmentId
        )
          pendingAvatars.current.set(editing.photoAttachmentId, editing.id);
        await discardDraft();
        await reload();
        await props.onProfilesChanged?.();
      },
    );

  const remove = (record: PersonaRecord) =>
    void perform("Delete a persona profile", async () => {
      await props.library.delete(record.id);
      setDeleting(null);
      if (record.photoAttachmentId)
        pendingAvatars.current.set(record.photoAttachmentId, record.id);
      await releasePendingAvatars();
      await reload();
      await props.onProfilesChanged?.();
    });

  const memory = readPersonaMemorySettings(draft?.profile);
  const memorySwitch = (
    key: "extract" | "inject" | "share",
    value: boolean,
  ) => {
    if (!draft) return;
    setDraft({
      ...draft,
      profile: {
        ...draft.profile,
        memory: { ...readPersonaMemorySettings(draft.profile), [key]: value },
      },
    });
  };

  const catalog = speechVoices.map((voice) => ({
    name: voice.name,
    id: voice.id,
  }));
  const fields = draft ? editorFieldsFromDraft(draft) : null;
  const updateFields = (next: NonNullable<typeof fields>) => {
    if (!draft) return;
    setDraft(applyEditorFields(draft, next, catalog));
  };
  const generateExpressions = (
    pictureUri: string | null,
    sprites: Record<string, string>,
    workflow: { workflowSource: "global" | "custom"; workflowJson: string },
    replace: boolean,
    apply: (sprites: Record<string, string>) => Promise<void> | void,
  ) => {
    void perform("Generate expressions", async () => {
      if (!pictureUri?.trim())
        throw new Error(
          "Add the current picture before Generate can fill moods.",
        );
      const server = props.expressionImages ?? null;
      if (!server?.ready)
        throw new Error(
          "Turn on image generation before Generate can fill moods.",
        );
      const result = await generateMissingMoods({
        pictureUri,
        sprites,
        replace,
        picked: null,
        personaWorkflow: personaImageWorkflow(workflow),
        server,
      });
      const missingBefore = EXPRESSION_NAMES.some(
        (name) => !sprites[name]?.trim(),
      );
      if (result.filled.length === 0 && (replace || missingBefore))
        throw new Error(
          "The image server did not return a picture for those moods.",
        );
      if (result.filled.length > 0) await apply(result.sprites);
    });
  };
  const stageRecord =
    stageId === null
      ? null
      : (personas.find((persona) => persona.id === stageId) ?? null);
  const stagePhoto: string | null = stageRecord?.photoAttachmentId
    ? (avatarUris[stageRecord.photoAttachmentId] ?? null)
    : null;
  const pickPicture = async (owner: string) => {
    if (!props.avatarPort) return undefined;
    const controller = new AbortController();
    picker.current = controller;
    try {
      const image = await props.avatarPort.pick(owner, controller.signal);
      if (!image) return undefined;
      if (!alive.current) {
        await props.avatarPort.release(image.attachmentId, owner);
        return undefined;
      }
      pendingAvatars.current.set(image.attachmentId, owner);
      setAvatarUris((current) => ({
        ...current,
        [image.attachmentId]: image.uri,
      }));
      return image;
    } finally {
      if (picker.current === controller) picker.current = null;
    }
  };
  const rememberPicture = (
    current: ReturnType<typeof editorFieldsFromDraft>,
    attachmentId: string,
  ) => ({
    ...current,
    pictureAttachmentIds: current.pictureAttachmentIds.includes(attachmentId)
      ? current.pictureAttachmentIds
      : [...current.pictureAttachmentIds, attachmentId],
  });
  const openCrop = (existing: FaceCrop | null) => {
    setCrop(existing ?? { centerX: 0.5, centerY: 0.4, radius: 0.22 });
    setOverlay("crop");
  };
  const sendStage = () => {
    if (!stageRecord) return;
    const stage = readPersonaStage(stageRecord.profile);
    const opening = sendFromStage({
      personaId: stageRecord.id,
      prompt: stageRecord.prompt,
      firstMessage: stage.firstMessage,
      userText: composerText,
      photoUri: stagePhoto,
      faceCrop: stage.faceCrop,
    });
    void perform("Message this persona", async () => {
      await props.onLaunchChat(
        await props.library.chatIntent(stageRecord.id),
        opening,
      );
      props.onPersonaThreadOpened?.(opening);
      setComposerText("");
    });
  };
  const activeId = activePromptId(personas);
  const librarySettings = draft ? readPromptLibrary(draft.profile) : null;
  const applyChip = (name: PromptTemplateName) => {
    if (!draft || !fields) return;
    const next = applyPromptChip(
      {
        name: fields.name,
        prompt: fields.prompt,
        firstMessage: fields.firstMessage,
      },
      name,
    );
    updateFields({
      ...fields,
      name: next.name,
      prompt: next.prompt,
      firstMessage: next.firstMessage,
    });
  };
  const persistActive = (id: string) =>
    void perform("Make a prompt active", async () => {
      const plan = activationPlan(personas, id);
      for (const write of plan) {
        const current = personas.find((persona) => persona.id === write.id);
        if (!current) continue;
        if (readPromptLibrary(current.profile).active === write.active)
          continue;
        await props.library.update(current.id, {
          profile: profileWithPromptLibrary(current.profile, {
            active: write.active,
          }),
          expectedRevision: current.revision,
        });
      }
      await reload();
      await props.onProfilesChanged?.();
    });
  const previewPrompt = (record: PersonaRecord) => {
    const action = applyPromptRowAction("preview", record.id, activeId);
    if (action.previewId === record.id && action.activeId === activeId)
      setPreview(record);
  };
  const editPrompt = (record: PersonaRecord) => {
    const action = applyPromptRowAction("edit", record.id, activeId);
    if (action.editId === record.id) openEditor(record);
  };
  const activatePrompt = (id: string) => {
    const action = applyPromptRowAction("activate", id, activeId);
    if (action.activeId === id) persistActive(id);
  };
  const closeGenerator = () => {
    const outcome = cancelledGenerator(personas.map((record) => record.id));
    if (outcome.created) return;
    setGeneratorOpen(false);
  };
  const applyGenerated = (generated: PersonaGenerationDraft) => {
    const outcome = inactiveGeneratedDraft({
      activeId,
      prompt: generated.prompt,
    });
    if (outcome.saved || outcome.activeId !== activeId) return;
    const seeded = {
      ...blankPromptDraft(),
      name: generated.name,
      description: generated.description,
      prompt: outcome.editorPrompt,
      appearance: generated.appearance,
    };
    setGeneratorOpen(false);
    setOverlay(null);
    setStageId(null);
    setPreview(null);
    setEditing(null);
    setOwnerId(props.createId());
    setDraft(
      applyEditorFields(
        seeded,
        { ...editorFieldsFromDraft(seeded), personaMode: true },
        catalog,
      ),
    );
    setError("");
  };
  const savedPrompts = personas.filter(
    (record) =>
      !record.isDefault &&
      entryVisibleOnChat(
        readPromptLibrary(record.profile).boundConnectionIds,
        props.chatModelConnectionId,
      ),
  );
  const defaultPrompt = personas.find((record) => record.isDefault) ?? null;

  const keepMemory = (record: PersonaRecord, keepOut: boolean) =>
    void perform("Keep persona memories out of the shared pool", async () => {
      const saved = await props.library.update(record.id, {
        profile: profileWithSharedPool(record.profile, !keepOut),
        expectedRevision: record.revision,
      });
      await props.onPersonaMemoryPolicy?.(saved.id, !keepOut);
      await reload();
    });

  const avatar = (
    name: string,
    photoId: string | null,
    shape: "circle" | "square",
    color: string,
  ) => {
    // The stock accent is nobody's choice, so it takes the app's accent.
    const picked = chosenAccentColor(color);
    const style = {
      borderRadius: shape === "circle" ? 36 : 10,
      backgroundColor: picked ?? appTheme.colors.primary,
    };
    return photoId && avatarUris[photoId] ? (
      <Image
        accessible
        accessibilityLabel={`${name} avatar`}
        accessibilityIgnoresInvertColors
        source={{ uri: avatarUris[photoId] }}
        style={[styles.avatarImage, style]}
      />
    ) : (
      <Avatar.Text
        size={72}
        label={personaInitials(name)}
        style={style}
        color={picked ? contrastText(picked) : appTheme.colors.onPrimary}
      />
    );
  };

  return (
    <ScrollView
      ref={scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.row}>
        <Text accessibilityRole="header" variant="headlineSmall">
          {LIBRARY_TITLE}
        </Text>
        {PROMPT_LIBRARY_DOWNLOAD ? (
          <IconButton
            icon="download"
            accessibilityLabel="Download prompts"
            disabled={busy}
          />
        ) : null}
        {props.generatePersona ? (
          <IconButton
            icon="auto-fix"
            accessibilityLabel={GENERATOR_ROW_LABEL}
            disabled={busy || draft !== null || stageId !== null}
            onPress={() => setGeneratorOpen(true)}
          />
        ) : null}
        <IconButton
          icon="plus"
          accessibilityLabel={NEW_PROMPT_TITLE}
          disabled={busy || draft !== null || stageId !== null}
          onPress={() => openEditor()}
        />
        {props.onClose ? (
          <NativeButton
            accessibilityLabel="Close Persona library"
            onPress={props.onClose}
            disabled={busy}
          >
            Back to chat
          </NativeButton>
        ) : null}
      </View>
      <Text>{LIBRARY_INTRO}</Text>
      {props.loadStarterPack ? (
        <NativeButton
          accessibilityLabel="Load character pack"
          mode="outlined"
          disabled={busy}
          onPress={() =>
            void perform("Load character pack", async () => {
              await props.loadStarterPack?.();
              await reload();
            })
          }
        >
          Load character pack
        </NativeButton>
      ) : null}
      {error ? (
        <View style={{ gap: 8 }}>
          <ErrorNotice message={error} />
          <NativeButton
            accessibilityLabel="Reload Persona profiles"
            mode="outlined"
            disabled={busy}
            onPress={() => void perform("Reload persona profiles", reload)}
          >
            Reload profiles
          </NativeButton>
        </View>
      ) : null}
      {!loaded && !error ? (
        <Text accessibilityLiveRegion="polite">Loading profiles…</Text>
      ) : null}
      {draft ? (
        <ThemeProvider
          theme={profileTheme(appTheme, draft.appearance.backgroundColor)}
        >
          <NativeSurface
            accessibilityLabel="Persona profile editor"
            style={[
              styles.card,
              {
                backgroundColor: profileCardColor(
                  appTheme,
                  draft.appearance.backgroundColor,
                ),
              },
            ]}
          >
            <Text variant="titleLarge">
              {editing ? "Edit profile" : NEW_PROMPT_TITLE}
            </Text>
            {!editing ? (
              <View style={styles.row}>
                <Text variant="titleSmall">TEMPLATES</Text>
                {PROMPT_TEMPLATE_NAMES.map((name) => (
                  <NativeButton
                    key={name}
                    accessibilityLabel={`Template ${name}`}
                    mode="outlined"
                    disabled={busy}
                    onPress={() => applyChip(name)}
                  >
                    {name}
                  </NativeButton>
                ))}
              </View>
            ) : null}
            {overlay === "crop" && fields ? (
              <PersonaFaceCropPanel
                photoUri={
                  (fields.photoAttachmentId &&
                    avatarUris[fields.photoAttachmentId]) ||
                  ""
                }
                crop={crop}
                busy={busy}
                onChange={setCrop}
                onBack={() => setOverlay(null)}
                onDone={() => {
                  updateFields({ ...fields, faceCrop: crop });
                  setOverlay(null);
                }}
              />
            ) : overlay === "expressions" && fields ? (
              <PersonaExpressionPanel
                sprites={fields.sprites}
                outfits={fields.outfits}
                scenePictureUri={fields.scenePictureUri}
                busy={busy}
                canPick={!!props.avatarPort}
                onBack={() => setOverlay(null)}
                onImport={(name) =>
                  void perform("Import an expression sprite", async () => {
                    const image = await pickPicture(ownerId);
                    if (!image || !fields) return;
                    updateFields(
                      rememberPicture(
                        {
                          ...fields,
                          sprites: applyImportedSprite(
                            fields.sprites,
                            name,
                            image.uri,
                          ),
                        },
                        image.attachmentId,
                      ),
                    );
                  })
                }
                onOutfit={() =>
                  void perform("Add an outfit picture", async () => {
                    const image = await pickPicture(ownerId);
                    if (!image || !fields) return;
                    updateFields(
                      rememberPicture(
                        {
                          ...fields,
                          outfits: applyNewOutfit(fields.outfits, image.uri),
                        },
                        image.attachmentId,
                      ),
                    );
                  })
                }
                onScene={() =>
                  void perform("Choose a scene picture", async () => {
                    const image = await pickPicture(ownerId);
                    if (!image || !fields) return;
                    updateFields(
                      rememberPicture(
                        { ...fields, scenePictureUri: image.uri },
                        image.attachmentId,
                      ),
                    );
                  })
                }
                onGenerate={(replace) =>
                  generateExpressions(
                    fields.photoAttachmentId
                      ? (avatarUris[fields.photoAttachmentId] ?? null)
                      : null,
                    fields.sprites,
                    fields,
                    replace,
                    (sprites) => updateFields({ ...fields, sprites }),
                  )
                }
              />
            ) : (
              <>
                {fields ? (
                  <PersonaEditorExtras
                    fields={fields}
                    busy={busy}
                    showStage={fields.personaMode}
                    bindEnabled={librarySettings?.bindEnabled === true}
                    boundConnectionIds={
                      librarySettings?.boundConnectionIds ?? []
                    }
                    bindChoices={(props.modelConnections ?? []).map(
                      (connection) => ({
                        id: connection.id,
                        label: connection.label,
                      }),
                    )}
                    onBindChange={(next) =>
                      setDraft((current) =>
                        current
                          ? {
                              ...current,
                              profile: profileWithPromptLibrary(
                                current.profile,
                                next,
                              ),
                            }
                          : current,
                      )
                    }
                    modelOptions={personaModelChoices(
                      props.modelConnections ?? [],
                      fields.preferredModelConnectionId ?? undefined,
                    )}
                    globalVoiceSpeed={props.globalVoiceSpeed ?? 1}
                    canPickPhoto={!!props.avatarPort}
                    onChange={updateFields}
                    onChooseAvatar={chooseAvatar}
                    onCrop={() => openCrop(fields.faceCrop)}
                    onExpressions={() => setOverlay("expressions")}
                  />
                ) : null}
                {!props.avatarPort ? (
                  <Text>Photo selection is unavailable in this app build.</Text>
                ) : null}
                <PersonaEditorOptions phone={phone} title="Memory">
                  <View style={styles.row}>
                    <Text>Save new facts from this Persona's chats</Text>
                    <Switch
                      accessibilityLabel="Persona fact saving switch"
                      value={
                        memory.extract ??
                        props.globalMemorySettings?.extract ??
                        true
                      }
                      disabled={busy}
                      onValueChange={(value) => memorySwitch("extract", value)}
                    />
                  </View>
                  <View style={styles.row}>
                    <Text>Use saved facts when this Persona replies</Text>
                    <Switch
                      accessibilityLabel="Persona fact usage switch"
                      value={
                        memory.inject ??
                        props.globalMemorySettings?.inject ??
                        true
                      }
                      disabled={busy}
                      onValueChange={(value) => memorySwitch("inject", value)}
                    />
                  </View>
                  <View style={styles.row}>
                    <Text>Share this Persona's facts</Text>
                    <Switch
                      accessibilityLabel="Persona fact sharing switch"
                      value={memory.share === true}
                      disabled={busy}
                      onValueChange={(value) => memorySwitch("share", value)}
                    />
                  </View>
                  <Text variant="bodySmall">
                    Unshared Persona facts never enter the global memory pool or
                    another chat's prompt. Editing these switches never resets
                    the conversation.
                  </Text>
                </PersonaEditorOptions>
                <Text variant="bodySmall">
                  A bound model belongs to this Persona: switching the chat
                  provider never replaces it. None (use any) leaves the
                  chat&apos;s current model. A pasted ComfyUI workflow applies
                  only while ComfyUI is the image provider.
                </Text>
                <Text>
                  Profile changes apply to the next response. Current responses
                  keep the profile they started with.
                </Text>
              </>
            )}
            <View style={styles.row}>
              <NativeButton
                accessibilityLabel="Save Persona profile"
                mode="contained"
                onPress={save}
                disabled={busy || !draft.name.trim()}
              >
                {busy ? "Saving..." : "Save profile"}
              </NativeButton>
              <NativeButton
                accessibilityLabel="Cancel Persona profile editing"
                onPress={() =>
                  void perform("Discard a persona profile draft", discardDraft)
                }
                disabled={busy}
              >
                Cancel
              </NativeButton>
            </View>
          </NativeSurface>
        </ThemeProvider>
      ) : stageRecord &&
        showsPersonaStage(
          stageRecord.profile,
          stageRecord.photoAttachmentId,
        ) ? (
        <NativeSurface
          accessibilityLabel={`Persona stage ${stageRecord.name}`}
          style={styles.card}
        >
          {overlay === "crop" && stagePhoto ? (
            <PersonaFaceCropPanel
              photoUri={stagePhoto}
              crop={crop}
              busy={busy}
              onChange={setCrop}
              onBack={() => setOverlay(null)}
              onDone={() =>
                void perform("Save the face crop", async () => {
                  const stage = readPersonaStage(stageRecord.profile);
                  await props.library.update(stageRecord.id, {
                    profile: profileWithStage(
                      stageRecord.profile,
                      {
                        ...stage,
                        faceCrop: moveFaceCrop(crop),
                      },
                      catalog,
                    ),
                    expectedRevision: stageRecord.revision,
                  });
                  setOverlay(null);
                  await reload();
                })
              }
            />
          ) : overlay === "expressions" ? (
            <PersonaExpressionPanel
              sprites={readPersonaStage(stageRecord.profile).sprites}
              outfits={readPersonaStage(stageRecord.profile).outfits}
              scenePictureUri={
                readPersonaStage(stageRecord.profile).scenePictureUri
              }
              busy={busy}
              canPick={!!props.avatarPort}
              onBack={() => setOverlay(null)}
              onImport={(name) =>
                void perform("Import an expression sprite", async () => {
                  const image = await pickPicture(stageRecord.id);
                  if (!image) return;
                  const stage = readPersonaStage(stageRecord.profile);
                  await props.library.update(stageRecord.id, {
                    profile: profileWithStage(
                      stageRecord.profile,
                      {
                        ...stage,
                        sprites: applyImportedSprite(
                          stage.sprites,
                          name,
                          image.uri,
                        ),
                        pictureAttachmentIds: [
                          ...stage.pictureAttachmentIds,
                          image.attachmentId,
                        ],
                      },
                      catalog,
                    ),
                    expectedRevision: stageRecord.revision,
                  });
                  pendingAvatars.current.delete(image.attachmentId);
                  await reload();
                })
              }
              onOutfit={() =>
                void perform("Add an outfit picture", async () => {
                  const image = await pickPicture(stageRecord.id);
                  if (!image) return;
                  const stage = readPersonaStage(stageRecord.profile);
                  await props.library.update(stageRecord.id, {
                    profile: profileWithStage(
                      stageRecord.profile,
                      {
                        ...stage,
                        outfits: applyNewOutfit(stage.outfits, image.uri),
                        pictureAttachmentIds: [
                          ...stage.pictureAttachmentIds,
                          image.attachmentId,
                        ],
                      },
                      catalog,
                    ),
                    expectedRevision: stageRecord.revision,
                  });
                  pendingAvatars.current.delete(image.attachmentId);
                  await reload();
                })
              }
              onScene={() =>
                void perform("Choose a scene picture", async () => {
                  const image = await pickPicture(stageRecord.id);
                  if (!image) return;
                  const stage = readPersonaStage(stageRecord.profile);
                  await props.library.update(stageRecord.id, {
                    profile: profileWithStage(
                      stageRecord.profile,
                      {
                        ...stage,
                        scenePictureUri: image.uri,
                        pictureAttachmentIds: [
                          ...stage.pictureAttachmentIds,
                          image.attachmentId,
                        ],
                      },
                      catalog,
                    ),
                    expectedRevision: stageRecord.revision,
                  });
                  pendingAvatars.current.delete(image.attachmentId);
                  await reload();
                })
              }
              onGenerate={(replace) => {
                const stage = readPersonaStage(stageRecord.profile);
                generateExpressions(
                  stagePhoto,
                  stage.sprites,
                  stage,
                  replace,
                  async (sprites) => {
                    await props.library.update(stageRecord.id, {
                      profile: profileWithStage(
                        stageRecord.profile,
                        { ...stage, sprites },
                        catalog,
                      ),
                      expectedRevision: stageRecord.revision,
                    });
                    await reload();
                  },
                );
              }}
            />
          ) : overlay === "memory" ? (
            <View style={{ gap: 12 }}>
              <NativeButton
                accessibilityLabel="Back"
                disabled={busy}
                onPress={() => setOverlay(null)}
              >
                Back
              </NativeButton>
              {props.memoryStore ? (
                <MemoryScreen
                  store={props.memoryStore}
                  scope={personaMemoryScope(stageRecord.id)}
                  keepOutOfSharedPool={keepOutOfSharedPool(stageRecord.profile)}
                  onKeepOutOfSharedPool={(keepOut) =>
                    keepMemory(stageRecord, keepOut)
                  }
                  onClose={() => setOverlay(null)}
                />
              ) : (
                <View style={styles.row}>
                  <Text style={{ flex: 1 }}>
                    Keep this persona&apos;s memories out of the shared pool
                  </Text>
                  <Switch
                    accessibilityLabel="Keep this persona's memories out of the shared pool"
                    value={keepOutOfSharedPool(stageRecord.profile)}
                    disabled={busy}
                    onValueChange={(keepOut) =>
                      keepMemory(stageRecord, keepOut)
                    }
                  />
                </View>
              )}
            </View>
          ) : (
            <PersonaStageCard
              card={stageCardView({
                id: stageRecord.id,
                name: stageRecord.name,
                prompt: stageRecord.prompt,
                expanded: promptExpanded,
                accentColor: stageRecord.appearance.accentColor,
                voiceName: readPersonaStage(stageRecord.profile).voice.name,
                photoUri: stagePhoto,
              })}
              composer={composerText}
              busy={busy}
              onComposer={setComposerText}
              onSend={sendStage}
              onBack={() => {
                setStageId(null);
                setOverlay(null);
              }}
              onEdit={() => openEditor(stageRecord)}
              onExpressions={() => setOverlay("expressions")}
              onMemory={() => {
                {
                  if (props.onOpenPersonaMemory)
                    props.onOpenPersonaMemory(stageRecord.id);
                  else notifyUnwired("Persona memory");
                }
                setOverlay("memory");
              }}
              onTogglePrompt={() =>
                setPromptExpanded(togglePrompt(promptExpanded).expanded)
              }
            />
          )}
        </NativeSurface>
      ) : (
        <>
          {props.generatePersona ? (
            <NativeButton
              accessibilityLabel={GENERATOR_ROW_LABEL}
              mode="outlined"
              disabled={busy}
              onPress={() => setGeneratorOpen(true)}
            >
              {GENERATOR_ROW_LABEL}
            </NativeButton>
          ) : null}
          {defaultPrompt ? (
            <NativeSurface
              accessibilityLabel={DEFAULT_PROMPT_LABEL}
              style={styles.card}
            >
              <View style={styles.row}>
                <View style={styles.identity}>
                  <Text variant="titleLarge">{DEFAULT_PROMPT_LABEL}</Text>
                  <Text>{defaultPromptValue(defaultPrompt.prompt)}</Text>
                </View>
                <IconButton
                  icon="pencil"
                  accessibilityLabel={`Edit ${DEFAULT_PROMPT_LABEL}`}
                  disabled={busy}
                  onPress={() => editPrompt(defaultPrompt)}
                />
              </View>
              <View style={styles.row}>
                <NativeButton
                  accessibilityLabel={`Start chat with ${DEFAULT_PROMPT_LABEL}`}
                  mode="contained"
                  disabled={busy}
                  onPress={() =>
                    void perform(
                      "Start a chat with the default prompt",
                      async () =>
                        props.onLaunchChat(
                          await props.library.chatIntent(defaultPrompt.id),
                        ),
                    )
                  }
                >
                  Start chat
                </NativeButton>
                {props.currentConversationId ? (
                  <NativeButton
                    accessibilityLabel={`Use ${DEFAULT_PROMPT_LABEL} in current chat`}
                    disabled={busy || selectedId === defaultPrompt.id}
                    disabledReason={
                      busy
                        ? "Still working on the last action. Try again in a moment."
                        : `${DEFAULT_PROMPT_LABEL} is already used in the current chat.`
                    }
                    onPress={() =>
                      void perform(
                        "Use the default prompt in the current chat",
                        async () => {
                          const intent = await props.library.select(
                            props.currentConversationId!,
                            defaultPrompt.id,
                          );
                          await props.onSwitch?.(intent);
                          await reload();
                        },
                      )
                    }
                  >
                    Use in current chat
                  </NativeButton>
                ) : null}
              </View>
            </NativeSurface>
          ) : null}
          <Text variant="titleSmall">{SAVED_PROMPTS_LABEL}</Text>
          <RadioButton.Group
            value={activeId ?? ""}
            onValueChange={(id) => activatePrompt(id)}
          >
            {savedPrompts.map((record) => {
              const stage = readPersonaStage(record.profile);
              const badge = modelBadge(
                readPromptLibrary(record.profile).boundConnectionIds,
              );
              const active = activeId === record.id;
              return (
                <ThemeProvider
                  key={record.id}
                  theme={profileTheme(
                    appTheme,
                    record.appearance.backgroundColor,
                  )}
                >
                  <NativeSurface
                    style={[
                      styles.card,
                      {
                        backgroundColor: profileCardColor(
                          appTheme,
                          record.appearance.backgroundColor,
                        ),
                      },
                    ]}
                    accessibilityLabel={`Persona profile ${record.name}`}
                  >
                    <View style={styles.row}>
                      {stage.personaMode
                        ? avatar(
                            record.name,
                            record.photoAttachmentId,
                            record.appearance.avatarShape,
                            record.appearance.accentColor,
                          )
                        : null}
                      <View style={styles.identity}>
                        <Text variant="titleLarge">{record.name}</Text>
                        {record.isStarter ? (
                          <Text>Starter assistant</Text>
                        ) : null}
                        {active ? <Text>Active</Text> : null}
                        {selectedId === record.id ? (
                          <Text>Selected for the current chat</Text>
                        ) : null}
                      </View>
                      <IconButton
                        icon="eye-outline"
                        accessibilityLabel={`Preview ${record.name}`}
                        disabled={busy}
                        onPress={() => previewPrompt(record)}
                      />
                      <IconButton
                        icon="pencil"
                        accessibilityLabel={`Edit ${record.name}`}
                        disabled={busy}
                        onPress={() => editPrompt(record)}
                      />
                      <RadioButton.Item
                        mode="android"
                        label={active ? "Active" : "Set active"}
                        value={record.id}
                        disabled={busy}
                        accessibilityLabel={
                          active
                            ? `Active ${record.name}`
                            : `Activate ${record.name}`
                        }
                        position="leading"
                        style={{ backgroundColor: "transparent" }}
                        status={active ? "checked" : "unchecked"}
                      />
                    </View>
                    <View style={styles.row}>
                      {stage.personaMode ? <Text>Persona</Text> : null}
                      {stage.personaMode && stage.voice.name ? (
                        <Text>{stage.voice.name}</Text>
                      ) : null}
                      <Text accessibilityLabel={`${record.name} ${badge}`}>
                        {badge === ONLY_THESE_MODELS_BADGE
                          ? ONLY_THESE_MODELS_BADGE
                          : ALL_MODELS_BADGE}
                      </Text>
                    </View>
                    {record.photoAttachmentId &&
                    !avatarUris[record.photoAttachmentId] ? (
                      <Text>Saved avatar is unavailable on this device.</Text>
                    ) : null}
                    {record.description ? (
                      <Text>{record.description}</Text>
                    ) : null}
                    {record.prompt ? (
                      <Text numberOfLines={3}>{record.prompt}</Text>
                    ) : null}
                    <View style={styles.row}>
                      {showsPersonaStage(
                        record.profile,
                        record.photoAttachmentId,
                      ) ? (
                        <NativeButton
                          accessibilityLabel={`Open ${record.name}`}
                          mode="contained"
                          disabled={busy}
                          onPress={() => {
                            setStageId(record.id);
                            setPromptExpanded(false);
                            setComposerText("");
                            setOverlay(null);
                          }}
                        >
                          Open
                        </NativeButton>
                      ) : null}
                      <NativeButton
                        accessibilityLabel={`Start chat with ${record.name}`}
                        mode="contained"
                        disabled={busy}
                        onPress={() =>
                          void perform(
                            "Start a chat with this persona",
                            async () =>
                              props.onLaunchChat(
                                await props.library.chatIntent(record.id),
                              ),
                          )
                        }
                      >
                        Start chat
                      </NativeButton>
                      {!props.groupUnavailableReason ? (
                        <NativeButton
                          accessibilityLabel={`Add ${record.name} to a group`}
                          disabled={busy || !!props.groupUnavailableReason}
                          onPress={() =>
                            void perform(
                              "Add a persona to a group chat",
                              async () =>
                                props.onAddToGroup(
                                  await props.library.groupIntent(
                                    record.id,
                                    props.currentGroupRoomId,
                                  ),
                                ),
                            )
                          }
                        >
                          Add to group
                        </NativeButton>
                      ) : null}
                      {props.currentConversationId ? (
                        <NativeButton
                          accessibilityLabel={`Use ${record.name} in current chat`}
                          disabled={busy || selectedId === record.id}
                          disabledReason={
                            busy
                              ? "Still working on the last action. Try again in a moment."
                              : `${record.name} is already used in the current chat.`
                          }
                          onPress={() =>
                            void perform(
                              "Use a persona in the current chat",
                              async () => {
                                const intent = await props.library.select(
                                  props.currentConversationId!,
                                  record.id,
                                );
                                await props.onSwitch?.(intent);
                                await reload();
                              },
                            )
                          }
                        >
                          Use in current chat
                        </NativeButton>
                      ) : null}
                      <NativeButton
                        tone="danger"
                        accessibilityLabel={`Delete ${record.name}`}
                        disabled={busy}
                        onPress={() => setDeleting(record)}
                      >
                        Delete
                      </NativeButton>
                    </View>
                  </NativeSurface>
                </ThemeProvider>
              );
            })}
          </RadioButton.Group>
          {loaded && !error && savedPrompts.length === 0 ? (
            <Text>No prompts yet. Use + to add one.</Text>
          ) : null}
        </>
      )}
      <Portal>
        <Dialog
          visible={!!deleting}
          dismissable={!busy}
          onDismiss={() => setDeleting(null)}
          style={{ maxHeight: "85%" }}
        >
          <Dialog.Title>
            {deleting ? `Delete ${deleting.name}?` : "Delete Persona?"}
          </Dialog.Title>
          <Dialog.ScrollArea style={{ flexShrink: 1 }}>
            <ScrollView
              contentContainerStyle={{ gap: 12, paddingVertical: 12 }}
            >
              <Text>
                Existing conversations and responses will stay in your library.
              </Text>
              {error ? <ErrorNotice message={error} /> : null}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <NativeButton
              accessibilityLabel="Cancel Persona deletion"
              disabled={busy}
              onPress={() => setDeleting(null)}
            >
              Cancel
            </NativeButton>
            <NativeButton
              tone="danger"
              accessibilityLabel="Confirm Persona deletion"
              disabled={busy || !deleting}
              onPress={() => deleting && remove(deleting)}
            >
              Delete
            </NativeButton>
          </Dialog.Actions>
        </Dialog>
        <Dialog
          visible={!!preview}
          dismissable={!busy}
          onDismiss={() => setPreview(null)}
          style={{ maxHeight: "85%" }}
        >
          <Dialog.Title>{preview?.name ?? "Preview"}</Dialog.Title>
          <Dialog.ScrollArea style={{ flexShrink: 1 }}>
            <ScrollView
              contentContainerStyle={{ gap: 12, paddingVertical: 12 }}
            >
              <Text>{preview?.prompt ?? ""}</Text>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <NativeButton
              accessibilityLabel="Close prompt preview"
              disabled={busy}
              onPress={() => setPreview(null)}
            >
              Close
            </NativeButton>
          </Dialog.Actions>
        </Dialog>
        {props.generatePersona ? (
          <Dialog
            visible={generatorOpen}
            dismissable={!busy}
            onDismiss={closeGenerator}
            style={{ maxHeight: "85%" }}
          >
            <Dialog.ScrollArea style={{ flexShrink: 1 }}>
              <ScrollView contentContainerStyle={{ paddingVertical: 12 }}>
                <PersonaGeneratorForm
                  generate={props.generatePersona}
                  modelName={props.loadedModelName ?? ""}
                  editorBusy={busy}
                  onApply={applyGenerated}
                  onCancel={closeGenerator}
                />
              </ScrollView>
            </Dialog.ScrollArea>
          </Dialog>
        ) : null}
      </Portal>
    </ScrollView>
  );
}

function PersonaEditorOptions({
  phone,
  title,
  children,
}: {
  phone: boolean;
  title: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  if (!phone) return <>{children}</>;
  return (
    <VisibleListAccordion
      title={title}
      accessibilityLabel={`Persona ${title.toLowerCase()} options`}
      style={{ backgroundColor: "transparent" }}
      theme={{ colors: { background: theme.colors.surface } }}
    >
      <View style={{ gap: 12, paddingVertical: 8 }}>{children}</View>
    </VisibleListAccordion>
  );
}

/**
 * The theme inside one persona card. A persona still on the stock default
 * colour gets the app theme untouched. A colour someone picked is kept, on a
 * light or dark base that suits it, and its buttons use the card's own text
 * colour instead of the stock purple that base would bring.
 */
function profileTheme(appTheme: MD3Theme, color: string): MD3Theme {
  const background = chosenCardColor(color);
  if (background === null) return appTheme;
  const ink = contrastText(background);
  const palette = ink === "#FFFFFF" ? MD3DarkTheme : MD3LightTheme;
  return {
    ...appTheme,
    dark: palette.dark,
    colors: {
      ...palette.colors,
      background,
      surface: background,
      onSurface: ink,
      primary: ink,
      onPrimary: background,
    },
  };
}

/** The card's fill: the picked colour, or the app's surface for the default. */
function profileCardColor(appTheme: MD3Theme, color: string): string {
  return chosenCardColor(color) ?? appTheme.colors.surface;
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  card: { padding: 16, gap: 12 },
  identity: { flex: 1, minWidth: 120 },
  avatarImage: { width: 72, height: 72 },
  error: { color: "#B3261E" },
});
