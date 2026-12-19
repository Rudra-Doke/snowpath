"use client";

import ThemeSwitcher from "@/components/ThemeSwitcher";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Compass,
  Flag,
  Layers3,
  Map,
  MapPin,
  MessageSquare,
  Navigation,
  Route,
  Search,
  RefreshCw,
  Send,
  ShieldCheck,
  Snowflake,
} from "lucide-react";

import MapView, { type RouteGeometry, type RoutePoint } from "@/components/MapView";

import ApiStatus from "@/components/ApiStatus";
import DataCoverage from "@/components/DataCoverage";

const navigation = [
  { label: "Explore", href: "#explore", icon: Compass },
  { label: "Plan a route", href: "#route-planning", icon: Route },
  { label: "Hazard reports", href: "#reports", icon: Flag },
  { label: "Route feedback", href: "#feedback", icon: MessageSquare },
];

interface RouteEvidence {
  accessibility: { status: string; nearbyObservationCount: number; observationTypes: Record<string, number>; note: string };
  winterHazards: { status: string; nearbyActiveReportCount: number; freshnessCounts: Record<string, number>; reports: Array<{ reportId: string; type: string; severity: string; freshness: string; ageHours: number | null; distanceFromRouteMeters: number }> ; note: string };
  coverage: { bothSourcesAvailable: boolean; interpretation: string };
}

interface RouteApiResponse {
  provider: string;
  profile: string;
  routeCount: number;
  requestedRouteCount?: number;
  alternativesAvailable?: boolean;
  routes: Array<{
    routeId: string;
    routeNumber: number;
    label: string;
    distanceMeters: number;
    durationSeconds: number;
    geometry: RouteGeometry;
    segments: Array<{ steps?: Array<{ instruction?: string; distance?: number; duration?: number }> }>;
    evidence?: RouteEvidence;
  }>;
  disclaimer: string;
}

interface HazardReport {
  reportId: string;
  type: string;
  severity: string;
  latitude: number;
  longitude: number;
  description: string;
  source: string;
  status: string;
  verificationStatus: string;
  observedAt: string;
  createdAt: string;
}

interface HazardApiResponse {
  source?: string;
  city?: string;
  recordCount?: number;
  retrievedAt?: string;
  features: HazardReport[];
}

type RouteFeedbackType =
  | "PASSABLE"
  | "PARTIALLY_BLOCKED"
  | "BLOCKED"
  | "ACCESSIBILITY_ISSUE"
  | "OTHER";

interface RouteFeedbackRecord {
  feedbackId: string;
  feedbackType: RouteFeedbackType;
  comment: string;
  routeId?: string;
  routeLabel?: string;
  startPoint?: number[];
  destinationPoint?: number[];
  createdAt: string;
  status: string;
  verificationStatus: string;
  source: string;
}

interface RouteFeedbackApiResponse {
  source?: string;
  city?: string;
  recordCount?: number;
  retrievedAt?: string;
  features: RouteFeedbackRecord[];
}

type HazardType =
  | "SNOW_COVER"
  | "ICE"
  | "SLUSH"
  | "SNOWBANK"
  | "BLOCKED_CURB_RAMP"
  | "OTHER";

export default function Home() {
  const [startPoint, setStartPoint] = useState<RoutePoint | null>(null);
  const [destinationPoint, setDestinationPoint] = useState<RoutePoint | null>(null);
  const [selectionMode, setSelectionMode] = useState<"start" | "destination" | null>(null);
  const [routeResult, setRouteResult] = useState<RouteApiResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const selectedRoute = routeResult?.routes.find((route) => route.routeId === selectedRouteId) ?? routeResult?.routes[0] ?? null;
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [journeyProgress, setJourneyProgress] = useState<number | null>(null);
  const [journeyRunning, setJourneyRunning] = useState(false);

  const [activeSection, setActiveSection] = useState("explore");
  const [hazardReports, setHazardReports] = useState<HazardReport[]>([]);
  const [hazardsLoading, setHazardsLoading] = useState(false);
  const [hazardsError, setHazardsError] = useState("");
  const [hazardsSuccess, setHazardsSuccess] = useState("");
  const [hazardSubmitting, setHazardSubmitting] = useState(false);
  const [hazardType, setHazardType] = useState<HazardType>("ICE");
  const [hazardSeverity, setHazardSeverity] = useState("MEDIUM");
  const [hazardLatitude, setHazardLatitude] = useState("");
  const [hazardLongitude, setHazardLongitude] = useState("");
  const [hazardPoint, setHazardPoint] = useState<RoutePoint | null>(null);
  const [hazardMapPicking, setHazardMapPicking] = useState(false);
  const [hazardDescription, setHazardDescription] = useState("");
  const [hazardFilter, setHazardFilter] = useState("ALL");

  const [routeFeedbackRecords, setRouteFeedbackRecords] = useState<RouteFeedbackRecord[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState("");
  const [feedbackSuccess, setFeedbackSuccess] = useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackType, setFeedbackType] = useState<RouteFeedbackType>("PASSABLE");
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackFilter, setFeedbackFilter] = useState("ALL");

  const loadHazardReports = useCallback(async () => {
    setHazardsLoading(true);
    setHazardsError("");

    try {
      const response = await fetch("http://127.0.0.1:3002/v1/hazards?limit=200", {
        method: "GET",
        cache: "no-store",
      });
      const data = (await response.json()) as HazardApiResponse & { message?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.message || data.error || `Hazard reports could not be loaded (HTTP ${response.status}).`);
      }

      if (!Array.isArray(data.features)) {
        throw new Error("The hazard API returned an unexpected response.");
      }

      setHazardReports(data.features);
    } catch (error) {
      setHazardsError(error instanceof Error ? error.message : "Unable to load hazard reports.");
    } finally {
      setHazardsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHazardReports();
  }, [loadHazardReports]);

  const loadRouteFeedback = useCallback(async () => {
    setFeedbackLoading(true);
    setFeedbackError("");

    try {
      const response = await fetch("http://127.0.0.1:3002/v1/feedback?limit=200", {
        method: "GET",
        cache: "no-store",
      });
      const data = (await response.json()) as RouteFeedbackApiResponse & { message?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.message || data.error || `Route feedback could not be loaded (HTTP ${response.status}).`);
      }
      if (!Array.isArray(data.features)) {
        throw new Error("The route feedback API returned an unexpected response.");
      }
      setRouteFeedbackRecords(data.features);
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : "Unable to load route feedback.");
    } finally {
      setFeedbackLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRouteFeedback();
  }, [loadRouteFeedback]);

  useEffect(() => {
    const syncActiveSection = () => {
      setActiveSection(window.location.hash.replace(/^#/, "") || "explore");
    };

    syncActiveSection();
    window.addEventListener("hashchange", syncActiveSection);
    return () => window.removeEventListener("hashchange", syncActiveSection);
  }, []);

  const submitHazardReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHazardsError("");
    setHazardsSuccess("");

    if (!hazardLatitude.trim() || !hazardLongitude.trim()) {
      setHazardsError("Enter both latitude and longitude for the observation.");
      return;
    }

    const latitude = Number(hazardLatitude);
    const longitude = Number(hazardLongitude);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      setHazardsError("Latitude and longitude must be valid numbers.");
      return;
    }

    if (
      latitude < 43.12942069 || latitude > 43.14927731 ||
      longitude < -89.39688018 || longitude > -89.35386021
    ) {
      setHazardsError("The location must be inside the verified Madison pilot area.");
      return;
    }

    setHazardSubmitting(true);

    try {
      const response = await fetch("http://127.0.0.1:3002/v1/hazards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: hazardType,
          severity: hazardSeverity,
          latitude,
          longitude,
          description: hazardDescription.trim(),
          observedAt: new Date().toISOString(),
        }),
      });
      const data = (await response.json()) as { message?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.message || data.error || `Report submission failed (HTTP ${response.status}).`);
      }

      setHazardsSuccess(data.message || "Your community observation was submitted.");
      setHazardDescription("");
      await loadHazardReports();
    } catch (error) {
      setHazardsError(error instanceof Error ? error.message : "Unable to submit this report.");
    } finally {
      setHazardSubmitting(false);
    }
  };

  const submitRouteFeedback = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedbackError("");
    setFeedbackSuccess("");

    const comment = feedbackComment.trim();
    if (comment.length < 5) {
      setFeedbackError("Please describe the route experience in at least 5 characters.");
      return;
    }
    if (comment.length > 500) {
      setFeedbackError("Feedback cannot exceed 500 characters.");
      return;
    }

    setFeedbackSubmitting(true);
    try {
      const payload = {
        feedbackType,
        comment,
        ...(selectedRoute ? {
          routeId: selectedRoute.routeId,
          routeLabel: selectedRoute.label || `Route ${selectedRoute.routeNumber}`,
          startPoint: startPoint ?? undefined,
          destinationPoint: destinationPoint ?? undefined,
        } : {}),
      };
      const response = await fetch("http://127.0.0.1:3002/v1/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { message?: string; error?: string; feedback?: RouteFeedbackRecord };
      if (!response.ok) {
        throw new Error(data.message || data.error || `Feedback submission failed (HTTP ${response.status}).`);
      }
      setFeedbackSuccess(data.message || "Your route feedback was submitted.");
      setFeedbackComment("");

      // DynamoDB Global Secondary Index reads are eventually consistent.
      // Insert the API-confirmed saved record immediately so the user sees
      // the accepted submission without waiting for the index to catch up.
      if (data.feedback) {
        const savedFeedback = data.feedback;
        setRouteFeedbackRecords((current) => [
          savedFeedback,
          ...current.filter((record) => record.feedbackId !== savedFeedback.feedbackId),
        ]);
      } else {
        await loadRouteFeedback();
      }
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : "Unable to submit route feedback.");
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const visibleHazardReports = hazardFilter === "ALL"
    ? hazardReports
    : hazardReports.filter((report) => report.type === hazardFilter);

  const visibleRouteFeedback = feedbackFilter === "ALL"
    ? routeFeedbackRecords
    : routeFeedbackRecords.filter((record) => record.feedbackType === feedbackFilter);

  const formatFeedbackDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleString();
  };

  const formatHazardDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Time unavailable" : date.toLocaleString();
  };

  const handleHazardLocationSelect = (point: RoutePoint) => {
    setHazardPoint(point);
    setHazardLongitude(point[0].toFixed(7));
    setHazardLatitude(point[1].toFixed(7));
    setHazardMapPicking(false);
    setActiveSection("reports");
    window.history.replaceState(null, "", "#reports");
    window.setTimeout(() => {
      document.getElementById("reports")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const beginHazardLocationPick = () => {
    setHazardMapPicking(true);
    setSelectionMode(null);
    setActiveSection("explore");
    window.history.replaceState(null, "", "#explore");
    window.setTimeout(() => {
      document.getElementById("map-workspace")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  useEffect(() => {
    if (!journeyRunning) return;
    const timer = window.setInterval(() => {
      setJourneyProgress((current) => {
        const next = (current ?? 0) + 0.004;
        if (next >= 1) {
          window.clearInterval(timer);
          setJourneyRunning(false);
          return 1;
        }
        return next;
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [journeyRunning]);

  const handleMapPointSelect = (point: RoutePoint) => {
    if (selectionMode === "start") {
      setStartPoint(point);
      setRouteResult(null);
      setSelectedRouteId(null);
      setJourneyProgress(null);
      setJourneyRunning(false);
      setSelectionMode("destination");
    } else if (selectionMode === "destination") {
      setDestinationPoint(point);
      setRouteResult(null);
      setSelectedRouteId(null);
      setJourneyProgress(null);
      setJourneyRunning(false);
      setSelectionMode(null);
    }
    setRouteError("");
  };

  const calculateRoute = async () => {
    if (!startPoint || !destinationPoint) return;
    setRouteLoading(true);
    setRouteError("");
    setRouteResult(null);
    setSelectedRouteId(null);
    setJourneyProgress(null);
    setJourneyRunning(false);
    try {
      const response = await fetch("http://127.0.0.1:3002/v1/routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: "wheelchair", coordinates: [startPoint, destinationPoint] }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || data?.error || `Routing failed (HTTP ${response.status})`);
      }
      const result = data as RouteApiResponse;
      setRouteResult(result);
      setSelectedRouteId(result.routes?.[0]?.routeId ?? null);
    } catch (error) {
      setRouteError(error instanceof Error ? error.message : "Unable to calculate this route.");
    } finally {
      setRouteLoading(false);
    }
  };

  const resetRoute = () => {
    setStartPoint(null);
    setDestinationPoint(null);
    setSelectionMode(null);
    setRouteResult(null);
    setSelectedRouteId(null);
    setRouteError("");
    setJourneyProgress(null);
    setJourneyRunning(false);
  };

  const formatCoordinate = (point: RoutePoint | null) =>
      point ? `${point[1].toFixed(5)}, ${point[0].toFixed(5)}` : "Not selected";

  return (
      <main className="frostline-dashboard min-h-screen">
        <div className="min-h-screen lg:flex">
          {/* Sidebar */}
          <aside className="hidden w-[258px] shrink-0 flex-col bg-[#153C52] text-white lg:flex">
            <div className="flex h-[82px] items-center gap-3 border-b border-white/10 px-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D9EFF3] text-[#153C52]">
                <Snowflake size={24} />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-[0.12em]">
                  SNOWPATH
                </h1>
                <p className="text-[10px] tracking-[0.16em] text-[#B9D2DC]">
                  ACCESSIBILITY INTELLIGENCE
                </p>
              </div>
            </div>

            <div className="px-4 pt-8">
              <p className="px-3 text-[10px] font-bold tracking-[0.18em] text-[#9CBAC8]">
                WORKSPACE
              </p>

              <nav className="mt-3 space-y-1">
                {navigation.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.href.replace(/^#/, "");

                  return (
                      <a
                          key={item.label}
                          href={item.href}
                          aria-current={isActive ? "location" : undefined}
                          className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                              isActive
                                  ? "bg-white/12 font-semibold text-white"
                                  : "text-[#C5D7DF] hover:bg-white/8 hover:text-white"
                          }`}
                      >
                        <Icon size={18} />
                        {item.label}
                        {isActive && (
                            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#8BC6A7]" />
                        )}
                      </a>
                  );
                })}
              </nav>

              <p className="mt-9 px-3 text-[10px] font-bold tracking-[0.18em] text-[#9CBAC8]">
                INFORMATION
              </p>

              <a
                  href="#data-coverage"
                  className="mt-3 flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#C5D7DF] transition hover:bg-white/8 hover:text-white"
              >
                <Layers3 size={18} />
                Data coverage
              </a>

              <a
                  href="#about"
                  className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#C5D7DF] transition hover:bg-white/8 hover:text-white"
              >
                <CircleHelp size={18} />
                About SNOWPATH
              </a>
            </div>

            <div className="mt-auto p-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2 text-[#D9EFF3]">
                  <ShieldCheck size={17} />
                  <span className="text-xs font-semibold">
                  Evidence before certainty
                </span>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#B9D2DC]">
                  Missing information never means a route is safe.
                </p>
              </div>

              <p className="px-2 pt-5 text-[10px] text-[#9CBAC8]">
                PILOT WORKSPACE · MADISON, USA
              </p>
            </div>
          </aside>

          {/* Main workspace */}
          <div className="min-w-0 flex-1">
            <header className="sticky top-0 z-20 flex h-[82px] items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur md:px-8">
              <div className="flex items-center gap-3 lg:hidden">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#153C52] text-[#D9EFF3]">
                  <Snowflake size={21} />
                </div>
                <span className="font-bold tracking-wider">SNOWPATH</span>
              </div>

              <div className="hidden max-w-md flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-[#F8FAFB] px-4 py-2.5 md:flex">
                <Search size={17} className="text-slate-400" />
                <span className="text-sm text-slate-400">
                Search locations in Madison...
              </span>
                <span className="ml-auto rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-400">
                MAP
              </span>
              </div>

              <div className="ml-auto flex items-center gap-3">
                <div className="hidden items-center gap-2 rounded-full border border-[#DCEAE6] bg-[#F2F8F5] px-3 py-2 sm:flex">
                  <span className="h-2 w-2 rounded-full bg-[#26785B]" />
                  <span className="text-xs font-semibold text-[#26785B]">
                  Pilot environment
                </span>
                </div>

                <ThemeSwitcher />

                <button
                    type="button"
                    aria-label="Help"

                    className="rounded-xl border border-slate-200 p-2.5 text-slate-500 hover:bg-slate-50"
                >
                  <CircleHelp size={18} />
                </button>

                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D9EFF3] text-sm font-bold text-[#153C52]">
                  S
                </div>
              </div>
            </header>

            <div className="mx-auto max-w-[1600px] space-y-6 p-5 md:p-8">
              {/* Page heading */}
              <section
                  id="explore"
                  className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
              >
                <div>
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-[0.15em] text-[#26785B]">
                    <MapPin size={14} />
                    MADISON, WISCONSIN · UNITED STATES
                  </div>

                  <h2 className="text-3xl font-bold tracking-tight text-[#153C52] md:text-[34px]">
                    Accessibility explorer
                  </h2>

                  <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                    Explore pedestrian geography and build a clearer picture
                    of winter accessibility conditions.
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-[#DCE7EA] bg-white px-3 py-2.5 text-xs font-medium text-slate-600">
                  <Map size={16} className="text-[#26785B]" />
                  Madison pilot area
                  <ChevronDown size={14} className="text-slate-400" />
                </div>
              </section>

              {/* Main grid */}
              <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
                {/* Map workspace */}
                <section id="map-workspace" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_3px_18px_rgba(21,60,82,0.04)]">
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="font-semibold text-[#153C52]">
                        Madison pedestrian map
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Real-world street geography · OpenStreetMap
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1.5 rounded-full bg-[#F0F7F3] px-3 py-1.5 text-[11px] font-semibold text-[#26785B]">
                      <CheckCircle2 size={13} />
                      Base map configured
                    </span>
                    </div>
                  </div>

                  <div className="bg-[#EAF1F2] p-2">
                    <MapView
                        startPoint={startPoint}
                        destinationPoint={destinationPoint}
                        selectionMode={selectionMode}
                        onMapPointSelect={handleMapPointSelect}
                        routeGeometry={selectedRoute?.geometry ?? null}
                        journeyProgress={journeyProgress}
                        hazardSelectionMode={hazardMapPicking}
                        hazardPoint={hazardPoint}
                        onHazardLocationSelect={handleHazardLocationSelect}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <p className="text-[11px] text-slate-500">
                      Map data © OpenStreetMap contributors
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Accessibility and winter hazard overlays active
                    </p>
                  </div>
                </section>

                {/* Right information column */}
                <aside className="space-y-5">
                  <ApiStatus />

                  <section
                      id="route-planning"
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_3px_18px_rgba(21,60,82,0.04)]"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-[#153C52]">
                        Plan a route
                      </h3>
                      <Route size={19} className="text-[#26785B]" />
                    </div>

                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      Choose two points inside the Madison pilot area to calculate a wheelchair-accessible network route.
                    </p>

                    <div className="mt-5 space-y-3">
                      <div className="rounded-xl border border-slate-200 bg-[#F9FBFB] p-3">
                        <p className="text-[10px] font-bold tracking-wider text-slate-400">
                          STARTING POINT
                        </p>
                        <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                          <MapPin size={16} className="shrink-0 text-[#26785B]" />
                          <span className="min-w-0 break-all">{formatCoordinate(startPoint)}</span>
                        </div>
                        <button type="button" onClick={() => setSelectionMode("start")} className="mt-3 w-full rounded-lg border border-[#CFE1DA] px-3 py-2 text-xs font-semibold text-[#26785B] hover:bg-[#F0F7F3]">
                          Select starting point on map
                        </button>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-[#F9FBFB] p-3">
                        <p className="text-[10px] font-bold tracking-wider text-slate-400">
                          DESTINATION
                        </p>
                        <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                          <Flag size={16} className="shrink-0 text-[#B75D35]" />
                          <span className="min-w-0 break-all">{formatCoordinate(destinationPoint)}</span>
                        </div>
                        <button type="button" onClick={() => setSelectionMode("destination")} className="mt-3 w-full rounded-lg border border-[#EBD9C8] px-3 py-2 text-xs font-semibold text-[#A65B2B] hover:bg-[#FFF8ED]">
                          Select destination on map
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex items-start gap-2 rounded-xl bg-[#FFF8ED] p-3">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#B75D35]" />
                      <p className="text-xs leading-5 text-[#87552A]">
                        {selectionMode ? `Click anywhere inside the Madison pilot boundary to choose the ${selectionMode === "start" ? "starting point" : "destination"}.` : "Route calculations use mapped wheelchair network attributes, not live proof of sidewalk conditions."}
                      </p>
                    </div>

                    {routeError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs leading-5 text-red-700">{routeError}</p>}

                    <button
                        type="button"
                        onClick={calculateRoute}
                        disabled={!startPoint || !destinationPoint || routeLoading}
                        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#153C52] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#20536D] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Navigation size={16} />
                      {routeLoading ? "Calculating route..." : "Calculate wheelchair route"}
                    </button>

                    {(startPoint || destinationPoint || routeResult) && (
                        <button type="button" onClick={resetRoute} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                          Clear route selection
                        </button>
                    )}

                    {routeResult && routeResult.routes.length > 0 && (
                        <div className="mt-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-[#153C52]">Returned wheelchair routes</p>
                            <span className="rounded-full bg-[#F0F7F3] px-2 py-1 text-[10px] font-semibold text-[#26785B]">{routeResult.routeCount} returned</span>
                          </div>
                          {routeResult.routes.map((route) => {
                            const isSelected = route.routeId === selectedRoute?.routeId;
                            return (
                                <button key={route.routeId} type="button" onClick={() => { setSelectedRouteId(route.routeId); setJourneyProgress(null); setJourneyRunning(false); }}
                                        aria-pressed={isSelected}
                                        className={`w-full rounded-xl border p-3 text-left transition ${isSelected ? "border-[#26785B] bg-[#F0F7F3] ring-1 ring-[#26785B]/20" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-semibold text-[#153C52]">{route.label || `Route ${route.routeNumber}`}</span>
                                    <span className="text-[10px] font-semibold text-[#26785B]">{isSelected ? "Selected" : "View route"}</span>
                                  </div>
                                  <div className="mt-2 grid grid-cols-2 gap-3">
                                    <div><p className="text-[10px] uppercase tracking-wide text-slate-500">Distance</p><p className="text-base font-bold text-[#153C52]">{(route.distanceMeters / 1000).toFixed(2)} km</p></div>
                                    <div><p className="text-[10px] uppercase tracking-wide text-slate-500">Estimated time</p><p className="text-base font-bold text-[#153C52]">{Math.round(route.durationSeconds / 60)} min</p></div>
                                  </div>
                                  {route.evidence && <p className="mt-2 text-[11px] text-slate-600">{route.evidence.accessibility.nearbyObservationCount} nearby accessibility observations · {route.evidence.winterHazards.nearbyActiveReportCount} nearby active winter reports</p>}
                                </button>
                            );
                          })}
                          {routeResult.routeCount < (routeResult.requestedRouteCount ?? 1) && <p className="rounded-lg bg-[#FFF8ED] p-3 text-[11px] leading-5 text-[#87552A]">The routing provider returned {routeResult.routeCount} of {routeResult.requestedRouteCount ?? routeResult.routeCount} requested routes for these points. SNOWPATH will not invent missing alternatives.</p>}
                        </div>
                    )}

                    {selectedRoute && (
                        <div className="mt-3 rounded-xl border border-[#CFE1DA] bg-[#F3F8F5] p-4">
                          <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-[#153C52]">Selected route evidence</p><span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-[#26785B]">Live API</span></div>
                          {selectedRoute.evidence ? (
                              <>
                                <div className="mt-3 grid grid-cols-2 gap-3">
                                  <div><p className="text-[10px] uppercase tracking-wide text-slate-500">Accessibility observations</p><p className="mt-1 text-lg font-bold text-[#153C52]">{selectedRoute.evidence.accessibility.nearbyObservationCount}</p><p className="text-[10px] text-slate-500">within 35 m of route</p></div>
                                  <div><p className="text-[10px] uppercase tracking-wide text-slate-500">Active winter reports</p><p className="mt-1 text-lg font-bold text-[#153C52]">{selectedRoute.evidence.winterHazards.nearbyActiveReportCount}</p><p className="text-[10px] text-slate-500">within 35 m of route</p></div>
                                </div>
                                <div className="mt-3 rounded-lg bg-white p-3 text-[11px] leading-5 text-slate-600"><strong>Evidence availability:</strong> Accessibility {selectedRoute.evidence.accessibility.status.toLowerCase()} · Winter reports {selectedRoute.evidence.winterHazards.status.toLowerCase()}.</div>
                                <p className="mt-3 text-[11px] leading-5 text-slate-600">{selectedRoute.evidence.coverage.interpretation}</p>
                                <p className="mt-2 text-[11px] leading-5 text-slate-600">{selectedRoute.evidence.winterHazards.note}</p>
                              </>
                          ) : <p className="mt-3 text-xs text-slate-600">Route evidence is not available for this response.</p>}
                          <p className="mt-3 text-[11px] leading-5 text-slate-600">{routeResult?.disclaimer}</p>
                          <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
                            <div className="flex items-center justify-between gap-2"><strong className="text-xs text-[#153C52]">Journey preview</strong><span className="text-[10px] font-semibold text-[#A65B2B]">SIMULATED · NOT GPS</span></div>
                            <p className="mt-1 text-[11px] leading-5 text-slate-500">Animate a demo marker along this route. It does not represent a real person or live location.</p>
                            {journeyProgress == null || journeyProgress >= 1 ? (
                                <button type="button" onClick={() => { setJourneyProgress(0); setJourneyRunning(true); }} className="mt-3 w-full rounded-lg bg-[#153C52] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#20536D]">Start simulated journey</button>
                            ) : (
                                <div className="mt-3 flex gap-2"><button type="button" onClick={() => setJourneyRunning((running) => !running)} className="flex-1 rounded-lg bg-[#153C52] px-3 py-2.5 text-xs font-semibold text-white">{journeyRunning ? "Pause" : "Resume"}</button><button type="button" onClick={() => { setJourneyRunning(false); setJourneyProgress(null); }} className="rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-600">Stop</button></div>
                            )}
                            {journeyProgress != null && <div className="mt-3"><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#26785B] transition-all" style={{ width: `${Math.round(journeyProgress * 100)}%` }} /></div><p className="mt-1 text-right text-[10px] text-slate-500">{Math.round(journeyProgress * 100)}% of simulated route</p></div>}
                          </div>
                        </div>
                    )}
                  </section>

                  <DataCoverage
                    routeInfo={routeResult ? {
                      provider: routeResult.provider,
                      routeCount: routeResult.routeCount,
                    } : null}
                  />
                </aside>
              </div>

              {/* Community hazard reports workspace */}
              <section id="reports" className="scroll-mt-28 space-y-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[var(--success)]">
                      <Flag size={14} />
                      COMMUNITY OBSERVATIONS
                    </div>
                    <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] md:text-3xl">
                      Winter hazard reports
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
                      Submit and review community observations of snow, ice and access barriers in the Madison pilot area.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadHazardReports()}
                    disabled={hazardsLoading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] shadow-sm hover:border-[var(--accent)] disabled:cursor-not-allowed"
                  >
                    <RefreshCw size={14} className={hazardsLoading ? "animate-spin" : ""} />
                    {hazardsLoading ? "Refreshing..." : "Refresh reports"}
                  </button>
                </div>

                <div className="grid gap-5 xl:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.15fr)]">
                  <form
                    onSubmit={submitHazardReport}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                        <Snowflake size={18} />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">Submit an observation</h3>
                        <p className="text-xs text-[var(--text-muted)]">Community report · not independently verified</p>
                      </div>
                    </div>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                        Hazard type
                        <select
                          value={hazardType}
                          onChange={(event) => setHazardType(event.target.value as HazardType)}
                          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        >
                          <option value="SNOW_COVER">Snow cover</option>
                          <option value="ICE">Ice</option>
                          <option value="SLUSH">Slush</option>
                          <option value="SNOWBANK">Snowbank</option>
                          <option value="BLOCKED_CURB_RAMP">Blocked curb ramp</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </label>
                      <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                        Severity
                        <select
                          value={hazardSeverity}
                          onChange={(event) => setHazardSeverity(event.target.value)}
                          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        >
                          <option value="LOW">Low</option>
                          <option value="MEDIUM">Medium</option>
                          <option value="HIGH">High</option>
                        </select>
                      </label>
                    </div>

                    <div className="mt-4">
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">Observation location</p>
                      <p className="mt-1 text-[11px] leading-5 text-[var(--text-muted)]">
                        Select a point on the map in the route planner and copy its displayed coordinates here. Only points inside the Madison pilot boundary are accepted.
                      </p>
                      <button
                        type="button"
                        onClick={beginHazardLocationPick}
                        className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                      >
                        <MapPin size={14} />
                        {hazardPoint ? "Choose a different map location" : "Pick location on map"}
                      </button>
                      {hazardMapPicking && (
                        <p role="status" className="mt-2 rounded-lg bg-[var(--accent-soft)] p-2.5 text-xs font-medium text-[var(--accent)]">
                          Map selection is active. Click inside the Madison pilot area to place the report.
                        </p>
                      )}
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <label className="text-xs font-medium text-[var(--text-secondary)]">
                          Latitude
                          <input
                            type="number"
                            step="any"
                            min="43.12942069"
                            max="43.14927731"
                            required
                            value={hazardLatitude}
                            onChange={(event) => setHazardLatitude(event.target.value)}
                            placeholder="43.1393"
                            className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                          />
                        </label>
                        <label className="text-xs font-medium text-[var(--text-secondary)]">
                          Longitude
                          <input
                            type="number"
                            step="any"
                            min="-89.39688018"
                            max="-89.35386021"
                            required
                            value={hazardLongitude}
                            onChange={(event) => setHazardLongitude(event.target.value)}
                            placeholder="-89.3754"
                            className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                          />
                        </label>
                      </div>
                    </div>

                    <label className="mt-4 block text-xs font-semibold text-[var(--text-secondary)]">
                      Description
                      <textarea
                        required
                        maxLength={500}
                        rows={4}
                        value={hazardDescription}
                        onChange={(event) => setHazardDescription(event.target.value)}
                        placeholder="Describe what you observed, such as ice covering a curb ramp..."
                        className="mt-2 w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-3 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                      />
                      <span className="mt-1 block text-right text-[10px] font-normal text-[var(--text-muted)]">
                        {hazardDescription.length}/500 characters
                      </span>
                    </label>

                    {hazardsError && (
                      <p role="alert" className="mt-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs leading-5 text-[var(--danger)]">
                        {hazardsError}
                      </p>
                    )}
                    {hazardsSuccess && (
                      <p role="status" className="mt-3 rounded-xl border border-[var(--success)]/30 bg-[var(--success-soft)] p-3 text-xs leading-5 text-[var(--success)]">
                        {hazardsSuccess} The report is marked UNVERIFIED until independently confirmed.
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={hazardSubmitting}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--accent-foreground)] shadow-sm transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send size={15} />
                      {hazardSubmitting ? "Submitting report..." : "Submit community report"}
                    </button>
                    <p className="mt-3 text-[11px] leading-5 text-[var(--text-muted)]">
                      Submission time is recorded automatically. Reports are community observations, not proof of current conditions.
                    </p>
                  </form>

                  <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]" aria-label="Hazard report history">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">Report history</h3>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          {hazardReports.length} {hazardReports.length === 1 ? "community report" : "community reports"} returned by the API
                        </p>
                      </div>
                      <label className="text-xs font-semibold text-[var(--text-secondary)]">
                        Filter by type
                        <select
                          value={hazardFilter}
                          onChange={(event) => setHazardFilter(event.target.value)}
                          className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        >
                          <option value="ALL">All types</option>
                          <option value="SNOW_COVER">Snow cover</option>
                          <option value="ICE">Ice</option>
                          <option value="SLUSH">Slush</option>
                          <option value="SNOWBANK">Snowbank</option>
                          <option value="BLOCKED_CURB_RAMP">Blocked curb ramp</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </label>
                    </div>

                    {hazardsLoading && hazardReports.length === 0 && (
                      <p className="mt-6 rounded-xl bg-[var(--surface-secondary)] p-4 text-sm text-[var(--text-secondary)]">Loading community reports...</p>
                    )}
                    {!hazardsLoading && hazardsError && hazardReports.length === 0 && (
                      <div className="mt-6 rounded-xl bg-[var(--danger-soft)] p-4 text-sm text-[var(--danger)]">
                        Reports could not be loaded. Use Refresh reports to try again.
                      </div>
                    )}
                    {!hazardsLoading && !hazardsError && visibleHazardReports.length === 0 && (
                      <div className="mt-6 rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center">
                        <Flag size={22} className="mx-auto text-[var(--text-muted)]" />
                        <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">No reports in this view</p>
                        <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">There are no reports matching this filter in the returned Madison pilot dataset.</p>
                      </div>
                    )}

                    <div className="mt-4 max-h-[620px] space-y-3 overflow-y-auto pr-1">
                      {visibleHazardReports.map((report) => (
                        <article key={report.reportId} className="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-[var(--text-primary)]">{report.type.replace(/_/g, " ")}</p>
                              <p className="mt-1 text-[11px] text-[var(--text-muted)]">Observed {formatHazardDate(report.observedAt)}</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <span className="rounded-full bg-[var(--warning-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--warning)]">{report.severity}</span>
                              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--accent)]">{report.status}</span>
                            </div>
                          </div>
                          <p className="mt-3 text-xs leading-5 text-[var(--text-secondary)]">{report.description || "No description provided."}</p>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[10px] text-[var(--text-muted)]">
                            <span>{report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}</span>
                            <span>Verification: {report.verificationStatus || "UNVERIFIED"}</span>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                </div>
              </section>

              {/* Community route feedback workspace */}
              <section id="feedback" className="scroll-mt-28 space-y-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[var(--success)]">
                      <MessageSquare size={14} />
                      COMMUNITY ROUTE EXPERIENCES
                    </div>
                    <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] md:text-3xl">
                      Route feedback
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
                      Share whether a route was passable, partially blocked or affected by an accessibility issue. Feedback is stored as an unverified community observation.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadRouteFeedback()}
                    disabled={feedbackLoading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] shadow-sm hover:border-[var(--accent)] disabled:cursor-not-allowed"
                  >
                    <RefreshCw size={14} className={feedbackLoading ? "animate-spin" : ""} />
                    {feedbackLoading ? "Refreshing..." : "Refresh feedback"}
                  </button>
                </div>

                <div className="grid gap-5 xl:grid-cols-[minmax(300px,0.85fr)_minmax(0,1.15fr)]">
                  <form
                    onSubmit={submitRouteFeedback}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                        <Route size={18} />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">Share a route experience</h3>
                        <p className="text-xs text-[var(--text-muted)]">Community feedback · not independently verified</p>
                      </div>
                    </div>

                    <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
                      <p className="text-[10px] font-bold tracking-[0.12em] text-[var(--text-muted)]">ROUTE CONTEXT</p>
                      {selectedRoute ? (
                        <>
                          <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{selectedRoute.label || `Route ${selectedRoute.routeNumber}`}</p>
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">{(selectedRoute.distanceMeters / 1000).toFixed(2)} km · {Math.round(selectedRoute.durationSeconds / 60)} min estimate</p>
                          <p className="mt-2 text-[10px] text-[var(--success)]">This feedback will be linked to the currently selected route.</p>
                        </>
                      ) : (
                        <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">No calculated route is selected. You can still share general feedback for the Madison pilot area; it will not be linked to a specific route.</p>
                      )}
                    </div>

                    <label className="mt-4 block text-xs font-semibold text-[var(--text-secondary)]">
                      Route experience
                      <select
                        value={feedbackType}
                        onChange={(event) => setFeedbackType(event.target.value as RouteFeedbackType)}
                        className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      >
                        <option value="PASSABLE">Route was passable</option>
                        <option value="PARTIALLY_BLOCKED">Partially blocked</option>
                        <option value="BLOCKED">Route was blocked</option>
                        <option value="ACCESSIBILITY_ISSUE">Accessibility issue encountered</option>
                        <option value="OTHER">Other experience</option>
                      </select>
                    </label>

                    <label className="mt-4 block text-xs font-semibold text-[var(--text-secondary)]">
                      What did you experience?
                      <textarea
                        required
                        minLength={5}
                        maxLength={500}
                        rows={5}
                        value={feedbackComment}
                        onChange={(event) => setFeedbackComment(event.target.value)}
                        placeholder="For example: the curb ramp was partly covered by packed snow near the crossing..."
                        className="mt-2 w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-3 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
                      />
                      <span className="mt-1 block text-right text-[10px] font-normal text-[var(--text-muted)]">
                        {feedbackComment.length}/500 characters
                      </span>
                    </label>

                    {feedbackError && (
                      <p role="alert" className="mt-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs leading-5 text-[var(--danger)]">
                        {feedbackError}
                      </p>
                    )}
                    {feedbackSuccess && (
                      <p role="status" className="mt-3 rounded-xl border border-[var(--success)]/30 bg-[var(--success-soft)] p-3 text-xs leading-5 text-[var(--success)]">
                        {feedbackSuccess} This remains UNVERIFIED until independently confirmed.
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={feedbackSubmitting}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--accent-foreground)] shadow-sm transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send size={15} />
                      {feedbackSubmitting ? "Submitting feedback..." : "Submit route feedback"}
                    </button>
                    <p className="mt-3 text-[11px] leading-5 text-[var(--text-muted)]">
                      Feedback records an individual's experience at a point in time. It does not establish current conditions or guarantee route accessibility.
                    </p>
                  </form>

                  <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)]" aria-label="Route feedback history">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--text-primary)]">Feedback history</h3>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          {routeFeedbackRecords.length} {routeFeedbackRecords.length === 1 ? "community entry" : "community entries"} returned by the API
                        </p>
                      </div>
                      <label className="text-xs font-semibold text-[var(--text-secondary)]">
                        Filter by experience
                        <select
                          value={feedbackFilter}
                          onChange={(event) => setFeedbackFilter(event.target.value)}
                          className="ml-2 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                        >
                          <option value="ALL">All experiences</option>
                          <option value="PASSABLE">Passable</option>
                          <option value="PARTIALLY_BLOCKED">Partially blocked</option>
                          <option value="BLOCKED">Blocked</option>
                          <option value="ACCESSIBILITY_ISSUE">Accessibility issue</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </label>
                    </div>

                    {feedbackLoading && routeFeedbackRecords.length === 0 && (
                      <p className="mt-6 rounded-xl bg-[var(--surface-secondary)] p-4 text-sm text-[var(--text-secondary)]">Loading community feedback...</p>
                    )}
                    {!feedbackLoading && feedbackError && routeFeedbackRecords.length === 0 && (
                      <div className="mt-6 rounded-xl bg-[var(--danger-soft)] p-4 text-sm text-[var(--danger)]">Feedback could not be loaded. Use Refresh feedback to try again.</div>
                    )}
                    {!feedbackLoading && !feedbackError && visibleRouteFeedback.length === 0 && (
                      <div className="mt-6 rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center">
                        <MessageSquare size={22} className="mx-auto text-[var(--text-muted)]" />
                        <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">No feedback in this view</p>
                        <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Community route experiences matching this filter will appear here.</p>
                      </div>
                    )}

                    <div className="mt-4 max-h-[620px] space-y-3 overflow-y-auto pr-1">
                      {visibleRouteFeedback.map((record) => (
                        <article key={record.feedbackId} className="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-[var(--text-primary)]">{record.feedbackType.replace(/_/g, " ")}</p>
                              <p className="mt-1 text-[11px] text-[var(--text-muted)]">Submitted {formatFeedbackDate(record.createdAt)}</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--accent)]">{record.status}</span>
                              <span className="rounded-full bg-[var(--warning-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--warning)]">{record.verificationStatus}</span>
                            </div>
                          </div>
                          <p className="mt-3 text-xs leading-5 text-[var(--text-secondary)]">{record.comment}</p>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[10px] text-[var(--text-muted)]">
                            <span>{record.routeLabel ? `Linked route: ${record.routeLabel}` : "General Madison pilot feedback"}</span>
                            <span>Source: {record.source}</span>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                </div>
              </section>

              {/* Trust and transparency */}
              <section
                  id="about"
                  className="flex flex-col gap-3 rounded-2xl border border-[#D7E6E6] bg-[#EDF5F4] p-5 sm:flex-row sm:items-center"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#26785B]">
                  <ShieldCheck size={21} />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-[#153C52]">
                    Evidence before certainty
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Missing reports do not mean a sidewalk is clear.
                    SNOWPATH will communicate data freshness, coverage and
                    uncertainty instead of guaranteeing route safety.
                  </p>
                </div>

                <a
                    href="#data-coverage"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#26785B] hover:underline"
                >
                  View data coverage
                  <ArrowUpRight size={14} />
                </a>
              </section>

              <footer className="flex flex-col justify-between gap-2 pb-4 text-[11px] text-slate-400 sm:flex-row">
                <span>SNOWPATH · Winter-aware accessibility intelligence</span>
                <span>Madison pilot · Live local integrations</span>
              </footer>
            </div>
          </div>
        </div>
      </main>
  );
}
