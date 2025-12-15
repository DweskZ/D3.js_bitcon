/**
 * Histograma - Distribución de Cambios Porcentuales Diarios
 * 
 * Visualiza la distribución de frecuencias de los cambios diarios de precio:
 * - Barras rojas: cambios negativos (precio bajó)
 * - Barras verdes: cambios positivos (precio subió)
 * - Línea azul: promedio (media) de cambios
 * - Línea gris: punto neutro (0%)
 * 
 * Utilidad: Determinar si Bitcoin tiende más al alza o a la baja
 * y la magnitud típica de variación diaria.
 */

(function () {
    const margin = { top: 20, right: 30, bottom: 60, left: 50 };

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

        // Extraer cambios porcentuales diarios
        const values = data.map(d => d.priceChangePct);

        // Escala simétrica alrededor de cero
        const maxAbsolute = d3.max(values, d => Math.abs(d));
        const limit = maxAbsolute ? Math.ceil(maxAbsolute) : 5;

        const xScale = d3.scaleLinear()
            .domain([-limit, limit])
            .range([0, innerWidth]);

        // Generar bins (intervalos) para el histograma
        const histogram = d3.bin()
            .domain(xScale.domain())
            .thresholds(xScale.ticks(20));

        const bins = histogram(values);

        const yScale = d3.scaleLinear()
            .domain([0, d3.max(bins, d => d.length)])
            .range([innerHeight, 0]);

        // Ejes con etiquetas
        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(d3.axisBottom(xScale).tickFormat(d => d + "%"))
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(d3.axisLeft(yScale))
            .attr("class", "axis y-axis");

        // Barras del histograma
        svg.selectAll("rect")
            .data(bins)
            .enter()
            .append("rect")
            .attr("x", 1)
            .attr("transform", d => `translate(${xScale(d.x0)},${yScale(d.length)})`)
            .attr("width", d => Math.max(0, xScale(d.x1) - xScale(d.x0) - 1))
            .attr("height", d => innerHeight - yScale(d.length))
            .style("fill", d => d.x0 < 0 ? "#f87171" : "#4ade80")
            .style("opacity", 0.8)
            .on("mouseover", function (event, d) {
                d3.select(this).style("opacity", 1);
                window.Helpers.showTooltip(event, `
                    <strong>Rango:</strong> ${d.x0.toFixed(2)}% a ${d.x1.toFixed(2)}%<br>
                    <strong>Frecuencia:</strong> ${d.length} días
                `);
            })
            .on("mouseout", function () {
                d3.select(this).style("opacity", 0.8);
                window.Helpers.hideTooltip();
            });

        // Línea de referencia en cero (neutral)
        svg.append("line")
            .attr("x1", xScale(0))
            .attr("x2", xScale(0))
            .attr("y1", 0)
            .attr("y2", innerHeight)
            .attr("stroke", "#4a5568")
            .attr("stroke-width", 1)
            .attr("stroke-dasharray", "4 4");

        // Línea de media (promedio)
        const mean = d3.mean(values);
        svg.append("line")
            .attr("x1", xScale(mean))
            .attr("x2", xScale(mean))
            .attr("y1", 0)
            .attr("y2", innerHeight)
            .attr("stroke", "#3b82f6")
            .attr("stroke-width", 2)
            .attr("stroke-dasharray", "2 2");

        // Etiqueta del promedio
        svg.append("text")
            .attr("x", xScale(mean))
            .attr("y", -5)
            .attr("text-anchor", "middle")
            .style("fill", "#3b82f6")
            .style("font-size", "10px")
            .text(`Media: ${mean.toFixed(2)}%`);

        // Etiqueta del eje X
        svg.append("text")
            .attr("transform", `translate(${innerWidth / 2}, ${innerHeight + 35})`)
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Cambio Porcentual Diario (%)");

        // Etiqueta del eje Y
        svg.append("text")
            .attr("transform", "rotate(-90)")
            .attr("y", 0 - margin.left)
            .attr("x", 0 - (innerHeight / 2))
            .attr("dy", "1em")
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Frecuencia (Días)");
    }

    window.Charts.Histogram = { render };
})();
