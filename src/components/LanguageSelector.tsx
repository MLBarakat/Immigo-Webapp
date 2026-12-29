import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SUPPORTED_LANGUAGES } from "../constants";
import { FlagIcon } from "./FlagIcon";

interface LanguageSelectorProps {
  currentLanguageCode: string;
  onLanguageChange: (newLanguageCode: string) => void;
}

export function LanguageSelector({
  currentLanguageCode,
  onLanguageChange,
}: LanguageSelectorProps): JSX.Element {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [menuActiveIndex, setMenuActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuItemsRef = useRef<(HTMLButtonElement | null)[]>([]);

  const selectedLanguage = useMemo(
    () =>
      SUPPORTED_LANGUAGES.find((l) => l.code === currentLanguageCode) ??
      SUPPORTED_LANGUAGES[0],
    [currentLanguageCode]
  );

  const selectedIndex = useMemo(
    () => SUPPORTED_LANGUAGES.findIndex((l) => l.code === currentLanguageCode),
    [currentLanguageCode]
  );

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    setMenuActiveIndex(-1);
  }, []);

  const openMenu = useCallback(() => {
    setMenuActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setIsOpen(true);
  }, [selectedIndex]);

  const closeMenuAndFocusTrigger = useCallback(() => {
    closeMenu();
    triggerRef.current?.focus();
  }, [closeMenu]);

  const handleSelect = useCallback(
    (languageCode: string) => {
      onLanguageChange(languageCode);
      closeMenu();
    },
    [onLanguageChange, closeMenu]
  );

  const registerMenuItem = useCallback(
    (index: number) => (el: HTMLButtonElement | null) => {
      menuItemsRef.current[index] = el;
    },
    []
  );

  const moveMenuFocus = useCallback((nextIndex: number) => {
    const clamped = Math.max(
      0,
      Math.min(nextIndex, SUPPORTED_LANGUAGES.length - 1)
    );
    setMenuActiveIndex(clamped);
    menuItemsRef.current[clamped]?.focus();
  }, []);

  // Escape closes the menu and returns focus to the trigger.
  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenuAndFocusTrigger();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeMenuAndFocusTrigger]);

  // Keep DOM focus on the roving active menu item.
  useEffect(() => {
    if (!isOpen || menuActiveIndex < 0) return;
    menuItemsRef.current[menuActiveIndex]?.focus();
  }, [isOpen, menuActiveIndex]);

  useEffect(() => {
    function handlePointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [closeMenu]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={t('language.select')}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!isOpen) openMenu();
          } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (isOpen) closeMenu();
            else openMenu();
          }
        }}
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-deep-navy bg-immigo-gray-100 hover:bg-immigo-gray-200"
      >
        <span className="font-bold flex items-center gap-1">
          <FlagIcon code={selectedLanguage.flag} size={12} label={selectedLanguage.name} />
          {selectedLanguage.label}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          tabIndex={0}
          onKeyDown={event => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              moveMenuFocus(menuActiveIndex + 1);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              moveMenuFocus(menuActiveIndex - 1);
            } else if (event.key === 'Home') {
              event.preventDefault();
              moveMenuFocus(0);
            } else if (event.key === 'End') {
              event.preventDefault();
              moveMenuFocus(SUPPORTED_LANGUAGES.length - 1);
            } else if (event.key === 'Escape') {
              event.preventDefault();
              closeMenuAndFocusTrigger();
            }
          }}
          className="absolute top-full end-0 mt-2 w-48 bg-star-white rounded-lg shadow-lg border border-immigo-gray-200 z-popover"
        >
          <ul className="py-1">
            {SUPPORTED_LANGUAGES.map((lang, index) => {
              const isSelected = lang.code === currentLanguageCode;
              const isActive = index === menuActiveIndex;
              return (
                <li key={lang.code} role="none">
                  <button
                    ref={registerMenuItem(index)}
                    role="menuitem"
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onFocus={() => setMenuActiveIndex(index)}
                    onClick={() => handleSelect(lang.code)}
                    className={`w-full flex items-center gap-3 px-4 py-2 text-sm text-start ${
                      isSelected ? 'font-bold text-art-blue-600' : 'text-deep-navy'
                    } hover:bg-immigo-gray-100 focus:outline-none focus:bg-immigo-gray-100`}
                  >
                    <span className="font-bold flex items-center gap-1">
                      <FlagIcon code={lang.flag} size={10} label={lang.name} />
                      {lang.name}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
