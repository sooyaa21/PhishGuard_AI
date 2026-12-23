
const API_URL = "http://127.0.0.1:5000/predict";

const BLOCKED_PAGE = chrome.runtime.getURL("blocked.html");

async function checkURL(url) {
    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ url })
        });

        if (!response.ok) {
            throw new Error("Server deteksi tidak merespons.");
        }

        return await response.json();

    } catch (error) {
        console.error("PhishGuard AI:", error);
        return {
            error: "Tidak dapat menghubungi server PhishGuard AI."
        };
    }
}

function openBlockedPage(tabId, url, confidence = "") {
    const warningURL =
        BLOCKED_PAGE +
        "?url=" + encodeURIComponent(url) +
        "&confidence=" + encodeURIComponent(confidence);

    chrome.tabs.update(tabId, {
        url: warningURL
    });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    if (message.action === "CHECK_URL") {
        checkURL(message.url).then(result => {
            sendResponse(result);
        });

        return true;
    }

    if (message.action === "OPEN_BLOCKED_PAGE") {
        const tabId = sender.tab?.id;

        if (tabId !== undefined) {
            openBlockedPage(
                tabId,
                message.url,
                message.confidence
            );
        }

        sendResponse({ success: true });
    }
});

// Pemeriksaan navigasi langsung, misalnya URL yang diketik
// atau dibuka dari tab baru.
chrome.webNavigation.onCommitted.addListener(async details => {

    if (details.frameId !== 0) return;

    const url = details.url;

    if (!url.startsWith("http://") && !url.startsWith("https://")) {
        return;
    }

    if (
        url.startsWith("http://127.0.0.1:5000") ||
        url.startsWith("http://localhost:5000")
    ) {
        return;
    }

    const result = await checkURL(url);

    if (result && result.is_phishing) {
        openBlockedPage(
            details.tabId,
            url,
            result.confidence
        );
    }
});

console.log("PhishGuard AI Security Engine aktif.");
