/**
 * Heatmap - Volumen de Trading por Hora y Día de la Semana
 * 
 * Mapa de calor que muestra cuándo hay mayor actividad de trading:
 * - Eje X: Horas del día (0-23h)
 * - Eje Y: Días de la semana (Dom-Sáb)
 * - Color: Intensidad del volumen normalizado (oscuro = bajo, brillante = alto)
 * 
 * Útil para identificar los horarios con mayor liquidez y actividad en Bitcoin.
 */

(function () {
    const margin = { top: 20, right: 30, bottom: 60, left: 60 };

    /**
     * Agrega datos horarios por día de semana y hora, calculando volumen promedio.
     * @param {Array} data - Array de datos con propiedades date/hour y volume
     * @returns {Array} Array de objetos con dayName, hour, avgVolume y normVolume
     */
    function aggregateHourlyData(data) {
        const groups = {};
        let globalSum = 0;
        let globalCount = 0;

        data.forEach(d => {
            const dayOfWeek = d.date ? d.date.getDay() : d.dayOfWeek;
            const hour = d.hour !== undefined ? d.hour : d.date.getHours();
            const key = `${dayOfWeek}-${hour}`;

            if (!groups[key]) {
                groups[key] = {
                    dayOfWeek,
                    dayName: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][dayOfWeek],
                    hour,
                    volumes: []
                };
            }
            groups[key].volumes.push(d.volume);
            globalSum += d.volume;
            globalCount++;
        });

        const globalAvg = globalSum / globalCount;

        return Object.values(groups).map(g => {
            const avg = d3.mean(g.volumes);
            return {
                dayName: g.dayName,
                dayOfWeek: g.dayOfWeek,
                hour: g.hour,
                avgVolume: avg,
                normVolume: avg / globalAvg
            };
        });
    }

    /**
     * Crea las escalas X, Y y de color para el heatmap.
     * @param {Array} heatmapData - Datos agregados del heatmap
     * @param {number} innerWidth - Ancho disponible
     * @param {number} innerHeight - Alto disponible
     * @returns {Object} Objeto con xScale, yScale y colorScale
     */
    function createHeatmapScales(heatmapData, innerWidth, innerHeight) {
        const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const hours = d3.range(24);

        const xScale = d3.scaleBand()
            .domain(hours)
            .range([0, innerWidth])
            .padding(0.05);

        const yScale = d3.scaleBand()
            .domain(days)
            .range([0, innerHeight])
            .padding(0.05);

        const colorScale = d3.scaleSequential()
            .interpolator(d3.interpolateInferno)
            .domain([0, d3.max(heatmapData, d => d.normVolume)]);

        return { xScale, yScale, colorScale };
    }

    /**
     * Dibuja los ejes del heatmap con etiquetas apropiadas.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {number} innerWidth - Ancho disponible
     * @param {number} innerHeight - Alto disponible
     * @param {Object} scales - Objeto con xScale y yScale
     */
    function drawHeatmapAxes(svg, innerWidth, innerHeight, { xScale, yScale }) {
        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(d3.axisBottom(xScale).tickFormat(d => d + "h"))
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(d3.axisLeft(yScale))
            .attr("class", "axis y-axis");

        svg.append("text")
            .attr("transform", `translate(${innerWidth / 2}, ${innerHeight + 35})`)
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Hora del Día");

        svg.append("text")
            .attr("transform", "rotate(-90)")
            .attr("y", 0 - margin.left)
            .attr("x", 0 - (innerHeight / 2))
            .attr("dy", "1em")
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Día de la Semana");
    }

    /**
     * Dibuja las celdas del heatmap con colores e interactividad.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {Array} heatmapData - Datos del heatmap
     * @param {Object} scales - Objeto con xScale, yScale y colorScale
     */
    function drawHeatmapCells(svg, heatmapData, { xScale, yScale, colorScale }) {
        svg.selectAll("rect")
            .data(heatmapData)
            .enter()
            .append("rect")
            .attr("x", d => xScale(d.hour))
            .attr("y", d => yScale(d.dayName))
            .attr("width", xScale.bandwidth())
            .attr("height", yScale.bandwidth())
            .style("fill", d => colorScale(d.normVolume))
            .style("rx", 4)
            .style("ry", 4)
            .on("mouseover", function (event, d) {
                d3.select(this)
                    .style("stroke", "#fff")
                    .style("stroke-width", 2);

                const pctDiff = ((d.normVolume - 1) * 100).toFixed(1);
                const sign = pctDiff >= 0 ? "+" : "";

                window.Helpers.showTooltip(event, `
                    <strong>${d.dayName} ${d.hour}:00</strong><br>
                    Volumen Medio: $${d3.format(",.0f")(d.avgVolume)}<br>
                    vs Promedio: <span style="color: ${pctDiff >= 0 ? '#4ade80' : '#f87171'}">${sign}${pctDiff}%</span>
                `);
            })
            .on("mouseout", function () {
                d3.select(this).style("stroke", "none");
                window.Helpers.hideTooltip();
            });
    }

    function render(selector, data, { width, height }) {
        d3.select(selector).selectAll("*").remove();

        const svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .append("g")
            .attr("transform", `translate(${margin.left},${margin.top})`);

        const innerWidth = width - margin.left - margin.right;
        const innerHeight = height - margin.top - margin.bottom;

        let heatmapData = data;
        if (data.length > 0 && data[0].date) {
            heatmapData = aggregateHourlyData(data);
        }

        const scales = createHeatmapScales(heatmapData, innerWidth, innerHeight);
        drawHeatmapAxes(svg, innerWidth, innerHeight, scales);
        drawHeatmapCells(svg, heatmapData, scales);
    }

    window.Charts.Heatmap = { render };
})();
