
"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "./ThemeProvider";

const options: {
    value: ThemePreference;
    label: string;
    Icon: typeof Sun;
}[] = [
    { value: "light", label: "Light theme", Icon: Sun },
    { value: "dark", label: "Dark theme", Icon: Moon },
    { value: "system", label: "System theme", Icon: Monitor },
];

export default function ThemeSwitcher() {
    const { theme, setTheme } = useTheme();

    return (
        <div
            role="group"
            aria-label="Appearance preference"
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-sm"
        >
            {options.map(({ value, label, Icon }) => {
                const active = theme === value;

                return (
                    <button
                        key={value}
                        type="button"
                        title={label}
                        aria-label={label}
                        aria-pressed={active}
                        onClick={() => setTheme(value)}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg transition-all ${
                            active
                                ? "bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm"
                                : "text-[var(--text-muted)] hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                    >
                        <Icon size={17} strokeWidth={2} />
                    </button>
                );
            })}
        </div>
    );
}
