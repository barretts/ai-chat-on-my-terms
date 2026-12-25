import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { Dialog, Portal, Text, TextInput } from "react-native-paper";
import {
  NativeButton,
  NativeDropdown,
  NativeSurface,
  VisibleSwitch as Switch,
} from "@locallab/ui-native-primitives";
import {
  SQLiteGroupConfigStore,
  emptyGroupParticipant,
  validateGroupRoom,
  type GroupRoomDraft,
  type GroupValidationError,
} from "@locallab/groups-config";
import type {
  PersonaGroupIntent,
  PersonaLibraryPort,
  PersonaRecord,
} from "@locallab/personas-library";
import { readPersonaModelSettings } from "@locallab/personas-bindings";
import { ErrorNotice } from "../diagnostics/error-notice";
import type { PersonaModelConnectionOption } from "../persona-bindings";
import { modelOfferedInGroup } from "../personas/stage";
import { personaInitials } from "../personas";
import {
  directModelSeat,
  groupSeatChoices,
  newGroupRoomDraft,
  personaSeatFromIntent,
  type GroupModelChoice,
} from ".";
import {
  GROUP_INFO_DISMISS,
  GROUP_INFO_PARAGRAPHS,
  GROUP_INFO_TITLE,
  GROUP_NO_SHARED_MODEL,
  GROUP_SEAT_DRUNK,
  GROUP_SEAT_MODEL_NOTE,
  GROUP_MORE_ORDERS,
  groupMoreSwitches,
  moreSwitchValue,
  setMoreSwitch,
  GROUP_SETUP_CHROME,
  GROUP_TALK_CARDS,
  changeSeatModel,
  choicesFromSettings,
  defaultGroupTalkChoices,
  groupCanStart,
  optionalDisplayNameErrors,
  selectExtraOrder,
  selectPrimaryTalk,
  settingsForChoices,
  seatProviderId,
  type GroupTalkChoices,
} from "./talk";
import { useAnnouncedState, notifyUnwired } from "../feedback/notice";

export interface GroupSetupPanelProps {
  store: SQLiteGroupConfigStore;
  library: PersonaLibraryPort;
  connections: readonly PersonaModelConnectionOption[];
  createId: () => string;
  /** "Add to group" pressed in the Personas panel; seats the Persona once. */
  pendingSeat: PersonaGroupIntent | null;
  onPendingSeatConsumed: () => void;
  onRoomSaved?: (roomId: string) => void;
  /** "Open" pressed on a saved room; enters the group chat screen. */
  onOpenRoom?: (roomId: string) => void;
  /** Installed GGUF models for the shared-model picker; values are blob:<id>. */
  modelChoices?: GroupModelChoice[];
}

export function GroupSetupPanel(props: GroupSetupPanelProps) {
  // A new room is its own chat: the draft conversation is minted here and
  // saveRoom creates the row. It never rides the currently open solo chat.
  const [draft, setDraft] = useState<GroupRoomDraft>(() =>
    newGroupRoomDraft(props.createId()),
  );
  const [personas, setPersonas] = useState<PersonaRecord[]>([]);
  const [roomChoices, setRoomChoices] = useState<
    { value: string; label: string }[]
  >([]);
  const [errors, setErrors] = useState<GroupValidationError[]>([]);
  const [savedNote, setSavedNote] = useState("");
  const [error, setError] = useAnnouncedState("", "error");
  const [busy, setBusy] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [choices, setChoices] = useState<GroupTalkChoices>(
    defaultGroupTalkChoices,
  );
  const [editingSeat, setEditingSeat] = useState<number | null>(null);
  const modelChoices = props.modelChoices ?? [];
  const sharedModelDefaulted = useRef(false);

  const patchSettings = (patch: Partial<GroupRoomDraft["settings"]>) => {
    setDraft((current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
    setErrors([]);
  };

  const applyChoices = (next: GroupTalkChoices) => {
    setChoices(next);
    setDraft((current) => ({
      ...current,
      settings: settingsForChoices(next, current.settings),
    }));
    setErrors([]);
  };

  const personaSeat = (persona: PersonaRecord) => {
    const offered = modelOfferedInGroup(
      readPersonaModelSettings(persona.profile).connectionId ?? null,
      props.connections,
    );
    return {
      ...emptyGroupParticipant(),
      personaId: persona.id,
      displayName: persona.name,
      systemPrompt: persona.prompt,
      accentColor: persona.appearance.accentColor,
      modelId: offered.status === "chosen" ? (offered.modelId ?? null) : null,
    };
  };

  // A room with no shared-model selection gets the first installed model
  // (the recommended entry) so the chat route can always run it; an
  // explicit "No shared model" choice wins and saved selections stay.
  useEffect(() => {
    const first = modelChoices[0];
    if (
      !sharedModelDefaulted.current &&
      draft.settings.sharedModelId === null &&
      first !== undefined
    ) {
      sharedModelDefaulted.current = true;
      setDraft((current) => ({
        ...current,
        settings: { ...current.settings, sharedModelId: first.value },
      }));
    }
  }, [modelChoices, draft.settings.sharedModelId]);

  useEffect(() => {
    let active = true;
    void Promise.all([props.library.list(), props.store.listRooms()])
      .then(([records, rooms]) => {
        if (!active) return;
        setPersonas(records);
        setRoomChoices(
          rooms.map((room) => ({ value: room.id, label: room.name })),
        );
      })
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : String(cause)),
      );
    return () => {
      active = false;
    };
  }, [props.library, props.store]);

  useEffect(() => {
    if (!props.pendingSeat) return;
    setDraft((current) => {
      const seat = personaSeatFromIntent(props.pendingSeat!);
      const offered = modelOfferedInGroup(
        readPersonaModelSettings(props.pendingSeat!.identity.profile)
          .connectionId ?? null,
        props.connections,
      );
      return {
        ...current,
        participants: [
          ...current.participants,
          {
            ...seat,
            modelId:
              offered.status === "chosen"
                ? (offered.modelId ?? null)
                : seat.modelId,
          },
        ],
      };
    });
    setSavedNote("");
    props.onPendingSeatConsumed();
  }, [props.pendingSeat, props.onPendingSeatConsumed]);

  const seatChoices = groupSeatChoices(
    personas.map((persona) => ({ id: persona.id, name: persona.name })),
    props.connections,
  );

  const addSeat = (choice: string) => {
    if (!choice) return;
    const kind = choice.slice(0, choice.indexOf(":"));
    const targetId = choice.slice(choice.indexOf(":") + 1);
    setDraft((current) => {
      if (kind === "persona") {
        const persona = personas.find((record) => record.id === targetId);
        if (!persona) return current;
        return {
          ...current,
          participants: [...current.participants, personaSeat(persona)],
        };
      }
      const connection = props.connections.find(
        (record) => record.id === targetId,
      );
      if (!connection) return current;
      return {
        ...current,
        participants: [...current.participants, directModelSeat(connection)],
      };
    });
    setErrors([]);
    setSavedNote("");
  };

  const patchSeat = (
    index: number,
    patch: Partial<GroupRoomDraft["participants"][number]>,
  ) => {
    setDraft((current) => ({
      ...current,
      participants: current.participants.map((seat, seatIndex) =>
        seatIndex === index ? { ...seat, ...patch } : seat,
      ),
    }));
    setErrors([]);
  };

  const removeSeat = (index: number) => {
    setDraft((current) => ({
      ...current,
      participants: current.participants.filter(
        (_, seatIndex) => seatIndex !== index,
      ),
    }));
    setErrors([]);
  };

  const openRoom = async (roomId: string) => {
    if (!roomId) return;
    setBusy(true);
    setError("");
    try {
      const loaded = await props.store.loadRoom(roomId);
      if (loaded) {
        setDraft(loaded);
        setChoices(choicesFromSettings(loaded.settings));
        setEditingSeat(null);
        setErrors([]);
        setSavedNote("Reopened this room with every participant binding.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const problems = optionalDisplayNameErrors(
        await validateGroupRoom(draft, {
          findConnection: async (connectionId) => {
            const connection = props.connections.find(
              (record) => record.id === connectionId,
            );
            return connection
              ? { id: connection.id, modelId: connection.modelId }
              : undefined;
          },
          findPersona: async (personaId) => {
            const record = await props.library.get(personaId);
            return record ? { id: record.id } : undefined;
          },
        }),
      );
      if (problems.length) {
        setErrors(problems);
        setSavedNote("");
        return;
      }
      const roomId = await props.store.saveRoom(draft, props.createId);
      setDraft((current) => ({ ...current, id: roomId }));
      setRoomChoices((current) =>
        current.some((choice) => choice.value === roomId)
          ? current
          : [...current, { value: roomId, label: draft.name || "Group chat" }],
      );
      setErrors([]);
      setSavedNote(
        "Group saved. Every participant binding is valid. Open the room below to chat with it.",
      );
      props.onRoomSaved?.(roomId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const errorsFor = (index: number) =>
    errors.filter((problem) => problem.participantIndex === index);
  const start = groupCanStart(draft.participants.length);

  return (
    <ScrollView style={{ flex: 1 }} accessibilityLabel="Group setup panel">
      <NativeSurface
        accessibilityLabel="Group setup surface"
        style={{ padding: 16, gap: 12 }}
      >
        {error ? <ErrorNotice message={error} /> : null}
        {errors.some((problem) => problem.participantIndex === null) ? (
          <ErrorNotice
            message={errors
              .filter((problem) => problem.participantIndex === null)
              .map((problem) => problem.message)
              .join("\n")}
          />
        ) : null}
        {savedNote ? <Text variant="bodyMedium">{savedNote}</Text> : null}
        <NativeDropdown
          label="Saved group rooms"
          value=""
          options={roomChoices}
          emptyText="No saved groups yet."
          disabled={busy}
          onChange={(roomId) => void openRoom(roomId)}
        />
        {props.onOpenRoom && roomChoices.length > 0 ? (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            {roomChoices.map((room) => (
              <NativeButton
                key={room.value}
                accessibilityLabel={`Open group ${room.label}`}
                disabled={busy}
                onPress={() =>
                  props.onOpenRoom
                    ? props.onOpenRoom(room.value)
                    : notifyUnwired("Open room")
                }
              >
                Open {room.label}
              </NativeButton>
            ))}
          </View>
        ) : null}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Text
            accessibilityRole="header"
            variant="titleLarge"
            style={{ flex: 1 }}
          >
            {GROUP_SETUP_CHROME.title}
          </Text>
          <NativeButton
            accessibilityLabel="How Group Chat works"
            disabled={busy}
            onPress={() => setInfoOpen(true)}
          >
            Info
          </NativeButton>
          <NativeButton
            accessibilityLabel={start.enabled ? "Start" : "Start, locked"}
            mode="contained"
            disabled={busy || !start.enabled}
            disabledReason={
              busy
                ? "Still working on the last action. Try again in a moment."
                : (start.hint ?? "Add people to the group before starting.")
            }
            onPress={() => void save()}
          >
            {start.enabled ? "Start" : "Start"}
          </NativeButton>
        </View>
        <TextInput
          label="Group name"
          accessibilityLabel="Group name"
          value={draft.name}
          onChangeText={(name) => setDraft({ ...draft, name })}
          disabled={busy}
        />
        <Text variant="titleMedium">{GROUP_SETUP_CHROME.who}</Text>
        {start.hint ? <Text>{start.hint}</Text> : null}
        <Text>{GROUP_SETUP_CHROME.invite}</Text>
        <Text variant="titleSmall">Add people</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {personas.map((persona) => {
            const seated = draft.participants.findIndex(
              (seat) => seat.personaId === persona.id,
            );
            return (
              <NativeButton
                key={persona.id}
                accessibilityLabel={
                  seated >= 0
                    ? `Edit ${persona.name}`
                    : `Invite ${persona.name}`
                }
                disabled={busy}
                onPress={() =>
                  seated >= 0
                    ? setEditingSeat(seated)
                    : addSeat(`persona:${persona.id}`)
                }
              >
                {`${seated >= 0 ? "✓" : personaInitials(persona.name)} ${persona.name}`}
              </NativeButton>
            );
          })}
        </View>
        <NativeDropdown
          label="Add a direct model"
          value=""
          options={seatChoices.filter((choice) =>
            choice.value.startsWith("connection:"),
          )}
          emptyText="Save a connection first."
          disabled={busy}
          onChange={addSeat}
        />
        {draft.participants.length > 0 ? (
          <Text variant="titleSmall">
            In this chat ({draft.participants.length})
          </Text>
        ) : null}
        {draft.participants.map((seat, index) => (
          <View
            key={`${draft.id ?? "new"}-${index}`}
            style={{ gap: 8, alignItems: "flex-start" }}
          >
            <NativeButton
              accessibilityLabel={`Edit ${seat.displayName || `participant ${index + 1}`}`}
              mode="outlined"
              disabled={busy}
              onPress={() => setEditingSeat(index)}
            >
              {seat.displayName || `Participant ${index + 1}`}
              {seat.modelId ? ` · ${seat.modelId}` : ""}
            </NativeButton>
            {errorsFor(index).map((problem) => (
              <Text key={problem.message} variant="bodySmall">
                {problem.message}
              </Text>
            ))}
          </View>
        ))}
        <Text variant="titleMedium">How they talk</Text>
        {GROUP_TALK_CARDS.map((card) => {
          const selected =
            choices.primary === card.id && choices.extraOrder === null;
          return (
            <View key={card.id} style={{ gap: 4 }}>
              <NativeButton
                accessibilityLabel={card.title}
                accessibilityState={{ selected }}
                mode={selected ? "contained" : "outlined"}
                disabled={busy}
                onPress={() =>
                  applyChoices(selectPrimaryTalk(choices, card.id))
                }
              >
                {card.title}
              </NativeButton>
              <Text>{card.sentence}</Text>
            </View>
          );
        })}
        <Text variant="titleMedium">About you</Text>
        <TextInput
          label={GROUP_SETUP_CHROME.nameLabel}
          accessibilityLabel={GROUP_SETUP_CHROME.nameLabel}
          value={draft.userDisplayName}
          onChangeText={(userDisplayName) =>
            setDraft({ ...draft, userDisplayName })
          }
          disabled={busy}
        />
        <TextInput
          label={GROUP_SETUP_CHROME.sceneLabel}
          accessibilityLabel={GROUP_SETUP_CHROME.sceneLabel}
          value={draft.scenario}
          multiline
          onChangeText={(scenario) => setDraft({ ...draft, scenario })}
          disabled={busy}
        />
        <Text variant="titleMedium">More options</Text>
        {groupMoreSwitches(draft.settings.sharedModelId).map((option) => {
          const value = moreSwitchValue(
            choices,
            option.id,
            draft.settings.sharedModelId,
          );
          return (
            <View key={option.id} style={{ gap: 4 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Text style={{ flex: 1 }}>{option.title}</Text>
                <Switch
                  accessibilityLabel={option.title}
                  value={value}
                  disabled={busy}
                  onValueChange={(next) =>
                    applyChoices(setMoreSwitch(choices, option.id, next))
                  }
                />
              </View>
              <Text variant="bodySmall">{option.sentence}</Text>
            </View>
          );
        })}
        <Text variant="titleSmall">Other ways to choose who answers</Text>
        {GROUP_MORE_ORDERS.map((order) => {
          const selected = choices.extraOrder === order.id;
          return (
            <NativeButton
              key={order.id}
              accessibilityLabel={order.title}
              accessibilityState={{ selected }}
              mode={selected ? "contained" : "outlined"}
              disabled={busy}
              onPress={() => applyChoices(selectExtraOrder(choices, order.id))}
            >
              {order.title}
            </NativeButton>
          );
        })}
        <NativeDropdown
          label="Shared model"
          value={draft.settings.sharedModelId ?? ""}
          options={[
            { value: "", label: GROUP_NO_SHARED_MODEL },
            ...modelChoices,
          ]}
          emptyText="Install a GGUF model to run this room on one model."
          disabled={busy}
          onChange={(value) => {
            // Reply timing depends on the model, so re-derive it with the model.
            const sharedModelId = value === "" ? null : value;
            setDraft((current) => ({
              ...current,
              settings: settingsForChoices(choices, {
                ...current.settings,
                sharedModelId,
              }),
            }));
            setErrors([]);
          }}
        />
        <TextInput
          label="Response limit (tokens per reply, 16-4096)"
          accessibilityLabel="Response limit"
          value={String(draft.settings.responseLimitTokens)}
          keyboardType="numeric"
          onChangeText={(raw) =>
            patchSettings({
              responseLimitTokens:
                Number.parseInt(raw.replace(/\D/g, ""), 10) || 0,
            })
          }
          disabled={busy}
        />
        <Text variant="bodySmall">
          If a model is removed from Connections or a persona is deleted, the
          group will not save until you fix that person, and nothing is swapped
          in for you. One model can play several people, each with their own
          prompt.
        </Text>
        <Portal>
          <Dialog visible={infoOpen} onDismiss={() => setInfoOpen(false)}>
            <Dialog.Title>{GROUP_INFO_TITLE}</Dialog.Title>
            <Dialog.Content>
              {GROUP_INFO_PARAGRAPHS.map((paragraph) => (
                <Text key={paragraph} style={{ marginBottom: 12 }}>
                  {paragraph}
                </Text>
              ))}
            </Dialog.Content>
            <Dialog.Actions>
              <NativeButton
                accessibilityLabel={GROUP_INFO_DISMISS}
                onPress={() => setInfoOpen(false)}
              >
                {GROUP_INFO_DISMISS}
              </NativeButton>
            </Dialog.Actions>
          </Dialog>
          <Dialog
            visible={
              editingSeat !== null && !!draft.participants[editingSeat ?? -1]
            }
            onDismiss={() => setEditingSeat(null)}
          >
            <Dialog.Title>
              {draft.participants[editingSeat ?? -1]?.displayName ||
                "Participant"}
            </Dialog.Title>
            <Dialog.ScrollArea>
              <ScrollView
                contentContainerStyle={{ gap: 12, paddingVertical: 12 }}
              >
                {editingSeat !== null && draft.participants[editingSeat] ? (
                  <>
                    <Text variant="bodySmall">{GROUP_SEAT_MODEL_NOTE}</Text>
                    <NativeDropdown
                      label="Provider"
                      value={
                        seatProviderId(draft.participants[editingSeat]) ?? ""
                      }
                      options={props.connections.map((connection) => ({
                        value: connection.id,
                        label: connection.label,
                        detail: connection.modelId,
                      }))}
                      emptyText="Save a connection first."
                      disabled={busy}
                      onChange={(connectionId) => {
                        const connection = props.connections.find(
                          (record) => record.id === connectionId,
                        );
                        if (!connection || editingSeat === null) return;
                        setDraft((current) => ({
                          ...current,
                          participants: changeSeatModel(
                            current.participants,
                            editingSeat,
                            {
                              modelId: connection.modelId,
                              providerConnectionId: connection.id,
                            },
                          ),
                        }));
                      }}
                    />
                    <NativeDropdown
                      label="Model"
                      value={draft.participants[editingSeat].modelId ?? ""}
                      options={[
                        ...props.connections.map((connection) => ({
                          value: connection.modelId,
                          label: connection.modelId,
                        })),
                        ...modelChoices.map((model) => ({
                          value: model.value,
                          label: model.label,
                        })),
                      ]}
                      disabled={busy}
                      onChange={(modelId) => {
                        if (editingSeat === null) return;
                        const seat = draft.participants[editingSeat];
                        if (!seat) return;
                        setDraft((current) => ({
                          ...current,
                          participants: changeSeatModel(
                            current.participants,
                            editingSeat,
                            {
                              modelId,
                              providerConnectionId: seatProviderId(seat),
                            },
                          ),
                        }));
                      }}
                    />
                    {draft.participants[editingSeat].personaId ? (
                      <TextInput
                        label="Persona prompt"
                        accessibilityLabel="Persona prompt"
                        value={
                          draft.participants[editingSeat].systemPrompt ||
                          personas.find(
                            (persona) =>
                              persona.id ===
                              draft.participants[editingSeat]?.personaId,
                          )?.prompt ||
                          ""
                        }
                        multiline
                        disabled={busy}
                        onChangeText={(systemPrompt) => {
                          if (editingSeat !== null)
                            patchSeat(editingSeat, { systemPrompt });
                        }}
                      />
                    ) : null}
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="bodyLarge">
                          {GROUP_SEAT_DRUNK.title}
                        </Text>
                        <Text variant="bodySmall">
                          {GROUP_SEAT_DRUNK.sentence}
                        </Text>
                      </View>
                      <Switch
                        accessibilityLabel={GROUP_SEAT_DRUNK.label(
                          draft.participants[editingSeat].displayName,
                        )}
                        value={draft.participants[editingSeat].drunk}
                        disabled={busy}
                        onValueChange={(drunk) => {
                          if (editingSeat !== null)
                            patchSeat(editingSeat, { drunk });
                        }}
                      />
                    </View>
                  </>
                ) : null}
              </ScrollView>
            </Dialog.ScrollArea>
            <Dialog.Actions>
              <NativeButton
                tone="danger"
                accessibilityLabel="Remove participant"
                disabled={busy || editingSeat === null}
                onPress={() => {
                  if (editingSeat === null) return;
                  removeSeat(editingSeat);
                  setEditingSeat(null);
                }}
              >
                Remove
              </NativeButton>
              <NativeButton
                accessibilityLabel="Done"
                onPress={() => setEditingSeat(null)}
              >
                Done
              </NativeButton>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      </NativeSurface>
    </ScrollView>
  );
}
