import type { PluginSurface } from "./contracts";
import { activeFrontendExtensions, type LoadedContribution } from "./registry";

export type PluginNavigationPlacement = NonNullable<
  NonNullable<PluginSurface["navigation"]>["placement"]
>;

/** Plugins register identifiers, never arbitrary host paths or external links. */
export function pluginPagePath(namespace: string, surfaceId: string) {
  return `/workspace/extensions/${encodeURIComponent(namespace)}/${encodeURIComponent(surfaceId)}`;
}

export function pluginPageTitle(surface: PluginSurface, locale: string) {
  return (
    (locale.startsWith("zh") ? surface.navigation?.labelZh : undefined) ??
    surface.navigation?.label ??
    surface.title
  );
}

/**
 * Where the sidebar lists a page's entry. Anything but "start" reads as the
 * default, so a placement from a newer contract moves the entry back to the
 * Extensions group on this host instead of failing the module.
 */
export function pluginNavigationPlacement(
  surface: PluginSurface,
): PluginNavigationPlacement {
  return surface.navigation?.placement === "start" ? "start" : "extensions";
}

export function pluginPages(entries: LoadedContribution[]) {
  return activeFrontendExtensions(entries).flatMap(
    ({ contribution, extension }) =>
      (extension.surfaces ?? [])
        .filter((surface) => surface.slot === "page")
        .map((surface) => ({
          contribution,
          surface,
          href: pluginPagePath(contribution.namespace, surface.id),
          icon:
            surface.navigation?.icon ??
            extension.icon ??
            contribution.documentation?.icon,
        })),
  );
}

/** The pages with a sidebar entry in one placement, in `pluginPages` order. */
export function pluginNavigationPages(
  entries: LoadedContribution[],
  placement: PluginNavigationPlacement,
) {
  return pluginPages(entries).filter(
    ({ surface }) =>
      surface.navigation && pluginNavigationPlacement(surface) === placement,
  );
}
