
document.addEventListener("click", async function (event) {

    const target = event.target;

    if (!(target instanceof Element)) return;

    const link = target.closest("a");

    if (!link || !link.href) return;

    // Hanya memeriksa klik kiri pada tab yang sama.
    if (
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.metaKey ||
        event.button !== 0
    ) {
        return;
    }

    let targetURL;

    try {
        targetURL = new URL(link.href);
    } catch {
        return;
    }

    if (!["http:", "https:"].includes(targetURL.protocol)) {
        return;
    }

    // Jangan memeriksa dashboard milik sendiri.
    if (
        targetURL.hostname === "127.0.0.1" &&
        targetURL.port === "5000"
    ) {
        return;
    }

    if (
        targetURL.hostname === "localhost" &&
        targetURL.port === "5000"
    ) {
        return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    const originalURL = targetURL.href;

    showChecking();

    try {

        const result = await chrome.runtime.sendMessage({
            action: "CHECK_URL",
            url: originalURL
        });

        if (!result || result.error) {
            showWarning(
                "Pemeriksaan Gagal",
                "Server PhishGuard AI tidak dapat dihubungi. Link tidak dibuka."
            );
            return;
        }

        if (result.is_phishing) {

            await chrome.runtime.sendMessage({
                action: "OPEN_BLOCKED_PAGE",
                url: originalURL,
                confidence: result.confidence
            });

            return;
        }

        // URL dinyatakan legitimate oleh model.
        window.location.assign(originalURL);

    } catch (error) {

        console.error("PhishGuard AI:", error);

        showWarning(
            "Terjadi Kesalahan",
            "Pemeriksaan keamanan gagal. Link tidak dibuka."
        );
    }

}, true);


function showChecking() {

    showOverlay(`
        <div class="pg-loader"></div>
        <h2>Memeriksa Keamanan Link</h2>
        <p>PhishGuard AI sedang menganalisis URL menggunakan Naive Bayes.</p>
    `);
}


function showWarning(title, message) {

    showOverlay(`
        <div class="pg-warning-icon">⚠</div>
        <h2>${title}</h2>
        <p>${message}</p>
        <button id="pg-close">Tutup</button>
    `);

    document.getElementById("pg-close").onclick = () => {
        document.getElementById("pg-overlay")?.remove();
    };
}


function showOverlay(content) {

    document.getElementById("pg-overlay")?.remove();

    const overlay = document.createElement("div");

    overlay.id = "pg-overlay";

    overlay.innerHTML = `
        <style>
            #pg-overlay {
                position: fixed;
                inset: 0;
                z-index: 2147483647;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-direction: column;
                padding: 25px;
                background: rgba(5, 12, 25, .97);
                color: #f0f8ff;
                font-family: Arial, sans-serif;
                text-align: center;
            }

            #pg-overlay h2 {
                margin: 18px 0 10px;
                font-size: 25px;
            }

            #pg-overlay p {
                max-width: 450px;
                color: #a9bdcf;
                line-height: 1.7;
            }

            .pg-loader {
                width: 55px;
                height: 55px;
                border: 4px solid #20354b;
                border-top-color: #42e8d5;
                border-radius: 50%;
                animation: pg-spin 1s linear infinite;
            }

            .pg-warning-icon {
                color: #ff637d;
                font-size: 65px;
            }

            #pg-overlay button {
                margin-top: 22px;
                padding: 12px 25px;
                color: #07151d;
                background: #42e8d5;
                border: none;
                border-radius: 9px;
                font-weight: bold;
                cursor: pointer;
            }

            @keyframes pg-spin {
                to { transform: rotate(360deg); }
            }
        </style>

        ${content}
    `;

    document.documentElement.appendChild(overlay);
}
