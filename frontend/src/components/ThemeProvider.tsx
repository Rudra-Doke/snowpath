
"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from "react";

export type ThemePreference = "light" | "dark" | "system";

interface ThemeContextValue {
    theme: ThemePreference;
    setTheme: (theme: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const STORAGE_KEY = "snowpath-theme";

function isThemePreference(value: string | null): value is ThemePreference {
    return value === "light" || value === "dark" || value === "system";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [theme, setThemeState] = useState<ThemePreference>("system");

    // Restore the user's saved preference on the first client render.
    useEffect(() => {
        try {
            const savedTheme = window.localStorage.getItem(STORAGE_KEY);

            if (isThemePreference(savedTheme)) {
                setThemeState(savedTheme);
            }
        } catch {
            // Keep the system preference if browser storage is unavailable.
        }
    }, []);

    // Apply the preference to the document root.
    useEffect(() => {
        const root = document.documentElement;

        if (theme === "system") {
            root.removeAttribute("data-theme");
        } else {
            root.setAttribute("data-theme", theme);
        }
    }, [theme]);

    const setTheme = useCallback((nextTheme: ThemePreference) => {
        setThemeState(nextTheme);

        try {
            window.localStorage.setItem(STORAGE_KEY, nextTheme);
        } catch {
            // The current session still works without persistent storage.
        }
    }, []);

    const contextValue = useMemo(
        () => ({ theme, setTheme }),
        [theme, setTheme]
    );

    return (
        <ThemeContext.Provider value={contextValue}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);

    if (!context) {
        throw new Error("useTheme must be used inside ThemeProvider");
    }

    return context;
}
