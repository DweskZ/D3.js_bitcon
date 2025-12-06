(function () {
    const margin = { top: 20, right: 30, bottom: 60, left: 60 };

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

        // Agrupar datos por día de la semana
        // Ordenar días: Dom, Lun, Mar, Mié, Jue, Vie, Sáb
        const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const dataByDay = d3.group(data, d => d.dayName);

        // Calcular estadísticas para boxplot (usando Cambio % Diario)
        const stats = [];
        days.forEach(day => {
            const values = (dataByDay.get(day) || []).map(d => d.priceChangePct).sort(d3.ascending);
            if (values.length === 0) return;

            const q1 = d3.quantile(values, 0.25);
            const median = d3.quantile(values, 0.5);
            const q3 = d3.quantile(values, 0.75);
            const interQuantileRange = q3 - q1;
            const min = Math.max(d3.min(values), q1 - 1.5 * interQuantileRange); // Whisker logic
            const max = Math.min(d3.max(values), q3 + 1.5 * interQuantileRange);

            stats.push({ key: day, q1, median, q3, interQuantileRange, min, max });
        });

        // Escalas
        const xScale = d3.scaleBand()
            .domain(days)
            .range([0, innerWidth])
            .padding(0.4);

        // Y-axis simétrico alrededor de 0 si es posible, o auto-ajustado
        const minVal = d3.min(stats, d => d.min);
        const maxVal = d3.max(stats, d => d.max);

        // Ensure domain includes 0
        const yDomain = [
            Math.min(0, minVal - Math.abs(minVal) * 0.1),
            Math.max(0, maxVal + Math.abs(maxVal) * 0.1)
        ];

        const yScale = d3.scaleLinear()
            .domain(yDomain)
            .range([innerHeight, 0]);

        // Ejes
        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(d3.axisBottom(xScale))
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(d3.axisLeft(yScale).tickFormat(d => `${d3.format("+.1f")(d)}%`))
            .attr("class", "axis y-axis");

        // Línea cero
        svg.append("line")
            .attr("x1", 0)
            .attr("x2", innerWidth)
            .attr("y1", yScale(0))
            .attr("y2", yScale(0))
            .attr("stroke", "#cbd5e0")
            .attr("stroke-dasharray", "4,4");

        // Dibujar Boxplots
        const boxWidth = xScale.bandwidth();

        svg.selectAll("g.box")
            .data(stats)
            .enter()
            .append("g")
            .attr("class", "box")
            .attr("transform", d => `translate(${xScale(d.key)},0)`)
            .each(function (d) {
                const g = d3.select(this);

                // Línea vertical (rango)
                g.append("line")
                    .attr("x1", boxWidth / 2)
                    .attr("x2", boxWidth / 2)
                    .attr("y1", yScale(d.min))
                    .attr("y2", yScale(d.max))
                    .attr("stroke", "#4a5568");

                // Caja (Q1 a Q3)
                // Color basado en si la mediana es positiva o negativa
                const color = d.median >= 0 ? "#4ade80" : "#f87171";

                g.append("rect")
                    .attr("x", 0)
                    .attr("y", yScale(d.q3))
                    .attr("width", boxWidth)
                    .attr("height", Math.max(1, yScale(d.q1) - yScale(d.q3))) // Evitar altura 0
                    .attr("fill", color)
                    .attr("stroke", d3.rgb(color).darker())
                    .attr("opacity", 0.8)
                    .on("mouseover", function (event) {
                        d3.select(this).attr("opacity", 1);
                        window.Helpers.showTooltip(event, `
                            <strong>${d.key}</strong><br>
                            Max: ${d3.format("+.2f")(d.max)}%<br>
                            Q3: ${d3.format("+.2f")(d.q3)}%<br>
                            Mediana: ${d3.format("+.2f")(d.median)}%<br>
                            Q1: ${d3.format("+.2f")(d.q1)}%<br>
                            Min: ${d3.format("+.2f")(d.min)}%
                        `);
                    })
                    .on("mouseout", function () {
                        d3.select(this).attr("opacity", 0.8);
                        window.Helpers.hideTooltip();
                    });

                // Línea de mediana
                g.append("line")
                    .attr("x1", 0)
                    .attr("x2", boxWidth)
                    .attr("y1", yScale(d.median))
                    .attr("y2", yScale(d.median))
                    .attr("stroke", "white")
                    .attr("stroke-width", 2);
            });

        // Etiquetas Ejes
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

    window.Charts.Boxplot = { render };
})();
