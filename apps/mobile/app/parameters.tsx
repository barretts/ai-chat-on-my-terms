import { useState } from "react";
import { router } from "expo-router";
import { ParametersScreen } from "../features/chat-settings/parameters-screen";

/** Model parameters, reached from chat settings and directly as a route. */
export default function ParametersRoute() {
  const [globalValues, setGlobalValues] = useState<Record<string, unknown>>({});
  const [modelValues, setModelValues] = useState<Record<string, unknown>>({});
  return (
    <ParametersScreen
      modelLabel="Selected model"
      globalValues={globalValues}
      modelValues={modelValues}
      onChangeGlobal={setGlobalValues}
      onChangeModel={setModelValues}
      onUseGlobal={() => setModelValues({})}
      onClose={() =>
        router.canGoBack() ? router.back() : router.replace("/chat")
      }
    />
  );
}
