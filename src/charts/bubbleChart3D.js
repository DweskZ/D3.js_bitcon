/**
 * Bubble Chart 3D - Visualización Multidimensional de Bitcoin
 * 
 * Gráfico de burbujas 3D proyectado isométricamente:
 * - Eje X (azul): Precio en USD
 * - Eje Y (morado): Volumen de trading
 * - Eje Z (cian): Progresión temporal
 * - Color: Verde (precio sube) | Rojo (precio baja)
 * - Tamaño burbuja: Volatilidad del día
 * 
 * Interactivo: arrastra con el ratón para rotar la vista 3D.
 */

(function () {
    let angleX = 0.4;
    let angleY = 0.7;
    let isDragging = false;
    let lastX = 0, lastY = 0;

    /**
     * Proyecta coordenadas 3D a 2D usando rotación isométrica.
     * @param {number} x - Coordenada X
     * @param {number} y - Coordenada Y
     * @param {number} z - Coordenada Z
     * @returns {Object} Objeto con coordenadas x, y proyectadas
     */
    function project(x, y, z) {
        const cosX = Math.cos(angleX);
        const sinX = Math.sin(angleX);
        const cosY = Math.cos(angleY);
        const sinY = Math.sin(angleY);

        let py = y * cosX - z * sinX;
        let pz = y * sinX + z * cosX;
        let px = x * cosY + pz * sinY;
        pz = -x * sinY + pz * cosY;

        const screenX = (px - py) * 0.866;
        const screenY = (px + py) * 0.5 - pz;

        return { x: screenX, y: screenY };
    }

    /**
     * Procesa y normaliza los datos para el bubble chart 3D.
     * @param {Array} data - Array de datos con propiedades price, volume, volatilityPct, etc.
     * @returns {Object} Objeto con points, priceExtent, volumeExtent, volatilityExtent
     */
    function processData(data) {
        const points = data.map((d, i) => {
            const price = d.price || d.close || 0;
            const volume = d.volume || 0;
            const volatility = Math.abs(d.volatilityPct || d.absChangePct || 0);
            const change = d.priceChangePct ?? d.absChangePct ?? 0;
            const date = d.date || new Date(d.timestamp || d.time || Date.now());

            return { price, volume, volatility, change, date, index: i };
        }).filter(d => d.price > 0);

        const priceExtent = d3.extent(points, d => d.price);
        const volumeExtent = d3.extent(points, d => d.volume);
        const volatilityExtent = d3.extent(points, d => d.volatility);

        return { points, priceExtent, volumeExtent, volatilityExtent };
    }

    /**
     * Normaliza puntos a coordenadas 3D escaladas.
     * @param {Array} points - Array de puntos procesados
     * @param {Array} priceExtent - [min, max] de precios
     * @param {Array} volumeExtent - [min, max] de volúmenes
     * @param {Array} volatilityExtent - [min, max] de volatilidades
     * @returns {Array} Array de puntos con coordenadas x, y, z, size, color
     */
    function scalePoints(points, priceExtent, volumeExtent, volatilityExtent) {
        const priceRange = (priceExtent[1] - priceExtent[0]) || 1;
        const volumeRange = (volumeExtent[1] - volumeExtent[0]) || 1;
        const volRange = (volatilityExtent[1] - volatilityExtent[0]) || 1;

        return points.map((d, i) => {
            const x = ((d.price - priceExtent[0]) / priceRange - 0.5) * 220;
            const y = ((d.volume - volumeExtent[0]) / volumeRange - 0.5) * 220;
            const z = (i / Math.max(points.length - 1, 1)) * 220 - 110;
            const size = ((d.volatility - volatilityExtent[0]) / volRange) * 18 + 8;
            const color = d.change >= 0 ? '#10b981' : '#ef4444';
            
            return { 
                x, y, z, size, color, 
                price: d.price, 
                volume: d.volume, 
                volatility: d.volatility, 
                change: d.change, 
                date: d.date, 
                index: d.index 
            };
        });
    }

    /**
     * Dibuja la cuadrícula de referencia 3D.
     * @param {D3Selection} g - Grupo SVG de D3
     */
    function drawGrid(g) {
        const gridSteps = 4;
        const gridVals = d3.range(-0.5, 0.51, 1 / gridSteps);
        const gridScale = 140;
        const gridLines = [];

        gridVals.forEach(t => {
            gridLines.push([project(-gridScale, t * gridScale, -gridScale), project(gridScale, t * gridScale, -gridScale)]);
            gridLines.push([project(-gridScale, t * gridScale, gridScale), project(gridScale, t * gridScale, gridScale)]);
            gridLines.push([project(t * gridScale, -gridScale, -gridScale), project(t * gridScale, gridScale, -gridScale)]);
            gridLines.push([project(t * gridScale, -gridScale, gridScale), project(t * gridScale, gridScale, gridScale)]);
        });

        g.selectAll(".grid-line")
            .data(gridLines)
            .enter()
            .append("line")
            .attr("class", "grid-line")
            .attr("x1", d => d[0].x)
            .attr("y1", d => d[0].y)
            .attr("x2", d => d[1].x)
            .attr("y2", d => d[1].y)
            .attr("stroke", "#e2e8f0")
            .attr("stroke-width", 1)
            .attr("opacity", 0.8);
    }

    /**
     * Dibuja la línea de progresión temporal.
     * @param {D3Selection} g - Grupo SVG de D3
     * @param {Array} projectedPoints - Puntos con proyección calculada
     */
    function drawTimelinePath(g, projectedPoints) {
        const line = d3.line()
            .x(d => d.proj.x)
            .y(d => d.proj.y);

        g.append("path")
            .attr("d", line(projectedPoints))
            .attr("stroke", "#cbd5e1")
            .attr("stroke-width", 1.4)
            .attr("fill", "none")
            .attr("opacity", 0.7);
    }

    /**
     * Dibuja las burbujas 3D con interactividad.
     * @param {D3Selection} g - Grupo SVG de D3
     * @param {Array} projectedPoints - Puntos proyectados
     */
    function drawBubbles(g, projectedPoints) {
        g.selectAll("circle")
            .data(projectedPoints)
            .enter()
            .append("circle")
            .attr("cx", d => d.proj.x)
            .attr("cy", d => d.proj.y)
            .attr("r", d => Math.max(d.size, 10))
            .attr("fill", d => d.color)
            .attr("stroke", "#0f172a")
            .attr("stroke-width", 1.6)
            .attr("opacity", 0.9)
            .on("mouseover", function (event, hovered) {
                d3.selectAll("circle")
                    .attr("opacity", p => p === hovered ? 1 : 0.2)
                    .attr("stroke-width", p => p === hovered ? 3 : 1.6);

                window.Helpers.showTooltip(event, `
                    <div style="text-align: center;">
                        <strong>Bitcoin - Día ${hovered.index + 1}</strong><br>
                        <span style="font-size: 0.9em;">
                            Precio: $${d3.format(",.2f")(hovered.price)}<br>
                            Volumen: $${d3.format(",.0f")(hovered.volume)}<br>
                            Volatilidad: ${d3.format(".2f")(hovered.volatility)}%<br>
                            Cambio: <span style="color: ${hovered.change >= 0 ? '#10b981' : '#ef4444'};">
                                ${d3.format("+.2f")(hovered.change)}%
                            </span><br>
                            <span style="font-size: 0.8em; color: #64748b;">
                                ${hovered.date.toLocaleDateString()}
                            </span>
                        </span>
                    </div>
                `);
            })
            .on("mouseout", function () {
                d3.selectAll("circle")
                    .attr("opacity", 0.9)
                    .attr("stroke-width", 1.6);
                window.Helpers.hideTooltip();
            });
    }

    /**
     * Dibuja los ejes 3D con etiquetas.
     * @param {D3Selection} g - Grupo SVG de D3
     */
    function drawAxes(g) {
        const originProj = project(0, 0, 0);
        const axisXEnd = project(140, 0, 0);
        const axisYEnd = project(0, 140, 0);
        const axisZEnd = project(0, 0, 140);

        g.append("line")
            .attr("x1", originProj.x)
            .attr("y1", originProj.y)
            .attr("x2", axisXEnd.x)
            .attr("y2", axisXEnd.y)
            .attr("stroke", "#2563eb")
            .attr("stroke-width", 3.5);

        g.append("line")
            .attr("x1", originProj.x)
            .attr("y1", originProj.y)
            .attr("x2", axisYEnd.x)
            .attr("y2", axisYEnd.y)
            .attr("stroke", "#7c3aed")
            .attr("stroke-width", 3.5);

        g.append("line")
            .attr("x1", originProj.x)
            .attr("y1", originProj.y)
            .attr("x2", axisZEnd.x)
            .attr("y2", axisZEnd.y)
            .attr("stroke", "#0ea5e9")
            .attr("stroke-width", 3.5);

        g.append("text")
            .attr("x", axisXEnd.x + 12)
            .attr("y", axisXEnd.y)
            .attr("fill", "#2563eb")
            .style("font-size", "13px")
            .style("font-weight", "700")
            .text("PRECIO");

        g.append("text")
            .attr("x", axisYEnd.x - 40)
            .attr("y", axisYEnd.y + 20)
            .attr("fill", "#7c3aed")
            .style("font-size", "13px")
            .style("font-weight", "700")
            .text("VOLUMEN");

        g.append("text")
            .attr("x", axisZEnd.x - 5)
            .attr("y", axisZEnd.y - 20)
            .attr("fill", "#0ea5e9")
            .style("font-size", "13px")
            .style("font-weight", "700")
            .text("TIEMPO");
    }

    /**
     * Dibuja la leyenda del gráfico.
     * @param {D3Selection} svg - Selección SVG de D3
     */
    function drawLegend(svg) {
        const legendX = 20;
        const legendY = 20;

        svg.append("circle")
            .attr("cx", legendX)
            .attr("cy", legendY)
            .attr("r", 6)
            .attr("fill", "#10b981");

        svg.append("text")
            .attr("x", legendX + 18)
            .attr("y", legendY + 4)
            .attr("fill", "#1e293b")
            .style("font-size", "11px")
            .text("Precio sube");

        svg.append("circle")
            .attr("cx", legendX)
            .attr("cy", legendY + 22)
            .attr("r", 6)
            .attr("fill", "#ef4444");

        svg.append("text")
            .attr("x", legendX + 18)
            .attr("y", legendY + 26)
            .attr("fill", "#1e293b")
            .style("font-size", "11px")
            .text("Precio baja");

        svg.append("text")
            .attr("x", legendX)
            .attr("y", legendY + 44)
            .attr("fill", "#64748b")
            .style("font-size", "10px")
            .text("Tamaño = Volatilidad");
    }

    /**
     * Configura la interactividad de arrastrar para rotar.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {Function} redrawCallback - Función a llamar al rotar
     */
    function setupDragInteraction(svg, redrawCallback) {
        svg.on("mousedown", function (e) {
            isDragging = true;
            lastX = e.clientX;
            lastY = e.clientY;
        });

        document.addEventListener("mousemove", (e) => {
            if (isDragging) {
                angleY += (e.clientX - lastX) * 0.01;
                angleX += (e.clientY - lastY) * 0.01;
                angleX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, angleX));
                lastX = e.clientX;
                lastY = e.clientY;
                redrawCallback();
            }
        });

        document.addEventListener("mouseup", () => { isDragging = false; });
        svg.on("mouseleave", () => { isDragging = false; });
    }

    function render(selector, data, { width, height }) {
        d3.select(selector).selectAll("*").remove();

        if (!data || data.length === 0) {
            d3.select(selector).append("div")
                .style("text-align", "center")
                .style("padding", "40px")
                .style("color", "#64748b")
                .text("No hay datos disponibles");
            return;
        }

        const { points, priceExtent, volumeExtent, volatilityExtent } = processData(data);

        if (points.length === 0) {
            d3.select(selector).append("div")
                .style("text-align", "center")
                .style("padding", "40px")
                .style("color", "#64748b")
                .text("No hay datos válidos. Prueba refrescar o revisar la API.");
            return;
        }

        const scaledPoints = scalePoints(points, priceExtent, volumeExtent, volatilityExtent);

        const svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .style("background", "#f8fafc");

        const centerX = width / 2;
        const centerY = height / 2;
        const g = svg.append("g")
            .attr("transform", `translate(${centerX},${centerY})`);

        function draw() {
            g.selectAll("*").remove();

            const projectedPoints = scaledPoints.map(p => ({
                ...p,
                proj: project(p.x, p.y, p.z),
                depth: project(p.x, p.y, p.z).y
            }));

            projectedPoints.sort((a, b) => a.depth - b.depth);

            const hasManyPoints = projectedPoints.length > 1;

            if (hasManyPoints) {
                drawTimelinePath(g, projectedPoints);
                drawGrid(g);
            }

            drawBubbles(g, projectedPoints);
            drawAxes(g);

            svg.selectAll('.instr').data([0]).join('text')
                .attr('class', 'instr')
                .attr('x', centerX)
                .attr('y', centerY - height / 2 + 24)
                .attr('text-anchor', 'middle')
                .attr('fill', '#475569')
                .style('font-size', '12px')
                .text('🖱️ Arrastra para rotar | Cada burbuja = un día | Línea gris = progresión temporal');
        }

        draw();
        drawLegend(svg);
        setupDragInteraction(svg, draw);
    }

    window.Charts.BubbleChart3D = { render };
})();
