document.addEventListener('DOMContentLoaded', async function () {
    const calendarEl = document.getElementById('calendar');
    const printerId = calendarEl.dataset.printerId;

    const machines = await (await fetch('../../machines.json')).json();
    const machine = machines.find(m => m.id === printerId);

    let currentUser = null;

    // --- Modal elements ---
    const loginModal = document.getElementById('loginModal');
    const loginMessage = document.getElementById('loginMessage');
    const userIdInput = document.getElementById('userIdInput');
    const guestNameFields = document.getElementById('guestNameFields');
    const guestFirstName = document.getElementById('guestFirstName');
    const guestLastName = document.getElementById('guestLastName');
    const loginBtn = document.getElementById('loginBtn');
    const guestBtn = document.getElementById('guestBtn');
    const tryAgainBtn = document.getElementById('tryAgainBtn');

    // --- Admin booking field ---
    const adminBookingFields = document.createElement('div');
    adminBookingFields.id = "adminBookingFields";
    adminBookingFields.style.display = "none";
    adminBookingFields.style.marginTop = "10px";
    adminBookingFields.innerHTML = `
        <label>Book for Student ID:</label>
        <input type="text" id="adminStudentId" placeholder="Student ID">
    `;
    loginModal.querySelector('.modal-content').appendChild(adminBookingFields);

    // --- CSV download for guests ---
    function downloadGuestCSV(guestData) {
        const csvContent = `number,name,role\n${guestData.id},${guestData.name},readonly`;
        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'guest_user.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    function showLoginModal() {
        loginModal.style.display = 'flex';
        userIdInput.style.display = 'block';
        guestNameFields.style.display = 'none';
        loginBtn.style.display = 'inline-block';
        guestBtn.style.display = 'inline-block';
        tryAgainBtn.style.display = 'none';
        loginMessage.textContent = "Enter your ID number:";
    }

    function showGuestFields() {
        userIdInput.style.display = 'none';
        guestNameFields.style.display = 'block';
        loginBtn.style.display = 'inline-block';
        guestBtn.style.display = 'none';
        tryAgainBtn.style.display = 'inline-block';
        loginMessage.textContent = "Enter your first and last name:";
    }

    async function checkUserId(id) {
        try {
            const response = await fetch('../../users.csv');
            const csvText = await response.text();
            const lines = csvText.trim().split('\n');
            const headers = lines.shift().split(',');
            const users = lines.map(line => {
                const values = line.split(',');
                let obj = {};
                headers.forEach((h, i) => obj[h.trim()] = values[i].trim());
                return obj;
            });
            return users.find(u => u.number === id) || null;
        } catch (err) {
            console.error("Error loading CSV:", err);
            alert("Failed to load user list.");
            return null;
        }
    }

    // --- Login handler ---
    loginBtn.onclick = async (e) => {
        e.preventDefault();
        if (userIdInput.style.display !== 'none') {
            const id = userIdInput.value.trim();
            if (!id) return alert("Please enter your ID number.");
            const foundUser = await checkUserId(id);
            if (foundUser) {
                currentUser = { name: foundUser.name, role: foundUser.role };
                updateUserBar(currentUser);
                loginModal.style.display = 'none';
                setupCalendar(currentUser);
            } else {
                showGuestFields();
            }
        } else {
            const first = guestFirstName.value.trim();
            const last = guestLastName.value.trim();
            if (!first || !last) return alert("Please enter both first and last name.");
            const guestName = `${first} ${last}`;
            const guestId = 'GUEST-' + crypto.randomUUID();
            downloadGuestCSV({ id: guestId, name: guestName });
            currentUser = { name: guestName, role: 'readonly' };
            updateUserBar(currentUser);
            loginModal.style.display = 'none';
            setupCalendar(currentUser);
        }
    };

    guestBtn.onclick = showGuestFields;
    tryAgainBtn.onclick = showLoginModal;
    showLoginModal();

    // --- Update user bar ---
    function updateUserBar(user) {
        const userBar = document.getElementById('userBar');
        const userName = document.getElementById('userName');
        const userRole = document.getElementById('userRole');

        userRole.textContent = user.role === 'admin' ? 'ADMIN:' :
            user.role === 'readonly' ? 'GUEST:' : 'USER:';
        userName.textContent = user.name;

        userBar.style.display = 'flex';
        adminBookingFields.style.display = user.role === 'admin' ? 'block' : 'none';
    }

    // --- FullCalendar setup ---
    function setupCalendar(currentUser) {

        function showChoiceModal(message, confirmText = "OK", cancelText = "Cancel") {
            return new Promise(resolve => {
                const modal = document.getElementById('conflictModal');
                const modalMessage = document.getElementById('modalMessage');
                const keepButton = document.getElementById('keepButton');
                const cancelButton = document.getElementById('cancelButton');
                modalMessage.textContent = message;
                keepButton.textContent = confirmText;
                cancelButton.textContent = cancelText;
                modal.style.display = 'flex';
                keepButton.onclick = () => { modal.style.display = 'none'; resolve(true); };
                cancelButton.onclick = () => { modal.style.display = 'none'; resolve(false); };
            });
        }

        const calendar = new FullCalendar.Calendar(calendarEl, {
            initialView: 'timeGridWeek',
            selectable: true,
            editable: currentUser.role !== 'readonly',
            eventResizableFromStart: true,
            height: 'auto',
            allDaySlot: false,
            slotMinTime: "09:00:00",
            slotMaxTime: "18:00:00",
            hiddenDays: [0, 6],
            events: [],

            select: function (info) {
                if (currentUser.role === 'readonly') return alert("Read-only access — cannot book.");

                let eventOwner = currentUser.name;
                if (currentUser.role === 'admin') {
                    const studentIdInput = document.getElementById('adminStudentId').value.trim();
                    if (studentIdInput) eventOwner = studentIdInput;
                }

                const minutes = parseInt(prompt('How long will the print take (in minutes)?'), 10);
                if (!minutes || minutes <= 0) return;
                const end = new Date(info.start.getTime() + minutes * 60000);

                if (hasConflict(null, info.start, end, eventOwner)) {
                    return alert("That time overlaps another booking. Choose a different time.");
                }

                calendar.addEvent({
                    title: eventOwner,
                    start: info.start,
                    end: end,
                    extendedProps: { type: "reservation", owner: eventOwner },
                    _customId: crypto.randomUUID()
                });

                if (currentUser.role === 'admin') document.getElementById('adminStudentId').value = '';
            },

            eventDrop: async function (info) {
                const event = info.event;
                if (currentUser.role !== 'admin' && event.extendedProps.owner !== currentUser.name) {
                    alert("You can only move your own reservations.");
                    info.revert(); return;
                }
                if (hasConflict(event, event.start, event.end, event.extendedProps.owner)) {
                    const keep = await showChoiceModal("That time overlaps another booking! Keep it?", "Keep", "Cancel");
                    if (!keep) info.revert();
                }
            },

            eventResize: async function (info) {
                const event = info.event;
                if (currentUser.role !== 'admin' && event.extendedProps.owner !== currentUser.name) {
                    alert("You can only resize your own reservations.");
                    info.revert(); return;
                }
                if (hasConflict(event, event.start, event.end, event.extendedProps.owner)) {
                    const keep = await showChoiceModal("That resize overlaps another booking! Keep it?", "Keep", "Cancel");
                    if (!keep) info.revert();
                }
            },

            eventClick: async function (info) {
                const event = info.event;
                if (currentUser.role === 'readonly') return alert("Read-only users cannot delete reservations.");
                if (currentUser.role !== 'admin' && event.extendedProps.owner !== currentUser.name) {
                    return alert("You can only delete your own reservations.");
                }
                const confirmDelete = await showChoiceModal(`Delete the reservation for "${event.title}"?`, "Delete", "Cancel");
                if (confirmDelete) event.remove();
            }
        });

        function hasConflict(currentEvent, start, end, owner = currentUser.name) {
            return calendar.getEvents().some(ev => {
                if (currentEvent && ev === currentEvent) return false;
                if (ev.extendedProps.type !== "reservation") return false;
                if (ev.extendedProps.owner === owner) return false; // allow same owner overlap
                const evStart = ev.start;
                const evEnd = ev.end ? ev.end : new Date(ev.start.getTime() + 30 * 60000);
                return start < evEnd && end > evStart;
            });
        }

        calendar.render();
    }
});
