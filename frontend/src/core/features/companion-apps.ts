import { type CompanionApps, selectCompanionApps } from "./api";
import { useFeaturesQuery } from "./query";

/**
 * The two apps the welcome screen links to (config.yaml -> companion_apps, or
 * .env). Null while loading and on error, so a button is there only when it
 * leads somewhere. Its own module for the reason `./deviation-monitor` gives.
 */
export function useCompanionApps(): CompanionApps | null {
  const { data } = useFeaturesQuery(selectCompanionApps, {
    staleTime: 0,
    refetchOnMount: true,
  });
  return data ?? null;
}
