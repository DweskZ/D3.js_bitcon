(function () {
    const margin = { top: 80, right: 80, bottom: 80, left: 80 };

    function render(selector, data, { width, height }) {
        d3.select(selector).selectAll("*").remove();

        const svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .append("g")
            .attr("transform", `translate(${width / 2},${height / 2})`);

        const radius = Math.min(width, height) / 2 - 60;

        // Agrupar por día de la semana
        const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const dataByDay = d3.group(data, d => d.dayName);

        // Calcular métricas promedio por día
        const stats = days.map(day => {
            const values = dataByDay.get(day) || [];
            if (values.length === 0) return null;

            const avgVolatility = d3.mean(values, d => d.volatilityPct);
            const avgVolume = d3.mean(values, d => d.volume);
            const avgMovement = d3.mean(values, d => Math.abs(d.priceChangePct));

            return { day, avgVolatility, avgVolume, avgMovement };
        }).filter(d => d !== null);

        // Normalizar métricas (0-1)
        const maxVolat = d3.max(stats, d => d.avgVolatility) || 1;
        const maxVolume = d3.max(stats, d => d.avgVolume) || 1;
        const maxMove = d3.max(stats, d => d.avgMovement) || 1;

        // Escalas
        const rScale = d3.scaleLinear().range([0, radius]).domain([0, 1]);
        const angleScale = d3.scaleBand().range([0, 2 * Math.PI]).domain(days);

        // Ejes circulares (Grid)
        const ticks = [0.2, 0.4, 0.6, 0.8, 1];
        svg.selectAll(".grid-circle")
            .data(ticks)
            .enter().append("circle")
            .attr("class", "grid-circle")
            .attr("r", d => rScale(d))
            .style("fill", "none")
            .style("stroke", "#e2e8f0")
            .style("stroke-dasharray", "3,3");

        // Ejes radiales (Líneas)
        svg.selectAll(".line")
            .data(days)
            .enter().append("line")
            .attr("x1", 0)
            .attr("y1", 0)
            .attr("x2", d => rScale(1) * Math.cos(angleScale(d) - Math.PI / 2))
            .attr("y2", d => rScale(1) * Math.sin(angleScale(d) - Math.PI / 2))
            .style("stroke", "#cbd5e0")
            .style("stroke-width", "1px");

        // Etiquetas de días
        svg.selectAll(".label-day")
            .data(days)
            .enter().append("text")
            .attr("x", d => (rScale(1) + 25) * Math.cos(angleScale(d) - Math.PI / 2))
            .attr("y", d => (rScale(1) + 25) * Math.sin(angleScale(d) - Math.PI / 2))
            .style("text-anchor", "middle")
            .style("font-size", "11px")
            .style("fill", "#4a5568")
            .text(d => d);

        // Series de datos
        const series = [
            { name: "Volatilidad", key: "avgVolatility", max: maxVolat, color: "#f56565" },
            { name: "Volumen", key: "avgVolume", max: maxVolume, color: "#4299e1" },
            { name: "Movimiento", key: "avgMovement", max: maxMove, color: "#48bb78" }
        ];

        series.forEach((serie) => {
            const line = d3.lineRadial()
                .angle(d => angleScale(d.day))
                .radius(d => rScale(d[serie.key] / serie.max))
                .curve(d3.curveLinearClosed);

            svg.append("path")
                .datum(stats)
                .attr("d", line)
                .style("stroke-width", 2)
                .style("stroke", serie.color)
                .style("fill", serie.color)
                .style("fill-opacity", 0.1)
                .on("mouseover", function (event) {
                    d3.select(this).style("fill-opacity", 0.3).style("stroke-width", 3);
                    window.Helpers.showTooltip(event, `
                        <strong>${serie.name}</strong><br>
                        Patrón semanal normalizado.
                    `);
                })
                .on("mouseout", function () {
                    d3.select(this).style("fill-opacity", 0.1).style("stroke-width", 2);
                    window.Helpers.hideTooltip();
                });
        });

        // Leyenda
        const legendGroup = svg.append("g")
            .attr("transform", `translate(${width / 2 - 100}, ${-height / 2 + 20})`);

        series.forEach((serie, i) => {
            const lg = legendGroup.append("g")
                .attr("transform", `translate(0, ${i * 20})`);

            lg.append("rect").attr("width", 10).attr("height", 10).attr("fill", serie.color);
            lg.append("text").attr("x", 15).attr("y", 10).text(serie.name).style("font-size", "12px").style("fill", "#4a5568");
        });
    }

    window.Charts.RadarChart = { render };
})();
