(function () {
    let socket;
    let priceData = [];
    // Ventana visible: 24h de histórico + tiempo real
    const HISTORY_WINDOW = 24 * 60 * 60 * 1000; // 24 horas
    // Si quieres menos ventana visible, reduce este valor (p. ej. 6h)
    const LIVE_WINDOW = HISTORY_WINDOW;
    let currentPrice = 0;
    let initialPrice = null; // Precio de referencia del histórico cargado

    // DOM Elements
    const statusDot = document.getElementById('wsStatus');
    const statusText = document.getElementById('wsStatusText');
    const priceChangeEl = document.getElementById('price-change');

    function setWsStatus(status) {
        if (!statusDot || !statusText) return;

        switch (status) {
            case 'connecting':
                statusDot.style.background = '#eab308'; // Yellow
                statusText.innerText = 'Conectando...';
                statusText.style.color = '#ca8a04';
                break;
            case 'open':
                statusDot.style.background = '#22c55e'; // Green
                statusText.innerText = 'Conectado a Binance WebSocket';
                statusText.style.color = '#15803d';
                break;
            case 'closed':
            case 'error':
                statusDot.style.background = '#ef4444'; // Red
                statusText.innerText = 'Desconectado';
                statusText.style.color = '#b91c1c';
                break;
        }
    }

    async function init() {
        setWsStatus('connecting');

        // 1) Semilla de 24h: último close por minuto (klines)
        try {
            await fetchHistoricalData();
        } catch (err) {
            console.warn('No se pudo cargar histórico inicial:', err);
        }

        // 2) Conectar WebSocket para ticks en tiempo real
        initSocket();
    }

    function initSocket() {
        socket = new WebSocket('wss://stream.binance.com:9443/ws/btcusdt@trade');

        socket.onopen = function () {
            setWsStatus('open');
        };

        socket.onmessage = function (event) {
            const message = JSON.parse(event.data);
            const price = parseFloat(message.p);
            const time = message.T; // Event time

            if (initialPrice === null) {
                initialPrice = price;
            }

            currentPrice = price;
            updatePriceDisplay(price);

            // Add to data array
            priceData.push({
                time: new Date(time),
                price: price
            });

            // Trim data (Time-based Window)
            const cutoff = new Date().getTime() - LIVE_WINDOW;
            while (priceData.length > 0 && priceData[0].time.getTime() < cutoff) {
                priceData.shift();
            }

            // Update chart
            updateChart();
        };

        socket.onclose = function () {
            setWsStatus('closed');
        };

        socket.onerror = function (error) {
            console.error("WebSocket Error:", error);
            setWsStatus('error');
        };
    }

    async function fetchHistoricalData() {
        const limit = 1440; // 24h en intervalos de 1m
        const url = `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=${limit}`;

        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const klines = await res.json();

        priceData = klines.map(k => ({
            time: new Date(k[0]), // open time
            price: parseFloat(k[4]) // close price
        }));

        if (priceData.length) {
            initialPrice = priceData[0].price;
            currentPrice = priceData[priceData.length - 1].price;
            updatePriceDisplay(currentPrice);
            updateChart();
        }
    }

    function updatePriceDisplay(price) {
        const el = document.getElementById('current-price');
        if (el) {
            el.innerText = `$${d3.format(",.2f")(price)}`;
        }

        if (initialPrice !== null && priceChangeEl) {
            const change = ((price - initialPrice) / initialPrice) * 100;
            const sign = change >= 0 ? '+' : '';
            const color = change >= 0 ? '#16a34a' : '#dc2626'; // Green or Red
            priceChangeEl.innerText = `${sign}${change.toFixed(2)}%`;
            priceChangeEl.style.color = color;
        }
    }

    // D3 Setup
    let svg, xScale, yScale, line, area, path, areaPath, xAxisGroup, yAxisGroup, currentDot, currentPriceLabel;
    const margin = { top: 20, right: 80, bottom: 30, left: 30 }; // Más espacio a la izquierda para etiquetas

    function render(selector, initialData, { width, height }) {
        // Initial setup only
        if (svg) return;

        d3.select(selector).selectAll("*").remove();

        svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .append("g")
            .attr("transform", `translate(${margin.left},${margin.top})`);

        // Gradiente suave para el área (verde si sube, rojo si baja)
        const defs = svg.append("defs");
        const gradient = defs.append("linearGradient")
            .attr("id", "priceGradient")
            .attr("x1", "0%")
            .attr("y1", "0%")
            .attr("x2", "0%")
            .attr("y2", "100%");
        gradient.append("stop")
            .attr("offset", "0%")
            .attr("stop-color", "#34d399")
            .attr("stop-opacity", 0.35);
        gradient.append("stop")
            .attr("offset", "100%")
            .attr("stop-color", "#3b82f6")
            .attr("stop-opacity", 0.08);

        const innerWidth = width - margin.left - margin.right;
        const innerHeight = height - margin.top - margin.bottom;

        xScale = d3.scaleTime().range([0, innerWidth]);
        yScale = d3.scaleLinear().range([innerHeight, 0]);

        // Define Line
        line = d3.line()
            .x(d => xScale(d.time))
            .y(d => yScale(d.price))
            .curve(d3.curveMonotoneX);

        // Define Area
        area = d3.area()
            .x(d => xScale(d.time))
            .y0(innerHeight)
            .y1(d => yScale(d.price))
            .curve(d3.curveMonotoneX);

        // Append Area Path (behind line)
        areaPath = svg.append("path")
            .attr("class", "area")
            .attr("fill", "url(#priceGradient)")
            .attr("stroke", "none");

        // Append Line Path
        path = svg.append("path")
            .attr("class", "line")
            .attr("fill", "none")
            .attr("stroke", "#3b82f6")
            .attr("stroke-width", 2);

        // Axes groups
        xAxisGroup = svg.append("g")
            .attr("class", "x-axis")
            .attr("transform", `translate(0,${innerHeight})`);

        yAxisGroup = svg.append("g")
            .attr("class", "y-axis")
            .attr("transform", `translate(${innerWidth}, 0)`); // Right side axis

        // Líneas guía horizontales para dar profundidad
        svg.append("g")
            .attr("class", "grid")
            .attr("transform", `translate(0,0)`);

        // Current Dot
        currentDot = svg.append("circle")
            .attr("r", 4)
            .attr("fill", "#3b82f6")
            .attr("stroke", "#fff")
            .attr("stroke-width", 2)
            .style("opacity", 0); // Hidden initially

        // Current Price Label on Chart
        currentPriceLabel = svg.append("text")
            .attr("x", 10)
            .attr("dy", "0.35em")
            .style("font-size", "12px")
            .style("font-weight", "bold")
            .style("fill", "#3b82f6")
            .style("opacity", 0);

        // Tooltip Overlay
        const tooltip = d3.select("#tooltip");

        // Transparent rect for capturing mouse events
        svg.append("rect")
            .attr("width", innerWidth)
            .attr("height", innerHeight)
            .style("fill", "none")
            .style("pointer-events", "all")
            .on("mousemove", function (event) {
                if (priceData.length === 0) return;

                const [mx, my] = d3.pointer(event);
                const date = xScale.invert(mx);

                // Find nearest data point
                const bisect = d3.bisector(d => d.time).left;
                const index = bisect(priceData, date, 1);
                const d0 = priceData[index - 1];
                const d1 = priceData[index];
                const d = (d1 && date - d0.time > d1.time - date) ? d1 : d0;

                if (d) {
                    tooltip.style("opacity", 1)
                        .style("left", (event.pageX + 10) + "px")
                        .style("top", (event.pageY - 28) + "px")
                        .html(`
                            <div><strong>Hora:</strong> ${d3.timeFormat("%H:%M:%S")(d.time)}</div>
                            <div><strong>Precio:</strong> $${d3.format(",.2f")(d.price)}</div>
                        `);
                }
            })
            .on("mouseout", function () {
                tooltip.style("opacity", 0);
            });

        init(); // Start WebSocket
    }

    function updateChart() {
        if (!svg || priceData.length < 2) return;

        const innerWidth = xScale.range()[1];
        const innerHeight = yScale.range()[0];

        // Update domains
        const timeDomain = d3.extent(priceData, d => d.time);

        // Calculate Y domain with padding
        const priceExtent = d3.extent(priceData, d => d.price);
        const minPrice = priceExtent[0];
        const maxPrice = priceExtent[1];
        const diff = maxPrice - minPrice;
        const padding = Math.max(diff * 0.05, maxPrice * 0.0015); // 5% o 0.15% mínimo

        xScale.domain(timeDomain);
        yScale.domain([minPrice - padding, maxPrice + padding]);

        // Update axes
        xAxisGroup.transition().duration(120)
            .call(d3.axisBottom(xScale).ticks(6).tickFormat(d3.timeFormat("%H:%M")));

        yAxisGroup.transition().duration(120)
            .call(d3.axisRight(yScale).ticks(5).tickFormat(d => `$${d3.format(",.0f")(d)}`));

        // Actualizar grid horizontal con las mismas escalas
        svg.select(".grid")
            .call(d3.axisLeft(yScale)
                .tickSize(-innerWidth)
                .tickFormat(""))
            .selectAll("line")
            .attr("stroke", "#e5e7eb")
            .attr("stroke-opacity", 0.5);

        // Update paths with animation
        // Note: For real-time high-frequency updates, full d3 transition can be jerky or laggy.
        // Using a short duration or no transition for the path 'd' attribute is often better for "streaming" look.
        // But user asked for "animate transition". I'll use a very short one.

        const last = priceData[priceData.length - 1];
        const previous = priceData[priceData.length - 2] || last;
        const rising = last.price >= previous.price;

        path.datum(priceData)
            .transition().duration(120)
            .attr("d", line)
            .attr("stroke", rising ? "#22c55e" : "#ef4444");

        areaPath.datum(priceData)
            .transition().duration(120)
            .attr("d", area)
            .attr("fill-opacity", 1);

        // Update Current Dot and Label
        currentDot
            .attr("cx", xScale(last.time))
            .attr("cy", yScale(last.price))
            .style("opacity", 1);

        currentPriceLabel
            .attr("x", xScale(last.time) + 8) // Offset to right
            .attr("y", yScale(last.price))
            .text(`$${d3.format(",.2f")(last.price)}`)
            .style("fill", rising ? "#16a34a" : "#dc2626")
            .style("opacity", 1);
    }

    window.Charts.RealtimeWidget = { render };
})();
