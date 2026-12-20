
"use client";

import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/api";
import { Activity, CheckCircle2, CircleX, Loader2 } from "lucide-react";

type HealthResponse = {
    service: string;
    status: string;
    environment: string;
    timestamp: string;
    message: string;
};

type ConnectionState = "checking" | "connected" | "error";

export default function ApiStatus() {
    const [connection, setConnection] =
        useState<ConnectionState>("checking");

    const [health, setHealth] = useState<HealthResponse | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        async function checkHealth() {
            try {
                const response = await fetch(
                    `${API_BASE}/health`,
                    {
                        method: "GET",
                        cache: "no-store",
                        signal: controller.signal,
                    }
                );

                if (!response.ok) {
                    throw new Error("Backend returned an unsuccessful response");
                }

                const data: HealthResponse = await response.json();

                if (data.status !== "healthy") {
                    throw new Error("Backend health check failed");
                }

                setHealth(data);
                setConnection("connected");
            } catch (error) {
                if (!controller.signal.aborted) {
                    console.error("SNOWPATH API connection failed:", error);
                    setConnection("error");
                }
            }
        }

        checkHealth();

        return () => controller.abort();
    }, []);

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Activity size={19} className="text-[#26785B]" />
                    <h3 className="font-semibold text-[#153C52]">
                        Backend connection
                    </h3>
                </div>

                {connection === "checking" && (
                    <Loader2 size={18} className="animate-spin text-slate-400" />
                )}

                {connection === "connected" && (
                    <CheckCircle2 size={19} className="text-[#26785B]" />
                )}

                {connection === "error" && (
                    <CircleX size={19} className="text-red-500" />
                )}
            </div>

            <div className="mt-4">
                {connection === "checking" && (
                    <p className="text-sm text-slate-500">
                        Checking SNOWPATH API...
                    </p>
                )}

                {connection === "connected" && health && (
                    <>
                        <p className="text-sm font-semibold text-[#26785B]">
                            Connected · Healthy
                        </p>

                        <p className="mt-2 text-xs text-slate-500">
                            {health.service} · {health.environment}
                        </p>

                        <p className="mt-2 text-xs leading-5 text-slate-500">
                            {health.message}
                        </p>
                    </>
                )}

                {connection === "error" && (
                    <p className="text-sm text-red-600">
                        API unavailable. Check the configured SNOWPATH backend URL.
                    </p>
                )}
            </div>
        </section>
    );
}
