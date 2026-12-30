import { z } from "zod";

import type { Translations } from "@/core/i18n/locales/types";

import {
  documentationSchema,
  bundledMetadata,
  localizeDocumentation,
  type ExtensionCategory,
} from "./documentation";
import type { LoadedContribution } from "./registry";

// Discovery metadata only: catalog entries never enter the runtime module loader.
export const extensionCatalog = [
  {
    key: "bookmarks",
    package: "deerflow-extension-bookmarks",
    namespace: "community.bookmarks",
  },
  {
    key: "example",
    package: "deerflow-extension-example",
    // Fork: the example also registers a plugin, for its save_note tool.
    namespace: "example.notes",
  },
  // Fork packages, developed in this repository's examples/: upstream has no
  // such directory to link to (it moved its workflows package out, and never
  // had the CAD ones), so each names this fork's guide.
  {
    key: "workflows",
    package: "deerflow-extension-workflows",
    namespace: "community.workflows",
    guide:
      "https://github.com/ivan-skvorc/AI-at-home/tree/main/examples/deerflow-extension-workflows#readme",
  },
  {
    key: "cadPreview",
    package: "deerflow-extension-cad-preview",
    namespace: "cad-preview",
    guide:
      "https://github.com/ivan-skvorc/AI-at-home/tree/main/examples/deerflow-extension-cad-preview#readme",
  },
  {
    key: "cadDesign",
    package: "deerflow-extension-cad-design",
    namespace: "cad-design",
    guide:
      "https://github.com/ivan-skvorc/AI-at-home/tree/main/examples/deerflow-extension-cad-design#readme",
  },
] as const;

// Extensions that left examples/ for their own repository. Packages installed
// before the move still link to the deleted directory.
const migratedExamples = new Set([
  "agent-teams",
  "jev-classify",
  "jev-context",
  "jev-screening",
  "knowledge",
  "knowledge-center",
  "knowledge-management",
  "knowledge-platform",
  "lightrag",
  "office-preview",
  "report-sections",
  "retrieval",
  "run-postmortem",
  "skill-evolution",
  "weknora",
  "workflows",
  "workspace-search",
]);

// Fork: a bundled fork package installed from an older snapshot still carries
// upstream's link, whose directory is gone.
const forkGuides = new Map<string, string>(
  extensionCatalog.flatMap((item) =>
    "guide" in item ? [[item.package, item.guide] as const] : [],
  ),
);

function currentGuide(url: string | undefined) {
  const name =
    /^https:\/\/github\.com\/bytedance\/deer-flow\/(?:tree|blob)\/main\/examples\/deerflow-extension-([\w-]+)(?:[/?#]|$)/.exec(
      url ?? "",
    )?.[1];
  const forkGuide = name && forkGuides.get(`deerflow-extension-${name}`);
  if (forkGuide) return forkGuide;
  return name && migratedExamples.has(name)
    ? `https://github.com/deer-flow/deerflow-extension-${name}#readme`
    : url;
}

export interface ExtensionCatalogEntry {
  id: string;
  title: string;
  description: string;
  category: ExtensionCategory;
  package?: string;
  guide?: string;
  icon?: string;
  loaded?: LoadedContribution;
  registryMatch?: { title: string; package: string; guide: string };
  gettingStarted?: { title: string; description: string }[];
  requirements?: string[];
}

const registryItem = documentationSchema.omit({ schema_version: true }).extend({
  kind: z.literal("extension"),
  id: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  namespace: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/)
    .optional(),
  repository_url: documentationSchema.shape.docs_url.unwrap(),
  distribution: z.object({
    type: z.literal("pypi"),
    package: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/),
  }),
});

const plainRegistryItem = registryItem.extend({
  // Discard malformed translations only after the localized branch failed.
  locales: z.undefined().optional().catch(undefined),
  name: z.string().trim().min(1).max(4000),
  summary: z.string().trim().min(1).max(4000),
  docs_url: documentationSchema.shape.docs_url.unwrap(),
});
const listing = z.union([registryItem, plainRegistryItem]);

export function parseRegistry(data: unknown) {
  const catalog = z
    .object({ schema_version: z.literal(1), entries: z.array(z.unknown()) })
    .parse(data);
  return catalog.entries.flatMap((raw) => {
    const result = listing.safeParse(raw);
    return result.success ? [result.data] : [];
  });
}

export async function fetchExtensionCatalog(
  url: string | undefined,
  signal: AbortSignal,
) {
  if (!url) return [];
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new Error("Extension registry unavailable");
  return parseRegistry(await response.json());
}

export function extensionDirectory(
  loaded: LoadedContribution[],
  copy: Translations["extensions"]["catalog"],
  locale = "en-US",
  registry: ReturnType<typeof parseRegistry> = [],
): ExtensionCatalogEntry[] {
  const entries: ExtensionCatalogEntry[] = extensionCatalog.map((item) => {
    const meta = bundledMetadata(item.package);
    return {
      id: item.namespace,
      ...copy[item.key],
      category: meta.category,
      package: item.package,
      guide:
        "guide" in item
          ? item.guide
          : `https://github.com/bytedance/deer-flow/tree/main/examples/${item.package}#readme`,
      icon: meta.icon,
      loaded: loaded.find((entry) => entry.namespace === item.namespace),
    };
  });
  const installed = new Set(loaded.map((entry) => entry.namespace));
  const matches = new Map<
    string,
    NonNullable<ExtensionCatalogEntry["registryMatch"]>
  >();
  for (const item of registry) {
    const pkg = item.distribution.package;
    const id = item.namespace ?? `registry/${item.id}`;
    if (entries.some((entry) => entry.id === id || entry.package === pkg))
      continue;
    const text = item.locales
      ? localizeDocumentation({ locales: item.locales }, locale)
      : { title: item.name, description: item.summary };
    const guide = item.docs_url ?? item.repository_url;
    // A shared namespace alone cannot establish installed package identity.
    if (installed.has(id)) {
      if (item.namespace && !matches.has(id))
        matches.set(id, { title: text.title, package: pkg, guide });
      continue;
    }
    entries.push({
      id,
      package: pkg,
      ...text,
      category: item.category ?? "other",
      icon: item.icon,
      guide,
    });
  }
  for (const entry of loaded) {
    const page =
      entry.documentation?.id === entry.namespace
        ? entry.documentation
        : undefined;
    const existing = entries.find((item) => item.id === entry.namespace);
    if (existing) {
      existing.loaded = entry;
      if (page)
        Object.assign(existing, localizeDocumentation(page, locale), {
          category: page.category ?? existing.category,
          icon: page.icon ?? existing.icon,
          guide: currentGuide(page.docs_url) ?? existing.guide,
        });
      continue;
    }
    entries.push({
      id: entry.namespace,
      title: entry.title,
      description: entry.description,
      category: page?.category ?? "other",
      icon: page?.icon,
      ...(page ? localizeDocumentation(page, locale) : {}),
      guide: currentGuide(page?.docs_url),
      registryMatch: matches.get(entry.namespace),
      loaded: entry,
    });
  }
  return entries;
}
