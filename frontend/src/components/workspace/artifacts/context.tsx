import { usePathname } from "next/navigation";
import {
  createContext,
  type Dispatch,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type SetStateAction,
} from "react";

import { useSidebar } from "@/components/ui/sidebar";
import { useArtifactDrafts } from "@/core/artifacts/draft-context";
import type { ArtifactDraftState } from "@/core/artifacts/editing";
import { useAuth } from "@/core/auth/AuthProvider";
import { env } from "@/env";

/** What the panel lists when no file is open. */
export type ArtifactsPanelView = "artifacts" | "files";

export interface ArtifactsContextType {
  artifacts: string[];
  setArtifacts: (artifacts: string[]) => void;

  selectedArtifact: string | null;
  autoSelect: boolean;
  select: (artifact: string, autoSelect?: boolean) => void;
  deselect: () => void;

  open: boolean;
  autoOpen: boolean;
  setOpen: (open: boolean) => void;

  view: ArtifactsPanelView;
  setView: (view: ArtifactsPanelView) => void;
  /** Open the panel on the file explorer, closing any open file. */
  showFiles: () => void;
  /**
   * Close a preview opened in the Files view: back to the explorer, and no
   * more write_file previews over it (the explorer refreshes while a run works).
   */
  returnToFiles: () => void;

  drafts: Record<string, ArtifactDraftState>;
  setDrafts: Dispatch<SetStateAction<Record<string, ArtifactDraftState>>>;
  editingPath: string | null;
  setEditingPath: Dispatch<SetStateAction<string | null>>;
}

const ArtifactsContext = createContext<ArtifactsContextType | undefined>(
  undefined,
);

const ARTIFACTS_STORAGE_PREFIX = "deerflow:artifacts:v1";

type PersistedArtifactsState = {
  artifacts: string[];
  selectedArtifact: string | null;
  open: boolean;
  view: ArtifactsPanelView;
};

function storageKey(pathname: string) {
  return `${ARTIFACTS_STORAGE_PREFIX}:${encodeURIComponent(pathname)}`;
}

function readPersistedState(pathname: string): PersistedArtifactsState | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(pathname));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedArtifactsState>;
    if (
      !Array.isArray(parsed.artifacts) ||
      !parsed.artifacts.every((artifact) => typeof artifact === "string") ||
      !(
        parsed.selectedArtifact === null ||
        typeof parsed.selectedArtifact === "string"
      ) ||
      typeof parsed.open !== "boolean"
    ) {
      return null;
    }
    return {
      artifacts: parsed.artifacts,
      selectedArtifact: parsed.selectedArtifact,
      open: parsed.open,
      // State saved before the Files view existed has no view: the list.
      view: parsed.view === "files" ? "files" : "artifacts",
    };
  } catch {
    return null;
  }
}

interface ArtifactsProviderProps {
  children: ReactNode;
  // Persistence scope for the panel's session-storage state. Defaults to the
  // route pathname (classic single-chat behavior). Keep-alive chat tabs mount
  // several providers at once under one pathname, so each passes its own
  // thread id here to stay isolated instead of clobbering a shared key.
  storageScope?: string;
  // A provider nested inside another chat (the worker panel). Its panel state
  // is never persisted, and only its unsaved drafts are kept, under this key.
  isolatedPath?: string;
}

export function ArtifactsProvider({
  children,
  storageScope,
  isolatedPath,
}: ArtifactsProviderProps) {
  const [artifacts, setArtifacts] = useState<string[]>([]);
  const [selectedArtifact, setSelectedArtifact] = useState<string | null>(null);
  const [autoSelect, setAutoSelect] = useState(true);
  const [open, setOpen] = useState(
    env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY === "true",
  );
  const [autoOpen, setAutoOpen] = useState(true);
  const [view, setView] = useState<ArtifactsPanelView>("artifacts");
  const [editingPath, setEditingPath] = useState<string | null>(null);
  const { setOpen: setSidebarOpen } = useSidebar();
  const pathname = usePathname();
  // Isolation scope for persisted panel state: an explicit per-instance scope
  // (keep-alive chat tabs) or the route pathname (classic single chat). A
  // nested provider persists nothing.
  const scope = isolatedPath ? null : (storageScope ?? pathname);
  const { user } = useAuth();
  // Drafts follow the same scope, so two keep-alive chats under one pathname
  // never share (or overwrite) each other's unsaved file edits.
  const { drafts, setDrafts } = useArtifactDrafts(
    isolatedPath ?? scope ?? "",
    user?.id ?? null,
  );
  const hydratedPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!scope) {
      return;
    }

    const persisted = readPersistedState(scope);
    setArtifacts(persisted?.artifacts ?? []);
    setSelectedArtifact(persisted?.selectedArtifact ?? null);
    setOpen(persisted?.open ?? env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY === "true");
    setView(persisted?.view ?? "artifacts");
    setAutoOpen(true);
    setAutoSelect(!persisted?.selectedArtifact);
    setEditingPath(null);
    hydratedPathRef.current = scope;
  }, [scope]);

  useEffect(() => {
    if (!scope || hydratedPathRef.current !== scope) {
      return;
    }
    try {
      window.sessionStorage.setItem(
        storageKey(scope),
        JSON.stringify({ artifacts, selectedArtifact, open, view }),
      );
    } catch {
      // Browser storage can be disabled or full; panel state must keep working.
    }
  }, [artifacts, open, scope, selectedArtifact, view]);

  const select = useCallback(
    (artifact: string, autoSelect = false) => {
      setSelectedArtifact(artifact);
      if (!isolatedPath && env.NEXT_PUBLIC_STATIC_WEBSITE_ONLY !== "true") {
        setSidebarOpen(false);
      }
      if (!autoSelect) {
        setAutoSelect(false);
      }
    },
    [isolatedPath, setSidebarOpen, setSelectedArtifact, setAutoSelect],
  );

  const deselect = useCallback(() => {
    setSelectedArtifact(null);
    setAutoSelect(true);
    // Closing the panel ends a Files session (see setOpen below).
    setView("artifacts");
    setOpen(false);
  }, []);

  const showFiles = useCallback(() => {
    setView("files");
    setSelectedArtifact(null);
    setOpen(true);
  }, []);

  const returnToFiles = useCallback(() => {
    setAutoOpen(false);
    setAutoSelect(false);
    setSelectedArtifact(null);
    setView("files");
    setOpen(true);
  }, []);

  const value: ArtifactsContextType = {
    artifacts,
    setArtifacts,

    open,
    autoOpen,
    autoSelect,
    setOpen: (isOpen: boolean) => {
      if (!isOpen && autoOpen) {
        setAutoOpen(false);
        setAutoSelect(false);
      }
      if (!isOpen) {
        // Closing the panel ends a Files session, so a file opened later from
        // the chat closes the panel again instead of falling back to the
        // explorer.
        setView("artifacts");
      }
      setOpen(isOpen);
    },

    view,
    setView,
    showFiles,
    returnToFiles,

    selectedArtifact,
    select,
    deselect,

    drafts,
    setDrafts,
    editingPath,
    setEditingPath,
  };

  return (
    <ArtifactsContext.Provider value={value}>
      {children}
    </ArtifactsContext.Provider>
  );
}

export function useArtifacts() {
  const context = useContext(ArtifactsContext);
  if (context === undefined) {
    throw new Error("useArtifacts must be used within an ArtifactsProvider");
  }
  return context;
}
