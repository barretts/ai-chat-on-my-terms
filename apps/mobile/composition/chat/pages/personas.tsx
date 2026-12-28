import { PersonaScreen } from "../../../features/personas/screen";
import { createId as createChatId } from "../../../platform/crypto";
import { providerFetch } from "../../../platform/provider-fetch";
import { createExpoChatAttachmentExtraction } from "../attachments";
import { nativeChatPort } from "../native-port";
import { insertPersonaOpening } from "../persona-thread";
import {
  type ChatProviderRegistration,
  createRegisteredChatProvider,
} from "../providers";
import { reloadStarterTropePack } from "../starter-pack-boot";
import { useModelConnections } from "./groups";
import { useChatShell } from "./shell";
import { type FetchLike } from "@locallab/providers/http";
import { ProviderPersonaGenerator } from "@locallab/personas/generator";
import {
  type PersonaGroupIntent,
  type PersonaRecord,
} from "@locallab/personas/library";
import { type ComponentProps, useEffect, useState } from "react";
import { Image } from "react-native";

export function PersonasPage(props: {
  /** A persona to open, or a request to create one, from the chat list. */
  openRequest: Exclude<
    ComponentProps<typeof PersonaScreen>["openRequest"],
    undefined
  >;
  onOpenRequestHandled(): void;
  avatarPort: ComponentProps<typeof PersonaScreen>["avatarPort"] | undefined;
  /** The connection the open chat uses. */
  registration: ChatProviderRegistration | undefined;
  /** The open chat's persona was edited or switched. */
  onPersonaChanged(persona: PersonaRecord | null): void;
  /** Seat this persona in a group; the Groups page opens next. */
  onAddToGroup(intent: PersonaGroupIntent): void;
}) {
  const { runtime, phone, openPage, closePage, openConversation } =
    useChatShell();
  const connections = useModelConnections(runtime);
  const [memorySwitches, setMemorySwitches] = useState({
    extract: true,
    inject: true,
  });
  useEffect(() => {
    void runtime.identities.memory.preferences().then((value) =>
      setMemorySwitches({
        extract: value.extractionEnabled,
        inject: value.injectionEnabled,
      }),
    );
  }, [runtime]);
  const [expressionBackend, setExpressionBackend] = useState<
    "a1111" | "comfyui" | "coreml" | "cloud"
  >("comfyui");
  useEffect(() => {
    let active = true;
    void runtime.media.serverConfigs
      .load()
      .then((config) => {
        if (!active || !config) return;
        if (
          config.backend === "comfyui" ||
          config.backend === "a1111" ||
          config.backend === "coreml"
        )
          setExpressionBackend(config.backend);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [runtime]);
  return (
    <PersonaScreen
      library={runtime.identities.personas}
      openRequest={props.openRequest}
      onOpenRequestHandled={props.onOpenRequestHandled}
      createId={createChatId}
      currentConversationId={runtime.conversationId}
      {...(props.avatarPort ? { avatarPort: props.avatarPort } : {})}
      memoryStore={runtime.identities.memory}
      globalMemorySettings={memorySwitches}
      onPersonaMemoryPolicy={async (personaId, share) => {
        await runtime.identities.memoryScope.setPolicy(personaId, {
          share,
        });
      }}
      modelConnections={connections}
      {...(props.registration?.id
        ? { chatModelConnectionId: props.registration.id }
        : {})}
      {...(props.registration?.label
        ? { loadedModelName: props.registration.label }
        : {})}
      {...(runtime.media.service
        ? {
            expressionImages: {
              ready: true,
              backend: expressionBackend,
              paint: async (request: {
                prompt: string;
                sourceUri: string;
                workflow: {
                  name: string;
                  definition: Record<string, unknown>;
                };
              }) => {
                const settings = await runtime.media.settings.load();
                if (!settings.enabled)
                  throw new Error(
                    "Image generation is turned off in Settings.",
                  );
                const service = runtime.media.service;
                if (!service) return null;
                const outcome = await service.requestGeneration({
                  conversationId: runtime.conversationId,
                  prompt: request.prompt,
                  requestedBy: "button",
                  inputRefs: [request.sourceUri],
                  workflow: request.workflow,
                });
                if (outcome.kind === "suppressed")
                  throw new Error(outcome.reason);
                if (outcome.kind === "review")
                  throw new Error(
                    "The prompt is waiting for review in Image generation.",
                  );
                const result = outcome.job.result;
                const refs =
                  result &&
                  typeof result === "object" &&
                  "outputRefs" in result &&
                  Array.isArray(result.outputRefs)
                    ? result.outputRefs
                    : [];
                const ref = refs.find(
                  (item): item is string =>
                    typeof item === "string" && item.trim() !== "",
                );
                if (!ref)
                  throw new Error(
                    "The image server queued the job and has not returned a picture yet.",
                  );
                return ref;
              },
            },
          }
        : {})}
      loadStarterPack={async () => {
        await reloadStarterTropePack({
          library: runtime.identities.personas,
          db: runtime.db,
          attachments: runtime.intake.attachments,
          extraction: createExpoChatAttachmentExtraction(),
          log: (message) => console.warn(message),
        });
      }}
      generatePersona={async (idea, signal, options) => {
        const selected = await runtime.registry.selected(
          runtime.conversationId,
        );
        if (!selected || selected.modelId === "model-discovery")
          return {
            status: "failed",
            message:
              "Choose a model in Connections before generating a Persona.",
          } as const;
        try {
          return await new ProviderPersonaGenerator({
            port: createRegisteredChatProvider(selected, {
              toolsEnabled: false,
              ninferThinkingControl: false,
              fetch: providerFetch as FetchLike,
              secrets: runtime.secrets,
              lmStudioIntegrations: () => runtime.lmStudioIntegrations.load(),
              nativePort: nativeChatPort(runtime.blobs),
            }),
            providerConnectionId: selected.id,
            modelId: selected.modelId,
            createId: createChatId,
          }).generate({
            idea,
            signal,
            thinking: options?.thinking === true,
          });
        } catch {
          return {
            status: "failed",
            message: "The selected provider could not start the generation.",
          } as const;
        }
      }}
      {...(!phone ? { onClose: closePage } : {})}
      onProfilesChanged={async () => {
        props.onPersonaChanged(
          await runtime.identities.personas.selected(runtime.conversationId),
        );
      }}
      onSwitch={async () => {
        props.onPersonaChanged(
          await runtime.identities.personas.selected(runtime.conversationId),
        );
        closePage();
      }}
      onLaunchChat={async (intent, opening) => {
        await runtime.history.allocateConversation({
          id: intent.conversationId,
          allocationKey: `persona-chat:${intent.conversationId}`,
          now: new Date().toISOString(),
          title: intent.title,
        });
        await runtime.identities.personas.select(
          intent.conversationId,
          intent.personaId,
        );
        if (opening)
          await insertPersonaOpening(
            runtime.db,
            intent.conversationId,
            opening.transcript,
            createChatId,
          );
        if (props.registration)
          await runtime.registry.select(
            intent.conversationId,
            props.registration.id,
          );
        await openConversation(intent.conversationId);
      }}
      onAddToGroup={(intent) => {
        props.onAddToGroup(intent);
        openPage("groups");
      }}
    />
  );
}
