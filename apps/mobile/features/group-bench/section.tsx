/**
 * T180 developer benchmark section: runs the T179 row-3 matrix over the
 * real group runtime and shares the JSON manifest. Mounted unconditionally
 * in Settings (T181 owner request); after an app crash the "-partial"
 * checkpoint from the last run stays shareable from this section.
 */

import { useEffect, useRef, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import { setStringAsync } from "expo-clipboard";
import { shareAsync } from "expo-sharing";
import type { GrammarQuarantineEntry } from "@locallab/gguf-ios";
import { getGrammarGuard } from "../../platform/grammar-guard";
import { listInstalledModels } from "../../platform/model-download";
import {
  buildBenchMatrix,
  type BenchManifest,
  type BenchScenarioRecord,
} from "./matrix";
import {
  listBenchManifests,
  createBenchSession,
  type BenchSession,
} from "./runner";
import { Tappable } from "@locallab/ui-native-primitives";
import { notifyFailure } from "../feedback/notice";

const LIMIT_CHOICES = [64, 128, 256] as const;

type LimitChoice = (typeof LIMIT_CHOICES)[number];

function nextLimit(current: LimitChoice): LimitChoice {
  return current === 64 ? 128 : current === 128 ? 256 : 64;
}

export function DevBenchSection() {
  const { colors } = useTheme();
  const [quarantine, setQuarantine] = useState<
    readonly GrammarQuarantineEntry[]
  >([]);
  const refreshQuarantine = () => {
    const guard = getGrammarGuard();
    void guard.ready().then(() => setQuarantine([...guard.quarantined()]));
  };
  useEffect(() => {
    refreshQuarantine();
  }, []);
  const [models, setModels] = useState<
    { catalogId: string; blobId: string; name: string }[]
  >([]);
  const [selectedBlobIds, setSelectedBlobIds] = useState<string[]>([]);
  const [rounds, setRounds] = useState("2");
  const [limit, setLimit] = useState<(typeof LIMIT_CHOICES)[number]>(128);
  const [status, setStatus] = useState<
    "idle" | "running" | "done" | "stopped" | "error"
  >("idle");
  const [progress, setProgress] = useState("");
  const [lastFile, setLastFile] = useState<{
    fileName: string;
    uri: string;
  } | null>(null);
  const [existingFile, setExistingFile] = useState<{
    fileName: string;
    uri: string;
  } | null>(null);
  const lastManifestRef = useRef<BenchManifest | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionRef = useRef<BenchSession | null>(null);

  useEffect(() => {
    void listInstalledModels()
      .then(setModels)
      .catch(() => setModels([]));
    setExistingFile(listBenchManifests()[0] ?? null);
    return () => {
      abortRef.current?.abort();
      void sessionRef.current?.dispose();
      sessionRef.current = null;
    };
  }, []);

  function toggleModel(blobId: string) {
    setSelectedBlobIds((current) =>
      current.includes(blobId)
        ? current.filter((id) => id !== blobId)
        : [...current, blobId],
    );
  }

  async function run() {
    if (status === "running" || selectedBlobIds.length === 0) return;
    const roundsPerScenario = Math.min(
      5,
      Math.max(1, Number.parseInt(rounds, 10) || 2),
    );
    setRounds(String(roundsPerScenario));
    setProgress("Opening services…");
    setStatus("running");
    setLastFile(null);
    lastManifestRef.current = null;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const session = await createBenchSession();
      sessionRef.current = session;
      const plans = buildBenchMatrix(
        selectedBlobIds.map((blobId) => `blob:${blobId}`),
      );
      const modelNames = Object.fromEntries(
        models
          .filter((model) => selectedBlobIds.includes(model.blobId))
          .map((model) => [`blob:${model.blobId}`, model.name]),
      );
      const collected: BenchScenarioRecord[] = [];
      const outcome = await session.run({
        plans,
        roundsPerScenario,
        responseLimitTokens: limit,
        signal: controller.signal,
        onProgress: (done, total, label) =>
          setProgress(`Scenario ${done + 1}/${total}: ${label}`),
        onRoundDone: (done, total, label, round, roundsTotal) =>
          setProgress(
            `Scenario ${done + 1}/${total}: ${label} — round ${round}/${roundsTotal} done`,
          ),
        onScenarioDone: (scenario) => {
          collected.push(scenario);
          // Crash-proof: rewrite the on-disk copy after every scenario.
          try {
            session.writeCheckpoint(
              session.manifestFor(
                { scenarios: collected, stopped: false },
                {
                  roundsPerScenario,
                  responseLimitTokens: limit,
                  modelNames,
                },
              ),
            );
          } catch {
            /* checkpoint is best-effort */
          }
        },
      });
      const manifest = session.manifestFor(outcome, {
        roundsPerScenario,
        responseLimitTokens: limit,
        modelNames,
      });
      lastManifestRef.current = manifest;
      const saved = await session.writeAndShareManifest(manifest);
      setLastFile(saved);
      setProgress(
        outcome.stopped
          ? `Stopped at ${outcome.scenarios.length}/${plans.length} scenarios.`
          : `Complete: ${outcome.scenarios.length} scenarios.`,
      );
      setStatus(outcome.stopped ? "stopped" : "done");
    } catch (error) {
      setProgress(
        `Failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      setStatus("error");
    } finally {
      refreshQuarantine();
      await sessionRef.current?.dispose();
      sessionRef.current = null;
      abortRef.current = null;
    }
  }

  async function stop() {
    abortRef.current?.abort();
    // The active round keeps its completed replies; in-flight seats cancel.
    const current = sessionRef.current;
    if (current) setProgress("Stopping after the current seat…");
  }

  return (
    <View style={styles.row} testID="dev-bench-section">
      <Text style={styles.title}>Developer benchmark</Text>
      <Text style={styles.help}>
        Runs the T179 group matrix (seats 2/3/5 x round-robin/dice/
        topic-interest) on the selected installed models, then shares a JSON
        manifest. Rooms are deleted after each scenario.
      </Text>
      {models.length === 0 ? (
        <Text style={styles.help} testID="dev-bench-no-models">
          No installed GGUF models found. Download models first.
        </Text>
      ) : (
        models.map((model) => (
          <Tappable
            key={model.blobId}
            onPress={() => toggleModel(model.blobId)}
            testID={`dev-bench-model-${model.catalogId.replace(/[^a-z0-9]/gi, "-")}`}
          >
            <Text style={styles.model}>
              {selectedBlobIds.includes(model.blobId) ? "[x] " : "[ ] "}
              {model.name}
            </Text>
          </Tappable>
        ))
      )}
      {quarantine.length > 0 ? (
        <View testID="dev-bench-quarantine">
          <Text style={styles.help}>
            JSON mode is disabled for {quarantine.length} model
            {quarantine.length === 1 ? "" : "s"} — a native grammar crash was
            recorded on restart (T183). Topic selection runs in text mode for
            them and they never request JSON grammar again:
          </Text>
          {quarantine.map((entry) => (
            <View key={entry.modelId} style={{ gap: 4 }}>
              <Text style={styles.model}>
                •{" "}
                {models.find(
                  (model) => `blob:${model.blobId}` === entry.modelId,
                )?.name ?? entry.modelId}{" "}
                (since {entry.since.slice(0, 10)})
              </Text>
              <Tappable
                accessibilityLabel={`Re-enable JSON for ${entry.modelId} (unsafe)`}
                onPress={() =>
                  void getGrammarGuard()
                    .resetQuarantine(entry.modelId)
                    .then(refreshQuarantine)
                    .catch((cause: unknown) =>
                      notifyFailure("Re-enabling JSON", cause),
                    )
                }
              >
                <Text style={styles.action}>Re-enable JSON (unsafe)</Text>
              </Tappable>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.controls}>
        <Text style={styles.help}>Rounds/scenario:</Text>
        <TextInput
          value={rounds}
          onChangeText={setRounds}
          keyboardType="number-pad"
          style={[
            styles.input,
            { color: colors.onSurface, borderColor: colors.outline },
          ]}
          testID="dev-bench-rounds"
        />
        <Tappable
          onPress={() => setLimit(nextLimit(limit))}
          testID="dev-bench-limit"
        >
          <Text style={styles.model}>Reply cap: {limit} tokens</Text>
        </Tappable>
      </View>
      <View style={styles.controls}>
        {status === "running" ? (
          <Tappable onPress={() => void stop()} testID="dev-bench-stop">
            <Text style={styles.action}>Stop</Text>
          </Tappable>
        ) : (
          <Tappable onPress={() => void run()} testID="dev-bench-run">
            <Text style={styles.action}>Run matrix</Text>
          </Tappable>
        )}
        {lastFile !== null ? (
          <>
            <Tappable
              onPress={() => void shareAsync(lastFile.uri)}
              testID="dev-bench-share"
            >
              <Text style={styles.action}>Share {lastFile.fileName}</Text>
            </Tappable>
            <Tappable
              onPress={() =>
                void setStringAsync(
                  JSON.stringify(lastManifestRef.current ?? {}, null, 2),
                )
              }
              testID="dev-bench-copy"
            >
              <Text style={styles.action}>Copy manifest</Text>
            </Tappable>
          </>
        ) : null}
        {lastFile === null && existingFile !== null ? (
          <Tappable
            onPress={() => void shareAsync(existingFile.uri)}
            testID="dev-bench-share-last"
          >
            <Text style={styles.action}>Share {existingFile.fileName}</Text>
          </Tappable>
        ) : null}
      </View>
      {progress !== "" ? (
        <Text style={styles.progress} testID="dev-bench-progress">
          {progress}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 12, gap: 8 },
  title: { fontSize: 16, fontWeight: "600" },
  help: { opacity: 0.7 },
  model: { paddingVertical: 6 },
  controls: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  input: {
    width: 56,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    padding: 4,
    textAlign: "center",
  },
  action: { fontSize: 15, fontWeight: "600", paddingVertical: 6 },
  progress: { fontStyle: "italic" },
});
