import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

/**
 * Reusable Leaflet map component supporting:
 *  - Mode "reports": clustered heat circles for community reports
 *  - Mode "pharmacies": Jan Aushadhi Kendra & licensed pharmacy markers
 */
export default function MapView({ points = [], mode = 'reports', heightClass = 'h-80', center = [20.5937, 78.9629], zoom = 5 }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    if (mode === 'reports') {
      // Group nearby points into city/area clusters for heatmap-style bubbles
      const clusterMap = new Map();
      for (const p of points) {
        if (!Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lng))) continue;
        const key = `${Number(p.lat).toFixed(1)},${Number(p.lng).toFixed(1)}`;
        if (!clusterMap.has(key)) {
          clusterMap.set(key, {
            lat: Number(p.lat),
            lng: Number(p.lng),
            city: p.city || p.district || 'Area',
            items: [],
          });
        }
        clusterMap.get(key).items.push(p);
      }

      const bounds = [];
      for (const cl of clusterMap.values()) {
        const count = cl.items.length;
        const color = count >= 5 ? '#dc2626' : count >= 3 ? '#ea580c' : '#d97706';
        const radius = Math.min(34000, 12000 + count * 4200);

        // Soft heat halo
        L.circle([cl.lat, cl.lng], {
          radius,
          color,
          weight: 1,
          fillColor: color,
          fillOpacity: Math.min(0.42, 0.16 + count * 0.04),
        }).addTo(group);

        // Count bubble
        const icon = L.divIcon({
          className: '',
          html: `<div style="background:${color};color:#fff;width:${count >= 5 ? 34 : 28}px;height:${count >= 5 ? 34 : 28}px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.25);">${count}</div>`,
          iconSize: [count >= 5 ? 34 : 28, count >= 5 ? 34 : 28],
        });

        const latest = cl.items[0];
        const uniqueBatches = [...new Set(cl.items.map((x) => x.batch_no))].slice(0, 4).join(', ');
        const marker = L.marker([cl.lat, cl.lng], { icon }).addTo(group);
        marker.bindPopup(
          `<div style="min-width:190px;font-family:inherit">
            <div style="font-weight:700;color:#0f172a">${escapeHtml(cl.city)}</div>
            <div style="font-size:12px;color:#475569;margin:2px 0"><strong>${count}</strong> report(s)</div>
            <div style="font-size:11px;color:#334155"><strong>Batches:</strong> ${escapeHtml(uniqueBatches)}</div>
            ${latest?.note ? `<div style="font-size:11px;color:#64748b;margin-top:4px">"${escapeHtml(latest.note.slice(0, 90))}"</div>` : ''}
          </div>`
        );
        bounds.push([cl.lat, cl.lng]);
      }

      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [30, 30], maxZoom: 7 });
      }
    } else {
      // Pharmacies / Jan Aushadhi Kendra markers
      const bounds = [];
      for (const p of points) {
        const isJan = String(p.type || '').toLowerCase().includes('jan');
        const bg = isJan ? '#0f766e' : '#2563eb';
        const icon = L.divIcon({
          className: '',
          html: `<div style="background:${bg};color:#fff;width:28px;height:28px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.25);">${isJan ? 'J' : '+'}</div>`,
          iconSize: [28, 28],
        });
        const gmaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.city}`)}`;
        L.marker([p.lat, p.lng], { icon })
          .addTo(group)
          .bindPopup(
            `<div style="min-width:190px">
              <div style="font-weight:700;color:#0f172a">${escapeHtml(p.name)}</div>
              <div style="font-size:11px;color:#0f766e;font-weight:600">${escapeHtml(p.type)} · ${escapeHtml(p.city)}</div>
              <div style="font-size:11px;color:#475569;margin-top:3px">${escapeHtml(p.hours || '')}</div>
              <a href="${gmaps}" target="_blank" rel="noreferrer" style="display:inline-block;margin-top:6px;font-size:11px;color:#0f766e;font-weight:600;text-decoration:underline">Open in Google Maps &rarr;</a>
            </div>`
          );
        bounds.push([p.lat, p.lng]);
      }
      if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
      }
    }
  }, [points, mode]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-200 bg-slate-100`}
    />
  );
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
