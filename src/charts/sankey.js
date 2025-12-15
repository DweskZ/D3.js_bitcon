/**
 * Sankey Diagram - Transiciones de Estados de Volatilidad
 * 
 * Visualiza cómo cambia el estado de volatilidad de Bitcoin de un día al siguiente:
 * - Verde (Estable): volatilidad baja (tercil inferior)
 * - Amarillo (Volátil): volatilidad media (tercil medio)
 * - Rojo (Muy Volátil): volatilidad alta (tercil superior)
 * 
 * Los flujos muestran probabilidades de transición entre estados.
 * Útil para entender la persistencia de la volatilidad en Bitcoin.
 */

(function () {
    const states = ["Estable", "Volátil", "Muy Volátil"];
    const colors = { "Estable": "#48bb78", "Volátil": "#ecc94b", "Muy Volátil": "#f56565" };

    /**
     * Clasifica los datos en estados de volatilidad si no están previamente clasificados.
     * @param {Array} data - Array de datos con propiedad volatilityPct
     * @returns {Array} Array con propiedad volatilityState agregada
     */
    function classifyVolatilityStates(data) {
        if (data[0].volatilityState) return data;

        const volatilities = data.map(d => d.volatilityPct).sort((a, b) => a - b);
        const p33 = volatilities[Math.floor(volatilities.length * 0.33)];
        const p66 = volatilities[Math.floor(volatilities.length * 0.66)];

        return data.map(d => {
            let state = 'Muy Volátil';
            if (d.volatilityPct < p33) state = 'Estable';
            else if (d.volatilityPct < p66) state = 'Volátil';
            return { ...d, volatilityState: state };
        });
    }

    /**
     * Calcula las transiciones entre estados de volatilidad.
     * @param {Array} data - Array de datos con propiedad volatilityState
     * @returns {Object} Objeto con transitions, stateCounts (source y target)
     */
    function calculateTransitions(data) {
        const transitions = {};
        const stateCounts = { source: {}, target: {} };

        states.forEach(s => {
            stateCounts.source[s] = 0;
            stateCounts.target[s] = 0;
            states.forEach(t => {
                transitions[`${s}->${t}`] = 0;
            });
        });

        for (let i = 0; i < data.length - 1; i++) {
            const source = data[i].volatilityState;
            const target = data[i + 1].volatilityState;
            if (source && target) {
                transitions[`${source}->${target}`]++;
                stateCounts.source[source]++;
                stateCounts.target[target]++;
            }
        }

        return { transitions, stateCounts };
    }

    /**
     * Calcula las posiciones Y de los nodos basándose en conteos.
     * @param {Object} stateCounts - Conteos de estados (source/target)
     * @param {number} width - Ancho del gráfico
     * @param {number} height - Alto del gráfico
     * @param {number} totalTransitions - Total de transiciones
     * @returns {Object} Objeto con nodePos (left/right)
     */
    function calculateNodePositions(stateCounts, width, height, totalTransitions) {
        const nodeWidth = 20;
        const padding = 20;
        const col1X = 50;
        const col2X = width - 150;
        const availHeight = height - 40;

        const scaleY = d3.scaleLinear()
            .domain([0, totalTransitions])
            .range([0, availHeight - (states.length - 1) * padding]);

        const nodePos = { left: {}, right: {} };

        let currentY = 20;
        states.forEach(s => {
            const count = stateCounts.source[s];
            const h = Math.max(5, scaleY(count));
            nodePos.left[s] = { x: col1X, y: currentY, h, color: colors[s], count, width: nodeWidth };
            currentY += h + padding;
        });

        currentY = 20;
        states.forEach(s => {
            const count = stateCounts.target[s];
            const h = Math.max(5, scaleY(count));
            nodePos.right[s] = { x: col2X, y: currentY, h, color: colors[s], count, width: nodeWidth };
            currentY += h + padding;
        });

        return { nodePos, scaleY, nodeWidth };
    }

    /**
     * Dibuja los nodos (rectángulos) del diagrama Sankey.
     * @param {D3Selection} g - Grupo SVG de D3
     * @param {Object} nodePos - Posiciones de nodos (left/right)
     */
    function drawSankeyNodes(g, nodePos) {
        Object.keys(nodePos.left).forEach(s => {
            const n = nodePos.left[s];
            g.append("rect")
                .attr("x", n.x)
                .attr("y", n.y)
                .attr("width", n.width)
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

        Object.keys(nodePos.right).forEach(s => {
            const n = nodePos.right[s];
            g.append("rect")
                .attr("x", n.x)
                .attr("y", n.y)
                .attr("width", n.width)
                .attr("height", n.h)
                .attr("fill", n.color)
                .attr("opacity", 0.8);

            g.append("text")
                .attr("x", n.x + n.width + 5)
                .attr("y", n.y + n.h / 2)
                .attr("text-anchor", "start")
                .attr("alignment-baseline", "middle")
                .style("font-size", "12px")
                .style("fill", "#4a5568")
                .text(s);
        });
    }

    /**
     * Dibuja los enlaces (flujos) entre nodos del diagrama Sankey.
     * @param {D3Selection} g - Grupo SVG de D3
     * @param {Object} transitions - Objeto con conteos de transiciones
     * @param {Object} nodePos - Posiciones de nodos
     * @param {Function} scaleY - Escala Y para calcular alturas de enlaces
     * @param {number} width - Ancho del gráfico
     */
    function drawSankeyLinks(g, transitions, nodePos, scaleY, width) {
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
            path.moveTo(srcNode.x + srcNode.width, sy + linkHeight / 2);
            path.bezierCurveTo(
                srcNode.x + srcNode.width + width * 0.3, sy + linkHeight / 2,
                tgtNode.x - width * 0.3, ty + linkHeight / 2,
                tgtNode.x, ty + linkHeight / 2
            );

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
    }

    /**
     * Dibuja los títulos de las columnas del diagrama Sankey.
     * @param {D3Selection} svg - Selección SVG de D3
     * @param {number} width - Ancho del gráfico
     */
    function drawColumnTitles(svg, width) {
        const nodeWidth = 20;
        const col1X = 50;
        const col2X = width - 150;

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

    function render(selector, data, { width, height }) {
        d3.select(selector).selectAll("*").remove();

        const svg = d3.select(selector)
            .append("svg")
            .attr("width", width)
            .attr("height", height);

        const processedData = classifyVolatilityStates(data);
        const { transitions, stateCounts } = calculateTransitions(processedData);
        const totalTransitions = processedData.length - 1;
        const { nodePos, scaleY } = calculateNodePositions(stateCounts, width, height, totalTransitions);

        const g = svg.append("g");

        drawSankeyNodes(g, nodePos);
        drawSankeyLinks(g, transitions, nodePos, scaleY, width);
        drawColumnTitles(svg, width);
    }

    window.Charts.Sankey = { render };
})();
