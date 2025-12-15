/**
 * Realtime Widget - Gráfico en VIVO con WebSocket de Binance
 * 
 * CARACTERÍSTICAS:
 * ==================
 * ✓ Datos en tiempo real: Actualización por cada trade (ticks de Binance)
 * ✓ Histórico: 24 horas de datos por minuto como base inicial
 * ✓ Visualización: Línea + área rellena con gradiente
 * ✓ Color dinámico: Verde si sube, Rojo si baja
 * ✓ Estado: Indicador de conexión (verde=conectado, rojo=error)
 * ✓ Interactividad: Tooltip con precio/hora al pasar mouse
 * 
 * DATOS QUE MUESTRA:
 * ===================
 * 1. Precio actual (abajo a la izquierda)
 * 2. Cambio % desde el inicio de la sesión
 * 3. Línea de precio en tiempo real
 * 4. Punto verde/rojo en el último precio
 * 5. Estado de conexión WebSocket
 * 
 * NOTA: Este widget es especial porque tiene estado global (socket, priceData).
 * No sigue patrón stateless como otros charts, por eso se queda con IIFE.
 */

(function () {
    'use strict';

    // ==================== ESTADO GLOBAL ====================
    let socket;
    let priceData = [];
    const HISTORY_WINDOW = 24 * 60 * 60 * 1000; // 24 horas de ventana visible
    const LIVE_WINDOW = HISTORY_WINDOW;
    let currentPrice = 0;
    let initialPrice = null;

    // DOM Elements
    const statusDot = document.getElementById('wsStatus');
    const statusText = document.getElementById('wsStatusText');
    const priceChangeEl = document.getElementById('price-change');

    // ==================== FUNCIONES DE ESTADO ====================

    /**
     * Actualiza indicador visual de estado de conexión WebSocket.
     * @param {string} status - 'connecting', 'open', 'closed', 'error'
     */
    function setWsStatus(status) {
        if (!statusDot || !statusText) return;

        switch (status) {
            case 'connecting':
                statusDot.style.background = '#eab308';
                statusText.innerText = 'Conectando...';
                statusText.style.color = '#ca8a04';
                break;
            case 'open':
                statusDot.style.background = '#22c55e';
                statusText.innerText = 'Conectado a Binance WebSocket';
                statusText.style.color = '#15803d';
                break;
            case 'closed':
            case 'error':
                statusDot.style.background = '#ef4444';
                statusText.innerText = 'Desconectado';
                statusText.style.color = '#b91c1c';
                break;
        }
    }

    // ==================== INICIALIZACIÓN ====================

    /**
     * Inicializa el widget: carga histórico y abre WebSocket.
     */

    async function init() {
        setWsStatus('connecting');
        try {
            await fetchHistoricalData();
        } catch (err) {
            console.warn('No se pudo cargar histórico inicial:', err);
        }
        initSocket();
    }

    /**
     * Conecta WebSocket de Binance para recibir ticks de precios en tiempo real.
     * Stream: wss://stream.binance.com:9443/ws/btcusdt@trade
     * Actualiza priceData cada tick, limpia ventana de tiempo y redibuja.
     */
    function initSocket() {
        socket = new WebSocket('wss://stream.binance.com:9443/ws/btcusdt@trade');

        socket.onopen = function () {
            setWsStatus('open');
        };

        socket.onmessage = function (event) {
            const message = JSON.parse(event.data);
            const price = parseFloat(message.p);
            const time = message.T;

            if (initialPrice === null) {
                initialPrice = price;
            }

            currentPrice = price;
            updatePriceDisplay(price);

            // Agregar nuevo tick al array
            priceData.push({
                time: new Date(time),
                price: price
            });

            // Mantener solo ventana de tiempo (descartar datos antiguos)
            const cutoff = new Date().getTime() - LIVE_WINDOW;
            while (priceData.length > 0 && priceData[0].time.getTime() < cutoff) {
                priceData.shift();
            }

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

    /**
     * Carga 24 horas de histórico (klines de 1 minuto) desde Binance API.
     * Forma la base inicial antes de conectar WebSocket.
     * @throws {Error} Si falla descarga de API
     */

    async function fetchHistoricalData() {
        const limit = 1440;
        const url = `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=${limit}`;

        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const klines = await res.json();

        priceData = klines.map(k => ({
            time: new Date(k[0]),
            price: parseFloat(k[4])
        }));

        if (priceData.length) {
            initialPrice = priceData[0].price;
            currentPrice = priceData[priceData.length - 1].price;
            updatePriceDisplay(currentPrice);
            updateChart();
        }
    }

    /**
     * Actualiza display de precio actual y cambio porcentual.
     * @param {number} price - Precio actual en USD
     */
    function updatePriceDisplay(price) {
        const el = document.getElementById('current-price');
        if (el) {
            el.innerText = `$${d3.format(",.2f")(price)}`;
        }

        if (initialPrice !== null && priceChangeEl) {
            const change = ((price - initialPrice) / initialPrice) * 100;
            const sign = change >= 0 ? '+' : '';
            const color = change >= 0 ? '#16a34a' : '#dc2626';
            priceChangeEl.innerText = `${sign}${change.toFixed(2)}%`;
            priceChangeEl.style.color = color;
        }
    }

    // ==================== D3.JS SETUP & RENDERING ====================

    // Variables de D3: svg, escalas, paths, etc. (estado de visualización)
    let svg, xScale, yScale, line, area, path, areaPath, xAxisGroup, yAxisGroup, currentDot, currentPriceLabel;
    const margin = { top: 20, right: 80, bottom: 30, left: 30 };

    /**
     * Inicializa visualización D3: SVG, escalas, gradientes, ejes, interactividad.
     * Se ejecuta una sola vez. Luego updateChart() anima cambios.
     * @param {string} selector - Selector CSS para contenedor
     * @param {Array} initialData - Datos iniciales (no se usan, priceData es global)
     * @param {Object} options - { width, height }
     */
    function render(selector, initialData, { width, height }) {
        // Only initialize once
        if (svg) return;

        d3.select(selector).selectAll("*").remove();

        svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .append("g")
            .attr("transform", `translate(${margin.left},${margin.top})`);

        // ===== Gradiente =====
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

        // ===== Escalas =====
        xScale = d3.scaleTime().range([0, innerWidth]);
        yScale = d3.scaleLinear().range([innerHeight, 0]);

        // ===== Generadores de Path =====
        // Línea del precio
        line = d3.line()
            .x(d => xScale(d.time))
            .y(d => yScale(d.price))
            .curve(d3.curveMonotoneX);

        // Área bajo la línea
        area = d3.area()
            .x(d => xScale(d.time))
            .y0(innerHeight)
            .y1(d => yScale(d.price))
            .curve(d3.curveMonotoneX);

        // ===== Elementos SVG =====
        // Área rellena
        areaPath = svg.append("path")
            .attr("class", "area")
            .attr("fill", "url(#priceGradient)")
            .attr("stroke", "none");

        // Línea de precio
        path = svg.append("path")
            .attr("class", "line")
            .attr("fill", "none")
            .attr("stroke", "#3b82f6")
            .attr("stroke-width", 2);

        // Ejes
        xAxisGroup = svg.append("g")
            .attr("class", "x-axis")
            .attr("transform", `translate(0,${innerHeight})`);

        yAxisGroup = svg.append("g")
            .attr("class", "y-axis")
            .attr("transform", `translate(${innerWidth}, 0)`);

        // Grid horizontal
        svg.append("g")
            .attr("class", "grid")
            .attr("transform", `translate(0,0)`);

        // Punto del precio actual
        currentDot = svg.append("circle")
            .attr("r", 4)
            .attr("fill", "#3b82f6")
            .attr("stroke", "#fff")
            .attr("stroke-width", 2)
            .style("opacity", 0);

        // Etiqueta del precio actual
        currentPriceLabel = svg.append("text")
            .attr("x", 10)
            .attr("dy", "0.35em")
            .style("font-size", "12px")
            .style("font-weight", "bold")
            .style("fill", "#3b82f6")
            .style("opacity", 0);

        // ===== Interactividad: Tooltip =====
        const tooltip = d3.select("#tooltip");

        // Área transparente para capturar mouse events
        svg.append("rect")
            .attr("width", innerWidth)
            .attr("height", innerHeight)
            .style("fill", "none")
            .style("pointer-events", "all")
            .on("mousemove", function (event) {
                if (priceData.length === 0) return;

                const [mx, my] = d3.pointer(event);
                const date = xScale.invert(mx);

                // Encontrar punto más cercano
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

        init();
    }
    /**
     * Anima cambios en el gráfico después de recibir nuevo tick.
     * Actualiza dominios de escalas, ejes, línea, área, punto y color.
     * Se llama 50+ veces por segundo en tiempo real.
     */
    function updateChart() {
        if (!svg || priceData.length < 2) return;

        const innerWidth = xScale.range()[1];
        const innerHeight = yScale.range()[0];

        // ===== Calcular dominios =====
        const timeDomain = d3.extent(priceData, d => d.time);
        const priceExtent = d3.extent(priceData, d => d.price);
        const minPrice = priceExtent[0];
        const maxPrice = priceExtent[1];
        const diff = maxPrice - minPrice;
        const padding = Math.max(diff * 0.05, maxPrice * 0.0015);

        xScale.domain(timeDomain);
        yScale.domain([minPrice - padding, maxPrice + padding]);

        // ===== Actualizar ejes =====
        xAxisGroup.transition().duration(120)
            .call(d3.axisBottom(xScale).ticks(6).tickFormat(d3.timeFormat("%H:%M")));

        yAxisGroup.transition().duration(120)
            .call(d3.axisRight(yScale).ticks(5).tickFormat(d => `$${d3.format(",.0f")(d)}`));

        // ===== Grid horizontal =====
        svg.select(".grid")
            .call(d3.axisLeft(yScale)
                .tickSize(-innerWidth)
                .tickFormat(""))
            .selectAll("line")
            .attr("stroke", "#e5e7eb")
            .attr("stroke-opacity", 0.5);

        // ===== Determinar tendencia (color) =====
        const last = priceData[priceData.length - 1];
        const previous = priceData[priceData.length - 2] || last;
        const rising = last.price >= previous.price;

        // ===== Animar línea y área =====
        path.datum(priceData)
            .transition().duration(120)
            .attr("d", line)
            .attr("stroke", rising ? "#22c55e" : "#ef4444");

        areaPath.datum(priceData)
            .transition().duration(120)
            .attr("d", area)
            .attr("fill-opacity", 1);

        // ===== Actualizar punto y etiqueta del precio actual =====
        currentDot
            .attr("cx", xScale(last.time))
            .attr("cy", yScale(last.price))
            .style("opacity", 1);

        currentPriceLabel
            .attr("x", xScale(last.time) + 8)
            .attr("y", yScale(last.price))
            .text(`$${d3.format(",.2f")(last.price)}`)
            .style("fill", rising ? "#16a34a" : "#dc2626")
            .style("opacity", 1);
    }

    // ==================== EXPORTAR ====================
    // Exportar función render para uso desde app.js

    window.Charts.RealtimeWidget = { render };
})();
