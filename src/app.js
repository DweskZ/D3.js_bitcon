// Estado de la aplicación
const AppState = {
    data: null,
    loading: false,
    charts: {}
};

// Configuración
const CONFIG = {
    // CoinGecko API for Bitcoin (30 days, hourly data implied by range or daily if >90 days)
    API_URL: 'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=30',
    CHARTS: {
        lineChart: { id: 'lineChart', label: 'Precio Histórico' },
        histogram: { id: 'histogram', label: 'Distribución de Cambios %' },
        boxplot: { id: 'boxplot', label: 'Volatilidad por Día' },
        heatmap: { id: 'heatmap', label: 'Intensidad de Volumen' },
        kde: { id: 'kde', label: 'Densidad de Precios' },
        radarChart: { id: 'radarChart', label: 'Métricas Semanales' },
        waterfall: { id: 'waterfall', label: 'Acción de Precio Diaria' },
        sankey: { id: 'sankey', label: 'Transiciones de Volatilidad' },
        surface3D: { id: 'surface3D', label: 'Superficie 3D' },
        volumeProfile3D: { id: 'volumeProfile3D', label: 'Volume Profile 3D ⭐' }
    }
};

// Elementos del DOM
const DOM = {
    fetchBtn: document.getElementById('fetchBtn'),
    updateBtn: document.getElementById('updateBtn'),
    status: document.getElementById('status'),
    loading: document.getElementById('loading'),
    chartsContainer: document.getElementById('charts'),
    tooltip: document.getElementById('tooltip')
};

// Inicialización
function init() {
    setupEventListeners();
    initRealtimeWidget();
}

function setupEventListeners() {
    DOM.fetchBtn.addEventListener('click', fetchBitcoinData);
    DOM.updateBtn.addEventListener('click', updateCharts);

    // Resize observer para gráficos responsive
    window.addEventListener('resize', Helpers.debounce(() => {
        if (AppState.data) {
            renderAllCharts();
        }
        initRealtimeWidget(); // Re-render widget on resize
    }, 250));
}

async function fetchBitcoinData() {
    setLoading(true);
    updateStatus('Conectando con CoinGecko...', 'loading');

    try {
        const response = await fetch(CONFIG.API_URL);

        if (!response.ok) {
            throw new Error(`Error HTTP: ${response.status}`);
        }

        const rawData = await response.json();
        processBitcoinData(rawData);

        setLoading(false);
        updateStatus('Datos de Bitcoin cargados exitosamente', 'success');
        DOM.chartsContainer.style.display = 'block';
        DOM.updateBtn.disabled = false;

        renderAllCharts();

    } catch (error) {
        console.error('Error fetching data:', error);
        setLoading(false);
        updateStatus(`Error: ${error.message}`, 'error');
    }
}

function processBitcoinData(rawData) {
    // rawData format: { prices: [[timestamp, price], ...], total_volumes: [...], market_caps: [...] }

    // 1. Agrupar datos por día (YYYY-MM-DD)
    const dailyGroups = {};

    rawData.prices.forEach((priceItem, index) => {
        const timestamp = priceItem[0];
        const price = priceItem[1];
        const volume = rawData.total_volumes[index] ? rawData.total_volumes[index][1] : 0;
        const date = new Date(timestamp);
        const dateKey = date.toISOString().split('T')[0]; // YYYY-MM-DD

        if (!dailyGroups[dateKey]) {
            dailyGroups[dateKey] = {
                date: date,
                prices: [],
                volumes: [],
                timestamps: []
            };
        }

        dailyGroups[dateKey].prices.push(price);
        dailyGroups[dateKey].volumes.push(volume);
        dailyGroups[dateKey].timestamps.push(timestamp);
    });

    // 2. Crear velas diarias (OHLC + Volatilidad)
    const dailyData = Object.keys(dailyGroups).sort().map(dateKey => {
        const group = dailyGroups[dateKey];
        const prices = group.prices;

        // OHLC
        const open = prices[0];
        const close = prices[prices.length - 1];
        const high = Math.max(...prices);
        const low = Math.min(...prices);
        const volume = group.volumes.reduce((a, b) => a + b, 0); // Volumen total del día

        // Métricas
        const priceChange = close - open;
        const priceChangePct = (priceChange / open) * 100;
        const volatilityPct = ((high - low) / open) * 100; // Rango diario %
        const absChangePct = Math.abs(priceChangePct);

        const date = new Date(dateKey);
        const dayOfWeek = date.getUTCDay(); // 0 (Sun) - 6 (Sat)
        const dayName = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][dayOfWeek];

        return {
            date: date,
            timestamp: group.timestamps[0],
            open, high, low, close,
            price: close, // Compatibilidad
            volume,
            priceChange,
            priceChangePct,
            volatilityPct,
            absChangePct,
            dayOfWeek,
            dayName
        };
    });

    // 3. Calcular estados de volatilidad para Sankey
    // Usamos terciles o cuartiles para definir estados
    const volatilities = dailyData.map(d => d.volatilityPct).sort((a, b) => a - b);
    const p33 = volatilities[Math.floor(volatilities.length * 0.33)];
    const p66 = volatilities[Math.floor(volatilities.length * 0.66)];

    dailyData.forEach(d => {
        if (d.volatilityPct < p33) d.volatilityState = 'Estable';
        else if (d.volatilityPct < p66) d.volatilityState = 'Volátil';
        else d.volatilityState = 'Muy Volátil';
    });

    AppState.data = dailyData;

    // 4. Procesar datos horarios para LineChart/KDE
    AppState.hourlyData = rawData.prices.map((priceItem, index) => {
        const date = new Date(priceItem[0]);
        return {
            date: date,
            price: priceItem[1],
            volume: rawData.total_volumes[index] ? rawData.total_volumes[index][1] : 0,
            hour: date.getHours(),
            dayOfWeek: date.getDay(), // 0-6
            dayName: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][date.getDay()]
        };
    });

    // 5. Procesar datos para Heatmap (Day x Hour)
    // Agrupar por (dayOfWeek, hour)
    const heatmapGroups = {};
    let globalVolumeSum = 0;
    let globalCount = 0;

    AppState.hourlyData.forEach(d => {
        const key = `${d.dayOfWeek}-${d.hour}`;
        if (!heatmapGroups[key]) {
            heatmapGroups[key] = {
                dayOfWeek: d.dayOfWeek,
                dayName: d.dayName,
                hour: d.hour,
                volumes: []
            };
        }
        heatmapGroups[key].volumes.push(d.volume);
        globalVolumeSum += d.volume;
        globalCount++;
    });

    const globalAvgVolume = globalVolumeSum / globalCount;

    AppState.heatmapData = Object.values(heatmapGroups).map(group => {
        const avgVolume = group.volumes.reduce((a, b) => a + b, 0) / group.volumes.length;
        const normVolume = avgVolume / globalAvgVolume;
        return {
            dayOfWeek: group.dayOfWeek,
            dayName: group.dayName,
            hour: group.hour,
            avgVolume,
            normVolume
        };
    });

    // 6. Procesar datos para Radar (Métricas Semanales)
    // Agrupar dailyData por dayOfWeek
    const weeklyGroups = {};
    dailyData.forEach(d => {
        if (!weeklyGroups[d.dayOfWeek]) {
            weeklyGroups[d.dayOfWeek] = {
                dayName: d.dayName,
                volatilities: [],
                volumes: [],
                movements: []
            };
        }
        weeklyGroups[d.dayOfWeek].volatilities.push(d.volatilityPct);
        weeklyGroups[d.dayOfWeek].volumes.push(d.volume);
        weeklyGroups[d.dayOfWeek].movements.push(d.absChangePct);
    });

    const radarRaw = Object.keys(weeklyGroups).map(key => {
        const g = weeklyGroups[key];
        return {
            dayName: g.dayName,
            avgVolatility: g.volatilities.reduce((a, b) => a + b, 0) / g.volatilities.length,
            avgVolume: g.volumes.reduce((a, b) => a + b, 0) / g.volumes.length,
            avgMovement: g.movements.reduce((a, b) => a + b, 0) / g.movements.length
        };
    });

    // Normalizar a 0-100%
    const maxVolat = Math.max(...radarRaw.map(d => d.avgVolatility));
    const maxVol = Math.max(...radarRaw.map(d => d.avgVolume));
    const maxMove = Math.max(...radarRaw.map(d => d.avgMovement));

    AppState.radarData = radarRaw.map(d => ({
        dayName: d.dayName,
        volatility: (d.avgVolatility / maxVolat) * 100,
        volume: (d.avgVolume / maxVol) * 100,
        movement: (d.avgMovement / maxMove) * 100
    }));

    console.log("Processed Data:", { daily: AppState.data, heatmap: AppState.heatmapData, radar: AppState.radarData });
}

function setLoading(isLoading) {
    AppState.loading = isLoading;
    DOM.loading.style.display = isLoading ? 'block' : 'none';
    DOM.fetchBtn.disabled = isLoading;
}

function updateStatus(message, type = 'normal') {
    DOM.status.textContent = message;
    DOM.status.className = 'status'; // Reset
    if (type === 'error') DOM.status.style.color = '#e53e3e';
    else if (type === 'success') DOM.status.style.color = '#38a169';
    else DOM.status.style.color = '#2b6cb0';
}

function renderAllCharts() {
    if (!AppState.data) return;

    // 1. Line Chart (Price History) - Usamos datos horarios para más detalle
    if (window.Charts.LineChart) {
        window.Charts.LineChart.render(
            '#lineChart',
            AppState.hourlyData || AppState.data,
            { width: getContainerWidth(), height: 400 }
        );
    }

    // 2. Histogram (Price Change Distribution) - Usamos datos diarios
    if (window.Charts.Histogram) {
        window.Charts.Histogram.render(
            '#histogram',
            AppState.data,
            { width: getContainerWidth(), height: 400 }
        );
    }

    // 3. Boxplot (Price by Day of Week) - Usamos datos diarios
    if (window.Charts.Boxplot) {
        window.Charts.Boxplot.render(
            '#boxplot',
            AppState.data,
            { width: getContainerWidth(), height: 400 }
        );
    }

    // 4. Heatmap (Volume Intensity) - Usamos datos horarios
    if (window.Charts.Heatmap) {
        window.Charts.Heatmap.render(
            '#heatmap',
            AppState.hourlyData || AppState.data,
            { width: getContainerWidth(), height: 400 }
        );
    }

    // 5. KDE (Price Density) - Usamos datos horarios para mejor distribución
    if (window.Charts.KDE) {
        window.Charts.KDE.render(
            '#kde',
            AppState.hourlyData || AppState.data,
            { width: getContainerWidth(), height: 400 }
        );
    }

    // 6. Radar Chart (Weekly Metrics) - Usamos datos diarios
    if (window.Charts.RadarChart) {
        window.Charts.RadarChart.render(
            '#radarChart',
            AppState.data,
            { width: getContainerWidth(), height: 400 }
        );
    }

    // 7. Waterfall (Daily Price Action) - Usamos datos diarios
    if (window.Charts.Waterfall) {
        window.Charts.Waterfall.render(
            '#waterfall',
            AppState.data,
            { width: getContainerWidth(), height: 400 }
        );
    }

    // 8. Sankey (Volatility State Transitions) - Usamos datos diarios
    if (window.Charts.Sankey) {
        window.Charts.Sankey.render(
            '#sankey',
            AppState.data,
            { width: getContainerWidth(), height: 400 }
        );
    }

    // 9. Bubble Chart 3D (Precio × Volumen × Tiempo) - usamos datos diarios (1 burbuja = 1 día)
    if (window.Charts.BubbleChart3D) {
        window.Charts.BubbleChart3D.render(
            '#surface3D',
            AppState.data,
            { width: getContainerWidth(), height: 500 }
        );
    }

    // 10. Volume Profile 3D (Análisis de distribución precio-volumen)
    if (window.Charts.VolumeProfile3D) {
        window.Charts.VolumeProfile3D.render(
            '#volumeProfile3D',
            AppState.data,
            { width: getContainerWidth(), height: 600 }
        );
    }
}

function updateCharts() {
    if (AppState.data) {
        renderAllCharts();
        updateStatus('Gráficos actualizados', 'success');
    }
}

function initRealtimeWidget() {
    const container = document.getElementById('realtime-widget-container');
    if (container && window.Charts.RealtimeWidget) {
        container.style.display = 'block';
        // Small delay to ensure container is visible and has width
        setTimeout(() => {
            window.Charts.RealtimeWidget.render(
                '#realtimeWidget',
                null,
                { width: container.clientWidth - 40, height: 200 }
            );
        }, 100);
    }
}

function getContainerWidth() {
    const container = document.querySelector('.chart-container');
    return container ? container.clientWidth - 50 : 800;
}

// Iniciar aplicación
document.addEventListener('DOMContentLoaded', init);
