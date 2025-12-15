/**
 * Boxplot - Volatilidad por Día de la Semana
 * 
 * Visualiza la distribución de cambios porcentuales diarios para cada día de la semana:
 * - Caja (Q1-Q3): contiene el 50% de los datos
 * - Línea blanca dentro de la caja: mediana
 * - Líneas verticales: rango (whiskers)
 * - Color verde: medianas positivas | Color rojo: medianas negativas
 * 
 * Útil para identificar volatilidad por día y patrones semanales en Bitcoin.
 */

(function () {
    const margin = { top: 20, right: 30, bottom: 60, left: 60 };

    /**
     * Agrupa datos por día de la semana y calcula estadísticas para cada día.
     * @param {Array} data - Array de objetos con propiedades dayName y priceChangePct
     * @returns {Array} Array de objetos con estadísticas (q1, median, q3, min, max)
     */
    function calculateQuartileStats(data) {
        const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const dataByDay = d3.group(data, d => d.dayName);
        const stats = [];

        days.forEach(day => {
            const values = (dataByDay.get(day) || []).map(d => d.priceChangePct).sort(d3.ascending);
            if (values.length === 0) return;

            const q1 = d3.quantile(values, 0.25);
            const median = d3.quantile(values, 0.5);
            const q3 = d3.quantile(values, 0.75);
            const interQuantileRange = q3 - q1;
            const min = Math.max(d3.min(values), q1 - 1.5 * interQuantileRange);
            const max = Math.min(d3.max(values), q3 + 1.5 * interQuantileRange);

            stats.push({ key: day, q1, median, q3, interQuantileRange, min, max });
        });

        return stats;
    }

    /**
     * Crea las escalas X e Y apropiadas para el boxplot.
     * @param {Array} stats - Estadísticas calculadas por calculateQuartileStats
     * @param {number} innerWidth - Ancho disponible para el gráfico
     * @param {number} innerHeight - Alto disponible para el gráfico
     * @returns {Object} Objeto con xScale y yScale
     */
    function createScales(stats, innerWidth, innerHeight) {
        const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const xScale = d3.scaleBand()
            .domain(days)
            .range([0, innerWidth])
            .padding(0.4);

        const minVal = d3.min(stats, d => d.min);
        const maxVal = d3.max(stats, d => d.max);

        const yDomain = [
            Math.min(0, minVal - Math.abs(minVal) * 0.1),
            Math.max(0, maxVal + Math.abs(maxVal) * 0.1)
        ];

        const yScale = d3.scaleLinear()
            .domain(yDomain)
            .range([innerHeight, 0]);

        return { xScale, yScale };
    }

    /**
     * Determina el color de la caja basado en si la mediana es positiva o negativa.
     * @param {number} median - Valor de la mediana
     * @returns {string} Color en formato hexadecimal
     */
    function getBoxColor(median) {
        return median >= 0 ? "#4ade80" : "#f87171";
    }

    /**
     * Dibuja los ejes X e Y del gráfico con etiquetas apropiadas.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {number} innerWidth - Ancho disponible
     * @param {number} innerHeight - Alto disponible
     * @param {Object} scales - Objeto con xScale y yScale
     */
    function drawAxes(svg, innerWidth, innerHeight, { xScale, yScale }) {
        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(d3.axisBottom(xScale))
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(d3.axisLeft(yScale).tickFormat(d => `${d3.format("+.1f")(d)}%`))
            .attr("class", "axis y-axis");

        svg.append("line")
            .attr("x1", 0)
            .attr("x2", innerWidth)
            .attr("y1", yScale(0))
            .attr("y2", yScale(0))
            .attr("stroke", "#cbd5e0")
            .attr("stroke-dasharray", "4,4");

        svg.append("text")
            .attr("transform", `translate(${innerWidth / 2}, ${innerHeight + 35})`)
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Día de la Semana");

        svg.append("text")
            .attr("transform", "rotate(-90)")
            .attr("y", 0 - margin.left)
            .attr("x", 0 - (innerHeight / 2))
            .attr("dy", "1em")
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Cambio Porcentual (%)");
    }

    /**
     * Dibuja un boxplot individual (caja con whiskers y mediana).
     * @param {D3Selection} g - Selección SVG para este boxplot
     * @param {Object} boxData - Datos de estadísticas (q1, q3, median, min, max)
     * @param {number} boxWidth - Ancho de la caja
     * @param {Function} yScale - Función escala Y
     */
    function drawSingleBox(g, boxData, boxWidth, yScale) {
        const color = getBoxColor(boxData.median);

        g.append("line")
            .attr("x1", boxWidth / 2)
            .attr("x2", boxWidth / 2)
            .attr("y1", yScale(boxData.min))
            .attr("y2", yScale(boxData.max))
            .attr("stroke", "#4a5568");

        g.append("rect")
            .attr("x", 0)
            .attr("y", yScale(boxData.q3))
            .attr("width", boxWidth)
            .attr("height", Math.max(1, yScale(boxData.q1) - yScale(boxData.q3)))
            .attr("fill", color)
            .attr("stroke", d3.rgb(color).darker())
            .attr("opacity", 0.8)
            .on("mouseover", function (event) {
                d3.select(this).attr("opacity", 1);
                window.Helpers.showTooltip(event, `
                    <strong>${boxData.key}</strong><br>
                    Max: ${d3.format("+.2f")(boxData.max)}%<br>
                    Q3: ${d3.format("+.2f")(boxData.q3)}%<br>
                    Mediana: ${d3.format("+.2f")(boxData.median)}%<br>
                    Q1: ${d3.format("+.2f")(boxData.q1)}%<br>
                    Min: ${d3.format("+.2f")(boxData.min)}%
                `);
            })
            .on("mouseout", function () {
                d3.select(this).attr("opacity", 0.8);
                window.Helpers.hideTooltip();
            });

        g.append("line")
            .attr("x1", 0)
            .attr("x2", boxWidth)
            .attr("y1", yScale(boxData.median))
            .attr("y2", yScale(boxData.median))
            .attr("stroke", "white")
            .attr("stroke-width", 2);
    }

    /**
     * Dibuja todos los boxplots para los días de la semana.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {Array} stats - Estadísticas por día
     * @param {Object} scales - Objeto con xScale y yScale
     */
    function drawBoxplots(svg, stats, { xScale, yScale }) {
        const boxWidth = xScale.bandwidth();

        svg.selectAll("g.box")
            .data(stats)
            .enter()
            .append("g")
            .attr("class", "box")
            .attr("transform", d => `translate(${xScale(d.key)},0)`)
            .each(function (boxData) {
                drawSingleBox(d3.select(this), boxData, boxWidth, yScale);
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

        const stats = calculateQuartileStats(data);
        const scales = createScales(stats, innerWidth, innerHeight);

        drawAxes(svg, innerWidth, innerHeight, scales);
        drawBoxplots(svg, stats, scales);

    }

    window.Charts.Boxplot = { render };
})();
