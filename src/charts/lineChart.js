(function () {
    const margin = { top: 20, right: 80, bottom: 40, left: 60 }; // Increased right margin for "Last Value" label

    function render(selector, data, { width, height }) {
        // Limpiar gráfico anterior
        d3.select(selector).selectAll("*").remove();

        const svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height)
            .append("g")
            .attr("transform", `translate(${margin.left},${margin.top})`);

        const innerWidth = width - margin.left - margin.right;
        const innerHeight = height - margin.top - margin.bottom;

        // Escalas
        const xScale = d3.scaleTime()
            .domain(d3.extent(data, d => d.date))
            .range([0, innerWidth]);

        const yScale = d3.scaleLinear()
            .domain([d3.min(data, d => d.price) * 0.98, d3.max(data, d => d.price) * 1.02])
            .range([innerHeight, 0]);

        // Weekend Shading
        // Identify unique days that are Sat (6) or Sun (0)
        // Since data is hourly, we can find start/end of each weekend block
        // Simpler approach: Iterate days in range.
        const startDate = data[0].date;
        const endDate = data[data.length - 1].date;
        const currentDate = new Date(startDate);
        currentDate.setHours(0, 0, 0, 0);

        const weekends = [];
        while (currentDate <= endDate) {
            const day = currentDate.getDay();
            if (day === 0 || day === 6) { // Sun or Sat
                // Start of this day
                const start = new Date(currentDate);
                // End of this day
                const end = new Date(currentDate);
                end.setHours(23, 59, 59, 999);
                weekends.push({ start, end });
            }
            currentDate.setDate(currentDate.getDate() + 1);
        }

        svg.selectAll(".weekend-rect")
            .data(weekends)
            .enter()
            .append("rect")
            .attr("class", "weekend-rect")
            .attr("x", d => xScale(d.start))
            .attr("width", d => Math.max(0, xScale(d.end) - xScale(d.start)))
            .attr("y", 0)
            .attr("height", innerHeight)
            .attr("fill", "#f1f5f9") // Very light gray
            .attr("opacity", 0.8);

        // Ejes
        const xAxis = d3.axisBottom(xScale)
            .ticks(5)
            .tickFormat(d3.timeFormat("%d %b"));

        const yAxis = d3.axisLeft(yScale)
            .tickFormat(d => `$${d3.format(",.0f")(d)}`);

        // Renderizar Ejes
        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(xAxis)
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(yAxis)
            .attr("class", "axis y-axis");

        // Línea
        const line = d3.line()
            .x(d => xScale(d.date))
            .y(d => yScale(d.price))
            .curve(d3.curveMonotoneX);

        // Path de la línea
        const path = svg.append("path")
            .datum(data)
            .attr("fill", "none")
            .attr("stroke", "#3b82f6") // Blue 500
            .attr("stroke-width", 2)
            .attr("d", line);

        // Animación de la línea
        const totalLength = path.node().getTotalLength();
        path
            .attr("stroke-dasharray", totalLength + " " + totalLength)
            .attr("stroke-dashoffset", totalLength)
            .transition()
            .duration(1500)
            .ease(d3.easeCubicOut)
            .attr("stroke-dashoffset", 0);

        // Área bajo la curva
        const area = d3.area()
            .x(d => xScale(d.date))
            .y0(innerHeight)
            .y1(d => yScale(d.price))
            .curve(d3.curveMonotoneX);

        svg.append("path")
            .datum(data)
            .attr("fill", "url(#gradient-line)")
            .attr("d", area)
            .attr("opacity", 0.1);

        // Gradiente
        const gradient = svg.append("defs")
            .append("linearGradient")
            .attr("id", "gradient-line")
            .attr("x1", "0%")
            .attr("y1", "0%")
            .attr("x2", "0%")
            .attr("y2", "100%");

        gradient.append("stop")
            .attr("offset", "0%")
            .attr("stop-color", "#3b82f6")
            .attr("stop-opacity", 0.5);

        gradient.append("stop")
            .attr("offset", "100%")
            .attr("stop-color", "#3b82f6")
            .attr("stop-opacity", 0);

        // Puntos de cierre diario (último dato de cada día)
        // Agrupar por día y tomar el último
        const dailyCloses = [];
        const seenDays = new Set();
        // Recorrer al revés para encontrar el último de cada día primero
        for (let i = data.length - 1; i >= 0; i--) {
            const d = data[i];
            const dayKey = d.date.toDateString();
            if (!seenDays.has(dayKey)) {
                dailyCloses.push(d);
                seenDays.add(dayKey);
            }
        }
        // dailyCloses está en orden inverso, pero para puntos no importa mucho.

        svg.selectAll(".daily-dot")
            .data(dailyCloses)
            .enter()
            .append("circle")
            .attr("class", "daily-dot")
            .attr("cx", d => xScale(d.date))
            .attr("cy", d => yScale(d.price))
            .attr("r", 3)
            .attr("fill", "#3b82f6")
            .attr("stroke", "white")
            .attr("stroke-width", 1.5);

        // Último valor
        const lastPoint = data[data.length - 1];

        // Círculo pulsante para el último valor
        svg.append("circle")
            .attr("cx", xScale(lastPoint.date))
            .attr("cy", yScale(lastPoint.price))
            .attr("r", 5)
            .attr("fill", "#3b82f6")
            .attr("stroke", "white")
            .attr("stroke-width", 2);

        // Etiqueta último valor
        svg.append("text")
            .attr("x", xScale(lastPoint.date) + 10)
            .attr("y", yScale(lastPoint.price))
            .attr("dy", "0.32em")
            .attr("fill", "#3b82f6")
            .style("font-weight", "bold")
            .style("font-size", "12px")
            .text(`Último: $${d3.format(",.0f")(lastPoint.price)}`);

        // Overlay transparente para tooltips en todo el gráfico
        const overlay = svg.append("rect")
            .attr("width", innerWidth)
            .attr("height", innerHeight)
            .style("fill", "none")
            .style("pointer-events", "all");

        // Tooltip Interactivo (Bisector)
        const bisectDate = d3.bisector(d => d.date).left;

        overlay.on("mousemove", function (event) {
            const mouseX = d3.pointer(event)[0];
            const x0 = xScale.invert(mouseX);
            const i = bisectDate(data, x0, 1);
            const d0 = data[i - 1];
            const d1 = data[i];
            const d = x0 - d0.date > d1.date - x0 ? d1 : d0;

            // Calcular cambio % vs punto anterior (hora anterior)
            const prevIndex = data.indexOf(d) - 1;
            let changePct = 0;
            if (prevIndex >= 0) {
                const prevPrice = data[prevIndex].price;
                changePct = ((d.price - prevPrice) / prevPrice) * 100;
            }

            const changeClass = changePct >= 0 ? 'text-green-500' : 'text-red-500';
            const changeSign = changePct >= 0 ? '+' : '';

            window.Helpers.showTooltip(event, `
                <div style="text-align: left;">
                    <strong>${d3.timeFormat("%d %b, %H:%M")(d.date)}</strong><br>
                    Precio: $${d3.format(",.2f")(d.price)}<br>
                    Cambio (1h): <span style="color: ${changePct >= 0 ? '#4ade80' : '#f87171'}">${changeSign}${changePct.toFixed(2)}%</span>
                </div>
            `);

            // Highlight point
            svg.selectAll(".focus-dot").remove();
            svg.append("circle")
                .attr("class", "focus-dot")
                .attr("cx", xScale(d.date))
                .attr("cy", yScale(d.price))
                .attr("r", 5)
                .attr("fill", "white")
                .attr("stroke", "#3b82f6")
                .attr("stroke-width", 2)
                .style("pointer-events", "none");

        }).on("mouseout", function () {
            window.Helpers.hideTooltip();
            svg.selectAll(".focus-dot").remove();
        });
    }

    window.Charts.LineChart = { render };
})();
