"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock3,
  CloudSnow,
  Database,
  Map,
  MessageSquare,
  RefreshCw,
  Route,
  type LucideIcon,
} from "lucide-react";

type ApiSourceId = "backend" | "sidewalk" | "hazards" | "feedback";
type SourceStatus = "checking" | "available" | "empty" | "unavailable";
type IntegrationStatus = "configured" | "not_checked" | "responded";

type ApiPayload = Record<string, unknown> & {
  status?: string;
  timestamp?: string;
  retrievedAt?: string;
  recordCount?: number;
  features?: unknown[];
  message?: string;
  error?: string;
};

interface ApiSourceDefinition {
  id: ApiSourceId;
  name: string;
  description: string;
  url: string;
  icon: LucideIcon;
  countUnit?: string;
  dateFields: string[];
}

interface ApiSourceState extends ApiSourceDefinition {
  status: SourceStatus;
  recordCount: number | null;
  retrievedAt: string | null;
  latestRecordAt: string | null;
  error: string | null;
}

interface DataCoverageProps {
  routeInfo: {
    provider: string;
    routeCount: number;
  } | null;
}

const API_SOURCES: ApiSourceDefinition[] = [
  {
    id: "backend",
    name: "SNOWPATH backend",
    description: "Local API health endpoint",
    url: "http://127.0.0.1:3002/v1/health",
    icon: Activity,
    dateFields: [],
  },
  {
    id: "sidewalk",
    name: "Project Sidewalk",
    description: "Accessibility observations from the Madison dataset",
    url: "http://127.0.0.1:3002/v1/accessibility",
    icon: Database,
    countUnit: "observations",
    dateFields: ["labelDate", "imageCaptureDate"],
  },
  {
    id: "hazards",
    name: "Winter hazard reports",
    description: "Community reports of snow, ice and access barriers",
    url: "http://127.0.0.1:3002/v1/hazards?limit=200",
    icon: CloudSnow,
    countUnit: "community reports",
    dateFields: ["observedAt"],
  },
  {
    id: "feedback",
    name: "Route feedback",
    description: "Community passability and route experiences",
    url: "http://127.0.0.1:3002/v1/feedback?limit=200",
    icon: MessageSquare,
    countUnit: "community entries",
    dateFields: ["createdAt"],
  },
];

function makeInitialSource(definition: ApiSourceDefinition): ApiSourceState {
  return {
    ...definition,
    status: "checking",
    recordCount: null,
    retrievedAt: null,
    latestRecordAt: null,
    error: null,
  };
}

function formatDate(value: string | null): string {
  if (!value) return "Not supplied";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not supplied" : date.toLocaleString();
}

function findLatestRecordDate(features: unknown[], dateFields: string[]): string | null {
  const dates: number[] = [];

  for (const feature of features) {
    if (!feature || typeof feature !== "object") continue;
    const record = feature as Record<string, unknown>;

    for (const field of dateFields) {
      const value = record[field];
      if (typeof value !== "string") continue;
      const parsed = Date.parse(value);
      if (Number.isFinite(parsed)) dates.push(parsed);
    }
  }

  if (dates.length === 0) return null;
  return new Date(Math.max(...dates)).toISOString();
}

async function checkApiSource(definition: ApiSourceDefinition): Promise<ApiSourceState> {
  try {
    const response = await fetch(definition.url, {
      method: "GET",
      cache: "no-store",
    });

    const payload = (await response.json()) as ApiPayload;
    if (!response.ok) {
      throw new Error(
        payload.message || payload.error || `Request failed (HTTP ${response.status}).`,
      );
    }

    if (definition.id === "backend") {
      if (payload.status !== "healthy") {
        throw new Error("The health endpoint did not report a healthy status.");
      }

      return {
        ...definition,
        status: "available",
        recordCount: null,
        retrievedAt: typeof payload.timestamp === "string" ? payload.timestamp : null,
        latestRecordAt: null,
        error: null,
      };
    }

    if (!Array.isArray(payload.features)) {
      throw new Error("The API response did not contain a features array.");
    }

    const recordCount = typeof payload.recordCount === "number"
      ? payload.recordCount
      : payload.features.length;

    return {
      ...definition,
      status: recordCount === 0 ? "empty" : "available",
      recordCount,
      retrievedAt: typeof payload.retrievedAt === "string" ? payload.retrievedAt : null,
      latestRecordAt: findLatestRecordDate(payload.features, definition.dateFields),
      error: null,
    };
  } catch (error) {
    return {
      ...definition,
      status: "unavailable",
      recordCount: null,
      retrievedAt: null,
      latestRecordAt: null,
      error: error instanceof Error ? error.message : "Unable to check this API source.",
    };
  }
}

function statusLabel(status: SourceStatus): string {
  switch (status) {
    case "available": return "Available";
    case "empty": return "Available · no records";
    case "unavailable": return "Unavailable";
    default: return "Checking";
  }
}

function statusClasses(status: SourceStatus): string {
  switch (status) {
    case "available":
      return "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300";
    case "empty":
      return "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300";
    case "unavailable":
      return "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-300";
    default:
      return "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--text-muted)]";
  }
}

function SourceCard({ source }: { source: ApiSourceState }) {
  const Icon = source.icon;
  const statusIcon = source.status === "available"
    ? <CheckCircle2 size={13} />
    : source.status === "unavailable"
      ? <AlertCircle size={13} />
      : source.status === "empty"
        ? <AlertCircle size={13} />
        : <Clock3 size={13} />;

  return (
    <article className="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
            <Icon size={16} />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">{source.name}</h4>
            <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-muted)]">{source.description}</p>
          </div>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold ${statusClasses(source.status)}`}>
          {statusIcon}
          {statusLabel(source.status)}
        </span>
      </div>

      {source.recordCount !== null && (
        <p className="mt-3 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
          {source.recordCount.toLocaleString()} <span className="text-xs font-normal text-[var(--text-muted)]">{source.countUnit}</span>
        </p>
      )}

      <div className="mt-2 space-y-1 text-[10px] leading-4 text-[var(--text-muted)]">
        {source.retrievedAt && <p>API retrieved: {formatDate(source.retrievedAt)}</p>}
        {source.latestRecordAt && <p>Latest record timestamp: {formatDate(source.latestRecordAt)}</p>}
        {!source.latestRecordAt && source.status !== "unavailable" && source.id !== "backend" && (
          <p>Latest record timestamp: Not supplied by source</p>
        )}
        {source.error && <p className="break-words text-rose-600 dark:text-rose-300">{source.error}</p>}
      </div>
    </article>
  );
}

export default function DataCoverage({ routeInfo }: DataCoverageProps) {
  const [sources, setSources] = useState<ApiSourceState[]>(() => API_SOURCES.map(makeInitialSource));
  const [refreshing, setRefreshing] = useState(false);
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  const refreshCoverage = useCallback(async () => {
    setRefreshing(true);
    const results = await Promise.all(API_SOURCES.map(checkApiSource));
    setSources(results);
    setLastChecked(new Date().toISOString());
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void refreshCoverage();
  }, [refreshCoverage]);

  const checkedCount = sources.filter(
    (source) => source.status === "available" || source.status === "empty",
  ).length;

  return (
    <section
      id="data-coverage"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Database size={17} className="text-[var(--accent)]" />
            <h3 className="font-semibold text-[var(--text-primary)]">Data coverage</h3>
          </div>
          <p className="mt-1 text-[11px] leading-4 text-[var(--text-muted)]">
            Live API availability and returned record counts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshCoverage()}
          disabled={refreshing}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-2.5 py-2 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} />
          {refreshing ? "Checking" : "Refresh"}
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-secondary)] px-3 py-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          {checkedCount} of {API_SOURCES.length} API checks responding
        </span>
        <span className="text-[10px] text-[var(--text-muted)]">
          {lastChecked ? `Checked ${formatDate(lastChecked)}` : "Initial check pending"}
        </span>
      </div>

      <div className="mt-3 space-y-2.5">
        {sources.map((source) => <SourceCard key={source.id} source={source} />)}
      </div>

      <div className="mt-3 space-y-2 rounded-xl border border-[var(--border)] p-3">
        <div className="flex items-start gap-2">
          <Map size={15} className="mt-0.5 shrink-0 text-[var(--accent)]" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">OpenStreetMap base map</p>
              <span className="rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">Configured</span>
            </div>
            <p className="mt-0.5 text-[10px] leading-4 text-[var(--text-muted)]">
              Map tiles are configured. This panel does not independently probe tile-service availability.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 border-t border-[var(--border)] pt-2">
          <Route size={15} className="mt-0.5 shrink-0 text-[var(--accent)]" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">Wheelchair routing provider</p>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${routeInfo ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300" : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--text-muted)]"}`}>
                {routeInfo ? "Responded on last request" : "Not checked yet"}
              </span>
            </div>
            <p className="mt-0.5 text-[10px] leading-4 text-[var(--text-muted)]">
              {routeInfo
                ? `${routeInfo.provider} returned ${routeInfo.routeCount} route${routeInfo.routeCount === 1 ? "" : "s"} on the latest successful calculation.`
                : "Provider availability is checked when a route is calculated; no separate live health probe is performed."}
            </p>
          </div>
        </div>
      </div>

      <p className="mt-3 text-[10px] leading-4 text-[var(--text-muted)]">
        API retrieval time is not the age of the underlying observation. Latest record timestamps are shown separately when the source provides them. Historical accessibility data and unverified community reports do not establish current sidewalk conditions.
      </p>
    </section>
  );
}
