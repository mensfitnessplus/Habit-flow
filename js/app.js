
let currentDate = new Date();
let currentHabitForLog = null;
let currentHabitForNote = null;
let selectedCalendarDate = new Date();

document.addEventListener('DOMContentLoaded', async () => {
    await db.init();
    
    // Setup Theme
    const savedTheme = localStorage.getItem('theme') || 'amoled';
    document.body.setAttribute('data-theme', savedTheme);
    document.getElementById('theme-selector').value = savedTheme;
    
    // Setup Navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
            
            btn.classList.add('active');
            const target = btn.getAttribute('data-target');
            document.getElementById(target).classList.add('active');
            
            refreshTab(target);
        });
    });

    // Initialize Today View
    refreshTab('tab-today');
    
    // Event Listeners for Modals and Forms
    document.getElementById('btn-show-add-habit').addEventListener('click', () => {
        document.getElementById('form-habit').reset();
        document.getElementById('habit-id').value = '';
        document.getElementById('modal-habit-title').innerText = 'New Habit';
        openModal('modal-habit');
    });

    document.getElementById('form-habit').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('habit-id').value;
        const habit = {
            id: id ? id : undefined,
            name: document.getElementById('habit-name').value,
            type: document.getElementById('habit-type').value,
            category: document.getElementById('habit-category').value,
            target: parseFloat(document.getElementById('habit-target').value) || 0,
            color: document.getElementById('habit-color').value
        };
        await db.addHabit(habit);
        closeModal('modal-habit');
        refreshTab('tab-habits');
    });

    document.getElementById('btn-save-log').addEventListener('click', async () => {
        if(!currentHabitForLog) return;
        const val = parseFloat(document.getElementById('log-value').value) || 0;
        const note = document.getElementById('log-note').value;
        
        await db.saveLog({
            habitId: currentHabitForLog.id,
            date: getFormattedDate(currentDate),
            value: val,
            note: note
        });
        closeModal('modal-log');
        refreshTab('tab-today');
    });

    document.getElementById('btn-save-note').addEventListener('click', async () => {
         if(!currentHabitForNote) return;
         const note = document.getElementById('binary-note').value;
         
         // get existing log to update note
         const existing = await db.getLogByHabitAndDate(currentHabitForNote.id, getFormattedDate(currentDate));
         const val = existing ? existing.value : 0;
         
         await db.saveLog({
            habitId: currentHabitForNote.id,
            date: getFormattedDate(currentDate),
            value: val,
            note: note
         });
         closeModal('modal-note');
         refreshTab('tab-today');
    });

    // Settings listeners
    document.getElementById('theme-selector').addEventListener('change', (e) => {
        document.body.setAttribute('data-theme', e.target.value);
        localStorage.setItem('theme', e.target.value);
        if(document.getElementById('tab-analytics').classList.contains('active')) {
            refreshTab('tab-analytics'); // Re-render charts with new colors
        }
    });

    document.getElementById('btn-reset-data').addEventListener('click', async () => {
        if(confirm("Are you sure? This will delete all data.")) {
            await db.resetData();
            refreshTab(document.querySelector('.tab-content.active').id);
        }
    });
    
    document.getElementById('btn-export').addEventListener('click', async () => {
        const data = await db.exportData();
        const blob = new Blob([data], {type: "application/json"});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `HabitFlow_Backup_${getFormattedDate(new Date())}.json`;
        a.click();
    });
    
    document.getElementById('import-file').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if(!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                await db.importData(event.target.result);
                alert("Import successful");
                refreshTab(document.querySelector('.tab-content.active').id);
            } catch(err) {
                alert("Import failed: " + err);
            }
        };
        reader.readAsText(file);
    });

    // Calendar Listeners
    document.getElementById('cal-prev').addEventListener('click', () => {
        selectedCalendarDate.setMonth(selectedCalendarDate.getMonth() - 1);
        renderCalendar();
    });
    document.getElementById('cal-next').addEventListener('click', () => {
        selectedCalendarDate.setMonth(selectedCalendarDate.getMonth() + 1);
        renderCalendar();
    });
});

async function refreshTab(tabId) {
    if (tabId === 'tab-today') await renderToday();
    else if (tabId === 'tab-habits') await renderHabitsList();
    else if (tabId === 'tab-analytics') await loadAnalytics();
    else if (tabId === 'tab-calendar') await renderCalendar();
}

function getFormattedDate(dateObj) {
    return dateObj.getFullYear() + '-' + 
           String(dateObj.getMonth() + 1).padStart(2, '0') + '-' + 
           String(dateObj.getDate()).padStart(2, '0');
}

function openModal(id) { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }

// --- TODAY VIEW ---
async function renderToday() {
    document.getElementById('today-date-display').innerText = currentDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    
    const habits = await db.getHabits();
    const logs = await db.getLogsByDate(getFormattedDate(currentDate));
    const container = document.getElementById('today-habits-list');
    container.innerHTML = '';
    
    if (habits.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:var(--text-muted); margin-top:20px;">No habits created yet. Go to Habits tab!</p>';
        updateRing(0, 0);
        return;
    }

    let completedCount = 0;

    habits.forEach(habit => {
        const log = logs.find(l => l.habitId === habit.id);
        const isCompleted = log && log.value > 0;
        if (isCompleted) completedCount++;

        const card = document.createElement('div');
        card.className = 'habit-card';
        card.style.borderLeftColor = habit.color;
        
        let actionHTML = '';
        if (habit.type === 'binary') {
            actionHTML = `<button class="btn-toggle ${isCompleted ? 'completed' : ''}" style="${isCompleted ? 'background:'+habit.color+'; border-color:'+habit.color : 'border-color:'+habit.color}">
                <svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>
            </button>`;
        } else {
            let displayVal = isCompleted ? log.value : 'Log';
            let unit = habit.type === 'duration' ? 'm' : '';
            actionHTML = `<button class="btn-value" style="color:${habit.color}; background:${habit.color}22">${displayVal}${unit}</button>`;
        }

        const hasNote = log && log.note && log.note.trim() !== '';

        card.innerHTML = `
            <div class="habit-info">
                <div class="habit-name">${habit.name}</div>
                <div class="habit-meta">
                    ${habit.target ? 'Target: ' + habit.target : habit.category}
                </div>
            </div>
            <div class="habit-action">
                <button class="btn-note ${hasNote ? 'has-note' : ''}" title="Add/View Note" style="${hasNote ? 'color:'+habit.color : ''}">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                </button>
                ${actionHTML}
            </div>
        `;

        // Actions
        const btnNote = card.querySelector('.btn-note');
        btnNote.addEventListener('click', () => {
            if (habit.type === 'binary') {
                currentHabitForNote = habit;
                document.getElementById('binary-note').value = hasNote ? log.note : '';
                openModal('modal-note');
            } else {
                currentHabitForLog = habit;
                document.getElementById('modal-log-title').innerText = habit.name;
                document.getElementById('log-value').value = log ? log.value : '';
                document.getElementById('log-note').value = hasNote ? log.note : '';
                openModal('modal-log');
            }
        });

        if (habit.type === 'binary') {
            card.querySelector('.btn-toggle').addEventListener('click', async () => {
                const newVal = isCompleted ? 0 : 1;
                await db.saveLog({ habitId: habit.id, date: getFormattedDate(currentDate), value: newVal, note: log ? log.note : '' });
                renderToday();
            });
        } else {
            card.querySelector('.btn-value').addEventListener('click', () => {
                currentHabitForLog = habit;
                document.getElementById('modal-log-title').innerText = habit.name;
                document.getElementById('modal-log-label').innerText = habit.type === 'duration' ? 'Duration (mins)' : 'Value';
                document.getElementById('log-value').value = log ? log.value : '';
                document.getElementById('log-note').value = hasNote ? log.note : '';
                openModal('modal-log');
            });
        }

        container.appendChild(card);
    });

    updateRing(completedCount, habits.length);
}

function updateRing(completed, total) {
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);
    document.getElementById('today-completed').innerText = `${completed}/${total}`;
    document.getElementById('today-progress-text').innerText = `${percentage}%`;
    const ring = document.getElementById('today-progress-ring');
    ring.setAttribute('stroke-dasharray', `${percentage}, 100`);
}

// --- HABITS LIST VIEW ---
async function renderHabitsList() {
    const habits = await db.getHabits();
    const container = document.getElementById('manage-habits-list');
    container.innerHTML = '';
    
    habits.forEach(habit => {
        const card = document.createElement('div');
        card.className = 'habit-card';
        card.style.borderLeftColor = habit.color;
        card.innerHTML = `
            <div class="habit-info">
                <div class="habit-name">${habit.name}</div>
                <div class="habit-meta">${habit.type} • ${habit.category}</div>
            </div>
            <div class="habit-action">
                <button class="btn-toggle edit-btn">Edit</button>
            </div>
        `;
        
        card.querySelector('.edit-btn').addEventListener('click', () => {
            document.getElementById('habit-id').value = habit.id;
            document.getElementById('habit-name').value = habit.name;
            document.getElementById('habit-type').value = habit.type;
            document.getElementById('habit-category').value = habit.category;
            document.getElementById('habit-target').value = habit.target || '';
            document.getElementById('habit-color').value = habit.color;
            document.getElementById('modal-habit-title').innerText = 'Edit Habit';
            openModal('modal-habit');
        });
        
        container.appendChild(card);
    });
}

// --- CALENDAR VIEW ---
async function renderCalendar() {
    const year = selectedCalendarDate.getFullYear();
    const month = selectedCalendarDate.getMonth();
    document.getElementById('cal-month-year').innerText = selectedCalendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    const grid = document.getElementById('calendar-grid');
    grid.innerHTML = '';
    
    const logs = await db.getLogs(); // load all for indicators
    
    // Fill empty spots
    for(let i = 0; i < firstDay; i++) {
        const empty = document.createElement('div');
        empty.className = 'cal-day empty';
        grid.appendChild(empty);
    }
    
    const todayStr = getFormattedDate(new Date());

    for(let d = 1; d <= daysInMonth; d++) {
        const dayCell = document.createElement('div');
        dayCell.className = 'cal-day';
        dayCell.innerText = d;
        
        const cellDateStr = getFormattedDate(new Date(year, month, d));
        if (cellDateStr === todayStr) dayCell.classList.add('today');
        
        // Check if logs exist for this day
        const dayLogs = logs.filter(l => l.date === cellDateStr && l.value > 0);
        if(dayLogs.length > 0) {
            dayCell.classList.add('has-data');
            const ind = document.createElement('div');
            ind.className = 'cal-day-indicator';
            dayCell.appendChild(ind);
        }
        
        dayCell.addEventListener('click', () => {
            document.querySelectorAll('.cal-day').forEach(el => el.classList.remove('selected'));
            dayCell.classList.add('selected');
            showDayDetails(cellDateStr, dayLogs);
        });
        
        grid.appendChild(dayCell);
    }
    
    // Auto show today if in current month
    if (month === new Date().getMonth() && year === new Date().getFullYear()) {
        const todayLogs = logs.filter(l => l.date === todayStr && l.value > 0);
        showDayDetails(todayStr, todayLogs);
    } else {
        document.getElementById('calendar-day-details').classList.remove('active');
    }
}

async function showDayDetails(dateStr, dayLogs) {
    const detailsContainer = document.getElementById('calendar-day-details');
    detailsContainer.classList.add('active');
    detailsContainer.querySelector('h3').innerText = new Date(dateStr).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
    
    const list = document.getElementById('day-details-list');
    list.innerHTML = '';
    
    if(dayLogs.length === 0) {
        list.innerHTML = '<p style="color:var(--text-muted);font-size:14px;">No activities recorded.</p>';
        return;
    }
    
    const habits = await db.getHabits();
    
    dayLogs.forEach(log => {
        const h = habits.find(hb => hb.id === log.habitId);
        if(!h) return;
        const item = document.createElement('div');
        item.className = 'detail-item';
        
        let valStr = h.type === 'binary' ? 'Completed' : `Value: ${log.value}`;
        let noteStr = log.note ? `<div class="detail-note">"${log.note}"</div>` : '';
        
        item.innerHTML = `
            <div class="detail-name" style="color:${h.color}">${h.name}</div>
            <div style="font-size:12px; color:var(--text-muted)">${valStr}</div>
            ${noteStr}
        `;
        list.appendChild(item);
    });
}

// --- ANALYTICS VIEW ---
async function loadAnalytics() {
    const habits = await db.getHabits();
    const logs = await db.getLogs();
    
    if (typeof renderCharts === 'function') {
        renderCharts(habits, logs);
    }
}
