
// Manage Chart instances to destroy them before re-rendering
const chartInstances = {};

function getCssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

async function renderCharts(habits, logs) {
    const textColor = getCssVar('--text');
    const gridColor = getCssVar('--chart-grid');
    const primary = getCssVar('--primary');
    
    Chart.defaults.color = textColor;
    Chart.defaults.font.family = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto';

    renderHeatmap(habits, logs);
    renderTrendChart(habits, logs, primary, gridColor, textColor);
    renderRadarChart(habits, logs, primary, gridColor, textColor);
    renderDoughnutChart(habits, logs, textColor);
    calculateStats(habits, logs);
}

function renderHeatmap(habits, logs) {
    const container = document.getElementById('analytics-heatmap');
    container.innerHTML = '';
    
    // Generate last 180 days (approx 26 weeks) for mobile fit
    const daysToRender = 180;
    const today = new Date();
    today.setHours(0,0,0,0);
    
    // Aggregate overall completion score per day
    const dayScores = {};
    logs.forEach(log => {
        if (!dayScores[log.date]) dayScores[log.date] = 0;
        const habit = habits.find(h => h.id === log.habitId);
        if (habit) {
            let score = 0;
            if (habit.type === 'binary') score = log.value > 0 ? 1 : 0;
            else if (habit.target > 0) score = Math.min(1, log.value / habit.target);
            else score = log.value > 0 ? 1 : 0;
            dayScores[log.date] += score;
        }
    });

    for (let i = daysToRender; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        
        const cell = document.createElement('div');
        cell.className = 'heatmap-cell';
        
        let score = dayScores[dateStr] || 0;
        let level = 0;
        if (score > 0) level = 1;
        if (score >= 1) level = 2;
        if (score >= 2) level = 3;
        if (score >= 3) level = 4;
        
        cell.setAttribute('data-level', level);
        cell.title = `${dateStr}: ${score.toFixed(1)} completions`;
        container.appendChild(cell);
    }
}

function renderTrendChart(habits, logs, primaryColor, gridColor, textColor) {
    const ctx = document.getElementById('trendChart').getContext('2d');
    if (chartInstances.trend) chartInstances.trend.destroy();

    // Last 14 days
    const labels = [];
    const dataPoints = [];
    const today = new Date();
    
    for (let i = 13; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        labels.push(d.getDate() + '/' + (d.getMonth()+1));
        
        let count = 0;
        logs.forEach(l => {
            if (l.date === dateStr && l.value > 0) count++;
        });
        dataPoints.push(count);
    }

    chartInstances.trend = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Habits Completed',
                data: dataPoints,
                borderColor: primaryColor,
                backgroundColor: primaryColor + '33',
                fill: true,
                tension: 0.4,
                borderWidth: 2,
                pointRadius: 3
            }]
        },
        options: {
            responsive: true,
            scales: {
                y: { beginAtZero: true, grid: { color: gridColor }, ticks: { stepSize: 1 } },
                x: { grid: { display: false } }
            },
            plugins: { legend: { display: false } }
        }
    });
}

function renderRadarChart(habits, logs, primaryColor, gridColor, textColor) {
    const ctx = document.getElementById('radarChart').getContext('2d');
    if (chartInstances.radar) chartInstances.radar.destroy();

    // Group completions by category
    const categories = ['Fitness', 'Study', 'Mindfulness', 'Reading', 'Health', 'Custom'];
    const catCounts = { 'Fitness':0, 'Study':0, 'Mindfulness':0, 'Reading':0, 'Health':0, 'Custom':0 };
    
    logs.forEach(log => {
        if(log.value > 0) {
            const h = habits.find(h => h.id === log.habitId);
            if(h && categories.includes(h.category)) {
                catCounts[h.category]++;
            }
        }
    });

    chartInstances.radar = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: categories,
            datasets: [{
                label: 'Category Balance',
                data: categories.map(c => catCounts[c]),
                backgroundColor: primaryColor + '44',
                borderColor: primaryColor,
                pointBackgroundColor: primaryColor,
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            scales: {
                r: {
                    angleLines: { color: gridColor },
                    grid: { color: gridColor },
                    pointLabels: { color: textColor, font: { size: 11 } },
                    ticks: { display: false, beginAtZero: true }
                }
            },
            plugins: { legend: { display: false } }
        }
    });
}

function renderDoughnutChart(habits, logs, textColor) {
    const ctx = document.getElementById('doughnutChart').getContext('2d');
    if (chartInstances.doughnut) chartInstances.doughnut.destroy();

    const catCounts = {};
    habits.forEach(h => {
        if(!catCounts[h.category]) catCounts[h.category] = 0;
        catCounts[h.category]++;
    });
    
    const labels = Object.keys(catCounts);
    const data = Object.values(catCounts);
    
    const colors = ['#FF7E67', '#2ED573', '#1E90FF', '#FFA502', '#FF4757', '#A4B0BE'];

    chartInstances.doughnut = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: colors.slice(0, labels.length),
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            cutout: '70%',
            plugins: {
                legend: { position: 'right', labels: { color: textColor, boxWidth: 12 } }
            }
        }
    });
}

function calculateStats(habits, logs) {
    if (habits.length === 0) return;
    
    document.getElementById('stat-total-logs').innerText = logs.filter(l => l.value > 0).length;
    
    // Streaks (simplified aggregate streak)
    let maxStreak = 0;
    let currentStreak = 0;
    let dateSet = new Set(logs.filter(l => l.value > 0).map(l => l.date));
    let dates = Array.from(dateSet).sort();
    
    if (dates.length > 0) {
        let tempStreak = 1;
        maxStreak = 1;
        for (let i = 1; i < dates.length; i++) {
            let d1 = new Date(dates[i-1]);
            let d2 = new Date(dates[i]);
            let diff = (d2 - d1) / (1000 * 60 * 60 * 24);
            if (diff === 1) {
                tempStreak++;
                if (tempStreak > maxStreak) maxStreak = tempStreak;
            } else {
                tempStreak = 1;
            }
        }
        
        // Check current streak relative to today or yesterday
        let todayStr = new Date().toISOString().split('T')[0];
        let yest = new Date(); yest.setDate(yest.getDate() - 1);
        let yestStr = yest.toISOString().split('T')[0];
        
        if (dates.includes(todayStr) || dates.includes(yestStr)) {
            currentStreak = tempStreak; // approximation
        } else {
            currentStreak = 0;
        }
    }
    
    document.getElementById('stat-current-streak').innerText = currentStreak;
    document.getElementById('stat-longest-streak').innerText = maxStreak;
    
    // Completion rate = total logs / (habits * days active) - rough approximation
    if (dates.length > 0) {
        let firstDate = new Date(dates[0]);
        let daysActive = Math.max(1, (new Date() - firstDate) / (1000 * 60 * 60 * 24));
        let expectedLogs = habits.length * daysActive;
        let rate = Math.min(100, (logs.filter(l => l.value > 0).length / expectedLogs) * 100);
        document.getElementById('stat-completion-rate').innerText = rate.toFixed(0) + '%';
    } else {
         document.getElementById('stat-completion-rate').innerText = '0%';
    }
}
