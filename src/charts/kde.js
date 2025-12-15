/**
 * KDE - Kernel Density Estimation (Estimación de Densidad por Kernel)
 * 
 * Visualiza la distribución continua y suavizada de los precios de Bitcoin:
 * - Curva naranja: densidad de probabilidad del precio
 * - Línea azul discontinua: precio medio
 * - Línea morada discontinua: mediana del precio
 * 
 * Útil para identificar rangos de precios más frecuentes y comparar media vs mediana.
 */

(function () {
    const margin = { top: 20, right: 30, bottom: 60, left: 60 };

    /**
     * Crea un estimador de densidad por kernel.
     * @param {Function} kernel - Función kernel (Epanechnikov, Gaussian, etc.)
     * @param {Array} X - Puntos donde evaluar la densidad
     * @returns {Function} Función que estima densidad para un array de valores
     */
    function kernelDensityEstimator(kernel, X) {
        return function (V) {
            return X.map(function (x) {
                return [x, d3.mean(V, function (v) { return kernel(x - v); })];
            });
        };
    }

    /**
     * Kernel Epanechnikov (eficiente y suave).
     * @param {number} k - Ancho de banda (bandwidth)
     * @returns {Function} Función kernel que evalúa la contribución de cada punto
     */
    function kernelEpanechnikov(k) {
        return function (v) {
            return Math.abs(v /= k) <= 1 ? 0.75 * (1 - v * v) / k : 0;
        };
    }

    /**
     * Calcula el ancho de banda óptimo usando la regla de Silverman.
     * @param {Array} prices - Array de precios
     * @returns {number} Ancho de banda calculado
     */
    function calculateBandwidth(prices) {
        const stdDev = d3.deviation(prices);
        return stdDev * 1.06 * Math.pow(prices.length, -0.2);
    }

    /**
     * Dibuja líneas verticales de referencia para media y mediana.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {Array} prices - Array de precios
     * @param {Function} xScale - Escala X
     * @param {number} innerHeight - Alto disponible
     */
    function drawStatisticalLines(svg, prices, xScale, innerHeight) {
        const mean = d3.mean(prices);
        const median = d3.median(prices);

        svg.append("line")
            .attr("x1", xScale(mean))
            .attr("x2", xScale(mean))
            .attr("y1", 0)
            .attr("y2", innerHeight)
            .attr("stroke", "#3182ce")
            .attr("stroke-width", 2)
            .attr("stroke-dasharray", "4 4");

        svg.append("text")
            .attr("x", xScale(mean))
            .attr("y", -5)
            .attr("text-anchor", "middle")
            .style("fill", "#3182ce")
            .style("font-size", "10px")
            .text(`Media: $${d3.format(".2s")(mean)}`);

        svg.append("line")
            .attr("x1", xScale(median))
            .attr("x2", xScale(median))
            .attr("y1", 0)
            .attr("y2", innerHeight)
            .attr("stroke", "#805ad5")
            .attr("stroke-width", 2)
            .attr("stroke-dasharray", "2 2");

        svg.append("text")
            .attr("x", xScale(median))
            .attr("y", -20)
            .attr("text-anchor", "middle")
            .style("fill", "#805ad5")
            .style("font-size", "10px")
            .text(`Mediana: $${d3.format(".2s")(median)}`);
    }

    /**
     * Dibuja la curva de densidad con interactividad.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {Array} density - Datos de densidad [[precio, densidad], ...]
     * @param {Function} xScale - Escala X
     * @param {Function} yScale - Escala Y
     * @param {number} innerHeight - Alto disponible
     */
    function drawDensityCurve(svg, density, xScale, yScale, innerHeight) {
        const area = d3.area()
            .curve(d3.curveBasis)
            .x(d => xScale(d[0]))
            .y0(innerHeight)
            .y1(d => yScale(d[1]));

        svg.append("path")
            .datum(density)
            .attr("fill", "#ed8936")
            .attr("opacity", 0.6)
            .attr("stroke", "#dd6b20")
            .attr("stroke-width", 2)
            .attr("d", area)
            .on("mousemove", function (event) {
                const [x, y] = d3.pointer(event);
                const price = xScale.invert(x);
                const bisect = d3.bisector(d => d[0]).left;
                const i = bisect(density, price);
                const d = density[i] || density[density.length - 1];

                window.Helpers.showTooltip(event, `
                    <strong>Precio:</strong> $${d3.format(",.0f")(d[0])}<br>
                    <strong>Densidad:</strong> ${d[1].toExponential(2)}
                `);
            })
            .on("mouseout", function () {
                window.Helpers.hideTooltip();
            });
    }

    /**
     * Dibuja los ejes del gráfico KDE.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {number} innerWidth - Ancho disponible
     * @param {number} innerHeight - Alto disponible
     * @param {Object} scales - Objeto con xScale y yScale
     */
    function drawKDEAxes(svg, innerWidth, innerHeight, { xScale, yScale }) {
        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(d3.axisBottom(xScale).tickFormat(d => `$${d3.format(".2s")(d)}`))
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(d3.axisLeft(yScale).ticks(5).tickFormat(d3.format(".1e")))
            .attr("class", "axis y-axis");

        svg.append("text")
            .attr("transform", `translate(${innerWidth / 2}, ${innerHeight + 35})`)
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Precio (USD)");

        svg.append("text")
            .attr("transform", "rotate(-90)")
            .attr("y", 0 - margin.left)
            .attr("x", 0 - (innerHeight / 2))
            .attr("dy", "1em")
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Densidad");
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

        const prices = data.map(d => d.price).sort(d3.ascending);
        const p5 = d3.quantile(prices, 0.05);
        const p95 = d3.quantile(prices, 0.95);

        const xScale = d3.scaleLinear()
            .domain([p5 * 0.98, p95 * 1.02])
            .range([0, innerWidth]);

        const bandwidth = calculateBandwidth(prices);
        const kde = kernelDensityEstimator(kernelEpanechnikov(bandwidth), xScale.ticks(50));
        const density = kde(prices);

        const yScale = d3.scaleLinear()
            .domain([0, d3.max(density, d => d[1])])
            .range([innerHeight, 0]);

        drawDensityCurve(svg, density, xScale, yScale, innerHeight);
        drawKDEAxes(svg, innerWidth, innerHeight, { xScale, yScale });
        drawStatisticalLines(svg, prices, xScale, innerHeight);
    }

    window.Charts.KDE = { render };
})();
