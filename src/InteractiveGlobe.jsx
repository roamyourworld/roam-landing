import { useEffect, useRef } from "react";
import Globe from "globe.gl";
import * as topojson from "topojson-client";

const arcs = [
  { startLat: 51.5074, startLng: -0.1278, endLat: 35.6762, endLng: 139.6503 },
  { startLat: 40.7128, startLng: -74.006, endLat: 48.8566, endLng: 2.3522 },
  { startLat: -33.8688, startLng: 151.2093, endLat: -8.3405, endLng: 115.092 },
];

const points = [
  { lat: 51.5074, lng: -0.1278, city: "London" },
  { lat: 35.6762, lng: 139.6503, city: "Tokyo" },
  { lat: 40.7128, lng: -74.006, city: "New York" },
  { lat: 48.8566, lng: 2.3522, city: "Paris" },
  { lat: -33.8688, lng: 151.2093, city: "Sydney" },
  { lat: -8.3405, lng: 115.092, city: "Bali" },
];

export default function InteractiveGlobe() {
  const globeRef = useRef(null);

  useEffect(() => {
    let globe;

    async function buildGlobe() {
      const res = await fetch("https://unpkg.com/world-atlas@2/countries-110m.json");
      const countries = await res.json();

      const countryPolygons = topojson.feature(
        countries,
        countries.objects.countries
      ).features;

      globe = Globe()(globeRef.current)
        .width(460)
        .height(460)
        .backgroundColor("rgba(0,0,0,0)")
        .showAtmosphere(true)
        .atmosphereColor("#38bdf8")
        .atmosphereAltitude(0.12)
        .showGraticules(true)
        .polygonsData(countryPolygons)
        .polygonCapColor(() => "#7DD3FC")
        .polygonSideColor(() => "rgba(13,27,42,0.35)")
        .polygonStrokeColor(() => "rgba(255,255,255,0.16)")
        .arcsData(arcs)
        .arcStartLat((d) => d.startLat)
        .arcStartLng((d) => d.startLng)
        .arcEndLat((d) => d.endLat)
        .arcEndLng((d) => d.endLng)
        .arcColor(() => ["#0ea5e9", "#14b8a6"])
        .arcStroke(1.4)
        .arcAltitude(0.28)
        .arcDashLength(0.45)
        .arcDashGap(1.6)
        .arcDashAnimateTime(2400)
        .pointsData(points)
        .pointLat((d) => d.lat)
        .pointLng((d) => d.lng)
        .pointLabel((d) => d.city)
        .pointColor(() => "#ffffff")
        .pointAltitude(0.02)
        .pointRadius(0.45);

      globe.globeMaterial().color.set("#1E3A8A");
      globe.controls().autoRotate = true;
      globe.controls().autoRotateSpeed = 0.35;
      globe.controls().enableZoom = false;
    }

    buildGlobe();

    return () => {
      globe?._destructor?.();
    };
  }, []);

  return (
    <div className="relative flex items-center justify-center">
      <div className="absolute h-[440px] w-[440px] rounded-full bg-cyan-300/25 blur-3xl" />
      <div className="absolute h-[380px] w-[380px] rounded-full bg-blue-500/10 blur-2xl" />
      <div ref={globeRef} className="relative z-10" />
    </div>
  );
}