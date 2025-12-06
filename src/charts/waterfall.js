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

        // Waterfall necesita cambios diarios.
        // Vamos a limitar a los últimos 15 días para que se vea bien.
        const recentData = data.slice(-15);

        const xScale = d3.scaleBand()
            .domain(recentData.map(d => d3.timeFormat("%d/%m")(d.date)))
            .range([0, innerWidth])
            .padding(0.3);

        const minPrice = d3.min(recentData, d => d.low);
        const maxPrice = d3.max(recentData, d => d.high);

        const yScale = d3.scaleLinear()
            .domain([minPrice * 0.99, maxPrice * 1.01])
            .range([innerHeight, 0]);

        // Ejes
        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(d3.axisBottom(xScale))
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(d3.axisLeft(yScale).tickFormat(d => `$${d3.format(",.0f")(d)}`))
            .attr("class", "axis y-axis");

        // Barras (Velas simplificadas: Open vs Close)
        const bars = svg.selectAll(".bar")
            .data(recentData)
            .enter()
            .append("g")
            .attr("class", "bar")
            .attr("transform", d => `translate(${xScale(d3.timeFormat("%d/%m")(d.date))},0)`);

        bars.append("rect")
            .attr("y", d => yScale(Math.max(d.open, d.close)))
            .attr("height", d => Math.max(1, Math.abs(yScale(d.open) - yScale(d.close))))
            .attr("width", xScale.bandwidth())
            .attr("fill", d => d.close >= d.open ? "#4ade80" : "#f87171")
            .attr("stroke", d => d.close >= d.open ? "#2f855a" : "#c53030")
            .attr("opacity", 0.8)
            .on("mouseover", function (event, d) {
                d3.select(this).attr("opacity", 1);
                window.Helpers.showTooltip(event, `
                    <strong>${d3.timeFormat("%d/%m/%Y")(d.date)}</strong><br>
                    Apertura: $${d3.format(",.2f")(d.open)}<br>
                    Cierre: $${d3.format(",.2f")(d.close)}<br>
                    Cambio: ${d.priceChange >= 0 ? '+' : ''}$${d3.format(",.2f")(d.priceChange)} (${d.priceChangePct.toFixed(2)}%)
                `);
            })
            .on("mouseout", function () {
                d3.select(this).attr("opacity", 0.8);
                window.Helpers.hideTooltip();
            });

        // Línea de cierre acumulado
        const line = d3.line()
            .x(d => xScale(d3.timeFormat("%d/%m")(d.date)) + xScale.bandwidth() / 2)
            .y(d => yScale(d.close))
            .curve(d3.curveMonotoneX);

        svg.append("path")
            .datum(recentData)
            .attr("fill", "none")
            .attr("stroke", "#2d3748")
            .attr("stroke-width", 2)
            .attr("stroke-dasharray", "4 4")
            .attr("d", line);

        // Puntos en la línea
        svg.selectAll(".point")
            .data(recentData)
            .enter()
            .append("circle")
            .attr("cx", d => xScale(d3.timeFormat("%d/%m")(d.date)) + xScale.bandwidth() / 2)
            .attr("cy", d => yScale(d.close))
            .attr("r", 3)
            .attr("fill", "#2d3748");

        // Etiquetas Ejes
        svg.append("text")
            .attr("transform", `translate(${innerWidth / 2}, ${innerHeight + 35})`)
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Fecha");

        svg.append("text")
            .attr("transform", "rotate(-90)")
            .attr("y", 0 - margin.left)
            .attr("x", 0 - (innerHeight / 2))
            .attr("dy", "1em")
            .style("text-anchor", "middle")
            .style("fill", "#4a5568")
            .text("Precio (USD)");
    }

    window.Charts.Waterfall = { render };
})();
