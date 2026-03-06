document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const timeDisplay = document.getElementById('current-time');
    const dateDisplay = document.getElementById('current-date');
    const alarmsList = document.getElementById('alarms-list');
    
    // Screens
    const homeScreen = document.getElementById('home-screen');
    const settingScreen = document.getElementById('setting-screen');
    const ringScreen = document.getElementById('ring-screen');
    
    // Buttons
    const addAlarmBtn = document.getElementById('add-alarm-btn');
    const cancelBtn = document.getElementById('cancel-btn');
    const saveBtn = document.getElementById('save-btn');
    const deleteBtn = document.getElementById('delete-btn');
    const snoozeBtn = document.getElementById('snooze-btn');
    const dismissBtn = document.getElementById('dismiss-btn');
    
    // Form Elements
    const alarmForm = document.getElementById('alarm-form');
    const timeInput = document.getElementById('alarm-time');
    const toneSelect = document.getElementById('alarm-tone');
    const dayCheckboxes = document.querySelectorAll('.day-checkbox input');
    const settingTitle = document.getElementById('setting-title');
    
    // Ring Screen Elements
    const ringTimeDisplay = document.getElementById('ring-time-display');
    const ringDateDisplay = document.getElementById('ring-date-display');
    const alarmAudio = document.getElementById('alarm-audio');
    
    // State
    let alarms = JSON.parse(localStorage.getItem('alarms')) || [];
    let editingId = null;
    let ringingAlarmId = null;
    let clockInterval;
    let alarmCheckTimeout;
    let lastRungTimeStr = null;

    // Initialize
    updateClock();
    clockInterval = setInterval(updateClock, 1000);
    renderAlarms();

    // =============== CLOCK & DATE ===============
    function updateClock() {
        const now = new Date();
        
        // Update Time
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        timeDisplay.textContent = `${hours}:${minutes}:${seconds}`;
        
        // Update Date
        const options = { weekday: 'long', month: 'short', day: 'numeric' };
        dateDisplay.textContent = now.toLocaleDateString('en-US', options);

        // Check Alarms
        checkAlarms(now, hours, minutes);
    }

    // =============== ALARM LOGIC ===============
    function checkAlarms(now, hours, minutes) {
        if (ringingAlarmId) return; // Don't ring another if one is already ringing

        const currentTimeStr = `${hours}:${minutes}`;
        const currentDay = now.getDay();
        const currentTimestamp = now.getTime();

        alarms.forEach(alarm => {
            if (!alarm.isActive) return;

            // Check if snoozed
            if (alarm.snoozedUntil && currentTimestamp < alarm.snoozedUntil) {
                return;
            }

            // Time match
            const isTimeMatch = alarm.time === currentTimeStr;
            
            // Day match
            let isDayMatch = false;
            if (alarm.days.length === 0) {
                // One-time alarm
                isDayMatch = true;
            } else {
                // Repeating alarm
                isDayMatch = alarm.days.includes(currentDay.toString());
            }

            // Ensure it only triggers once per minute
            const ringKey = `${alarm.id}-${currentTimeStr}-${now.getDate()}`;
            
            if (isTimeMatch && isDayMatch && lastRungTimeStr !== ringKey) {
                // Prevent ringing if snoozed until is strictly matched and handled
                if (alarm.snoozedUntil && currentTimestamp >= alarm.snoozedUntil) {
                    // Snooze time reached, allow ring
                    alarm.snoozedUntil = null; // Clear snooze
                }

                triggerRing(alarm, ringKey);
            }
        });
    }

    function triggerRing(alarm, ringKey) {
        lastRungTimeStr = ringKey;
        ringingAlarmId = alarm.id;
        
        // Update UI
        const now = new Date();
        const options = { weekday: 'long', month: 'short', day: 'numeric' };
        ringTimeDisplay.textContent = alarm.time;
        ringDateDisplay.textContent = now.toLocaleDateString('en-US', options);
        
        // Play Audio
        alarmAudio.src = alarm.tone;
        alarmAudio.loop = true;
        // Handle play promise to avoid console errors if user hasn't interacted
        const playPromise = alarmAudio.play();
        if (playPromise !== undefined) {
            playPromise.catch(error => console.log("Audio play prevented by browser policy", error));
        }

        // Show Ring Screen
        navigateTo(ringScreen);
    }

    // =============== NAVIGATION ===============
    function navigateTo(screenElement) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        screenElement.classList.add('active');
    }

    // =============== ALARM MANAGEMENT ===============
    function renderAlarms() {
        alarmsList.innerHTML = '';
        
        if (alarms.length === 0) {
            alarmsList.innerHTML = `<div class="empty-state">No alarms set</div>`;
            return;
        }

        alarms.sort((a, b) => a.time.localeCompare(b.time));

        alarms.forEach(alarm => {
            const card = document.createElement('div');
            card.className = `alarm-card ${!alarm.isActive ? 'disabled' : ''}`;
            
            // Format days text
            let daysText = 'Once';
            if (alarm.days.length === 7) daysText = 'Everyday';
            else if (alarm.days.length > 0) {
                const dayNames = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
                daysText = alarm.days.sort().map(d => dayNames[d]).join(', ');
            }

            if (alarm.snoozedUntil) {
                daysText = `Snoozed (${new Date(alarm.snoozedUntil).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})})`;
            }

            card.innerHTML = `
                <div class="alarm-info" onclick="editAlarm('${alarm.id}')">
                    <div class="alarm-time">${alarm.time}</div>
                    <div class="alarm-label">
                        <i class="far fa-calendar-alt"></i> ${daysText}
                    </div>
                </div>
                <label class="toggle-switch">
                    <input type="checkbox" ${alarm.isActive ? 'checked' : ''} onchange="toggleAlarm('${alarm.id}')">
                    <span class="slider"></span>
                </label>
            `;
            alarmsList.appendChild(card);
        });
    }

    window.toggleAlarm = (id) => {
        const alarm = alarms.find(a => a.id === id);
        if (alarm) {
            alarm.isActive = !alarm.isActive;
            // If turning off, clear any snoozes
            if (!alarm.isActive) alarm.snoozedUntil = null;
            saveAlarms();
            renderAlarms();
        }
    };

    window.editAlarm = (id) => {
        const alarm = alarms.find(a => a.id === id);
        if (!alarm) return;

        editingId = id;
        settingTitle.textContent = 'Edit Alarm';
        
        // Populate form
        timeInput.value = alarm.time;
        toneSelect.value = alarm.tone;
        
        dayCheckboxes.forEach(cb => {
            cb.checked = alarm.days.includes(cb.value);
        });

        deleteBtn.classList.remove('hidden');
        navigateTo(settingScreen);
    };

    function saveAlarms() {
        localStorage.setItem('alarms', JSON.stringify(alarms));
    }

    // =============== EVENT LISTENERS ===============
    
    // Add Alarm Flow
    addAlarmBtn.addEventListener('click', () => {
        editingId = null;
        settingTitle.textContent = 'Add Alarm';
        alarmForm.reset();
        
        // Set default time to now
        const now = new Date();
        timeInput.value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        deleteBtn.classList.add('hidden');
        
        navigateTo(settingScreen);
    });

    cancelBtn.addEventListener('click', () => {
        navigateTo(homeScreen);
    });

    // Form Submit (Save / Update)
    alarmForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const timeValue = timeInput.value;
        const toneValue = toneSelect.value;
        const selectedDays = Array.from(dayCheckboxes)
            .filter(cb => cb.checked)
            .map(cb => cb.value);

        if (editingId) {
            // Update existing
            const index = alarms.findIndex(a => a.id === editingId);
            if (index !== -1) {
                alarms[index] = {
                    ...alarms[index],
                    time: timeValue,
                    tone: toneValue,
                    days: selectedDays,
                    isActive: true,
                    snoozedUntil: null // Clear snooze on edit
                };
            }
        } else {
            // Create new
            const newAlarm = {
                id: Date.now().toString(),
                time: timeValue,
                tone: toneValue,
                days: selectedDays,
                isActive: true,
                snoozedUntil: null
            };
            alarms.push(newAlarm);
        }

        saveAlarms();
        renderAlarms();
        navigateTo(homeScreen);
    });

    // Delete Alarm
    deleteBtn.addEventListener('click', () => {
        if (editingId) {
            alarms = alarms.filter(a => a.id !== editingId);
            saveAlarms();
            renderAlarms();
            navigateTo(homeScreen);
        }
    });

    // Ringing Actions
    dismissBtn.addEventListener('click', () => {
        alarmAudio.pause();
        alarmAudio.currentTime = 0;
        
        // Handle one-time alarms by turning them off natively
        const alarm = alarms.find(a => a.id === ringingAlarmId);
        if (alarm && alarm.days.length === 0) {
            alarm.isActive = false;
        }
        
        if (alarm) alarm.snoozedUntil = null;

        ringingAlarmId = null;
        saveAlarms();
        renderAlarms();
        navigateTo(homeScreen);
    });

    snoozeBtn.addEventListener('click', () => {
        alarmAudio.pause();
        alarmAudio.currentTime = 0;
        
        const alarm = alarms.find(a => a.id === ringingAlarmId);
        if (alarm) {
            // Add 5 minutes (300,000 ms)
            alarm.snoozedUntil = Date.now() + (5 * 60 * 1000);
        }

        ringingAlarmId = null;
        saveAlarms();
        renderAlarms();
        navigateTo(homeScreen);
    });
});
