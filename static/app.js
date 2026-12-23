
document.addEventListener("DOMContentLoaded", () => {
    const urlInput = document.getElementById("urlInput");
    const scanBtn = document.getElementById("scanBtn");
    const resultBox = document.getElementById("result");

    const emailForm = document.getElementById("emailForm");
    const emailScanBtn = document.getElementById("emailScanBtn");
    const emailResult = document.getElementById("emailResult");

    const historyBox = document.getElementById("scanHistory");
    const historyCount = document.getElementById("historyCount");
    const clearHistory = document.getElementById("clearHistory");
    const clock = document.getElementById("clock");

    const STORAGE_KEY = "phishguard_history";

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function getHistory() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        } catch {
            return [];
        }
    }

    function saveHistory(item) {
        const history = getHistory();
        history.unshift({
            ...item,
            time: new Date().toLocaleString("id-ID")
        });

        localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, 30)));
        renderHistory();
    }

    function renderHistory() {
        const history = getHistory();

        historyCount.textContent = history.length;

        if (!history.length) {
            historyBox.innerHTML = '<div class="empty-history">Belum ada aktivitas pemeriksaan.</div>';
            return;
        }

        historyBox.innerHTML = history.map(item => {
            const danger = item.status === "Phishing";
            return `
                <div class="history-item">
                    <div class="history-info">
                        <strong>${escapeHTML(item.type)}</strong>
                        <span>${escapeHTML(item.value)}</span>
                        <small>${escapeHTML(item.time)}</small>
                    </div>
                    <span class="history-status ${danger ? "danger" : "safe"}">
                        ${escapeHTML(item.status)}
                    </span>
                </div>
            `;
        }).join("");
    }

    function updateClock() {
        if (clock) {
            clock.textContent = new Date().toLocaleTimeString("id-ID");
        }
    }

    function showMessage(element, message, type = "info") {
        element.className = `result-message ${type}`;
        element.innerHTML = message;
    }

    function reasonsHTML(reasons) {
        if (!Array.isArray(reasons) || !reasons.length) {
            return "<li>Tidak ada rincian tambahan.</li>";
        }

        return reasons.map(reason => `<li>${escapeHTML(reason)}</li>`).join("");
    }

    async function scanUrl() {
        const url = urlInput.value.trim();

        if (!url) {
            showMessage(resultBox, "Masukkan URL terlebih dahulu.", "error");
            urlInput.focus();
            return;
        }

        scanBtn.disabled = true;
        scanBtn.textContent = "Memeriksa...";

        showMessage(resultBox, "Sedang menganalisis URL menggunakan Naive Bayes...", "loading");

        try {
            const response = await fetch("/predict", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Pemeriksaan URL gagal.");
            }

            const phishing = data.is_phishing;
            const status = phishing ? "Phishing" : "Legitimate";
            const color = phishing ? "danger" : "safe";

            showMessage(resultBox, `
                <div class="result-heading ${color}">
                    <span class="result-symbol">${phishing ? "⚠" : "✓"}</span>
                    <div>
                        <strong>${phishing ? "POTENSI PHISHING TERDETEKSI" : "URL TERKLASIFIKASI LEGITIMATE"}</strong>
                        <p>${phishing ? "Jangan lanjutkan ke website sebelum memastikan keamanannya." : "Model tidak menemukan indikasi phishing yang cukup kuat."}</p>
                    </div>
                </div>
                <div class="result-details">
                    <div><small>HASIL KLASIFIKASI</small><strong>${escapeHTML(data.prediction)}</strong></div>
                    <div><small>CONFIDENCE MODEL</small><strong>${escapeHTML(data.confidence)}%</strong></div>
                </div>
                <p class="result-url">${escapeHTML(data.url)}</p>
                <strong>Indikator pemeriksaan</strong>
                <ul>${reasonsHTML(data.reasons)}</ul>
                <small class="disclaimer">Hasil merupakan prediksi model, bukan jaminan bahwa website aman atau berbahaya.</small>
            `, color);

            saveHistory({
                type: "URL Scanner",
                value: data.url,
                status
            });

        } catch (error) {
            showMessage(resultBox, escapeHTML(error.message), "error");
        } finally {
            scanBtn.disabled = false;
            scanBtn.innerHTML = 'Scan URL <span>↗</span>';
        }
    }

    async function analyzeEmail(event) {
        event.preventDefault();

        const sender = document.getElementById("emailSender").value.trim();
        const subject = document.getElementById("emailSubject").value.trim();
        const body = document.getElementById("emailBody").value.trim();
        const links = document.getElementById("emailLinks").value.trim();

        if (!sender || !subject || !body) {
            showMessage(emailResult, "Lengkapi alamat pengirim, subjek, dan isi email.", "error");
            return;
        }

        emailScanBtn.disabled = true;
        emailScanBtn.textContent = "Gemini sedang menganalisis...";

        showMessage(emailResult, "AI sedang memeriksa isi email. Mohon tunggu...", "loading");

        try {
            const response = await fetch("/analyze-email", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sender, subject, body, links })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Analisis email gagal.");
            }

            const analysis = String(data.analysis || "Tidak ada hasil analisis.");

            showMessage(emailResult, `
                <div class="result-heading purple">
                    <span class="result-symbol">✦</span>
                    <div>
                        <strong>HASIL ANALISIS GEMINI AI</strong>
                        <p>Analisis konten email telah selesai.</p>
                    </div>
                </div>
                <div class="analysis-content">${escapeHTML(analysis).replace(/\n/g, "<br>")}</div>
                <small class="disclaimer">Hasil AI merupakan analisis bantuan dan perlu diverifikasi oleh pengguna.</small>
            `, "info");

            const normalized = analysis.toUpperCase();
            let status = "Dianalisis";

            if (normalized.includes("STATUS: PHISHING")) {
                status = "Phishing";
            } else if (normalized.includes("STATUS: LEGITIMATE")) {
                status = "Legitimate";
            } else if (normalized.includes("MENCURIGAKAN")) {
                status = "Mencurigakan";
            }

            saveHistory({
                type: "Email Analyzer",
                value: subject,
                status
            });

        } catch (error) {
            showMessage(emailResult, escapeHTML(error.message), "error");
        } finally {
            emailScanBtn.disabled = false;
            emailScanBtn.textContent = "Analisis Email dengan Gemini AI ↗";
        }
    }

    scanBtn.addEventListener("click", scanUrl);

    urlInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            scanUrl();
        }
    });

    emailForm.addEventListener("submit", analyzeEmail);

    clearHistory.addEventListener("click", () => {
        localStorage.removeItem(STORAGE_KEY);
        renderHistory();
    });

    updateClock();
    setInterval(updateClock, 1000);
    renderHistory();
});
