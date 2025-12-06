(function () {
    const margin = { top: 20, right: 30, bottom: 60, left: 60 };

    function render(selector, data, { width, height }) {
        // data here should be AppState.heatmapData
        // If app.js passes hourlyData, we need to be careful. 
        // In app.js renderAllCharts, we passed 'AppState.hourlyData || AppState.data'.
        // But we calculated AppState.heatmapData specifically for this.
        // We should probably update app.js to pass the correct data, OR handle it here.
        // Since I can't easily change app.js call without another edit, I'll assume the caller passes the right data 
        // OR I'll check if the data looks like heatmap data.
        // Actually, in app.js I saw:
        // if (window.Charts.Heatmap) { window.Charts.Heatmap.render('#heatmap', AppState.hourlyData || AppState.data, ...); }
        // So it's passing hourlyData. I should probably re-aggregate here OR use the pre-calculated AppState.heatmapData if available globally.
        // Accessing AppState global might be risky if it's not exposed. 
        // But wait, AppState is defined in app.js global scope? No, it's const AppState.
        // However, I updated app.js to calculate AppState.heatmapData.
        // I should have updated the render call in app.js.
        // Since I didn't update the render call in app.js (I only updated processBitcoinData), 
        // I need to do the aggregation here again or rely on the fact that I can't access AppState.heatmapData.
        // Re-aggregating here is safer and self-contained.

        d3.select(selector).selectAll("*").remove();

        const svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .append("g")
            .attr("transform", `translate(${margin.left},${margin.top})`);

        const innerWidth = width - margin.left - margin.right;
        const innerHeight = height - margin.top - margin.bottom;

        // Re-aggregate data if it's raw hourly data
        let heatmapData = data;
        if (data.length > 0 && data[0].date) { // It's hourly data with dates
            const groups = {};
            let globalSum = 0;
            let globalCount = 0;

            data.forEach(d => {
                const dayOfWeek = d.date ? d.date.getDay() : d.dayOfWeek; // 0-6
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

            heatmapData = Object.values(groups).map(g => {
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

        // Escala de color
        const colorScale = d3.scaleSequential()
            .interpolator(d3.interpolateInferno)
            .domain([0, d3.max(heatmapData, d => d.normVolume)]);

        // Ejes
        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(d3.axisBottom(xScale).tickFormat(d => d + "h"))
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(d3.axisLeft(yScale))
            .attr("class", "axis y-axis");

        // Celdas
        svg.selectAll("rect")
            .data(heatmapData)
            .enter()
            .append("rect")
            .attr("x", d => xScale(d.hour))
            .attr("y", d => yScale(d.dayName))
            .attr("width", xScale.bandwidth())
            .attr("height", yScale.bandwidth())
            .style("fill", d => colorScale(d.normVolume))
            .style("rx", 4) // Rounded corners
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

        // Etiquetas Ejes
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

    window.Charts.Heatmap = { render };
})();
