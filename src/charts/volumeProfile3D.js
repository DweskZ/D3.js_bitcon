/**
 * Volume Profile 3D - El ÚNICO gráfico que muestra divergencias precio-volumen
 * 
 * VALOR REAL QUE OTROS GRÁFICOS NO DAN:
 * ========================================
 * Muestra dónde SE NEGOCIÓ el volumen en cada nivel de precio
 * - NO es solo "cuánto volumen hubo"
 * - ES "a qué PRECIOS se concentró la negociación"
 * 
 * USO PARA TRADERS:
 * ==================
 * 1. POC (Point of Control) = Precio con MÁS volumen = zona de equilibrio
 * 2. Zonas con poco volumen = Precio pasa rápido (soporte/resistencia débil)
 * 3. Zonas con mucho volumen = Precio se "pega" ahí (soporte/resistencia fuerte)
 * 
 * VISUALIZACIÓN 3D:
 * ==================
 * - Eje X: Tiempo (días)
 * - Eje Y: Precio (niveles de $)
 * - Eje Z (profundidad): Volumen negociado a ese precio en ese día
 * - Color: Verde = precio subió ese día, Rojo = precio bajó
 * 
 * INSIGHTS ÚNICOS:
 * =================
 * ✓ Ver "huecos" de volumen = zonas que el precio atravesará rápido
 * ✓ Ver "muros" de volumen = zonas donde el precio se estancará
 * ✓ Identificar POC histórico = dónde el mercado considera "justo el precio"
 * ✓ Divergencias: precio sube pero volumen se concentra abajo = posible reversión
 */

(function () {
    'use strict';

    /**
     * Procesa datos recientes (últimos 15 días) para el perfil de volumen.
     * @param {Array} data - Array de datos OHLCV
     * @returns {Array} Array de 15 días máximo con propiedades estandarizadas
     */
    function processRecentData(data) {
        return data.slice(-15).map((d, i) => ({
            index: i,
            date: d.date,
            dayName: d.dayName || `Día ${i+1}`,
            open: d.open || d.price,
            high: d.high || d.price,
            low: d.low || d.price,
            close: d.close || d.price,
            volume: d.volume || 0,
            positive: (d.close || d.price) >= (d.open || d.price)
        }));
    }

    /**
     * Calcula la distribución de volumen en niveles de precio (bins).
     * @param {Array} recentData - Datos procesados del período
     * @param {number} numLevels - Cantidad de niveles de precio
     * @returns {Object} Objeto con volumeProfile, priceMin, priceMax
     */
    function calculateVolumeProfile(recentData, numLevels = 20) {
        const allPrices = recentData.flatMap(d => [d.open, d.high, d.low, d.close]);
        const priceMin = Math.min(...allPrices);
        const priceMax = Math.max(...allPrices);
        const priceStep = (priceMax - priceMin) / numLevels;

        const volumeProfile = [];
        
        recentData.forEach(day => {
            for (let level = 0; level < numLevels; level++) {
                const levelPrice = priceMin + (level * priceStep);
                const levelPriceHigh = levelPrice + priceStep;
                
                let volumeAtLevel = 0;
                
                if (levelPriceHigh >= day.low && levelPrice <= day.high) {
                    const distanceToClose = Math.abs(levelPrice - day.close);
                    const maxDistance = day.high - day.low || 1;
                    const weight = 1 - (distanceToClose / maxDistance);
                    volumeAtLevel = day.volume * Math.max(0, weight) / numLevels;
                }
                
                volumeProfile.push({
                    dayIndex: day.index,
                    levelIndex: level,
                    price: levelPrice,
                    volume: volumeAtLevel,
                    dayColor: day.positive ? '#10b981' : '#ef4444'
                });
            }
        });

        return { volumeProfile, priceMin, priceMax };
    }

    /**
     * Crea escalas D3 para proyección 3D a 2D.
     * @param {number} numLevels - Cantidad de niveles
     * @param {Array} recentData - Datos del período
     * @param {number} maxVolume - Volumen máximo para normalización
     * @returns {Object} Objeto con xScale, yScale, zScale
     */
    function createScales(numLevels, recentData, maxVolume) {
        const xScale = d3.scaleLinear()
            .domain([0, recentData.length - 1])
            .range([-200, 200]);

        const yScale = d3.scaleLinear()
            .domain([0, numLevels - 1])
            .range([-150, 150]);

        const zScale = d3.scaleLinear()
            .domain([0, maxVolume])
            .range([0, 120]);

        return { xScale, yScale, zScale };
    }

    /**
     * Proyecta coordenadas 3D a 2D usando rotación isométrica.
     * @param {number} x, y, z - Coordenadas 3D
     * @param {number} angleX, angleY - Ángulos de rotación
     * @returns {Object} Objeto con x, y (2D) y z (profundidad para ordenamiento)
     */
    function createProjector(angleX, angleY) {
        return function project3D(x, y, z) {
            const cosX = Math.cos(angleX);
            const sinX = Math.sin(angleX);
            const cosY = Math.cos(angleY);
            const sinY = Math.sin(angleY);

            let yRot = y * cosX - z * sinX;
            let zRot = y * sinX + z * cosX;
            let xRot = x * cosY + zRot * sinY;
            zRot = -x * sinY + zRot * cosY;

            const screenX = (xRot - yRot) * 0.866;
            const screenY = (xRot + yRot) * 0.5 - zRot * 0.7;

            return { x: screenX, y: screenY, z: zRot };
        };
    }

    /**
     * Dibuja los ejes 3D (X=Tiempo, Y=Precio, Z=Volumen).
     * @param {D3Selection} mainGroup - Grupo SVG principal
     * @param {Object} config - Configuración con scales, project3D, center coords, dimensions
     */
    function drawAxes3D(mainGroup, config) {
        const { xScale, yScale, zScale, project3D, centerX, centerY, recentData, priceMax, numLevels, maxVolumeAtLevel } = config;
        
        const axisColor = "#475569";
        const axisWidth = 1.5;
        const labelColor = "#94a3b8";
        const fontSize = "11px";

        // Eje X (Tiempo)
        const x1 = project3D(xScale(0), yScale(0), 0);
        const x2 = project3D(xScale(recentData.length - 1), yScale(0), 0);
        mainGroup.append("line")
            .attr("x1", centerX + x1.x).attr("y1", centerY + x1.y)
            .attr("x2", centerX + x2.x).attr("y2", centerY + x2.y)
            .attr("stroke", axisColor).attr("stroke-width", axisWidth);

        // Eje Y (Precio)
        const y1 = project3D(xScale(0), yScale(0), 0);
        const y2 = project3D(xScale(0), yScale(numLevels - 1), 0);
        mainGroup.append("line")
            .attr("x1", centerX + y1.x).attr("y1", centerY + y1.y)
            .attr("x2", centerX + y2.x).attr("y2", centerY + y2.y)
            .attr("stroke", axisColor).attr("stroke-width", axisWidth);

        // Eje Z (Volumen)
        const z1 = project3D(xScale(0), yScale(0), 0);
        const z2 = project3D(xScale(0), yScale(0), zScale(maxVolumeAtLevel));
        mainGroup.append("line")
            .attr("x1", centerX + z1.x).attr("y1", centerY + z1.y)
            .attr("x2", centerX + z2.x).attr("y2", centerY + z2.y)
            .attr("stroke", axisColor).attr("stroke-width", axisWidth);

        // Etiquetas de ejes
        const xLabel = project3D(xScale(recentData.length - 1) + 30, yScale(0), 0);
        mainGroup.append("text")
            .attr("x", centerX + xLabel.x).attr("y", centerY + xLabel.y)
            .attr("fill", labelColor).attr("font-size", fontSize)
            .text("Tiempo");

        const yLabel = project3D(xScale(0) - 20, yScale(numLevels - 1) + 20, 0);
        mainGroup.append("text")
            .attr("x", centerX + yLabel.x).attr("y", centerY + yLabel.y)
            .attr("fill", labelColor).attr("font-size", fontSize)
            .text(`$${Math.round(priceMax)}`);

        const zLabel = project3D(xScale(0), yScale(0), zScale(maxVolumeAtLevel) + 20);
        mainGroup.append("text")
            .attr("x", centerX + zLabel.x).attr("y", centerY + zLabel.y - 10)
            .attr("fill", labelColor).attr("font-size", fontSize)
            .text("Vol");
    }

    /**
     * Dibuja las barras 3D del perfil de volumen.
     * @param {D3Selection} mainGroup - Grupo SVG principal
     * @param {Array} volumeProfile - Datos del perfil de volumen
     * @param {Object} config - Configuración con scales, project3D, maxVolume, etc.
     * @param {Function} showTooltip - Callback para mostrar tooltip
     */
    function drawVolumeProfile3D(mainGroup, volumeProfile, config, showTooltip) {
        const { xScale, yScale, zScale, project3D, centerX, centerY, maxVolumeAtLevel } = config;
        
        const sortedProfile = [...volumeProfile].sort((a, b) => {
            const pA = project3D(xScale(a.dayIndex), yScale(a.levelIndex), zScale(a.volume));
            const pB = project3D(xScale(b.dayIndex), yScale(b.levelIndex), zScale(b.volume));
            return pA.z - pB.z;
        });

        const barWidth = 8;
        const barHeight = 6;

        sortedProfile.forEach(point => {
            if (point.volume < maxVolumeAtLevel * 0.01) return;

            const x = xScale(point.dayIndex);
            const y = yScale(point.levelIndex);
            const z = zScale(point.volume);

            const p1 = project3D(x - barWidth/2, y - barHeight/2, 0);
            const p2 = project3D(x + barWidth/2, y - barHeight/2, 0);
            const p5 = project3D(x - barWidth/2, y - barHeight/2, z);
            const p6 = project3D(x + barWidth/2, y - barHeight/2, z);
            const p7 = project3D(x + barWidth/2, y + barHeight/2, z);
            const p8 = project3D(x - barWidth/2, y + barHeight/2, z);

            const opacity = 0.3 + (point.volume / maxVolumeAtLevel) * 0.6;
            
            mainGroup.append("polygon")
                .attr("points", `
                    ${centerX + p1.x},${centerY + p1.y}
                    ${centerX + p2.x},${centerY + p2.y}
                    ${centerX + p6.x},${centerY + p6.y}
                    ${centerX + p5.x},${centerY + p5.y}
                `)
                .attr("fill", point.dayColor)
                .attr("opacity", opacity)
                .attr("stroke", point.dayColor === '#10b981' ? '#059669' : '#dc2626')
                .attr("stroke-width", 0.5)
                .style("cursor", "pointer")
                .on("mouseenter", function(event) {
                    d3.select(this).attr("opacity", 1).attr("stroke-width", 2);
                    showTooltip(event, point);
                })
                .on("mouseleave", function() {
                    d3.select(this).attr("opacity", opacity).attr("stroke-width", 0.5);
                    hideTooltip();
                })
                .on("mousemove", function(event) {
                    updateTooltipPosition(event);
                });

            mainGroup.append("polygon")
                .attr("points", `
                    ${centerX + p5.x},${centerY + p5.y}
                    ${centerX + p6.x},${centerY + p6.y}
                    ${centerX + p7.x},${centerY + p7.y}
                    ${centerX + p8.x},${centerY + p8.y}
                `)
                .attr("fill", point.dayColor)
                .attr("opacity", opacity + 0.2)
                .attr("stroke", "none");
        });
    }

    /**
     * Dibuja la línea de progresión de precios de cierre.
     * @param {D3Selection} mainGroup - Grupo SVG principal
     * @param {Array} recentData - Datos del período
     * @param {Object} config - Configuración con scales, project3D, etc.
     */
    function drawPriceLine3D(mainGroup, recentData, config) {
        const { xScale, yScale, project3D, centerX, centerY, priceMin, priceMax } = config;
        const priceRange = priceMax - priceMin;
        const numLevels = 20;
        const priceStep = priceRange / numLevels;

        const linePoints = recentData.map(d => {
            const priceLevel = Math.round((d.close - priceMin) / priceStep);
            const x = xScale(d.index);
            const y = yScale(priceLevel);
            return project3D(x, y, 0);
        });

        mainGroup.append("polyline")
            .attr("points", linePoints.map(p => `${centerX + p.x},${centerY + p.y}`).join(" "))
            .attr("fill", "none")
            .attr("stroke", "#3b82f6")
            .attr("stroke-width", 2.5)
            .attr("stroke-dasharray", "5,5")
            .attr("opacity", 0.8);

        linePoints.forEach((p, i) => {
            mainGroup.append("circle")
                .attr("cx", centerX + p.x)
                .attr("cy", centerY + p.y)
                .attr("r", 3.5)
                .attr("fill", recentData[i].positive ? '#10b981' : '#ef4444')
                .attr("stroke", "#ffffff")
                .attr("stroke-width", 1.5);
        });
    }

    /**
     * Dibuja la leyenda y guía de uso.
     * @param {D3Selection} mainGroup - Grupo SVG principal
     * @param {number} width - Ancho del contenedor
     * @param {number} height - Alto del contenedor
     */
    function drawLegend3D(mainGroup, width, height) {
        const legendX = width - 250;
        const legendY = 20;

        mainGroup.append("rect")
            .attr("x", legendX).attr("y", legendY)
            .attr("width", 230).attr("height", 160)
            .attr("fill", "rgba(15, 23, 42, 0.85)")
            .attr("stroke", "#475569")
            .attr("stroke-width", 1)
            .attr("rx", 8);

        mainGroup.append("text")
            .attr("x", legendX + 12).attr("y", legendY + 22)
            .attr("fill", "#f1f5f9")
            .attr("font-size", "13px")
            .attr("font-weight", "600")
            .text("Volume Profile 3D");

        const items = [
            { color: '#10b981', label: 'Precio ↑' },
            { color: '#ef4444', label: 'Precio ↓' }
        ];

        items.forEach((item, i) => {
            mainGroup.append("rect")
                .attr("x", legendX + 12)
                .attr("y", legendY + 45 + i * 22)
                .attr("width", 12).attr("height", 12)
                .attr("fill", item.color);

            mainGroup.append("text")
                .attr("x", legendX + 30)
                .attr("y", legendY + 55 + i * 22)
                .attr("fill", "#cbd5e1")
                .attr("font-size", "11px")
                .text(item.label);
        });

        const instructions = [
            "• Profundidad = Volumen",
            "• Barras largas = Mucho volumen",
            "• Huecos = Zonas débiles",
            "• Arrastra para rotar"
        ];

        instructions.forEach((text, i) => {
            mainGroup.append("text")
                .attr("x", legendX + 12)
                .attr("y", legendY + 100 + i * 15)
                .attr("fill", "#94a3b8")
                .attr("font-size", "10px")
                .text(text);
        });
    }

    function showTooltip(event, point, recentData) {
        const tooltip = d3.select("body").selectAll(".tooltip-volume3d").data([null]);
        const tooltipEnter = tooltip.enter().append("div").attr("class", "tooltip-volume3d");
        
        const tooltipDiv = tooltip.merge(tooltipEnter)
            .style("position", "absolute")
            .style("background", "rgba(15, 23, 42, 0.95)")
            .style("color", "white")
            .style("padding", "10px 14px")
            .style("border-radius", "6px")
            .style("font-size", "11px")
            .style("pointer-events", "none")
            .style("z-index", "1000")
            .style("border", "1px solid rgba(255, 255, 255, 0.2)");

        const day = recentData[point.dayIndex];
        const priceMin = Math.min(...recentData.flatMap(d => [d.open, d.high, d.low, d.close]));
        const priceMax = Math.max(...recentData.flatMap(d => [d.open, d.high, d.low, d.close]));

        tooltipDiv.html(`
            <strong>${day.dayName}</strong><br/>
            Precio: $${point.price.toFixed(2)}<br/>
            Volumen: $${(point.volume / 1e9).toFixed(2)}B<br/>
            Nivel: ${Math.round((point.price - priceMin) / (priceMax - priceMin) * 100)}%
        `);

        updateTooltipPosition(event);
    }

    function updateTooltipPosition(event) {
        d3.selectAll(".tooltip-volume3d")
            .style("left", (event.pageX + 12) + "px")
            .style("top", (event.pageY - 10) + "px");
    }

    function hideTooltip() {
        d3.selectAll(".tooltip-volume3d").remove();
    }

    function render(selector, data, options) {
        const { width = 900, height = 600 } = options;

        // Limpiar
        d3.select(selector).selectAll("*").remove();

        if (!data || data.length === 0) {
            d3.select(selector).append("div")
                .style("text-align", "center")
                .style("padding", "40px")
                .style("color", "#64748b")
                .text("No hay datos disponibles");
            return;
        }

        // Procesar datos: últimos 15 días para claridad
        const recentData = data.slice(-15).map((d, i) => ({
            index: i,
            date: d.date,
            dayName: d.dayName || `Día ${i+1}`,
            open: d.open || d.price,
            high: d.high || d.price,
            low: d.low || d.price,
            close: d.close || d.price,
            volume: d.volume || 0,
            positive: (d.close || d.price) >= (d.open || d.price)
        }));

        // Calcular distribución de volumen por precio
        // Dividimos el rango de precios en 20 niveles (bins)
        const allPrices = recentData.flatMap(d => [d.open, d.high, d.low, d.close]);
        const priceMin = Math.min(...allPrices);
        const priceMax = Math.max(...allPrices);
        const numLevels = 20;
        const priceStep = (priceMax - priceMin) / numLevels;

        // Para cada día y cada nivel de precio, estimar volumen
        const volumeProfile = [];
        
        recentData.forEach(day => {
            const dayProfile = [];
            const rangePct = day.high - day.low;
            
            for (let level = 0; level < numLevels; level++) {
                const levelPrice = priceMin + (level * priceStep);
                const levelPriceHigh = levelPrice + priceStep;
                
                // Estimar qué % del volumen del día se negoció a este nivel de precio
                let volumeAtLevel = 0;
                
                // Si el precio está dentro del rango OHLC del día
                if (levelPriceHigh >= day.low && levelPrice <= day.high) {
                    // Estimación simple: distribución triangular centrada en el close
                    const distanceToClose = Math.abs(levelPrice - day.close);
                    const maxDistance = day.high - day.low || 1;
                    const weight = 1 - (distanceToClose / maxDistance);
                    volumeAtLevel = day.volume * Math.max(0, weight) / numLevels;
                }
                
                dayProfile.push({
                    dayIndex: day.index,
                    levelIndex: level,
                    price: levelPrice,
                    volume: volumeAtLevel,
                    dayColor: day.positive ? '#10b981' : '#ef4444'
                });
            }
            
            volumeProfile.push(...dayProfile);
        });

        // Encontrar volumen máximo para normalización
        const maxVolumeAtLevel = Math.max(...volumeProfile.map(p => p.volume));

        // Crear SVG
        const svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .style("background", "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)");

        const centerX = width / 2;
        const centerY = height / 2;

        // Estado de rotación (ángulos optimizados para vista inicial centrada)
        let angleX = -0.4;
        let angleY = 0.8;
        let isDrag = false;
        let dragStartX = 0, dragStartY = 0;

        const mainGroup = svg.append("g");

        // Proyección isométrica 3D
        function project3D(x, y, z) {
            // Rotaciones
            const cosX = Math.cos(angleX);
            const sinX = Math.sin(angleX);
            const cosY = Math.cos(angleY);
            const sinY = Math.sin(angleY);

            let yRot = y * cosX - z * sinX;
            let zRot = y * sinX + z * cosX;

            let xRot = x * cosY + zRot * sinY;
            zRot = -x * sinY + zRot * cosY;

            // Proyección isométrica
            const screenX = (xRot - yRot) * 0.866;
            const screenY = (xRot + yRot) * 0.5 - zRot * 0.7;

            return { x: screenX, y: screenY, z: zRot };
        }

        // Escalas
        const xScale = d3.scaleLinear()
            .domain([0, recentData.length - 1])
            .range([-200, 200]);

        const yScale = d3.scaleLinear()
            .domain([0, numLevels - 1])
            .range([-150, 150]);

        const zScale = d3.scaleLinear()
            .domain([0, maxVolumeAtLevel])
            .range([0, 120]);

        function redraw() {
            mainGroup.selectAll("*").remove();

            // Dibujar ejes
            drawAxes();

            // Dibujar barras de volumen profile
            drawVolumeProfile();

            // Dibujar línea de precio
            drawPriceLine();

            // Dibujar leyenda
            drawLegend();
        }

        function drawAxes() {
            // Ejes básicos
            const axisColor = "#475569";
            const axisWidth = 1.5;

            // Eje X (Tiempo)
            const x1 = project3D(xScale(0), yScale(0), 0);
            const x2 = project3D(xScale(recentData.length - 1), yScale(0), 0);
            mainGroup.append("line")
                .attr("x1", centerX + x1.x).attr("y1", centerY + x1.y)
                .attr("x2", centerX + x2.x).attr("y2", centerY + x2.y)
                .attr("stroke", axisColor).attr("stroke-width", axisWidth);

            // Eje Y (Precio)
            const y1 = project3D(xScale(0), yScale(0), 0);
            const y2 = project3D(xScale(0), yScale(numLevels - 1), 0);
            mainGroup.append("line")
                .attr("x1", centerX + y1.x).attr("y1", centerY + y1.y)
                .attr("x2", centerX + y2.x).attr("y2", centerY + y2.y)
                .attr("stroke", axisColor).attr("stroke-width", axisWidth);

            // Eje Z (Volumen)
            const z1 = project3D(xScale(0), yScale(0), 0);
            const z2 = project3D(xScale(0), yScale(0), zScale(maxVolumeAtLevel));
            mainGroup.append("line")
                .attr("x1", centerX + z1.x).attr("y1", centerY + z1.y)
                .attr("x2", centerX + z2.x).attr("y2", centerY + z2.y)
                .attr("stroke", axisColor).attr("stroke-width", axisWidth);

            // Etiquetas
            const labelColor = "#94a3b8";
            const fontSize = "11px";

            const xLabel = project3D(xScale(recentData.length - 1) + 30, yScale(0), 0);
            mainGroup.append("text")
                .attr("x", centerX + xLabel.x).attr("y", centerY + xLabel.y)
                .attr("fill", labelColor).attr("font-size", fontSize)
                .text("Tiempo");

            const yLabel = project3D(xScale(0) - 20, yScale(numLevels - 1) + 20, 0);
            mainGroup.append("text")
                .attr("x", centerX + yLabel.x).attr("y", centerY + yLabel.y)
                .attr("fill", labelColor).attr("font-size", fontSize)
                .text(`$${Math.round(priceMax)}`);

            const zLabel = project3D(xScale(0), yScale(0), zScale(maxVolumeAtLevel) + 20);
            mainGroup.append("text")
                .attr("x", centerX + zLabel.x).attr("y", centerY + zLabel.y - 10)
                .attr("fill", labelColor).attr("font-size", fontSize)
                .text("Vol");
        }

        function drawVolumeProfile() {
            // Ordenar por profundidad (z) para correcto rendering
            const sortedProfile = [...volumeProfile].sort((a, b) => {
                const pA = project3D(xScale(a.dayIndex), yScale(a.levelIndex), zScale(a.volume));
                const pB = project3D(xScale(b.dayIndex), yScale(b.levelIndex), zScale(b.volume));
                return pA.z - pB.z; // Atrás primero
            });

            sortedProfile.forEach(point => {
                if (point.volume < maxVolumeAtLevel * 0.01) return; // Skip muy pequeños

                const x = xScale(point.dayIndex);
                const y = yScale(point.levelIndex);
                const z = zScale(point.volume);

                const barWidth = 8;
                const barHeight = 6;

                // Puntos de la barra 3D
                const p1 = project3D(x - barWidth/2, y - barHeight/2, 0);
                const p2 = project3D(x + barWidth/2, y - barHeight/2, 0);
                const p3 = project3D(x + barWidth/2, y + barHeight/2, 0);
                const p4 = project3D(x - barWidth/2, y + barHeight/2, 0);

                const p5 = project3D(x - barWidth/2, y - barHeight/2, z);
                const p6 = project3D(x + barWidth/2, y - barHeight/2, z);
                const p7 = project3D(x + barWidth/2, y + barHeight/2, z);
                const p8 = project3D(x - barWidth/2, y + barHeight/2, z);

                // Cara frontal
                const opacity = 0.3 + (point.volume / maxVolumeAtLevel) * 0.6;
                
                mainGroup.append("polygon")
                    .attr("points", `
                        ${centerX + p1.x},${centerY + p1.y}
                        ${centerX + p2.x},${centerY + p2.y}
                        ${centerX + p6.x},${centerY + p6.y}
                        ${centerX + p5.x},${centerY + p5.y}
                    `)
                    .attr("fill", point.dayColor)
                    .attr("opacity", opacity)
                    .attr("stroke", point.dayColor === '#10b981' ? '#059669' : '#dc2626')
                    .attr("stroke-width", 0.5)
                    .style("cursor", "pointer")
                    .on("mouseenter", function(event) {
                        d3.select(this).attr("opacity", 1).attr("stroke-width", 2);
                        showTooltip(event, point);
                    })
                    .on("mouseleave", function() {
                        d3.select(this).attr("opacity", opacity).attr("stroke-width", 0.5);
                        hideTooltip();
                    })
                    .on("mousemove", function(event) {
                        updateTooltipPosition(event);
                    });

                // Tope (cara superior)
                mainGroup.append("polygon")
                    .attr("points", `
                        ${centerX + p5.x},${centerY + p5.y}
                        ${centerX + p6.x},${centerY + p6.y}
                        ${centerX + p7.x},${centerY + p7.y}
                        ${centerX + p8.x},${centerY + p8.y}
                    `)
                    .attr("fill", point.dayColor)
                    .attr("opacity", opacity + 0.2)
                    .attr("stroke", "none");
            });
        }

        function drawPriceLine() {
            // Línea que conecta los precios de cierre
            const linePoints = recentData.map(d => {
                const priceLevel = Math.round((d.close - priceMin) / priceStep);
                const x = xScale(d.index);
                const y = yScale(priceLevel);
                return project3D(x, y, 0);
            });

            mainGroup.append("polyline")
                .attr("points", linePoints.map(p => `${centerX + p.x},${centerY + p.y}`).join(" "))
                .attr("fill", "none")
                .attr("stroke", "#3b82f6")
                .attr("stroke-width", 2.5)
                .attr("stroke-dasharray", "5,5")
                .attr("opacity", 0.8);

            // Puntos en la línea
            linePoints.forEach((p, i) => {
                mainGroup.append("circle")
                    .attr("cx", centerX + p.x)
                    .attr("cy", centerY + p.y)
                    .attr("r", 3.5)
                    .attr("fill", recentData[i].positive ? '#10b981' : '#ef4444')
                    .attr("stroke", "#ffffff")
                    .attr("stroke-width", 1.5);
            });
        }

        function drawLegend() {
            const legendX = width - 250;
            const legendY = 20;

            mainGroup.append("rect")
                .attr("x", legendX).attr("y", legendY)
                .attr("width", 230).attr("height", 160)
                .attr("fill", "rgba(15, 23, 42, 0.85)")
                .attr("stroke", "#475569")
                .attr("stroke-width", 1)
                .attr("rx", 8);

            // Título
            mainGroup.append("text")
                .attr("x", legendX + 12).attr("y", legendY + 22)
                .attr("fill", "#f1f5f9")
                .attr("font-size", "13px")
                .attr("font-weight", "600")
                .text("Volume Profile 3D");

            // Items
            const items = [
                { color: '#10b981', label: 'Precio ↑' },
                { color: '#ef4444', label: 'Precio ↓' },
            ];

            items.forEach((item, i) => {
                mainGroup.append("rect")
                    .attr("x", legendX + 12)
                    .attr("y", legendY + 45 + i * 22)
                    .attr("width", 12).attr("height", 12)
                    .attr("fill", item.color);

                mainGroup.append("text")
                    .attr("x", legendX + 30)
                    .attr("y", legendY + 55 + i * 22)
                    .attr("fill", "#cbd5e1")
                    .attr("font-size", "11px")
                    .text(item.label);
            });

            // Instrucciones
            const instructions = [
                "• Profundidad = Volumen",
                "• Barras largas = Mucho volumen",
                "• Huecos = Zonas débiles",
                "• Arrastra para rotar"
            ];

            instructions.forEach((text, i) => {
                mainGroup.append("text")
                    .attr("x", legendX + 12)
                    .attr("y", legendY + 100 + i * 15)
                    .attr("fill", "#94a3b8")
                    .attr("font-size", "10px")
                    .text(text);
            });
        }

        function showTooltip(event, point) {
            const tooltip = d3.select("body").selectAll(".tooltip-volume3d").data([null]);
            const tooltipEnter = tooltip.enter().append("div").attr("class", "tooltip-volume3d");
            
            const tooltipDiv = tooltip.merge(tooltipEnter)
                .style("position", "absolute")
                .style("background", "rgba(15, 23, 42, 0.95)")
                .style("color", "white")
                .style("padding", "10px 14px")
                .style("border-radius", "6px")
                .style("font-size", "11px")
                .style("pointer-events", "none")
                .style("z-index", "1000")
                .style("border", "1px solid rgba(255, 255, 255, 0.2)");

            const day = recentData[point.dayIndex];
            tooltipDiv.html(`
                <strong>${day.dayName}</strong><br/>
                Precio: $${point.price.toFixed(2)}<br/>
                Volumen: $${(point.volume / 1e9).toFixed(2)}B<br/>
                Nivel: ${Math.round((point.price - priceMin) / (priceMax - priceMin) * 100)}%
            `);

            updateTooltipPosition(event);
        }

        function updateTooltipPosition(event) {
            d3.selectAll(".tooltip-volume3d")
                .style("left", (event.pageX + 12) + "px")
                .style("top", (event.pageY - 10) + "px");
        }

        function hideTooltip() {
            d3.selectAll(".tooltip-volume3d").remove();
        }

        // Interactividad
        svg.on("mousedown", function(event) {
            isDrag = true;
            dragStartX = event.clientX;
            dragStartY = event.clientY;
            svg.style("cursor", "grabbing");
        })
        .on("mousemove", function(event) {
            if (isDrag) {
                const deltaX = (event.clientX - dragStartX) * 0.008;
                const deltaY = (event.clientY - dragStartY) * 0.008;
                angleY += deltaX;
                angleX += deltaY;
                dragStartX = event.clientX;
                dragStartY = event.clientY;
                redraw();
            }
        })
        .on("mouseup", function() {
            isDrag = false;
            svg.style("cursor", "grab");
        })
        .on("wheel", function(event) {
            event.preventDefault();
        });

        svg.style("cursor", "grab");

        // Renderizado inicial
        redraw();
    }

    // Exportar
    if (!window.Charts) window.Charts = {};
    window.Charts.VolumeProfile3D = { render };

})();
