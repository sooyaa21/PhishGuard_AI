
import os
import re
import joblib
from urllib.parse import urlparse

from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
from dotenv import load_dotenv
from google import genai

# =====================================
# KONFIGURASI APLIKASI
# =====================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

load_dotenv(os.path.join(BASE_DIR, ".env"), override=True)

app = Flask(__name__)
CORS(app)

MODEL_PATH = os.path.join(
    BASE_DIR, "model", "naive_bayes_url_model.pkl"
)

model = None

try:
    model = joblib.load(MODEL_PATH)
    print("Layer 1: Naive Bayes berhasil dimuat.")
except Exception as error:
    print("Gagal memuat model:", error)

# =====================================
# KONFIGURASI GEMINI AI
# =====================================

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
gemini_client = None

if GEMINI_API_KEY and GEMINI_API_KEY != "ISI_API_KEY_GEMINI_KAMU":
    try:
        gemini_client = genai.Client(api_key=GEMINI_API_KEY)
        print("Layer 2: Gemini AI siap digunakan.")
    except Exception as error:
        print("Gagal menginisialisasi Gemini:", error)
else:
    print("Layer 2: Gemini API KEY belum dikonfigurasi.")

# =====================================
# VALIDASI URL
# =====================================

def normalize_url(url):
    url = str(url).strip()

    if not url:
        raise ValueError("URL tidak boleh kosong.")

    if not re.match(r"^https?://", url, re.IGNORECASE):
        url = "https://" + url

    parsed = urlparse(url)

    if not parsed.hostname or "." not in parsed.hostname:
        raise ValueError("Format URL tidak valid.")

    return url


# =====================================
# HALAMAN DASHBOARD
# =====================================

@app.route("/")
def dashboard():
    return render_template("dashboard.html")


# =====================================
# LAYER 1 - NAIVE BAYES
# =====================================

@app.route("/predict", methods=["POST"])
def predict():
    try:
        if model is None:
            return jsonify({
                "error": "Model Naive Bayes belum tersedia."
            }), 500

        data = request.get_json(silent=True) or {}
        url = normalize_url(data.get("url", ""))

        prediction = model.predict([url])[0]

        probabilities = model.predict_proba([url])[0]
        classes = list(model.classes_)

        phishing_index = next(
            (
                i for i, label in enumerate(classes)
                if str(label).lower() in
                ["phishing", "1", "malicious"]
            ),
            None
        )

        if phishing_index is None:
            phishing_index = 1 if len(classes) > 1 else 0

        confidence = float(probabilities[phishing_index]) * 100

        is_phishing = (
            str(prediction).lower()
            in ["phishing", "1", "malicious"]
        )

        if is_phishing:
            reasons = [
                "Model Naive Bayes mendeteksi pola URL mencurigakan.",
                "URL perlu diwaspadai dan tidak disarankan untuk dibuka."
            ]
        else:
            reasons = [
                "Model tidak menemukan pola phishing yang dominan.",
                "Tetap berhati-hati sebelum membuka website."
            ]

        return jsonify({
            "url": url,
            "prediction": "Phishing" if is_phishing else "Legitimate",
            "is_phishing": is_phishing,
            "confidence": round(confidence, 2),
            "reasons": reasons
        })

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception as error:
        return jsonify({
            "error": "Terjadi kesalahan saat memeriksa URL: " + str(error)
        }), 500


# =====================================
# LAYER 2 - GEMINI EMAIL ANALYZER
# =====================================

@app.route("/analyze-email", methods=["POST"])
def analyze_email():
    try:
        if gemini_client is None:
            return jsonify({
                "error": (
                    "Gemini API belum dikonfigurasi. "
                    "Periksa GEMINI_API_KEY di file .env."
                )
            }), 503

        data = request.get_json(silent=True) or {}

        sender = str(data.get("sender", "")).strip()
        subject = str(data.get("subject", "")).strip()
        body = str(data.get("body", "")).strip()
        links = str(data.get("links", "")).strip()

        if not sender or not subject or not body:
            return jsonify({
                "error": "Pengirim, subjek, dan isi email wajib diisi."
            }), 400

        prompt = f"""
Kamu adalah analis keamanan siber yang bertugas
mendeteksi email phishing.

Analisis email berikut:

PENGIRIM:
{sender}

SUBJEK:
{subject}

ISI EMAIL:
{body}

LINK:
{links}

Periksa:
1. Identitas dan alamat pengirim.
2. Subjek email.
3. Isi dan gaya bahasa email.
4. Tautan yang disertakan.
5. Tanda-tanda manipulasi atau pencurian data.

Berikan hasil dalam bahasa Indonesia dengan format:

STATUS: PHISHING atau LEGITIMATE

TINGKAT RISIKO: RENDAH, SEDANG, atau TINGGI

ANALISIS:
Jelaskan alasan hasil pemeriksaan.

REKOMENDASI:
Berikan saran keamanan kepada pengguna.

Jangan menganggap email pasti aman hanya berdasarkan
informasi yang terbatas.
"""

        response = gemini_client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt
        )

        result = response.text or "Gemini tidak memberikan hasil."

        return jsonify({
            "success": True,
            "analysis": result
        })

    except Exception as error:
        print("Gemini error:", error)

        return jsonify({
            "error": (
                "Gagal melakukan analisis Gemini. "
                "Periksa API Key dan koneksi internet."
            )
        }), 500


# =====================================
# STATUS API
# =====================================

@app.route("/health")
def health():
    return jsonify({
        "app": "PhishGuard AI",
        "naive_bayes": model is not None,
        "gemini": gemini_client is not None
    })


# =====================================
# MENJALANKAN APLIKASI
# =====================================

if __name__ == "__main__":
    print("=" * 45)
    print("       PHISHGUARD AI SECURITY SYSTEM")
    print("=" * 45)

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False
    )
