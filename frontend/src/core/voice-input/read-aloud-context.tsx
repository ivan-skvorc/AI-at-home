"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import { useVoiceServerConfig, VOICE_CONFIG_QUERY_KEY } from "./read-aloud";
import { type ReadAloudProvider } from "./server-transcription";

export type ReadAloudConfig = {
  /** Null means that nothing reads aloud, and there is no button. */
  provider: ReadAloudProvider | null;
  host: string | null;
  maxChars: number;
  /** Ask the Gateway again who reads, because the label turned out to be old. */
  refresh: () => void;
};

// The default is "off": a row rendered outside the workspace (tests, embeds,
// static demos) never offers a button that would send text anywhere.
export const ReadAloudContext = createContext<ReadAloudConfig>({
  provider: null,
  host: null,
  maxChars: 12000,
  refresh: () => undefined,
});

/** One voice-config read for the workspace, shared with every message row. */
export function ReadAloudConfigProvider({ children }: { children: ReactNode }) {
  const config = useVoiceServerConfig();
  const queryClient = useQueryClient();
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: VOICE_CONFIG_QUERY_KEY });
  }, [queryClient]);
  const value = useMemo(
    () => ({
      provider: config.read_aloud_provider,
      host: config.read_aloud_host,
      maxChars: config.read_aloud_max_chars,
      refresh,
    }),
    [
      config.read_aloud_provider,
      config.read_aloud_host,
      config.read_aloud_max_chars,
      refresh,
    ],
  );
  return (
    <ReadAloudContext.Provider value={value}>
      {children}
    </ReadAloudContext.Provider>
  );
}

export function useReadAloudConfig(): ReadAloudConfig {
  return useContext(ReadAloudContext);
}
