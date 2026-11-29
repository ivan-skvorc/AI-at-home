"use client";

import {
  Archive,
  ChevronRight,
  Folder,
  FolderTree,
  List,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useI18n } from "@/core/i18n/hooks";
import { useCreateProject, useProjects, type Project } from "@/core/projects";
import { useLocalSettings } from "@/core/settings";
import { isStaticWebsiteOnly } from "@/core/static-mode";
import {
  effectiveProjectIdOf,
  flattenSidebarRows,
  type SidebarNesting,
} from "@/core/threads/thread-children";
import type { AgentThread } from "@/core/threads/types";
import { useExpandedParents } from "@/core/threads/use-expanded-parents";
import { useSidebarThreadList } from "@/core/threads/use-sidebar-thread-list";
import { pathOfThread } from "@/core/threads/utils";
import { isIMEComposing } from "@/lib/ime";

import { ThreadSidebarItem } from "./recent-chat-list";
import { useRegisterSelectionOrder } from "./sidebar-selection";

function projectPath(projectId: string): string {
  return `/workspace/projects/${projectId}`;
}

/** Stable empty group, so a project without chats keeps its memoized rows. */
const EMPTY_THREADS: readonly AgentThread[] = [];

function ProjectThreadGroup({
  project,
  threads,
  nesting,
  recentThreadId,
  selectionRank,
}: {
  project: Project;
  threads: readonly AgentThread[];
  /** Which thread nests under which (`useSidebarThreadList`). */
  nesting: SidebarNesting;
  /** Global most-recent thread id — mirrors flat mode's `threads[0]?.thread_id`. */
  recentThreadId: string | undefined;
  /** This group's place among the sidebar's groups, for range selection. */
  selectionRank: number;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(true);
  const href = projectPath(project.id);
  // The same expanded set as the root list: a conversation's group is open or
  // closed wherever it renders.
  const { expanded, toggle } = useExpandedParents();
  const rows = useMemo(
    () => flattenSidebarRows(threads, nesting, expanded),
    [expanded, nesting, threads],
  );
  // The rows stay selectable like any chat row, so the group publishes the
  // order it renders them in — above the folder tree, and nothing while it is
  // collapsed (the group, or a conversation's sub-conversations) — for a
  // shift-click range that runs across groups.
  const selectionOrder = useMemo(
    () => (open ? rows.threads.map((thread) => thread.thread_id) : null),
    [rows, open],
  );
  useRegisterSelectionOrder(
    `project:${project.id}`,
    [0, selectionRank],
    selectionOrder,
  );
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={pathname === href}>
          <Link href={href} title={project.name}>
            <Folder />
            <span className="min-w-0 truncate">{project.name}</span>
          </Link>
        </SidebarMenuButton>
        <CollapsibleTrigger asChild>
          <SidebarMenuAction
            aria-label={project.name}
            className="[&>svg]:transition-transform [&[data-state=open]>svg]:rotate-90"
          >
            <ChevronRight />
          </SidebarMenuAction>
        </CollapsibleTrigger>
      </SidebarMenuItem>
      <CollapsibleContent>
        <SidebarMenu className="border-sidebar-border ml-4 w-auto border-l pl-2">
          {rows.threads.map((thread) => {
            const row = rows.rowsById.get(thread.thread_id);
            return (
              <ThreadSidebarItem
                key={thread.thread_id}
                thread={thread}
                isActive={pathOfThread(thread) === pathname}
                branchEntry={row?.branchEntry}
                nestDepth={row?.nestDepth}
                extensionParent={row?.extensionParent}
                inheritedProjectId={
                  nesting.parentOf.has(thread.thread_id) ? project.id : null
                }
                subConversations={
                  row?.children
                    ? {
                        ...row.children,
                        onToggle: () => toggle(thread.thread_id),
                      }
                    : undefined
                }
                recentThreadId={recentThreadId}
              />
            );
          })}
        </SidebarMenu>
      </CollapsibleContent>
    </Collapsible>
  );
}

function ArchivedProjectsGroup({
  projects,
  threadsByProject,
  nesting,
  recentThreadId,
  selectionRankOffset,
}: {
  projects: readonly Project[];
  threadsByProject: ReadonlyMap<string, readonly AgentThread[]>;
  nesting: SidebarNesting;
  recentThreadId: string | undefined;
  /** Ranks continue after the active projects' groups. */
  selectionRankOffset: number;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton>
            <Archive />
            <span className="min-w-0 truncate">{t.projects.archived}</span>
            <ChevronRight className="ml-auto transition-transform [[data-state=open]>&]:rotate-90" />
          </SidebarMenuButton>
        </CollapsibleTrigger>
      </SidebarMenuItem>
      <CollapsibleContent>
        <SidebarMenu className="border-sidebar-border ml-4 w-auto border-l pl-2">
          {projects.map((project, index) => (
            <ProjectThreadGroup
              key={project.id}
              project={project}
              threads={threadsByProject.get(project.id) ?? EMPTY_THREADS}
              nesting={nesting}
              recentThreadId={recentThreadId}
              selectionRank={selectionRankOffset + index}
            />
          ))}
        </SidebarMenu>
      </CollapsibleContent>
    </Collapsible>
  );
}

/**
 * Grouped mode: active projects as collapsible headers with their recent
 * threads (grouped client-side from the already-fetched infinite thread
 * pages), plus a collapsed "Archived" section at the bottom.
 */
function GroupedProjectList() {
  const { data: activeProjects } = useProjects("active");
  const { data: archivedProjects } = useProjects("archived");
  const { thread_id: threadIdFromPath } = useParams<{
    thread_id: string;
    agent_name?: string;
  }>();
  // The same list `RecentChatList` reads (one query, deduplicated): the loaded
  // pages, the parents of loaded sub-conversations, and the path-active thread
  // even past the display cap — otherwise an active assigned chat renders in
  // neither the flat list nor its project group. `recentThreadId` is the
  // global most-recent thread, the value flat mode passes to the row too.
  const {
    displayedThreads: partitionableThreads,
    nesting,
    recentThreadId: globalRecentThreadId,
  } = useSidebarThreadList(threadIdFromPath);
  // A sub-conversation joins its parent's group unless it has a project of
  // its own.
  const threadsByProject = useMemo(() => {
    const grouped = new Map<string, AgentThread[]>();
    for (const thread of partitionableThreads) {
      const projectId = effectiveProjectIdOf(thread, nesting);
      if (projectId === null) {
        continue;
      }
      const projectThreads = grouped.get(projectId);
      if (projectThreads) {
        projectThreads.push(thread);
      } else {
        grouped.set(projectId, [thread]);
      }
    }
    return grouped;
  }, [nesting, partitionableThreads]);

  if (
    (!activeProjects || activeProjects.length === 0) &&
    (!archivedProjects || archivedProjects.length === 0)
  ) {
    return null;
  }
  return (
    <SidebarMenu>
      {activeProjects?.map((project, index) => (
        <ProjectThreadGroup
          key={project.id}
          project={project}
          threads={threadsByProject.get(project.id) ?? EMPTY_THREADS}
          nesting={nesting}
          recentThreadId={globalRecentThreadId}
          selectionRank={index}
        />
      ))}
      {archivedProjects && archivedProjects.length > 0 && (
        <ArchivedProjectsGroup
          projects={archivedProjects}
          threadsByProject={threadsByProject}
          nesting={nesting}
          recentThreadId={globalRecentThreadId}
          selectionRankOffset={activeProjects?.length ?? 0}
        />
      )}
    </SidebarMenu>
  );
}

export function ProjectsSection() {
  const { t } = useI18n();
  const [settings, setSettings] = useLocalSettings();
  const groupByProject = settings.projectsDisplayMode === "grouped";
  const { mutate: createProject, isPending: isCreating } = useCreateProject();

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createName, setCreateName] = useState("");

  const handleCreateSubmit = useCallback(() => {
    const name = createName.trim();
    if (!name || isCreating) {
      return;
    }
    createProject(
      { name },
      {
        onSuccess: () => {
          setCreateDialogOpen(false);
          setCreateName("");
        },
        onError: (error) => {
          toast.error(
            error instanceof Error && error.message
              ? error.message
              : t.projects.createFailed,
          );
        },
      },
    );
  }, [createProject, createName, isCreating, t.projects.createFailed]);

  // Static-demo mode has no Gateway and no projects: hide the whole section
  // (New project button, grouped toggle, and groups are all dead actions).
  if (isStaticWebsiteOnly()) {
    return null;
  }

  return (
    <SidebarGroup>
      <SidebarGroupLabel className="justify-between pr-1">
        <span>{t.projects.title}</span>
        <span className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-5 [&>svg]:size-3.5"
            title={
              groupByProject
                ? t.projects.switchToFlat
                : t.projects.switchToGrouped
            }
            aria-label={
              groupByProject
                ? t.projects.switchToFlat
                : t.projects.switchToGrouped
            }
            onClick={() =>
              setSettings(
                "projectsDisplayMode",
                groupByProject ? "flat" : "grouped",
              )
            }
            data-testid="projects-display-mode-toggle"
          >
            {groupByProject ? <FolderTree /> : <List />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-5 [&>svg]:size-3.5"
            title={t.projects.newProject}
            aria-label={t.projects.newProject}
            onClick={() => setCreateDialogOpen(true)}
            data-testid="projects-new-project-button"
          >
            <Plus />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-5 [&>svg]:size-3.5"
            title={t.trash.title}
            aria-label={t.trash.title}
            asChild
            data-testid="projects-trash-link"
          >
            <Link href="/workspace/trash">
              <Trash2 />
            </Link>
          </Button>
        </span>
      </SidebarGroupLabel>
      {groupByProject && (
        <SidebarGroupContent className="group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0">
          <GroupedProjectList />
        </SidebarGroupContent>
      )}

      {/* New project dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{t.projects.newProject}</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              placeholder={t.projects.namePlaceholder}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isIMEComposing(e)) {
                  e.preventDefault();
                  handleCreateSubmit();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateDialogOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              onClick={handleCreateSubmit}
              disabled={!createName.trim() || isCreating}
            >
              {t.projects.create}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarGroup>
  );
}
