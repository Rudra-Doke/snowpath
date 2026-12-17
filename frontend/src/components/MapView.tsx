
"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";

export default function MapView() {
    const mapElement = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let map: LeafletMap | null = null;
        let cancelled = false;

        async function initializeMap() {
            const L = await import("leaflet");

            if (cancelled || !mapElement.current) return;

            map = L.map(mapElement.current, {
                center: [43.0731, -89.4012],
                zoom: 14,
                scrollWheelZoom: true,
            });

            L.tileLayer(
                "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
                {
                    attribution:
                        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
                    maxZoom: 19,
                }
            ).addTo(map);

            L.marker([43.0748, -89.3848])
                .addTo(map)
                .bindPopup(
                    "<strong>Madison, Wisconsin</strong><br/>Demonstration map centre. No accessibility or hazard observation is implied."
                );
        }

        initializeMap().catch((error) => {
            console.error("Failed to initialize SNOWPATH map:", error);
        });

        return () => {
            cancelled = true;
            map?.remove();
        };
    }, []);

    return (
        <div
            ref={mapElement}
            aria-label="Interactive map centered on Madison, Wisconsin"
            style={{
                height: "560px",
                width: "100%",
                borderRadius: "16px",
            }}
        />
    );
}
