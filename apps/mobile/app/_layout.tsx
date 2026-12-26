import { Stack, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  useWebVisualViewportInset,
  VisibleButton as Button,
  enableTapAudit,
  tapAuditRequested,
} from "@locallab/ui-native-primitives";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useTheme, PaperProvider } from "react-native-paper";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AppThemeProvider } from "../features/themes/provider";
import type { StudioPaperTheme } from "../features/themes";
import { MessengerDesktop } from "../features/themes/messenger-desktop";
import { installNativeAbortCompatibility } from "../platform/abort-compatibility";
import { installCryptoGlobal } from "../platform/crypto-global";
import { AppLockProvider } from "../features/app-lock/provider";
import { BackupProvider } from "../features/backup/provider";
import { NetworkSharingDialog } from "../platform/network-sharing";
import { AccountProvider } from "../features/account/provider";
import { DiagnosticsProvider } from "../features/diagnostics/provider";
import { BillingProvider, useBilling } from "../features/billing/provider";
import { CommunityProvider } from "../features/community/provider";
import { SupportProvider } from "../features/support/provider";
import { useEffect, type ReactNode } from "react";
import { AppearanceBehaviorProvider } from "../features/appearance-behavior/provider";
import { reactNativeBatterySource } from "../features/appearance-behavior/battery-rn";
import { ErrorNotice } from "../features/diagnostics/error-notice";
import { describeError } from "../features/diagnostics/errors";
import { NoticeHost } from "../features/feedback/notice";

installNativeAbortCompatibility();
installCryptoGlobal();
// An automated walk asks for this before the app loads; see tap-audit.ts.
if (tapAuditRequested()) enableTapAudit();

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const message = describeError(error, {
    operation: "Render app screen",
    recovery:
      "Tap Try again. If the screen keeps failing, enable trace recording and share the log.",
  });
  return (
    <PaperProvider>
      <DiagnosticsProvider>
        <ScrollView
          contentContainerStyle={{ padding: 24, paddingTop: 64, gap: 16 }}
        >
          <ErrorNotice message={message} />
          <Button mode="contained" onPress={() => void retry()}>
            Try again
          </Button>
        </ScrollView>
      </DiagnosticsProvider>
    </PaperProvider>
  );
}

function RootNavigator() {
  const theme = useTheme<StudioPaperTheme>();
  const webKeyboardInset = useWebVisualViewportInset();
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const root = document.documentElement;
    root.style.colorScheme = theme.dark ? "dark" : "light";
    root.style.backgroundColor = theme.colors.background;
    root.style.setProperty(
      "--locallab-focus-ring",
      theme.studio?.focusRing ?? theme.colors.primary,
    );
    if (!document.getElementById("locallab-focus-style")) {
      const style = document.createElement("style");
      style.id = "locallab-focus-style";
      style.textContent =
        ":focus-visible { outline: 2px solid var(--locallab-focus-ring) !important; outline-offset: -2px; }";
      document.head.appendChild(style);
    }
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", theme.colors.surface);
  }, [theme.dark, theme.colors, theme.studio]);
  return (
    <SafeAreaView
      testID="app-safe-area"
      edges={["top", "bottom", "left", "right"]}
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        marginBottom: webKeyboardInset,
      }}
    >
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <MessengerDesktop>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.colors.background },
            }}
          />
        </MessengerDesktop>
      </KeyboardAvoidingView>
      <NoticeHost />
    </SafeAreaView>
  );
}

function ProAwareLockProvider({ children }: { children: ReactNode }) {
  const { entitlementPort } = useBilling();
  return (
    <AppLockProvider
      {...(entitlementPort === null ? {} : { entitlements: entitlementPort })}
    >
      {children}
    </AppLockProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <NetworkSharingDialog />
        <AppearanceBehaviorProvider batterySource={reactNativeBatterySource()}>
          <AccountProvider>
            <BillingProvider>
              <CommunityProvider>
                <SupportProvider>
                  <ProAwareLockProvider>
                    <BackupProvider>
                      <DiagnosticsProvider>
                        <RootNavigator />
                      </DiagnosticsProvider>
                    </BackupProvider>
                  </ProAwareLockProvider>
                </SupportProvider>
              </CommunityProvider>
            </BillingProvider>
          </AccountProvider>
        </AppearanceBehaviorProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
