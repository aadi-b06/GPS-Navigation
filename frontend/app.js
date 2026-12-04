document.addEventListener('DOMContentLoaded', () => {
    const map = L.map('map', {
        zoomControl: false
    }).setView([18.5204, 73.8567], 12);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
    }).addTo(map);

    const sidebar = document.getElementById('sidebar');
    const togglePanelBtn = document.getElementById('toggle-panel');
    const sourceSelect = document.getElementById('source');
    const destinationSelect = document.getElementById('destination');
    const swapBtn = document.getElementById('swap-locations');
    const trafficButtons = document.querySelectorAll('.segment[data-traffic]');
    const findRouteButton = document.getElementById('find-route');
    const statusBanner = document.getElementById('status-banner');
    const routesSection = document.getElementById('routes-section');
    const routesCount = document.getElementById('routes-count');
    const routeCardsContainer = document.getElementById('route-cards');
    const routeInfoSection = document.getElementById('route-info');
    const selectedSummary = document.getElementById('selected-summary');
    const directionsList = document.getElementById('directions');

    let nodes = {};
    let currentPaths = [];
    let selectedPathIndex = 0;
    let trafficMode = 'normal';
    let routeLayers = [];
    let markerLayers = [];

    // Mobile panel collapse toggle
    togglePanelBtn.addEventListener('click', () => {
        const isCollapsed = sidebar.classList.toggle('collapsed');
        togglePanelBtn.setAttribute('aria-expanded', String(!isCollapsed));
        togglePanelBtn.setAttribute('aria-label', isCollapsed ? 'Expand panel' : 'Collapse panel');
    });

    // Segmented traffic control
    trafficButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            trafficMode = btn.dataset.traffic;
            trafficButtons.forEach(other => {
                const active = other === btn;
                other.classList.toggle('active', active);
                other.setAttribute('aria-pressed', String(active));
            });
        });
    });

    // Swap origin & destination
    swapBtn.addEventListener('click', () => {
        const temp = sourceSelect.value;
        sourceSelect.value = destinationSelect.value;
        destinationSelect.value = temp;
        hideStatus();
    });

    function showStatus(message) {
        statusBanner.textContent = message;
        statusBanner.classList.remove('hidden');
    }

    function hideStatus() {
        statusBanner.textContent = '';
        statusBanner.classList.add('hidden');
    }

    function setLoading(isLoading) {
        findRouteButton.disabled = isLoading;
        findRouteButton.textContent = isLoading ? 'Calculating route...' : 'Find Route';
    }

    // Load Pune intersections
    fetch('../data/nodes.csv')
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`);
            }
            return response.text();
        })
        .then(data => {
            const rows = data.trim().split(/\r?\n/).slice(1);
            const loadedIds = [];

            rows.forEach(row => {
                const parts = row.split(',');
                if (parts.length < 4) return;
                const id = parts[0].trim();
                const name = parts[1].trim();
                const lat = parseFloat(parts[2].trim());
                const lon = parseFloat(parts[3].trim());

                if (id && name && !Number.isNaN(lat) && !Number.isNaN(lon)) {
                    nodes[id] = { name, lat, lon };
                    loadedIds.push(id);

                    const opt1 = document.createElement('option');
                    opt1.value = id;
                    opt1.textContent = name;
                    sourceSelect.appendChild(opt1);

                    const opt2 = document.createElement('option');
                    opt2.value = id;
                    opt2.textContent = name;
                    destinationSelect.appendChild(opt2);
                }
            });

            // Default to two distinct locations (e.g., FC Road -> Viman Nagar)
            if (loadedIds.length >= 10) {
                sourceSelect.value = loadedIds[0];
                destinationSelect.value = loadedIds[9];
            } else if (loadedIds.length >= 2) {
                sourceSelect.value = loadedIds[0];
                destinationSelect.value = loadedIds[1];
            }
        })
        .catch(err => {
            console.error('Error loading nodes.csv:', err);
            showStatus('Could not load Pune location data. Make sure the frontend is served over HTTP.');
        });

    findRouteButton.addEventListener('click', async () => {
        hideStatus();
        const sourceId = sourceSelect.value;
        const destinationId = destinationSelect.value;

        if (!sourceId || !destinationId) {
            showStatus('Please select both an origin and a destination.');
            return;
        }

        if (sourceId === destinationId) {
            showStatus('Origin and destination must be different.');
            return;
        }

        const sourceName = nodes[sourceId]?.name;
        const destinationName = nodes[destinationId]?.name;

        if (!sourceName || !destinationName) {
            showStatus('Selected locations could not be resolved.');
            return;
        }

        setLoading(true);
        try {
            const url = `http://localhost:18080/api/route?source=${encodeURIComponent(sourceName)}&destination=${encodeURIComponent(destinationName)}&traffic=${trafficMode}`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`);
            }
            const data = await response.json();

            if (data.paths && data.paths.length > 0) {
                currentPaths = data.paths;
                selectedPathIndex = 0;
                renderRouteCards();
                selectRoute(0, true);
            } else {
                clearRoutes();
                showStatus('No routes found between the selected locations.');
            }
        } catch (error) {
            console.error('Error fetching route:', error);
            showStatus('Unable to reach the routing backend on port 18080. Ensure pune-gps-backend is running.');
        } finally {
            setLoading(false);
        }
    });

    function clearMapLayers() {
        routeLayers.forEach(layer => map.removeLayer(layer));
        markerLayers.forEach(layer => map.removeLayer(layer));
        routeLayers = [];
        markerLayers = [];
    }

    function clearRoutes() {
        clearMapLayers();
        currentPaths = [];
        routeCardsContainer.innerHTML = '';
        directionsList.innerHTML = '';
        routesSection.classList.add('hidden');
        routeInfoSection.classList.add('hidden');
    }

    function formatRouteLabel(index) {
        return index === 0 ? 'Fastest route' : `Alternate ${index}`;
    }

    function formatViaSummary(nodeIds) {
        if (!nodeIds || nodeIds.length <= 2) {
            return 'Direct';
        }
        const viaNames = nodeIds.slice(1, -1).map(id => nodes[id]?.name).filter(Boolean);
        if (viaNames.length === 0) return 'Direct';
        if (viaNames.length <= 2) return `via ${viaNames.join(', ')}`;
        return `via ${viaNames[0]} + ${viaNames.length - 1} more`;
    }

    function renderRouteCards() {
        routeCardsContainer.innerHTML = '';
        routesSection.classList.remove('hidden');
        routesCount.textContent = `${currentPaths.length} found`;

        currentPaths.forEach((path, index) => {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `route-card${index === selectedPathIndex ? ' active' : ''}`;
            card.dataset.index = String(index);

            const left = document.createElement('div');
            left.className = 'route-card-left';

            const badge = document.createElement('span');
            badge.className = 'route-badge';
            badge.textContent = formatRouteLabel(index);

            const stops = document.createElement('span');
            stops.className = 'route-stops';
            stops.textContent = formatViaSummary(path.nodes);

            left.appendChild(badge);
            left.appendChild(stops);

            const metrics = document.createElement('div');
            metrics.className = 'route-card-metrics';

            const timeEl = document.createElement('span');
            timeEl.className = 'route-time';
            timeEl.textContent = `${Math.round(path.time)} min`;

            const distEl = document.createElement('span');
            distEl.className = 'route-dist';
            distEl.textContent = `${path.distance.toFixed(1)} km`;

            metrics.appendChild(timeEl);
            metrics.appendChild(distEl);

            card.appendChild(left);
            card.appendChild(metrics);

            card.addEventListener('click', () => selectRoute(index, false));
            routeCardsContainer.appendChild(card);
        });
    }

    function selectRoute(index, shouldFitBounds) {
        selectedPathIndex = index;

        // Update active card styling
        const cards = routeCardsContainer.querySelectorAll('.route-card');
        cards.forEach((card, i) => {
            card.classList.toggle('active', i === index);
        });

        drawAllRoutes(shouldFitBounds);
        showDirections(currentPaths[index]);
    }

    function getLatLngs(nodeIds) {
        return (nodeIds || [])
            .map(id => {
                const node = nodes[id];
                return node ? [node.lat, node.lon] : null;
            })
            .filter(Boolean);
    }

    function drawAllRoutes(shouldFitBounds) {
        clearMapLayers();

        // Draw inactive routes first so they sit underneath
        currentPaths.forEach((path, index) => {
            if (index === selectedPathIndex) return;
            const latLngs = getLatLngs(path.nodes);
            if (latLngs.length < 2) return;

            const altLine = L.polyline(latLngs, {
                color: '#64748b',
                weight: 4,
                opacity: 0.55,
                lineJoin: 'round',
                lineCap: 'round'
            }).addTo(map);

            altLine.bindTooltip(`${formatRouteLabel(index)} · ${Math.round(path.time)} min`, {
                sticky: true
            });
            altLine.on('click', () => selectRoute(index, false));
            routeLayers.push(altLine);
        });

        // Draw active route on top with crisp white casing
        const activePath = currentPaths[selectedPathIndex];
        const activeLatLngs = getLatLngs(activePath?.nodes);
        if (activeLatLngs.length >= 2) {
            const casing = L.polyline(activeLatLngs, {
                color: '#ffffff',
                weight: 9,
                opacity: 0.95,
                lineJoin: 'round',
                lineCap: 'round'
            }).addTo(map);

            const primary = L.polyline(activeLatLngs, {
                color: '#2563eb',
                weight: 5,
                opacity: 1,
                lineJoin: 'round',
                lineCap: 'round'
            }).addTo(map);

            routeLayers.push(casing, primary);

            // Add markers for origin, intermediate stops, and destination
            activePath.nodes.forEach((nodeId, idx) => {
                const node = nodes[nodeId];
                if (!node) return;

                const isOrigin = idx === 0;
                const isDest = idx === activePath.nodes.length - 1;
                let className = 'marker-via';
                let size = [10, 10];

                if (isOrigin) {
                    className = 'marker-origin';
                    size = [16, 16];
                } else if (isDest) {
                    className = 'marker-destination';
                    size = [18, 18];
                }

                const icon = L.divIcon({
                    className: 'map-marker',
                    html: `<div class="${className}"></div>`,
                    iconSize: size,
                    iconAnchor: [size[0] / 2, size[1] / 2]
                });

                const marker = L.marker([node.lat, node.lon], { icon }).addTo(map);
                marker.bindTooltip(
                    isOrigin ? `Origin: ${node.name}` : isDest ? `Destination: ${node.name}` : node.name,
                    { direction: 'top', offset: [0, -6] }
                );
                markerLayers.push(marker);
            });

            if (shouldFitBounds) {
                const isDesktop = window.innerWidth > 640;
                map.fitBounds(primary.getBounds(), {
                    paddingTopLeft: isDesktop ? [410, 40] : [24, 180],
                    paddingBottomRight: [40, 40]
                });
            }
        }
    }

    function showDirections(path) {
        directionsList.innerHTML = '';
        if (!path || !path.nodes || path.nodes.length === 0) {
            routeInfoSection.classList.add('hidden');
            return;
        }

        routeInfoSection.classList.remove('hidden');
        selectedSummary.textContent = `${path.distance.toFixed(1)} km · ${path.time.toFixed(0)} min`;

        path.nodes.forEach((nodeId, index) => {
            const node = nodes[nodeId];
            if (!node) return;

            const isOrigin = index === 0;
            const isDest = index === path.nodes.length - 1;

            const li = document.createElement('li');
            li.className = 'timeline-item';
            if (isOrigin) li.classList.add('is-origin');
            if (isDest) li.classList.add('is-destination');

            const nameSpan = document.createElement('span');
            nameSpan.className = 'step-name';
            nameSpan.textContent = node.name;

            const roleSpan = document.createElement('span');
            roleSpan.className = 'step-role';
            roleSpan.textContent = isOrigin
                ? 'Start'
                : isDest
                    ? 'Arrive at destination'
                    : `Junction ${index}`;

            li.appendChild(nameSpan);
            li.appendChild(roleSpan);
            directionsList.appendChild(li);
        });
    }
});
