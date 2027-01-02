"use client";

import { ExternalLinkIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";

import { useCompanionApps } from "@/core/features/companion-apps";
import { useI18n } from "@/core/i18n/hooks";
import type { InputMode } from "@/core/models/reasoning";
import { cn } from "@/lib/utils";

import { AuroraText } from "../ui/aurora-text";
import { Button } from "../ui/button";

let waved = false;

function WelcomeDescription({ children }: { children: string }) {
  return (
    <p className="max-w-full text-wrap break-words whitespace-pre-line">
      {children}
    </p>
  );
}

export function Welcome({
  className,
  mode,
}: {
  className?: string;
  mode?: InputMode;
}) {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const isSkillMode = searchParams.get("mode") === "skill";
  const companionApps = useCompanionApps();
  const { stockton, frontalRobotomy } = t.welcome.companionApps;
  const appLinks = [
    { ...stockton, href: companionApps?.stocktonUrl },
    { ...frontalRobotomy, href: companionApps?.frontalRobotomyUrl },
  ].flatMap(({ href, ...link }) =>
    href && !isSkillMode ? [{ ...link, href }] : [],
  );
  const hasAppLinks = appLinks.length > 0;
  const isUltra = useMemo(
    () =>
      mode === "ultra" || mode === "ultracode" || mode === "double_ultracode",
    [mode],
  );
  const colors = useMemo(() => {
    if (isUltra) {
      return ["#efefbb", "#e9c665", "#e3a812"];
    }
    return ["var(--color-foreground)"];
  }, [isUltra]);
  useEffect(() => {
    waved = true;
  }, []);
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-full flex-col items-center justify-center gap-2 px-4 py-4 text-center sm:px-8",
        // chat-instance.tsx keeps room for this height, and on a phone both
        // buttons share one line at 320px.
        hasAppLinks && "phone:px-0 phone:py-2",
        className,
      )}
    >
      <div className="max-w-full text-2xl font-bold">
        {isSkillMode ? (
          `✨ ${t.welcome.createYourOwnSkill} ✨`
        ) : (
          <div className="flex max-w-full flex-wrap items-center justify-center gap-2">
            <div className={cn("inline-block", !waved ? "animate-wave" : "")}>
              {isUltra ? "🚀" : "👋"}
            </div>
            <AuroraText colors={colors}>{t.welcome.greeting}</AuroraText>
          </div>
        )}
      </div>
      {isSkillMode ? (
        <div className="text-muted-foreground max-w-full text-sm">
          <WelcomeDescription>
            {t.welcome.createYourOwnSkillDescription}
          </WelcomeDescription>
        </div>
      ) : (
        <div
          className={cn(
            "text-muted-foreground max-w-full text-sm",
            // Under 48rem of height, a laptop's window too, there is no room
            // for the description and the buttons.
            hasAppLinks && "phone:hidden [@media(height<48rem)]:hidden",
          )}
        >
          <WelcomeDescription>{t.welcome.description}</WelcomeDescription>
        </div>
      )}
      {hasAppLinks && (
        <div
          className="flex flex-wrap justify-center gap-2"
          data-companion-apps=""
        >
          {appLinks.map(({ name, title, href }) => (
            <Button key={name} asChild variant="outline" size="sm">
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                title={title}
              >
                {name}
                <ExternalLinkIcon aria-hidden="true" />
              </a>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
