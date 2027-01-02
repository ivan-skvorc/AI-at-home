"use client";

import { EllipsisVerticalIcon } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/core/i18n/hooks";
import { cn } from "@/lib/utils";

/**
 * The secondary actions of a chat header.
 *
 * On a wide and high enough screen the wrappers have no box (`display:
 * contents`), so the actions sit in the header's own row. On a phone (the
 * `phone` variant: below 640 px wide, or below 500 px high, which is a phone
 * held sideways), where that row is wider than the screen, the same elements
 * are listed in a panel behind a "More" button.
 *
 * - There is one set of elements, so an action cannot exist on a desktop and be
 *   missing on a phone.
 * - The closed panel is hidden with CSS and stays mounted: an action owns the
 *   sheet or dialog it opens, which would close with it. This is why it is not
 *   a Radix menu.
 * - The switch follows the viewport, not the header's width. An open side panel
 *   narrows the header on a desktop and must not hide the actions.
 * - In the panel every action shows its text: a `hidden` span directly inside
 *   the button or link is its label and appears there.
 * - An action that has something running or waiting marks its count with
 *   `data-header-active`; the closed list then shows a dot on "More".
 */
export function HeaderOverflow({
  leading,
  children,
}: {
  /** Actions that stand ahead of the header's other controls on a wide screen. */
  leading?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useI18n();
  // "returning": closed, but the action that opened a sheet or a dialog can
  // still take the focus when that closes; the list then hands it to "More".
  const [state, setState] = useState<"closed" | "open" | "returning">("closed");
  const open = state === "open";
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  // The last press or focus inside. React events bubble through portals, so one
  // in a menu that an action opened counts, although it is elsewhere in the
  // document.
  const insideEvent = useRef<Event>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onOutside = (event: Event) => {
      if (event !== insideEvent.current) {
        setState("closed");
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // An open menu takes its own Escape first. The tooltip of a focused action
      // takes it too, but there the focus is in the list.
      if (
        event.key === "Escape" &&
        (!event.defaultPrevented ||
          wrapperRef.current?.contains(event.target as Node))
      ) {
        setState("closed");
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const closeAfterAction = (event: MouseEvent) => {
    const action = (event.target as Element).closest(
      "a, button, [role=menuitem]",
    );
    const popup = action?.getAttribute("aria-haspopup");
    // A dropdown hangs from its button, which has to stay where it is.
    if (!open || !action || popup === "menu") {
      return;
    }
    const getsFocusBack = popup === "dialog" || action.role === "menuitem";
    setState(getsFocusBack ? "returning" : "closed");
    buttonRef.current?.focus();
  };

  const passFocusOn = (event: FocusEvent<HTMLDivElement>) => {
    // Not the focus inside the sheet, which bubbles here through its portal.
    if (
      state === "returning" &&
      event.currentTarget.contains(event.target as Node)
    ) {
      setState("closed");
      buttonRef.current?.focus();
    }
  };

  return (
    <div
      ref={wrapperRef}
      data-header-more-open={open || undefined}
      className="group/header-overflow contents"
      onPointerDownCapture={(event) => {
        insideEvent.current = event.nativeEvent;
      }}
      onFocusCapture={(event) => {
        insideEvent.current = event.nativeEvent;
      }}
    >
      <Button
        ref={buttonRef}
        type="button"
        variant={open ? "secondary" : "ghost"}
        // 44 px tall, the touch target of controls that exist only on phones.
        // Gone when no action renders, as on a new chat without files.
        className="text-muted-foreground hover:text-foreground phone:group-has-[[data-header-actions]_:is(a,button)]/header-overflow:inline-flex relative hidden h-11 w-9"
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="header-more"
        onClick={() => setState(open ? "closed" : "open")}
        // Tab goes on to what follows, not into the list that was closed.
        onKeyDown={() => {
          if (state === "returning") setState("closed");
        }}
      >
        <EllipsisVerticalIcon />
        <span className="sr-only">{t.common.moreActions}</span>
        {!open && (
          <span
            data-testid="header-more-active"
            className="bg-primary absolute top-2.5 right-1.5 hidden size-2 rounded-full group-has-[[data-header-active]]/header-overflow:block"
          >
            <span className="sr-only">{t.common.moreActionsActive}</span>
          </span>
        )}
      </Button>
      <div
        id={panelId}
        data-header-actions
        data-testid="header-more-panel"
        className={cn(
          "contents",
          "phone:bg-popover phone:absolute phone:top-full phone:right-2 phone:z-50 phone:flex phone:max-h-[calc(100dvh-4rem)] phone:min-w-52 phone:flex-col phone:overflow-y-auto phone:rounded-lg phone:border phone:p-1 phone:shadow-lg",
          "phone:[&_:is(a,button)]:h-11 phone:[&_:is(a,button)]:w-full phone:[&_:is(a,button)]:justify-start phone:[&_:is(a,button)]:gap-3 phone:[&_:is(a,button)]:border-0 phone:[&_:is(a,button)]:px-3 phone:[&_:is(a,button)]:shadow-none",
          // One look in the list: the header's outlined and filled variants go.
          "phone:[&_:is(a,button)]:text-popover-foreground phone:[&_:is(a,button):not(:hover)]:bg-transparent",
          "phone:[&_:is(a,button)>span.hidden]:inline",
          state === "closed" && "phone:hidden",
          // No size, but still able to take the focus.
          state === "returning" &&
            "phone:size-0 phone:min-w-0 phone:overflow-hidden phone:border-0 phone:p-0 phone:shadow-none",
        )}
        onFocusCapture={passFocusOn}
        onClick={closeAfterAction}
      >
        {leading && (
          <div className="phone:*:order-none contents *:-order-1">
            {leading}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
