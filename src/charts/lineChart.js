/**
 * Gráfico de Línea - Precio Histórico de Bitcoin
 * 
 * Visualiza la evolución del precio de Bitcoin en el tiempo con:
 * - Línea suave conectando precios horarios
 * - Área sombreada bajo la curva
 * - Fines de semana resaltados
 * - Puntos de cierre diario
 * - Tooltip interactivo con información detallada
 */

(function () {
    const margin = { top: 20, right: 80, bottom: 40, left: 60 };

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

        // Escalas: tiempo y precio
        const xScale = d3.scaleTime()
            .domain(d3.extent(data, d => d.date))
            .range([0, innerWidth]);

        const yScale = d3.scaleLinear()
            .domain([d3.min(data, d => d.price) * 0.98, d3.max(data, d => d.price) * 1.02])
            .range([innerHeight, 0]);

        // Generar rango de fines de semana para sombrear
        const weekends = generateWeekendRanges(data[0].date, data[data.length - 1].date);
        
        // Dibujar fondo sombreado para fines de semana
        svg.selectAll(".weekend-rect")
            .data(weekends)
            .enter()
            .append("rect")
            .attr("class", "weekend-rect")
            .attr("x", d => xScale(d.start))
            .attr("width", d => Math.max(0, xScale(d.end) - xScale(d.start)))
            .attr("y", 0)
            .attr("height", innerHeight)
            .attr("fill", "#f1f5f9")
            .attr("opacity", 0.8);

        // Ejes con etiquetas formateadas
        const xAxis = d3.axisBottom(xScale)
            .ticks(5)
            .tickFormat(d3.timeFormat("%d %b"));

        const yAxis = d3.axisLeft(yScale)
            .tickFormat(d => `$${d3.format(",.0f")(d)}`);

        svg.append("g")
            .attr("transform", `translate(0,${innerHeight})`)
            .call(xAxis)
            .attr("class", "axis x-axis");

        svg.append("g")
            .call(yAxis)
            .attr("class", "axis y-axis");

        // Línea suave de precios
        const line = d3.line()
            .x(d => xScale(d.date))
            .y(d => yScale(d.price))
            .curve(d3.curveMonotoneX);

        const path = svg.append("path")
            .datum(data)
            .attr("fill", "none")
            .attr("stroke", "#3b82f6")
            .attr("stroke-width", 2)
            .attr("d", line);

        // Animación de trazo al cargar
        const totalLength = path.node().getTotalLength();
        path
            .attr("stroke-dasharray", totalLength + " " + totalLength)
            .attr("stroke-dashoffset", totalLength)
            .transition()
            .duration(1500)
            .ease(d3.easeCubicOut)
            .attr("stroke-dashoffset", 0);

        // Área degradada bajo la curva
        createGradientArea(svg, data, xScale, yScale, innerHeight);

        // Puntos de cierre diario
        const dailyCloses = extractDailyClosePoints(data);
        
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

        // Marcador del último valor
        const lastPoint = data[data.length - 1];
        
        svg.append("circle")
            .attr("cx", xScale(lastPoint.date))
            .attr("cy", yScale(lastPoint.price))
            .attr("r", 5)
            .attr("fill", "#3b82f6")
            .attr("stroke", "white")
            .attr("stroke-width", 2);

        svg.append("text")
            .attr("x", xScale(lastPoint.date) + 10)
            .attr("y", yScale(lastPoint.price))
            .attr("dy", "0.32em")
            .attr("fill", "#3b82f6")
            .style("font-weight", "bold")
            .style("font-size", "12px")
            .text(`Último: $${d3.format(",.0f")(lastPoint.price)}`);

        // Overlay interactivo para tooltips
        const overlay = svg.append("rect")
            .attr("width", innerWidth)
            .attr("height", innerHeight)
            .style("fill", "none")
            .style("pointer-events", "all");

        attachInteractiveTooltip(overlay, data, xScale, yScale, svg);
    }

    // Función auxiliar: generar rangos de fines de semana
    function generateWeekendRanges(startDate, endDate) {
        const weekends = [];
        const currentDate = new Date(startDate);
        currentDate.setHours(0, 0, 0, 0);

        while (currentDate <= endDate) {
            const day = currentDate.getDay();
            if (day === 0 || day === 6) {
                const start = new Date(currentDate);
                const end = new Date(currentDate);
                end.setHours(23, 59, 59, 999);
                weekends.push({ start, end });
            }
            currentDate.setDate(currentDate.getDate() + 1);
        }

        return weekends;
    }

    // Función auxiliar: crear área sombreada bajo la curva
    function createGradientArea(svg, data, xScale, yScale, innerHeight) {
        const area = d3.area()
            .x(d => xScale(d.date))
            .y0(innerHeight)
            .y1(d => yScale(d.price))
            .curve(d3.curveMonotoneX);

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

        svg.append("path")
            .datum(data)
            .attr("fill", "url(#gradient-line)")
            .attr("d", area)
            .attr("opacity", 0.1);
    }

    // Función auxiliar: extraer los precios de cierre diario
    function extractDailyClosePoints(data) {
        const dailyCloses = [];
        const seenDays = new Set();

        for (let i = data.length - 1; i >= 0; i--) {
            const d = data[i];
            const dayKey = d.date.toDateString();
            if (!seenDays.has(dayKey)) {
                dailyCloses.push(d);
                seenDays.add(dayKey);
            }
        }

        return dailyCloses;
    }

    // Función auxiliar: agregar interactividad con tooltips
    function attachInteractiveTooltip(overlay, data, xScale, yScale, svg) {
        const bisectDate = d3.bisector(d => d.date).left;

        overlay.on("mousemove", function (event) {
            const mouseX = d3.pointer(event)[0];
            const x0 = xScale.invert(mouseX);
            const i = bisectDate(data, x0, 1);
            const d0 = data[i - 1];
            const d1 = data[i];
            const closestPoint = x0 - d0.date > d1.date - x0 ? d1 : d0;

            // Calcular cambio porcentual respecto al punto anterior
            const prevIndex = data.indexOf(closestPoint) - 1;
            let changePct = 0;
            if (prevIndex >= 0) {
                const prevPrice = data[prevIndex].price;
                changePct = ((closestPoint.price - prevPrice) / prevPrice) * 100;
            }

            const changeSign = changePct >= 0 ? '+' : '';
            const changeColor = changePct >= 0 ? '#4ade80' : '#f87171';

            window.Helpers.showTooltip(event, `
                <div style="text-align: left;">
                    <strong>${d3.timeFormat("%d %b, %H:%M")(closestPoint.date)}</strong><br>
                    Precio: $${d3.format(",.2f")(closestPoint.price)}<br>
                    Cambio (1h): <span style="color: ${changeColor}">${changeSign}${changePct.toFixed(2)}%</span>
                </div>
            `);

            // Resaltar punto en el gráfico
            svg.selectAll(".focus-dot").remove();
            svg.append("circle")
                .attr("class", "focus-dot")
                .attr("cx", xScale(closestPoint.date))
                .attr("cy", yScale(closestPoint.price))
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
