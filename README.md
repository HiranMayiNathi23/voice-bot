# 🎙️ AI Voice Bot for Rental Services

![Node.js](https://img.shields.io/badge/Node.js-v18%2B-green?style=flat&logo=node.js)
![OpenAI](https://img.shields.io/badge/AI-OpenAI%20GPT--4-blue?style=flat&logo=openai)
![Deepgram](https://img.shields.io/badge/Voice-Deepgram-red?style=flat)
![Twilio](https://img.shields.io/badge/Twilio-Voice%20%26%20SMS-F22F46?style=flat&logo=twilio)
![Supabase](https://img.shields.io/badge/Database-Supabase-3ECF8E?style=flat&logo=supabase)
![License](https://img.shields.io/badge/License-ISC-lightgrey)

An enterprise-grade intelligent voice agent designed for rental businesses. This bot handles end-to-end booking conversations over the phone, featuring real-time inventory checks, smart scheduling, and automated SMS confirmations.

---

## 🏗️ System Architecture

```mermaid
graph TD
    User([User Call]) <--> Twilio
    Twilio <-->|WebSocket Audio| Server[Node.js Express Server]
    Server <-->|STT/TTS| Deepgram[Deepgram AI]
    Server <-->|Logic & Tools| OpenAI[OpenAI GPT-4]
    Server <-->|Check Stock| Supabase[(Supabase DB)]
    Server -->|Confirmation| SMS[Twilio SMS]
```

1.  **Voice Stream**: Twilio receives the call and streams audio to our server via WebSocket.
2.  **Transcribing**: Deepgram converts speech to text in real-time.
3.  **Intelligence**: OpenAI treats the conversation as a chat, deciding when to check inventory or book items.
4.  **Data Persistence**: Availability is verified against a live Supabase PostgreSQL database.
5.  **Response**: The bot speaks back using Deepgram's ultra-low latency TTS.

---

## ✨ Key Features

| Feature | Description |
| :--- | :--- |
| **🗣️ Natural Conversations** | Fluid, low-latency voice interactions powered by Deepgram & GPT-4. |
| **📦 Smart Inventory** | Real-time connection to your database to prevent overbooking. |
| **📅 Intelligent Booking** | Understands dates ("next Friday", "tomorrow") and manages multi-day rentals. |
| **📱 Auto-Confirmation** | Instantly sends an SMS summary after a successful booking. |
| **🛡️ Robust Handling** | Manages silence, differing accents, and interruptions gracefully. |
| **🔌 Plug & Play** | Easy setup with existing Twilio phone numbers. |

---

## 🛠️ Technology Stack

*   **Core**: Node.js, Express.js, WebSocket (`ws`)
*   **AI Engine**: OpenAI (GPT-4o / GPT-4 Turbo)
*   **Voice Processing**: Deepgram Aura (Nova-2 Model)
*   **Telephony**: Twilio Voice (TwiML Stream) & Programmable SMS
*   **Database**: Supabase (PostgreSQL)
*   **Dev Tools**: Ngrok (Tunneling), Dotenv

---

## 🚀 Getting Started

### 1. Prerequisites
Ensure you have the following installed/configured:
*   [Node.js](https://nodejs.org/) (v18+)
*   Accounts for: [Twilio](https://twilio.com), [OpenAI](https://openai.com), [Deepgram](https://deepgram.com), and [Supabase](https://supabase.com).

### 2. Installation

Clone the repo and install packages:

```bash
git clone https://github.com/HiranMayiNathi23/voice-bot.git
cd voice-bot
npm install
```

### 3. Environment Setup

Create your `.env` file from the example:

```bash
cp .env.example .env
```

Populate `.env` with your API keys:

```env
OPENAI_API_KEY=sk-...
DEEPGRAM_API_KEY=...
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=+1...
SUPABASE_URL=https://xyz.supabase.co
SUPABASE_KEY=...
```

### 4. Database Schema

Run the provided SQL script in your Supabase SQL Editor to create the `inventory` and `bookings` tables:

*   See: [`setup_inventory_table.sql`](setup_inventory_table.sql)

### 5. Run Locally

Start the server and the tunnel:

**Terminal 1 (Server)**
```bash
npm start
```

**Terminal 2 (Ngrok)**
```bash
ngrok http 3000
```

### 6. Connect Twilio

1.  Copy your **Ngrok URL** (e.g., `https://abc-123.ngrok-free.app`).
2.  Go to **Twilio Console > Phone Numbers > Manage**.
3.  Under **Voice & Fax**, set the **Webhook** to:
    `https://YOUR-NGROK-URL.ngrok-free.app/voice`

---

## 🧪 Testing the Bot

1.  **Call your Twilio Number**.
2.  **Speak naturally**:
    > "I'm looking to rent 50 chairs for a party next Friday."
3.  **Witness the Magic**:
    *   The bot checks the DB.
    *   Confirms the price and availability.
    *   Asks for confirmation.
4.  **Confirm**:
    > "Yes, please book it."
5.  **Check your Phone**: You will receive an SMS with the details!

---

## 📂 Project Structure

```
voice-bot/
├── 📄 server.js               # Main detailed application logic
├── 📄 setup_inventory_table.sql # Database schema setup
├── 📄 package.json            # Node.js dependencies
├── ⚙️ .env.example            # Environment template
└── 📖 README.md               # Documentation
```

---

## 🔐 Security Best Practices

*   **Never commit `.env`**. It is ignored by default.
*   **Rotate Keys**: If you suspect a key leak, rotate it immediately in the respective dashboard.
*   **Review `SECURITY_CHECKLIST.md`**: Before deploying, run through our security guide.

---

## 🤝 Contributing

We welcome contributions! Please fork the repository and open a pull request with your changes.

**License**: ISC
