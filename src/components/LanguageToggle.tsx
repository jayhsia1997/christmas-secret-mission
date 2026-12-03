import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { setAppLocale, type AppLocale } from "../i18n";

const OPTIONS: readonly { value: AppLocale; label: string }[] = [
  { value: "zh-Hant", label: "繁體中文" },
  { value: "en", label: "English" },
];

export function LanguageToggle() {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = (i18n.resolvedLanguage ?? i18n.language) as string;
  const selected: AppLocale = current === "zh-Hant" ? "zh-Hant" : "en";
  const selectedLabel = OPTIONS.find((option) => option.value === selected)?.label ?? "English";

  useEffect(() => {
    if (!open) {
      return;
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="language-toggle" ref={rootRef}>
      <button
        type="button"
        className="language-toggle__trigger"
        aria-label={t("nav.language")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{selectedLabel}</span>
        <span className="language-toggle__caret" aria-hidden="true" />
      </button>
      {open ? (
        <ul id={listId} className="language-toggle__menu" role="listbox" aria-label={t("nav.language")}>
          {OPTIONS.map((option) => {
            const isSelected = option.value === selected;
            return (
              <li key={option.value} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`language-toggle__option${isSelected ? " is-selected" : ""}`}
                  onClick={() => {
                    void setAppLocale(option.value);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
