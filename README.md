# 🎙️ AI Voice Bot for Rental Services

An intelligent voice bot built with Node.js that handles rental bookings over phone calls. The bot uses real-time voice recognition, AI-powered conversation, and automated SMS confirmations to provide a seamless rental booking experience.

## ✨ Features

- **Real-time Voice Conversation**: Uses Deepgram for high-quality speech recognition and text-to-speech
- **AI-Powered Intelligence**: OpenAI GPT-4 for natural language understanding and context management
- **Smart Inventory Management**: Checks real-time availability from Supabase database
- **Automated Booking**: Creates bookings with date validation and stock checking
- **SMS Confirmations**: Sends booking confirmations via Twilio SMS
- **Inactivity Handling**: Handles silence detection and graceful call endings
- **Multi-day Rentals**: Supports booking items across multiple dates
- **Phone Integration**: Receives calls through Twilio and streams audio via WebSocket

## 🛠️ Tech Stack

- **Runtime**: Node.js (ESM modules)
- **Web Framework**: Express.js
- **AI/ML**: OpenAI GPT-4
- **Voice Services**: 
  - Deepgram (Speech-to-Text & Text-to-Speech)
  - Twilio (Phone calls & SMS)
- **Database**: Supabase (PostgreSQL)
- **WebSocket**: ws library
- **Tunneling**: ngrok (for local development)

## 📋 Prerequisites

Before you begin, ensure you have:

- Node.js (v18 or higher)
- npm or yarn package manager
- A Twilio account with a phone number
- OpenAI API key
- Deepgram API key
- Supabase account and database
- ngrok for local development

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/yourusername/voice-bot.git
cd voice-bot
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Set Up Environment Variables

Copy the example environment file and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env` with your actual API keys and credentials:

```env
# OpenAI Configuration
OPENAI_API_KEY=sk-...

# Deepgram Configuration
DEEPGRAM_API_KEY=...

# Twilio Configuration
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=+1234567890

# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=eyJ...

# Ngrok URL (update after starting ngrok)
NGROK_URL=your-subdomain.ngrok-free.app
```

### 4. Set Up Supabase Database

Create the required tables in your Supabase database:

#### Inventory Table

```sql
CREATE TABLE inventory (
    id SERIAL PRIMARY KEY,
    item_name TEXT NOT NULL UNIQUE,
    total_stock INTEGER NOT NULL,
    price_per_day DECIMAL(10, 2),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Insert sample inventory
INSERT INTO inventory (item_name, total_stock, price_per_day) VALUES
('Bounce House', 1, 50.00),
('Puja Decoration Kit', 1, 50.00),
('Folding Chair', 50, 0.75),
('Folding Table (6ft)', 3, 5.00),
('Round Table (4ft)', 2, 8.00),
('Puja Cloths', 5, 5.00),
('German Silver Items', 1, 100.00),
('Outdoor Tent', 1, 20.00),
('Backdrop Stand', 2, 10.00),
('Plain Backdrops', 2, 5.00);
```

#### Bookings Table

```sql
CREATE TABLE bookings (
    id SERIAL PRIMARY KEY,
    item_name TEXT NOT NULL,
    booking_date DATE NOT NULL,
    customer_name TEXT,
    phone_number TEXT,
    quantity INTEGER DEFAULT 1,
    status TEXT DEFAULT 'Confirmed',
    created_at TIMESTAMP DEFAULT NOW()
);
```

### 5. Start ngrok

In a separate terminal, start ngrok to expose your local server:

```bash
ngrok http 3000
```

Copy the ngrok URL (e.g., `https://abc123.ngrok-free.app`) and update it in your `.env` file:

```env
NGROK_URL=abc123.ngrok-free.app
```

### 6. Configure Twilio Webhook

1. Log in to your Twilio Console
2. Go to your phone number settings
3. Under "Voice & Fax", set the webhook URL to:
   ```
   https://your-ngrok-url.ngrok-free.app/voice
   ```
4. Set HTTP method to `POST`

### 7. Run the Server

```bash
npm start
```

Or alternatively:
```bash
node server.js
```

You should see:
```
>> Server running on port 3000
```

### 8. Test the Bot

Call your Twilio phone number! The bot will:
1. Greet you
2. Listen to your rental request
3. Check availability
4. Confirm booking details
5. Send SMS confirmation

## 📱 Usage Examples

### Example Conversation

**Bot**: "Welcome to Rental Services. How can I help you?"

**You**: "I need 50 chairs for December 15th"

**Bot**: "Let me check availability... Great news! We have 50 Folding Chairs available for December 15th. That will be $37.50. Do you want to confirm this booking?"

**You**: "Yes, confirm it"

**Bot**: "Success! I have booked 50 Folding Chairs for December 15th. The total is $37.50. Do you need to rent anything else?"

**You**: "No, that's all"

**Bot**: "Have a great day!"

*[You receive an SMS confirmation with booking details]*

## 🔧 Configuration

### Adjusting Timers

In `server.js`, you can modify inactivity timers:

```javascript
const SILENCE_WARNING_MS = 15000;  // 15 seconds before "Are you still there?"
const SILENCE_HANGUP_MS = 25000;   // 25 seconds before hanging up
```

### Customizing the System Prompt

The bot's behavior is controlled by the `SYSTEM_PROMPT` in `server.js`. You can modify it to:
- Change pricing
- Add/remove inventory items
- Adjust conversation flow
- Modify confirmation requirements

### Adding New Inventory Items

Add items to both:
1. Supabase `inventory` table
2. `ITEM_PRICES` object in `server.js`
3. System prompt inventory list

## 🏗️ Project Structure

```
voice-bot/
├── server.js                    # Main application file
├── package.json                # Dependencies
├── .env                        # Environment variables (DO NOT COMMIT)
├── .env.example               # Template for environment variables
├── .gitignore                 # Git ignore rules
├── setup_inventory_table.sql  # Database setup script
├── SECURITY_CHECKLIST.md      # Security verification guide
├── GITHUB_UPLOAD_GUIDE.md     # GitHub upload instructions
└── README.md                  # This file
```

## 🔐 Security

**⚠️ IMPORTANT**: Never commit your `.env` file to GitHub!

The `.gitignore` file is configured to exclude:
- `.env` and all environment files
- `node_modules/`
- `ngrok.exe`
- Audio files
- Logs and temporary files

Always use `.env.example` as a template and keep your actual API keys private.

## 🐛 Troubleshooting

### Bot doesn't respond to calls
- Check ngrok is running and URL is updated in `.env`
- Verify Twilio webhook is configured correctly
- Check server logs for errors

### "Database Error" during availability check
- Verify Supabase credentials in `.env`
- Check that tables exist with correct schema
- Ensure items exist in the inventory table

### SMS not sending
- Verify Twilio credentials
- Check that phone number is verified in Twilio
- Review Twilio SMS logs in console

### Voice recognition issues
- Ensure you're speaking clearly
- Check Deepgram API key is valid
- Review keyword boosting in Deepgram configuration

## 📊 Monitoring & Logs

The bot logs important events to the console:
- 📞 Incoming calls with phone number
- 🔍 Database queries and results
- 🛠️ Tool calls (availability checks, bookings)
- 📤 SMS sending status
- ⚠️ Errors and warnings

Monitor these logs to understand bot behavior and debug issues.

## 🚀 Deployment

For production deployment:

1. Use a proper hosting service (e.g., AWS, Heroku, Railway)
2. Replace ngrok with a permanent domain
3. Use environment variables on your hosting platform
4. Set up proper logging and monitoring
5. Consider rate limiting and security measures
6. Use a production-grade database
7. Implement backup and recovery procedures

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the ISC License.

## 🙏 Acknowledgments

- [OpenAI](https://openai.com/) for GPT-4 API
- [Deepgram](https://deepgram.com/) for voice services
- [Twilio](https://www.twilio.com/) for telephony
- [Supabase](https://supabase.com/) for database hosting

## 📧 Support

For questions or issues:
- Open an issue on GitHub
- Check existing documentation
- Review the conversation logs for debugging

---

**Note**: This is a development project. Ensure you comply with all applicable regulations and terms of service for the APIs used.
