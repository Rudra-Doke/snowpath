
"use client";

import { useEffect, useRef, useState } from "react";
import type {
    LayerGroup,
    Map as LeafletMap,
    TileLayer,
} from "leaflet";

import { useTheme } from "@/components/ThemeProvider";
import { API_BASE } from "@/lib/api";

export type RoutePoint = [number, number]; // [longitude, latitude]

export interface RouteGeometry {
    type: string;
    coordinates: number[][];
}

interface MapViewProps {
    startPoint: RoutePoint | null;
    destinationPoint: RoutePoint | null;
    selectionMode: "start" | "destination" | null;
    onMapPointSelect: (point: RoutePoint) => void;
    routeGeometry: RouteGeometry | null;
    journeyProgress?: number | null;
    journeyRunning?: boolean;
    hazardSelectionMode?: boolean;
    hazardPoint?: RoutePoint | null;
    onHazardLocationSelect?: (point: RoutePoint) => void;
}

interface AccessibilityFeature {
    id: number | string | null;
    type: string | null;
    severity: number | string | null;
    clusterSize: number | null;
    agreeCount: number | null;
    disagreeCount: number | null;
    unsureCount: number | null;
    labelDate: string | null;
    imageCaptureDate: string | null;
    streetEdgeId: number | string | null;
    latitude: number;
    longitude: number;
}

interface AccessibilityResponse {
    source: string;
    city: string;
    recordCount: number;
    retrievedAt: string;
    features: AccessibilityFeature[];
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

interface HazardResponse {
    source: string;
    city: string;
    recordCount: number;
    retrievedAt: string;
    features: HazardReport[];
}


const MADISON_BOUNDS = {
    south: 43.12942069,
    west: -89.39688018,
    north: 43.14927731,
    east: -89.35386021,
};

/* =========================================================
   MAP THEME CONFIGURATION
   ========================================================= */

const CARTO_ATTRIBUTION =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
    '&copy; <a href="https://carto.com/attributions/">CARTO</a>';

const OSM_ATTRIBUTION =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function getCartoTileUrl(theme: "light" | "dark", apiKey: string) {
    const style = theme === "dark" ? "dark_all" : "light_all";

    return (
        `https://basemaps.cartocdn.com/rastertiles/${style}/` +
        `{z}/{x}/{y}.png?key=${apiKey}`
    );
}

const CATEGORY_STYLES: Record<
    string,
    { label: string; color: string }
> = {
    CurbRamp: { label: "Curb ramp", color: "#26785B" },
    Crosswalk: { label: "Crosswalk", color: "#2563EB" },
    NoSidewalk: { label: "No sidewalk", color: "#B45309" },
    SurfaceProblem: { label: "Surface problem", color: "#9333EA" },
    Obstacle: { label: "Obstacle", color: "#DC2626" },
    NoCurbRamp: { label: "No curb ramp", color: "#BE123C" },
    Signal: { label: "Signal", color: "#0F766E" },
    Occlusion: { label: "Occlusion", color: "#64748B" },
};

const HAZARD_STYLES: Record<
    string,
    { label: string; color: string; symbol: string }
> = {
    ICE: { label: "Ice", color: "#2563EB", symbol: "❄" },
    SNOW_COVER: { label: "Snow cover", color: "#64748B", symbol: "❄" },
    SLUSH: { label: "Slush", color: "#0F766E", symbol: "≈" },
    SNOWBANK: { label: "Snowbank", color: "#B45309", symbol: "▲" },
    BLOCKED_CURB_RAMP: {
        label: "Blocked curb ramp",
        color: "#DC2626",
        symbol: "!",
    },
    OTHER: { label: "Other hazard", color: "#7C3AED", symbol: "!" },
};

function getCategory(type: string | null) {
    if (type && CATEGORY_STYLES[type]) {
        return CATEGORY_STYLES[type];
    }

    return {
        label: type || "Unclassified observation",
        color: "#64748B",
    };
}

function formatDate(value: string | null | undefined) {
    if (!value) return "Not provided";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleString();
}

function isValidMadisonLocation(latitude: number, longitude: number) {
    return (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= MADISON_BOUNDS.south &&
        latitude <= MADISON_BOUNDS.north &&
        longitude >= MADISON_BOUNDS.west &&
        longitude <= MADISON_BOUNDS.east
    );
}

/* =========================================================
   POPUPS
   ========================================================= */

function createPopup(feature: AccessibilityFeature): HTMLElement {
    const container = document.createElement("div");

    container.style.minWidth = "190px";
    container.style.fontFamily = "Arial, sans-serif";
    container.style.color = "var(--text-primary)";

    const heading = document.createElement("strong");
    heading.textContent = getCategory(feature.type).label;
    heading.style.fontSize = "15px";
    heading.style.color = "var(--text-primary)";
    container.appendChild(heading);

    const addRow = (label: string, value: string) => {
        const row = document.createElement("p");
        row.style.margin = "7px 0 0";
        row.style.fontSize = "12px";
        row.style.color = "var(--text-secondary)";

        const labelElement = document.createElement("strong");
        labelElement.textContent = `${label}: `;
        labelElement.style.color = "var(--text-primary)";

        row.append(labelElement, document.createTextNode(value));
        container.appendChild(row);
    };

    addRow("Source", "Project Sidewalk");
    addRow("Feature type", feature.type || "Unknown");

    addRow(
        "Project Sidewalk severity",
        feature.severity == null
            ? "Not provided"
            : String(feature.severity)
    );

    addRow("Cluster size", String(feature.clusterSize ?? "Not provided"));
    addRow("Agreement count", String(feature.agreeCount ?? 0));
    addRow("Observation date", formatDate(feature.labelDate));
    addRow("Image capture date", formatDate(feature.imageCaptureDate));
    addRow("Latitude", feature.latitude.toFixed(6));
    addRow("Longitude", feature.longitude.toFixed(6));

    if (feature.streetEdgeId != null) {
        addRow("Street edge ID", String(feature.streetEdgeId));
    }

    const note = document.createElement("p");
    note.textContent =
        "Historical accessibility observation. This does not establish current winter conditions.";

    note.style.fontSize = "11px";
    note.style.lineHeight = "1.5";
    note.style.color = "var(--text-muted)";
    note.style.marginTop = "10px";

    container.appendChild(note);

    return container;
}

function createHazardPopup(report: HazardReport): HTMLElement {
    const container = document.createElement("div");

    container.style.minWidth = "205px";
    container.style.fontFamily = "Arial, sans-serif";
    container.style.color = "var(--text-primary)";

    const style = HAZARD_STYLES[report.type] || HAZARD_STYLES.OTHER;

    const heading = document.createElement("strong");
    heading.textContent = `Winter hazard: ${style.label}`;
    heading.style.fontSize = "15px";
    heading.style.color = style.color;

    container.appendChild(heading);

    const addRow = (label: string, value: string) => {
        const row = document.createElement("p");

        row.style.margin = "7px 0 0";
        row.style.fontSize = "12px";
        row.style.color = "var(--text-secondary)";

        const labelElement = document.createElement("strong");
        labelElement.textContent = `${label}: `;
        labelElement.style.color = "var(--text-primary)";

        row.append(labelElement, document.createTextNode(value));
        container.appendChild(row);
    };

    addRow("Severity", report.severity || "Not provided");
    addRow("Status", report.status || "Unknown");

    addRow(
        "Verification",
        report.verificationStatus || "Not provided"
    );

    addRow("Observed", formatDate(report.observedAt));
    addRow("Reported", formatDate(report.createdAt));
    addRow("Description", report.description || "No description");
    addRow("Source", report.source || "Unknown");
    addRow("Latitude", report.latitude.toFixed(6));
    addRow("Longitude", report.longitude.toFixed(6));

    const note = document.createElement("p");

    note.textContent =
        "Community-submitted observation. Its presence does not independently confirm current conditions or establish route safety.";

    note.style.fontSize = "11px";
    note.style.lineHeight = "1.5";
    note.style.color = "var(--text-muted)";
    note.style.marginTop = "10px";

    container.appendChild(note);

    return container;
}

/* =========================================================
   MAP COMPONENT
   ========================================================= */

export default function MapView({
                                    startPoint,
                                    destinationPoint,
                                    selectionMode,
                                    onMapPointSelect,
                                    routeGeometry,
                                    journeyProgress = null,
                                    journeyRunning = false,
                                    hazardSelectionMode = false,
                                    hazardPoint = null,
                                    onHazardLocationSelect,
                                }: MapViewProps) {
    const { theme } = useTheme();

    const mapElement = useRef<HTMLDivElement>(null);
    const mapRef = useRef<LeafletMap | null>(null);

    const baseLayerRef = useRef<TileLayer | null>(null);

    const categoryLayers = useRef<Map<string, LayerGroup>>(new Map());

    const hazardLayer = useRef<LayerGroup | null>(null);
    const routeLayer = useRef<LayerGroup | null>(null);
    const routeFlowLayer = useRef<LayerGroup | null>(null);
    const journeyLayer = useRef<LayerGroup | null>(null);
    const selectionLayer = useRef<LayerGroup | null>(null);

    const selectionModeRef = useRef(selectionMode);
    const onMapPointSelectRef = useRef(onMapPointSelect);
    const hazardSelectionModeRef = useRef(hazardSelectionMode);
    const onHazardLocationSelectRef = useRef(onHazardLocationSelect);

    selectionModeRef.current = selectionMode;
    onMapPointSelectRef.current = onMapPointSelect;
    hazardSelectionModeRef.current = hazardSelectionMode;
    onHazardLocationSelectRef.current = onHazardLocationSelect;

    const [systemPrefersDark, setSystemPrefersDark] = useState(false);

    const [features, setFeatures] = useState<AccessibilityFeature[]>([]);
    const [recordCount, setRecordCount] = useState<number | null>(null);

    const [hazards, setHazards] = useState<HazardReport[]>([]);

    const [hazardStatus, setHazardStatus] = useState(
        "Loading winter hazard reports..."
    );

    const [showHazards, setShowHazards] = useState(true);

    const [selectedCategories, setSelectedCategories] = useState<string[]>(
        []
    );

    const [layersReady, setLayersReady] = useState(false);

    const [dataStatus, setDataStatus] = useState(
        "Loading accessibility data..."
    );

    const [errorMessage, setErrorMessage] = useState("");

    /*
     * Resolve the actual appearance.
     * System mode follows the operating-system preference.
     */

    useEffect(() => {
        const media = window.matchMedia("(prefers-color-scheme: dark)");

        const update = () => {
            setSystemPrefersDark(media.matches);
        };

        update();

        media.addEventListener("change", update);

        return () => {
            media.removeEventListener("change", update);
        };
    }, []);

    const resolvedMapTheme: "light" | "dark" =
        theme === "system"
            ? systemPrefersDark
                ? "dark"
                : "light"
            : theme;

    const resolvedMapThemeRef = useRef<"light" | "dark">(
        resolvedMapTheme
    );

    resolvedMapThemeRef.current = resolvedMapTheme;

    const categoryCounts: Record<string, number> = {};

    features.forEach((feature) => {
        const category = feature.type || "Unknown";

        categoryCounts[category] =
            (categoryCounts[category] || 0) + 1;
    });

    const availableCategories = Object.keys(categoryCounts).sort();

    const visibleCount = features.filter((feature) =>
        selectedCategories.includes(feature.type || "Unknown")
    ).length;

    /* =====================================================
       INITIALIZE MAP AND DATA SOURCES
       ===================================================== */

    useEffect(() => {
        let cancelled = false;

        const controller = new AbortController();

        async function initializeMap() {
            const L = await import("leaflet");

            if (cancelled || !mapElement.current) return;

            const map = L.map(mapElement.current, {
                center: [43.14, -89.375],
                zoom: 15,
                scrollWheelZoom: true,
            });

            mapRef.current = map;

            map.on("click", (event) => {
                const point: RoutePoint = [
                    event.latlng.lng,
                    event.latlng.lat,
                ];

                if (!isValidMadisonLocation(point[1], point[0])) {
                    return;
                }

                // A hazard-location pick takes priority over route selection.
                if (hazardSelectionModeRef.current) {
                    onHazardLocationSelectRef.current?.(point);
                    return;
                }

                const mode = selectionModeRef.current;
                if (!mode) return;

                onMapPointSelectRef.current(point);
            });

            /*
             * CARTO basemap.
             * Falls back to OpenStreetMap if the key is missing.
             */

            const cartoKey =
                process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();

            let initialBaseLayer: TileLayer;

            if (cartoKey) {
                const initialStyle =
                    resolvedMapThemeRef.current === "dark"
                        ? "dark"
                        : "light";

                initialBaseLayer = L.tileLayer(
                    getCartoTileUrl(initialStyle, cartoKey),
                    {
                        attribution: CARTO_ATTRIBUTION,
                        maxZoom: 20,
                        maxNativeZoom: 20,
                        crossOrigin: true,
                    }
                );
            } else {
                console.warn(
                    "CARTO API key is missing. Using OpenStreetMap fallback."
                );

                initialBaseLayer = L.tileLayer(
                    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
                    {
                        attribution: OSM_ATTRIBUTION,
                        maxZoom: 19,
                    }
                );
            }

            initialBaseLayer.addTo(map);
            baseLayerRef.current = initialBaseLayer;

            /* ---------------------------------------------
               PROJECT SIDEWALK ACCESSIBILITY OBSERVATIONS
               --------------------------------------------- */

            try {
                const response = await fetch(
                    `${API_BASE}/accessibility`,
                    {
                        method: "GET",
                        cache: "no-store",
                        signal: controller.signal,
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        `Accessibility API returned HTTP ${response.status}`
                    );
                }

                const data: AccessibilityResponse =
                    await response.json();

                if (cancelled || !mapRef.current) return;

                if (!Array.isArray(data.features)) {
                    throw new Error(
                        "Invalid accessibility data format"
                    );
                }

                const validFeatures = data.features.filter((feature) => {
                    const lat = Number(feature.latitude);
                    const lng = Number(feature.longitude);

                    return (
                        Number.isFinite(lat) &&
                        Number.isFinite(lng) &&
                        lat >= -90 &&
                        lat <= 90 &&
                        lng >= -180 &&
                        lng <= 180
                    );
                });

                const newLayers = new Map<string, LayerGroup>();

                validFeatures.forEach((feature) => {
                    const category = feature.type || "Unknown";
                    const style = getCategory(feature.type);

                    let layer = newLayers.get(category);

                    if (!layer) {
                        layer = L.layerGroup();
                        newLayers.set(category, layer);
                    }

                    L.circleMarker(
                        [feature.latitude, feature.longitude],
                        {
                            radius: 7,
                            color: style.color,
                            fillColor: style.color,
                            fillOpacity: 0.8,
                            weight: 1.5,
                        }
                    )
                        .bindPopup(createPopup(feature))
                        .addTo(layer);
                });

                categoryLayers.current = newLayers;

                newLayers.forEach((layer) => {
                    layer.addTo(map);
                });

                setFeatures(validFeatures);
                setRecordCount(data.recordCount);

                setSelectedCategories([
                    ...new Set(
                        validFeatures.map(
                            (feature) => feature.type || "Unknown"
                        )
                    ),
                ]);

                setDataStatus("Project Sidewalk data loaded");
                setErrorMessage("");
                setLayersReady(true);

                if (validFeatures.length > 0) {
                    map.fitBounds(
                        [
                            [43.12942068821124, -89.39688017770287],
                            [43.149277310273355, -89.35386020864034],
                        ],
                        { padding: [30, 30] }
                    );
                }
            } catch (error) {
                if (
                    !cancelled &&
                    !(error instanceof Error &&
                        error.name === "AbortError")
                ) {
                    console.error(
                        "Accessibility loading failed:",
                        error
                    );

                    setDataStatus("Accessibility data unavailable");

                    setErrorMessage(
                        error instanceof Error
                            ? error.message
                            : "Unknown API error"
                    );
                }
            }

            /* ---------------------------------------------
               WINTER HAZARD REPORTS
               --------------------------------------------- */

            try {
                const response = await fetch(
                    `${API_BASE}/hazards`,
                    {
                        method: "GET",
                        cache: "no-store",
                        signal: controller.signal,
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        `Hazard API returned HTTP ${response.status}`
                    );
                }

                const data: HazardResponse = await response.json();

                if (cancelled || !mapRef.current) return;

                if (!Array.isArray(data.features)) {
                    throw new Error("Invalid hazard data format");
                }

                const validHazards = data.features.filter((report) => {
                    const latitude = Number(report.latitude);
                    const longitude = Number(report.longitude);

                    return (
                        report.status === "ACTIVE" &&
                        isValidMadisonLocation(latitude, longitude)
                    );
                });

                const newHazardLayer = L.layerGroup();

                validHazards.forEach((report) => {
                    const style =
                        HAZARD_STYLES[report.type] ||
                        HAZARD_STYLES.OTHER;

                    L.circleMarker(
                        [report.latitude, report.longitude],
                        {
                            radius: 10,
                            color: "#FFFFFF",
                            weight: 2,
                            fillColor: style.color,
                            fillOpacity: 0.95,
                        }
                    )
                        .bindPopup(createHazardPopup(report))
                        .addTo(newHazardLayer);
                });

                hazardLayer.current = newHazardLayer;
                newHazardLayer.addTo(map);

                setHazards(validHazards);

                setHazardStatus(
                    `${validHazards.length} active community reports loaded`
                );
            } catch (error) {
                if (
                    !cancelled &&
                    !(error instanceof Error &&
                        error.name === "AbortError")
                ) {
                    console.error("Hazard loading failed:", error);

                    setHazardStatus(
                        error instanceof Error
                            ? error.message
                            : "Hazard data unavailable"
                    );
                }
            }
        }

        initializeMap().catch((error) => {
            if (!cancelled) {
                console.error("Map initialization failed:", error);
                setDataStatus("Map initialization failed");
            }
        });

        return () => {
            cancelled = true;
            controller.abort();

            categoryLayers.current.forEach((layer) => {
                layer.remove();
            });

            categoryLayers.current.clear();

            baseLayerRef.current?.remove();
            baseLayerRef.current = null;

            hazardLayer.current?.remove();
            hazardLayer.current = null;

            routeLayer.current?.remove();
            routeLayer.current = null;

            journeyLayer.current?.remove();
            journeyLayer.current = null;

            selectionLayer.current?.remove();
            selectionLayer.current = null;

            mapRef.current?.remove();
            mapRef.current = null;
        };
    }, []);

    /* =====================================================
       DYNAMIC BASEMAP SWITCHING
       ===================================================== */

    useEffect(() => {
        let cancelled = false;

        async function switchBasemap() {
            const map = mapRef.current;

            if (!map) return;

            const cartoKey =
                process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();

            if (!cartoKey) {
                console.warn(
                    "CARTO API key unavailable. Basemap switching skipped."
                );
                return;
            }

            const L = await import("leaflet");

            if (cancelled || !mapRef.current) return;

            const currentLayer = baseLayerRef.current;

            const nextLayer = L.tileLayer(
                getCartoTileUrl(resolvedMapTheme, cartoKey),
                {
                    attribution: CARTO_ATTRIBUTION,
                    maxZoom: 20,
                    maxNativeZoom: 20,
                    crossOrigin: true,
                }
            );

            nextLayer.addTo(map);

            baseLayerRef.current = nextLayer;

            /*
             * Remove only the previous basemap.
             * Route, hazard and accessibility layers remain untouched.
             */

            if (currentLayer) {
                map.removeLayer(currentLayer);
            }
        }

        switchBasemap().catch((error) => {
            console.error("Basemap theme switching failed:", error);
        });

        return () => {
            cancelled = true;
        };
    }, [resolvedMapTheme]);

    /* =====================================================
       ACCESSIBILITY CATEGORY VISIBILITY
       ===================================================== */

    useEffect(() => {
        const map = mapRef.current;

        if (!map || !layersReady) return;

        categoryLayers.current.forEach((layer, category) => {
            if (selectedCategories.includes(category)) {
                if (!map.hasLayer(layer)) {
                    layer.addTo(map);
                }
            } else if (map.hasLayer(layer)) {
                map.removeLayer(layer);
            }
        });
    }, [selectedCategories, layersReady]);

    /* =====================================================
       WINTER HAZARD VISIBILITY
       ===================================================== */

    useEffect(() => {
        const map = mapRef.current;
        const layer = hazardLayer.current;

        if (!map || !layer) return;

        if (showHazards) {
            if (!map.hasLayer(layer)) {
                layer.addTo(map);
            }
        } else if (map.hasLayer(layer)) {
            map.removeLayer(layer);
        }
    }, [showHazards, hazards]);

    /* =====================================================
       ROUTE GEOMETRY
       ===================================================== */

    useEffect(() => {
        let cancelled = false;

        async function drawRoute() {
            const map = mapRef.current;

            routeLayer.current?.remove();
            routeLayer.current = null;

            if (!map || !routeGeometry) return;

            const L = await import("leaflet");

            if (cancelled || !mapRef.current) return;

            const layer = L.geoJSON(routeGeometry as never, {
                style: {
                    color: resolvedMapThemeRef.current === "dark"
                        ? "#C5A8FF"
                        : "#168F83",
                    weight: 6,
                    opacity: 0.92,
                    lineCap: "round",
                    lineJoin: "round",
                },
            }).addTo(map);

            routeLayer.current = layer as unknown as LayerGroup;

            try {
                map.fitBounds(layer.getBounds(), {
                    padding: [55, 55],
                    maxZoom: 17,
                });
            } catch (error) {
                console.warn("Could not fit route bounds:", error);
            }
        }

        drawRoute().catch((error) => {
            console.error("Route drawing failed:", error);
        });

        return () => {
            cancelled = true;
        };
    }, [routeGeometry]);

    useEffect(() => {
        let cancelled = false;

        async function drawRouteFlow() {
            const map = mapRef.current;

            routeFlowLayer.current?.remove();
            routeFlowLayer.current = null;

            if (!map || !routeGeometry || !journeyRunning) return;

            const L = await import("leaflet");

            if (cancelled || !mapRef.current) return;

            const layer = L.geoJSON(routeGeometry as never, {
                style: {
                    color: resolvedMapThemeRef.current === "dark"
                        ? "#C5A8FF"
                        : "#168F83",
                    weight: 8,
                    opacity: 0.9,
                    dashArray: "13 19",
                    lineCap: "round",
                    lineJoin: "round",
                    className: "route-flow",
                },
            }).addTo(map);

            routeFlowLayer.current = layer as unknown as LayerGroup;
        }

        drawRouteFlow().catch((error) => {
            console.error("Route flow update failed:", error);
        });

        return () => {
            cancelled = true;
            routeFlowLayer.current?.remove();
            routeFlowLayer.current = null;
        };
    }, [routeGeometry, journeyRunning]);
    /* =====================================================
       SIMULATED JOURNEY MARKER
       ===================================================== */

    useEffect(() => {
        let cancelled = false;

        async function drawJourneyMarker() {
            const map = mapRef.current;

            journeyLayer.current?.remove();
            journeyLayer.current = null;

            if (
                !map ||
                journeyProgress == null ||
                !routeGeometry?.coordinates?.length
            ) {
                return;
            }

            const coordinates = routeGeometry.coordinates;

            const points = coordinates.filter(
                (point) =>
                    Array.isArray(point) &&
                    point.length >= 2 &&
                    Number.isFinite(point[0]) &&
                    Number.isFinite(point[1])
            );

            if (points.length < 2) return;

            const segmentLengths: number[] = [];

            let totalLength = 0;

            for (let index = 0; index < points.length - 1; index++) {
                const dx =
                    (points[index + 1][0] - points[index][0]) *
                    Math.cos((points[index][1] * Math.PI) / 180);

                const dy =
                    points[index + 1][1] - points[index][1];

                const length = Math.sqrt(dx * dx + dy * dy);

                segmentLengths.push(length);
                totalLength += length;
            }

            if (totalLength <= 0) return;

            let remaining =
                Math.max(0, Math.min(1, journeyProgress)) *
                totalLength;

            let position = points[points.length - 1];

            for (
                let index = 0;
                index < segmentLengths.length;
                index++
            ) {
                const length = segmentLengths[index];

                if (
                    remaining <= length ||
                    index === segmentLengths.length - 1
                ) {
                    const ratio =
                        length === 0
                            ? 0
                            : Math.min(1, remaining / length);

                    position = [
                        points[index][0] +
                        (points[index + 1][0] -
                            points[index][0]) *
                        ratio,

                        points[index][1] +
                        (points[index + 1][1] -
                            points[index][1]) *
                        ratio,
                    ];

                    break;
                }

                remaining -= length;
            }

            const L = await import("leaflet");

            if (cancelled || !mapRef.current) return;

            const markerLayer = L.layerGroup();

            L.circleMarker(
                [position[1], position[0]],
                {
                    radius: 9,
                    color: "#FFFFFF",
                    weight: 3,
                    fillColor:
                        resolvedMapThemeRef.current === "dark"
                            ? "#C5A8FF"
                            : "#168F83",
                    fillOpacity: 1,
                }
            )
                .bindTooltip("Simulated journey position", {
                    permanent: false,
                })
                .addTo(markerLayer);

            markerLayer.addTo(map);

            journeyLayer.current = markerLayer;
        }

        drawJourneyMarker().catch((error) => {
            console.error("Journey marker update failed:", error);
        });

        return () => {
            cancelled = true;
        };
    }, [journeyProgress, routeGeometry]);

    /* =====================================================
       START AND DESTINATION MARKERS
       ===================================================== */

    useEffect(() => {
        let cancelled = false;

        async function drawSelection() {
            const map = mapRef.current;

            if (!map) return;

            selectionLayer.current?.remove();
            selectionLayer.current = null;

            if (!startPoint && !destinationPoint && !hazardPoint) return;

            const L = await import("leaflet");

            if (cancelled || !mapRef.current) return;

            const layer = L.layerGroup();

            if (startPoint) {
                L.circleMarker(
                    [startPoint[1], startPoint[0]],
                    {
                        radius: 9,
                        color: "#FFFFFF",
                        weight: 3,
                        fillColor: "#16A36A",
                        fillOpacity: 1,
                    }
                )
                    .bindPopup("Starting point")
                    .addTo(layer);
            }

            if (destinationPoint) {
                L.circleMarker(
                    [destinationPoint[1], destinationPoint[0]],
                    {
                        radius: 9,
                        color: "#FFFFFF",
                        weight: 3,
                        fillColor: "#D97706",
                        fillOpacity: 1,
                    }
                )
                    .bindPopup("Destination")
                    .addTo(layer);
            }

            if (hazardPoint) {
                L.circleMarker(
                    [hazardPoint[1], hazardPoint[0]],
                    {
                        radius: 11,
                        color: "#FFFFFF",
                        weight: 3,
                        fillColor: "#8B5CF6",
                        fillOpacity: 1,
                    }
                )
                    .bindPopup("Selected community report location")
                    .addTo(layer);
            }

            layer.addTo(map);

            selectionLayer.current = layer;
        }

        drawSelection().catch((error) => {
            console.error("Route markers failed:", error);
        });

        return () => {
            cancelled = true;
        };
    }, [startPoint, destinationPoint, hazardPoint]);

    /* =====================================================
       FILTER CONTROLS
       ===================================================== */

    const toggleCategory = (category: string) => {
        setSelectedCategories((previous) =>
            previous.includes(category)
                ? previous.filter((item) => item !== category)
                : [...previous, category]
        );
    };

    const selectAll = () => {
        setSelectedCategories(availableCategories);
    };

    const clearAll = () => {
        setSelectedCategories([]);
    };

    /* =====================================================
       THEME-AWARE CONTROL STYLES
       ===================================================== */

    const panelStyle: React.CSSProperties = {
        background: "var(--surface)",
        color: "var(--text-primary)",
        border: "1px solid var(--border)",
        borderRadius: "12px",
        boxShadow: "var(--shadow-md)",
    };

    const mutedTextStyle: React.CSSProperties = {
        color: "var(--text-secondary)",
    };

    /* =====================================================
       RENDER
       ===================================================== */

    return (
        <div
            style={{
                position: "relative",
                width: "100%",
                height: "560px",
                background: "var(--surface-secondary)",
                borderRadius: "16px",
                overflow: "hidden",
            }}
        >
            <div
                ref={mapElement}
                aria-label="Madison accessibility and winter hazard map"
                style={{
                    height: "100%",
                    width: "100%",
                    borderRadius: "16px",
                    zIndex: 0,
                }}
            />

            {/* Route point selection prompt */}

            {(selectionMode || hazardSelectionMode) && (
                <div
                    style={{
                        position: "absolute",
                        top: "12px",
                        left: "50%",
                        transform: "translateX(-50%)",
                        zIndex: 600,
                        background: "var(--accent)",
                        color: "var(--accent-foreground)",
                        padding: "9px 14px",
                        borderRadius: "10px",
                        boxShadow: "var(--shadow-md)",
                        fontSize: "12px",
                        fontWeight: 700,
                        whiteSpace: "nowrap",
                        pointerEvents: "none",
                    }}
                >
                    {hazardSelectionMode
                        ? "Click the map to choose the report location"
                        : `Click the map to set ${selectionMode === "start" ? "starting point" : "destination"}`}
                </div>
            )}

            {/* Project Sidewalk data status */}

            <div
                style={{
                    position: "absolute",
                    top: "12px",
                    right: "12px",
                    zIndex: 500,
                    ...panelStyle,
                    padding: "10px 14px",
                    maxWidth: "230px",
                }}
            >
                <strong
                    style={{
                        color: "var(--text-primary)",
                        fontSize: "12px",
                    }}
                >
                    Project Sidewalk
                </strong>

                <div
                    style={{
                        color: "var(--success)",
                        fontSize: "12px",
                        marginTop: "4px",
                    }}
                >
                    {recordCount === null
                        ? dataStatus
                        : `${visibleCount} of ${features.length} clusters shown`}
                </div>

                {errorMessage && (
                    <div
                        style={{
                            color: "var(--danger)",
                            fontSize: "11px",
                            marginTop: "5px",
                        }}
                    >
                        {errorMessage}
                    </div>
                )}
            </div>

            {/* Winter hazard layer controls */}

            <div
                style={{
                    position: "absolute",
                    top: "90px",
                    right: "12px",
                    zIndex: 500,
                    ...panelStyle,
                    padding: "11px 13px",
                    width: "210px",
                }}
            >
                <label
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        cursor: "pointer",
                        fontSize: "12px",
                        fontWeight: 700,
                        color: "var(--text-primary)",
                    }}
                >
                    <input
                        type="checkbox"
                        checked={showHazards}
                        onChange={(event) =>
                            setShowHazards(event.target.checked)
                        }
                    />

                    Show winter hazards
                </label>

                <div
                    style={{
                        fontSize: "11px",
                        color: "var(--text-secondary)",
                        marginTop: "6px",
                    }}
                >
                    {hazardStatus}
                </div>

                {hazards.length > 0 && (
                    <div
                        style={{
                            marginTop: "8px",
                            fontSize: "11px",
                            color: "var(--text-secondary)",
                        }}
                    >
                        {hazards.length} active report
                        {hazards.length === 1 ? "" : "s"}
                    </div>
                )}
            </div>

            {/* Accessibility category filters */}

            <div
                style={{
                    position: "absolute",
                    bottom: "12px",
                    left: "12px",
                    zIndex: 500,
                    ...panelStyle,
                    padding: "13px",
                    width: "205px",
                    maxHeight: "255px",
                    overflowY: "auto",
                }}
            >
                <strong
                    style={{
                        fontSize: "12px",
                        color: "var(--text-primary)",
                    }}
                >
                    Filter accessibility categories
                </strong>

                <div
                    style={{
                        display: "flex",
                        gap: "12px",
                        margin: "10px 0",
                    }}
                >
                    <button
                        type="button"
                        onClick={selectAll}
                        style={{
                            border: "1px solid var(--border)",
                            background: "var(--accent-soft)",
                            color: "var(--accent)",
                            padding: "5px 8px",
                            borderRadius: "6px",
                            fontSize: "11px",
                            cursor: "pointer",
                        }}
                    >
                        Show all
                    </button>

                    <button
                        type="button"
                        onClick={clearAll}
                        style={{
                            border: "1px solid var(--border)",
                            background: "var(--surface-secondary)",
                            color: "var(--text-secondary)",
                            padding: "5px 8px",
                            borderRadius: "6px",
                            fontSize: "11px",
                            cursor: "pointer",
                        }}
                    >
                        Clear
                    </button>
                </div>

                {availableCategories.map((category) => {
                    const style = getCategory(category);

                    const checked =
                        selectedCategories.includes(category);

                    return (
                        <label
                            key={category}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                padding: "5px 0",
                                cursor: "pointer",
                                fontSize: "11px",
                                color: "var(--text-primary)",
                            }}
                        >
                            <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleCategory(category)}
                            />

                            <span
                                style={{
                                    height: "9px",
                                    width: "9px",
                                    flexShrink: 0,
                                    borderRadius: "50%",
                                    background: style.color,
                                }}
                            />

                            <span style={{ flex: 1 }}>
                                {style.label}
                            </span>

                            <span style={mutedTextStyle}>
                                {categoryCounts[category]}
                            </span>
                        </label>
                    );
                })}

                <p
                    style={{
                        fontSize: "10px",
                        color: "var(--text-muted)",
                        lineHeight: "1.4",
                        marginTop: "8px",
                    }}
                >
                    Colours identify feature categories, not risk or safety.
                </p>
            </div>
        </div>
    );
}
