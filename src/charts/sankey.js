(function () {
    function render(selector, data, { width, height }) {
        d3.select(selector).selectAll("*").remove();

        const svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height);

        // Definir estados de volatilidad si no vienen pre-calculados
        // En app.js ya calculamos volatilityState, pero por robustez lo recalculamos o usamos.
        // Vamos a usar la lógica de cuartiles/terciles si no está, o usar lo que hay.

        let processedData = data;
        if (!data[0].volatilityState) {
            const volatilities = data.map(d => d.volatilityPct).sort((a, b) => a - b);
            const p33 = volatilities[Math.floor(volatilities.length * 0.33)];
            const p66 = volatilities[Math.floor(volatilities.length * 0.66)];

            processedData = data.map(d => {
                let state = 'Muy Volátil';
                if (d.volatilityPct < p33) state = 'Estable';
                else if (d.volatilityPct < p66) state = 'Volátil';
                return { ...d, volatilityState: state };
            });
        }

        const states = ["Estable", "Volátil", "Muy Volátil"];
        const colors = { "Estable": "#48bb78", "Volátil": "#ecc94b", "Muy Volátil": "#f56565" };

        // Calcular transiciones
        const transitions = {};
        const stateCounts = { source: {}, target: {} };

        // Inicializar contadores
        states.forEach(s => {
            stateCounts.source[s] = 0;
            stateCounts.target[s] = 0;
            states.forEach(t => {
                transitions[`${s}->${t}`] = 0;
            });
        });

        for (let i = 0; i < processedData.length - 1; i++) {
            const source = processedData[i].volatilityState;
            const target = processedData[i + 1].volatilityState;
            if (source && target) {
                transitions[`${source}->${target}`]++;
                stateCounts.source[source]++;
                stateCounts.target[target]++;
            }
        }

        // Layout manual
        const nodeWidth = 20;
        const padding = 20;
        const col1X = 50;
        const col2X = width - 150;

        // Altura disponible
        const availHeight = height - 40;

        // Calcular posiciones Y
        // Necesitamos normalizar las alturas
        const totalTransitions = processedData.length - 1;
        const scaleY = d3.scaleLinear().domain([0, totalTransitions]).range([0, availHeight - (states.length - 1) * padding]);

        const nodePos = { left: {}, right: {} };

        let currentY = 20;
        states.forEach(s => {
            const count = stateCounts.source[s];
            const h = Math.max(5, scaleY(count));
            nodePos.left[s] = { x: col1X, y: currentY, h, color: colors[s], count };
            currentY += h + padding;
        });

        currentY = 20;
        states.forEach(s => {
            const count = stateCounts.target[s];
            const h = Math.max(5, scaleY(count));
            nodePos.right[s] = { x: col2X, y: currentY, h, color: colors[s], count };
            currentY += h + padding;
        });

        // Dibujar nodos
        const g = svg.append("g");

        // Nodos Izquierda
        Object.keys(nodePos.left).forEach(s => {
            const n = nodePos.left[s];
            g.append("rect")
                .attr("x", n.x)
                .attr("y", n.y)
                .attr("width", nodeWidth)
                .attr("height", n.h)
                .attr("fill", n.color)
                .attr("opacity", 0.8);

            g.append("text")
                .attr("x", n.x - 5)
                .attr("y", n.y + n.h / 2)
                .attr("text-anchor", "end")
                .attr("alignment-baseline", "middle")
                .style("font-size", "12px")
                .style("fill", "#4a5568")
                .text(s);
        });

        // Nodos Derecha
        Object.keys(nodePos.right).forEach(s => {
            const n = nodePos.right[s];
            g.append("rect")
                .attr("x", n.x)
                .attr("y", n.y)
                .attr("width", nodeWidth)
                .attr("height", n.h)
                .attr("fill", n.color)
                .attr("opacity", 0.8);

            g.append("text")
                .attr("x", n.x + nodeWidth + 5)
                .attr("y", n.y + n.h / 2)
                .attr("text-anchor", "start")
                .attr("alignment-baseline", "middle")
                .style("font-size", "12px")
                .style("fill", "#4a5568")
                .text(s);
        });

        // Dibujar enlaces
        // Necesitamos offsets para que los enlaces salgan ordenados
        const offsets = { source: {}, target: {} };
        states.forEach(s => { offsets.source[s] = 0; offsets.target[s] = 0; });

        Object.keys(transitions).forEach(key => {
            const count = transitions[key];
            if (count === 0) return;

            const [source, target] = key.split("->");
            const srcNode = nodePos.left[source];
            const tgtNode = nodePos.right[target];

            const linkHeight = Math.max(1, scaleY(count));

            const sy = srcNode.y + offsets.source[source];
            const ty = tgtNode.y + offsets.target[target];

            offsets.source[source] += linkHeight;
            offsets.target[target] += linkHeight;

            const path = d3.path();
            path.moveTo(srcNode.x + nodeWidth, sy + linkHeight / 2);
            path.bezierCurveTo(
                srcNode.x + nodeWidth + width * 0.3, sy + linkHeight / 2,
                tgtNode.x - width * 0.3, ty + linkHeight / 2,
                tgtNode.x, ty + linkHeight / 2
            );

            // Calcular porcentaje
            const pct = ((count / srcNode.count) * 100).toFixed(1);

            g.append("path")
                .attr("d", path.toString())
                .attr("fill", "none")
                .attr("stroke", srcNode.color)
                .attr("stroke-width", linkHeight)
                .attr("stroke-opacity", 0.3)
                .on("mouseover", function (event) {
                    d3.select(this).attr("stroke-opacity", 0.7);
                    window.Helpers.showTooltip(event, `
                        <strong>${source} → ${target}</strong><br>
                        Transiciones: ${count}<br>
                        Probabilidad: ${pct}%
                    `);
                })
                .on("mouseout", function () {
                    d3.select(this).attr("stroke-opacity", 0.3);
                    window.Helpers.hideTooltip();
                });
        });

        // Títulos columnas
        svg.append("text")
            .attr("x", col1X + nodeWidth / 2)
            .attr("y", 15)
            .attr("text-anchor", "middle")
            .style("font-weight", "bold")
            .style("fill", "#2d3748")
            .text("Estado Día N");

        svg.append("text")
            .attr("x", col2X + nodeWidth / 2)
            .attr("y", 15)
            .attr("text-anchor", "middle")
            .style("font-weight", "bold")
            .style("fill", "#2d3748")
            .text("Estado Día N+1");
    }

    window.Charts.Sankey = { render };
})();
