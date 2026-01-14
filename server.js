import express from "express";
import { WebSocketServer } from "ws";
import dotenv from "dotenv";
import OpenAI from "openai";
import twilio from "twilio";
import { createClient } from "@supabase/supabase-js";
import { createClient as createDeepgram, LiveTranscriptionEvents } from "@deepgram/sdk";

dotenv.config();

const PORT = 3000;

// --- TIMERS ---
const SILENCE_WARNING_MS = 15000;
const SILENCE_HANGUP_MS = 25000;

// --- DYNAMIC INVENTORY CACHE (loaded from Supabase) ---
let inventoryCache = {
    items: {},           // { "Item Name": { price: 50, stock: 1, keywords: ["keyword1", "keyword2"] } }
    lastUpdated: null,
    systemPrompt: ""     // Dynamic system prompt built from inventory
};

// Refresh interval: 60 minutes
const INVENTORY_REFRESH_INTERVAL_MS = 60 * 60 * 1000;

// --- PHONETIC VARIATIONS MAP (for better voice recognition) ---
const PHONETIC_VARIATIONS = {
    "puja": ["pooja", "pujaa", "poojah"],
    "vratam": ["vratham", "vrat", "vrata", "wraatam", "buddha", "budda"],  // Adding common misrecognitions
    "pita": ["pitha", "peeta", "pitta"],
    "cloth": ["clothes", "cloths"],
    "german": ["jerman", "jarman"],
    "silver": ["sylver"],
    "backdrop": ["back drop", "backdropp"]
};

// --- 1. SUPABASE CONNECTION ---
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

// --- 2. FUNCTION TO LOAD INVENTORY FROM SUPABASE ---
async function loadInventoryFromSupabase() {
    try {
        console.log(">> 🔄 Loading inventory from Supabase...");

        const { data, error } = await supabase
            .from("inventory")
            .select("item_name, total_stock, price_per_day, keywords");

        if (error) {
            console.error(">> ❌ Error loading inventory:", error);
            return false;
        }

        if (!data || data.length === 0) {
            console.warn(">> ⚠️ No inventory items found in database!");
            return false;
        }

        // Clear and rebuild cache
        inventoryCache.items = {};
        let inventoryListForPrompt = [];

        for (const item of data) {
            const itemName = item.item_name;
            const price = parseFloat(item.price_per_day) || 0;
            const stock = parseInt(item.total_stock) || 0;

            // Parse keywords from database (comma-separated string or array)
            let keywords = [];
            if (item.keywords) {
                if (Array.isArray(item.keywords)) {
                    keywords = item.keywords;
                } else if (typeof item.keywords === 'string') {
                    keywords = item.keywords.split(',').map(k => k.trim());
                }
            }

            // Auto-generate keywords from item name
            const nameWords = itemName.toLowerCase().split(/\s+/).filter(w => w.length > 2);
            keywords = [...new Set([...keywords, ...nameWords, itemName.toLowerCase()])];

            // Add phonetic variations
            const phoneticKeywords = [];
            for (const word of nameWords) {
                if (PHONETIC_VARIATIONS[word]) {
                    phoneticKeywords.push(...PHONETIC_VARIATIONS[word]);
                }
            }
            keywords = [...new Set([...keywords, ...phoneticKeywords])];

            inventoryCache.items[itemName] = {
                price: price,
                stock: stock,
                keywords: keywords
            };

            // Build prompt line
            const priceText = price > 0 ? `$${price}` : "TBD";
            inventoryListForPrompt.push(`- ${itemName}: ${priceText} (Stock: ${stock})`);
        }

        inventoryCache.lastUpdated = Date.now();

        // --- 3. BUILD DYNAMIC SYSTEM PROMPT ---
        inventoryCache.systemPrompt = `
You are a smart assistant for a Rental Business in the USA.
Your Goal: Check availability based on STOCK LIMITS and book items immediately.

**Context:**
- Prices are in USD ($).
- **DO NOT ASK FOR THE CUSTOMER'S NAME.** We capture their phone number automatically.
- If stock is available, confirm the total price and ask to finalize the booking.

**Our Inventory & Prices (Per Day):**
${inventoryListForPrompt.join('\n')}

**Rules (Strict):**
1. If the user asks for an item but forgets the DATE, **ASK FOR THE DATE IMMEDIATELY.**
2. If the user forgets QUANTITY, **DO NOT ASSUME 1.** Ask: "How many do you need?"
3. Check availability using 'check_availability'.
4. **CRITICAL:** After checking availability, YOU MUST ASK: "Do you want to confirm this booking?".
5. **DO NOT call 'create_booking' until the user explicitly says "YES", "Confirm", or "Book it".**
6. If the user hangs up or says "No" to the booking confirmation, DO NOT BOOK anything.

**Post-Booking Flow (VERY IMPORTANT):**
- The tool output contains the Booking Details (Item, Dates, Price). **YOU MUST SPEAK THESE DETAILS TO THE USER.**
- Example: "Success! I have booked 50 Chairs for Dec 15th. The total is $75."
- **AFTER** verbally confirming the details, ask: "Do you need to rent anything else?"
- **WAIT** for the user's answer.
- **IF AND ONLY IF** the user says "No", "That's all", "Bye", or "Thanks", THEN say "Have a great day! [HANGUP]".

**Multi-Day Rental Logic:**
- Stock resets every day.
- If the tool says "Available" for all requested days, allow the booking.

**Silence Logic:**
- Only output "[WAIT]" if the user stops strictly **mid-sentence**.
- If the user provides a short answer like a date ("12th", "Tomorrow") or number, DO NOT WAIT. Process it immediately.
`;

        console.log(`>> ✅ Loaded ${data.length} items from Supabase`);
        console.log(">> 📋 Inventory Cache:", Object.keys(inventoryCache.items));
        return true;

    } catch (error) {
        console.error(">> ❌ Exception loading inventory:", error);
        return false;
    }
}

// --- 4. FUNCTION TO BUILD DEEPGRAM KEYWORDS ---
function buildDeepgramKeywords() {
    const keywords = [];

    for (const [itemName, data] of Object.entries(inventoryCache.items)) {
        // Add the full item name with high boost
        keywords.push(`${itemName}:5.0`);

        // Add individual keywords with medium boost
        for (const keyword of data.keywords) {
            if (keyword.length > 2) {
                keywords.push(`${keyword}:3.5`);
            }
        }
    }

    // Add common booking words
    // Add common booking words and strong confirmation words
    keywords.push(
        "Book:2.5", "Reserve:2.5", "Available:2.0", "Confirm:2.5",
        "Yes:10.0", "No:10.0", "Yeah:5.0", "Yep:5.0", "Sure:5.0", "Okay:5.0",
        "One:5.0", "Two:5.0", "Three:5.0", "Four:5.0", "Five:5.0", "Six:5.0", "Seven:5.0", "Eight:5.0", "Nine:5.0", "Ten:5.0"
    );

    console.log(`>> 🎙️ Built ${keywords.length} Deepgram keywords for voice recognition`);
    return keywords;
}

// --- 5. TOOLS ---
const tools = [
    {
        type: "function",
        function: {
            name: "check_availability",
            description: "Check stock availability for an item on a date",
            parameters: {
                type: "object",
                properties: {
                    item_name: { type: "string", description: "Name of the item" },
                    date: { type: "string", description: "Date in YYYY-MM-DD format" },
                    quantity: { type: "integer", description: "Number of items needed" }
                },
                required: ["item_name", "date"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "create_booking",
            description: "Finalize booking for one or MORE dates using the captured phone number",
            parameters: {
                type: "object",
                properties: {
                    item_name: { type: "string" },
                    dates: {
                        type: "array",
                        items: { type: "string" },
                        description: "List of dates in YYYY-MM-DD format"
                    },
                    quantity: { type: "integer" },
                },
                required: ["item_name", "dates", "quantity"],
            },
        },
    },
];

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const deepgram = createDeepgram(process.env.DEEPGRAM_API_KEY);
const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

const app = express();
app.use(express.urlencoded({ extended: true }));

// --- ROUTE ---
app.post("/voice", (req, res) => {
    const ngrokURL = process.env.NGROK_URL || "cherrie-unendurable-haply.ngrok-free.dev";
    const callerPhone = req.body.From || "Unknown";
    console.log(`>> 📞 Incoming Call from: ${callerPhone}`);

    res.type("text/xml");
    res.send(`
    <Response>
      <Say>Welcome to Rental Services. How can I help you?</Say>
      <Connect>
        <Stream url="wss://${ngrokURL}/media">
            <Parameter name="customerPhone" value="${callerPhone}" />
        </Stream>
      </Connect>
    </Response>
  `);
});

const server = app.listen(PORT, async () => {
    console.log(`>> Server running on port ${PORT}`);

    // Load inventory on startup
    await loadInventoryFromSupabase();

    // Set up periodic refresh
    setInterval(async () => {
        console.log(">> 🔁 Refreshing inventory cache...");
        await loadInventoryFromSupabase();
    }, INVENTORY_REFRESH_INTERVAL_MS);
});

const wss = new WebSocketServer({ server, path: "/media" });

function isSentenceIncomplete(text) {
    const incompleteEndings = ["the", "a", "an", "and", "but", "or", "if", "because", "when", "where", "which", "who", "is", "are", "was", "were", "to", "for", "with", "of", "in", "on", "at", "umm", "uh", "so", "like"];
    const t = text.toLowerCase().replace(/[.,!?]/g, "").trim();
    const words = t.split(/\s+/);
    const lastWord = words[words.length - 1];

    if (incompleteEndings.includes(lastWord)) return true;
    if (text.trim().endsWith("?")) return false;
    if (/^\d+(st|nd|rd|th)?$/.test(t)) return false;

    const safeStartWords = ["yes", "no", "hi", "hello", "bye", "goodbye", "okay", "ok", "sure", "correct", "right", "yeah", "yep"];
    const numberWords = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

    // If it's a single word, check if it's a safe word or a number (digit or word)
    if (words.length < 2) {
        if (safeStartWords.includes(words[0])) return false;
        if (numberWords.includes(words[0])) return false;
        if (/^\d+/.test(words[0])) return false;
        return true; // Otherwise, single words like "desk" or "tent" might be incomplete
    }

    return false;
}

// --- ENHANCED ITEM SEARCH WITH PHONETIC MATCHING ---
async function findItemInInventory(itemName) {
    let cleanName = itemName.replace(/[^a-zA-Z0-9 ]/g, " ").trim();
    console.log(`>> 🔍 Searching DB for: "${cleanName}"`);

    // 1. Direct Like Match
    let { data, error } = await supabase
        .from("inventory")
        .select("total_stock, item_name, price_per_day")
        .ilike("item_name", `%${cleanName}%`)
        .limit(1);

    // 2. Combo Match (Fixes "Folding Table" getting "Folding Chair")
    if (!error && (!data || data.length === 0)) {
        const words = cleanName.split(/\s+/).filter(w => w.length > 2);
        if (words.length > 1) {
            const pattern = `%${words.join("%")}%`;
            console.log(`>> ⚠️ Exact failed. Trying Combo Pattern: "${pattern}"`);
            const retry = await supabase
                .from("inventory")
                .select("total_stock, item_name, price_per_day")
                .ilike("item_name", pattern)
                .limit(1);
            data = retry.data;
            error = retry.error;
        }
    }

    // 3. Phonetic Match using cached keywords
    if (!error && (!data || data.length === 0)) {
        console.log(">> 🎯 Trying phonetic match from cache...");
        const searchWords = cleanName.toLowerCase().split(/\s+/).filter(w => w.length > 2);

        for (const [itemName, itemData] of Object.entries(inventoryCache.items)) {
            const keywords = itemData.keywords || [];

            // Check if any search word matches any keyword
            for (const searchWord of searchWords) {
                if (keywords.some(kw => kw.includes(searchWord) || searchWord.includes(kw))) {
                    console.log(`>> ✅ Phonetic match found: "${itemName}" via keyword "${searchWord}"`);

                    // Fetch from database to get fresh data
                    const result = await supabase
                        .from("inventory")
                        .select("total_stock, item_name, price_per_day")
                        .eq("item_name", itemName)
                        .limit(1);

                    if (result.data && result.data.length > 0) {
                        data = result.data;
                        error = result.error;
                        break;
                    }
                }
            }

            if (data && data.length > 0) break;
        }
    }

    // 4. Keyword Match (Phonetic for Puja/Pooja) - Fallback
    if (!error && (!data || data.length === 0)) {
        const words = cleanName.split(/\s+/).filter(w => w.length > 2);
        for (let word of words) {
            if (word.toLowerCase() === "pooja") word = "puja";
            else if (word.toLowerCase() === "puja") word = "pooja";

            console.log(`>> ⚠️ Combo failed. Trying keyword: "${word}"`);
            const retry = await supabase
                .from("inventory")
                .select("total_stock, item_name, price_per_day")
                .ilike("item_name", `%${word}%`)
                .limit(1);

            if (retry.data && retry.data.length > 0) {
                data = retry.data;
                error = retry.error;
                console.log(`>> ✅ Found match with keyword: "${word}"`);
                break;
            }
        }
    }

    return { data, error };
}

wss.on("connection", (ws) => {
    console.log(">> New Call Connected");

    let savedPhone = "Unknown";
    let streamSid = null;
    let callSid = null;
    let isBotSpeaking = false;
    let isProcessing = false;

    let lastInteractionTime = Date.now();
    let warningSent = false;
    let silenceCheckInterval = null;
    let speechTimeout = null;
    let sessionBookings = []; // Store bookings for the duration of the call

    const today = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const currentDateString = today.toLocaleDateString("en-US", options);

    const dynamicSystemPrompt = `${inventoryCache.systemPrompt}
  **CRITICAL DATE CONTEXT:**
  - Today's Date is: ${currentDateString}.
  - If the user says "12", "14th", assume upcoming date relative to today.
  `;

    let conversationHistory = [{ role: "system", content: dynamicSystemPrompt }];

    // Build dynamic keywords for this call
    const deepgramKeywords = buildDeepgramKeywords();

    const dgConnection = deepgram.listen.live({
        model: "nova-2",
        language: "en-US",
        smart_format: true,
        encoding: "mulaw",
        sample_rate: 8000,
        endpointing: 500,
        keywords: deepgramKeywords  // Dynamic keywords from inventory
    });

    silenceCheckInterval = setInterval(async () => {
        if (isBotSpeaking || isProcessing) {
            lastInteractionTime = Date.now();
            return;
        }
        const now = Date.now();
        const diff = now - lastInteractionTime;

        if (diff > SILENCE_WARNING_MS && !warningSent) {
            warningSent = true;
            await speakToUser("Are you still there?");
        }

        if (diff > SILENCE_HANGUP_MS && warningSent) {
            await speakToUser("Goodbye. [HANGUP]");
            clearInterval(silenceCheckInterval);
        }
    }, 1000);

    dgConnection.on(LiveTranscriptionEvents.Open, () => {

        dgConnection.on(LiveTranscriptionEvents.Transcript, async (data) => {
            const transcript = data.channel.alternatives[0].transcript;
            if (!transcript || transcript.trim().length === 0) return;

            lastInteractionTime = Date.now();

            if (data.is_final) {
                if (isProcessing) {
                    console.log(">> ⚠️ Ignoring new speech, bot is thinking...");
                    return;
                }

                const lowerText = transcript.toLowerCase().trim();
                console.log(`User Said: "${transcript}"`);

                if (isBotSpeaking) {
                    console.log(">> 🛑 User Interrupted. Clearing Audio.");
                    const clearMsg = { event: "clear", streamSid: streamSid };
                    ws.send(JSON.stringify(clearMsg));
                    if (speechTimeout) clearTimeout(speechTimeout);
                    isBotSpeaking = false;
                }

                if (isSentenceIncomplete(transcript)) {
                    console.log(">> ⏳ Incomplete sentence detected. Waiting...");
                    conversationHistory.push({ role: "user", content: transcript });
                    return;
                }

                if (warningSent) {
                    const negativeWords = ["no", "nope", "bye"];
                    if (negativeWords.some(w => lowerText.includes(w))) {
                        await speakToUser("Okay, Goodbye. [HANGUP]");
                        return;
                    }
                    warningSent = false;
                    await speakToUser("I'm listening.");
                    return;
                }

                isProcessing = true;

                try {
                    conversationHistory.push({ role: "user", content: transcript });

                    const gpt = await openai.chat.completions.create({
                        model: "gpt-4o-mini",
                        messages: conversationHistory,
                        tools: tools,
                        tool_choice: "auto",
                    });

                    const msg = gpt.choices[0].message;

                    if (msg.tool_calls) {
                        console.log(">> 🛠️ GPT wants to use a tool...");
                        conversationHistory.push(msg);

                        for (const toolCall of msg.tool_calls) {
                            const args = JSON.parse(toolCall.function.arguments);
                            const reqQty = args.quantity || 1;
                            let toolResult = "";

                            if (toolCall.function.name === "check_availability") {
                                console.log(`>> Checking Stock: ${args.item_name} (Qty: ${reqQty}) on ${args.date}`);

                                const { data: inventoryData, error: invError } = await findItemInInventory(args.item_name);

                                if (invError) {
                                    console.error("Inventory Error:", invError);
                                    toolResult = "Database Error.";
                                } else if (!inventoryData || inventoryData.length === 0) {
                                    console.log(">> Result: 0 items found.");
                                    toolResult = `Error: Item '${args.item_name}' NOT FOUND in inventory.`;
                                } else {
                                    const inventoryItem = inventoryData[0];
                                    console.log(`>> Item Found: ${inventoryItem.item_name}`);

                                    const maxStock = inventoryItem.total_stock;
                                    const exactItemName = inventoryItem.item_name;
                                    const pricePerDay = inventoryItem.price_per_day || 0;

                                    const { data: existingBookings } = await supabase
                                        .from("bookings")
                                        .select("quantity")
                                        .eq("item_name", exactItemName)
                                        .eq("booking_date", args.date);

                                    const bookedCount = existingBookings
                                        ? existingBookings.reduce((sum, row) => sum + (row.quantity || 1), 0)
                                        : 0;

                                    const remainingStock = maxStock - bookedCount;
                                    console.log(`>> Math: Max(${maxStock}) - Booked(${bookedCount}) = Remaining(${remainingStock})`);

                                    if (remainingStock >= reqQty) {
                                        toolResult = `AVAILABLE. (Stock Left: ${remainingStock}). Price: $${pricePerDay} per day. Proceed to confirm.`;
                                    } else {
                                        toolResult = `SOLD OUT. (Only ${remainingStock} Left) for ${args.date}.`;
                                    }
                                }
                            }

                            // --- BATCH BOOKING LOGIC ---
                            if (toolCall.function.name === "create_booking") {
                                let bookingDates = [];
                                if (Array.isArray(args.dates)) {
                                    bookingDates = args.dates;
                                } else if (args.date) {
                                    bookingDates = [args.date];
                                }

                                console.log(`>> Booking: ${args.item_name} (Qty: ${reqQty}) for Dates: ${bookingDates.join(", ")}`);

                                const { data: inventoryData } = await findItemInInventory(args.item_name);
                                const finalItemName = (inventoryData && inventoryData.length > 0) ? inventoryData[0].item_name : args.item_name;
                                const pricePerDay = (inventoryData && inventoryData.length > 0) ? (inventoryData[0].price_per_day || 0) : 0;
                                const texasTime = new Date().toLocaleString("en-US", { timeZone: "America/Chicago" });

                                let successCount = 0;

                                for (const date of bookingDates) {
                                    const { error } = await supabase
                                        .from("bookings")
                                        .insert([{
                                            item_name: finalItemName,
                                            booking_date: date,
                                            customer_name: "Voice Customer",
                                            phone_number: savedPhone,
                                            quantity: reqQty,
                                            status: "Confirmed",
                                            created_at: texasTime
                                        }]);

                                    if (error) console.error(`Failed to book for ${date}:`, error);
                                    else successCount++;
                                }

                                if (successCount === 0) {
                                    toolResult = "Error saving bookings.";
                                } else {
                                    const datesText = bookingDates.join(", ");
                                    const totalCost = pricePerDay * reqQty * successCount;
                                    const priceText = totalCost > 0 ? `$${totalCost}` : "TBD";

                                    toolResult = `Success! Confirmed booking for ${reqQty} ${finalItemName}(s) on dates: ${datesText}. Total Estimate: ${priceText}.`;

                                    // --- ADD TO SESSION BOOKINGS (No SMS yet) ---
                                    sessionBookings.push({
                                        item: finalItemName,
                                        qty: reqQty,
                                        dates: bookingDates,
                                        cost: totalCost
                                    });
                                    console.log(`>> 📝 Added to session bookings. Current count: ${sessionBookings.length}`);
                                }
                            }

                            conversationHistory.push({
                                role: "tool",
                                tool_call_id: toolCall.id,
                                content: toolResult,
                            });
                        }

                        const finalResponse = await openai.chat.completions.create({
                            model: "gpt-4o-mini",
                            messages: conversationHistory,
                        });

                        const finalReply = finalResponse.choices[0].message.content;
                        console.log(`Bot (Tool Reply): "${finalReply}"`);
                        conversationHistory.push({ role: "assistant", content: finalReply });
                        await speakToUser(finalReply);

                    } else {
                        const reply = msg.content;
                        if (reply.includes("[WAIT]")) {
                            console.log(">> 🤖 Bot decided to wait (GPT Silence Mode)");
                        } else {
                            console.log(`Bot Reply: "${reply}"`);
                            conversationHistory.push({ role: "assistant", content: reply });
                            await speakToUser(reply);
                        }
                    }
                } catch (error) {
                    console.error(">> Error in conversation loop:", error);
                } finally {
                    isProcessing = false;
                }
            }
        });
    });

    ws.on("message", (msg) => {
        const data = JSON.parse(msg);

        if (data.event === "start") {
            streamSid = data.start.streamSid;
            callSid = data.start.callSid;

            if (data.start.customParameters && data.start.customParameters.customerPhone) {
                savedPhone = data.start.customParameters.customerPhone;
                console.log(`>> 📱 Phone Number Captured: ${savedPhone}`);
            }

            lastInteractionTime = Date.now();
        }

        if (data.event === "media") {
            if (dgConnection.getReadyState() === 1) {
                const audio = Buffer.from(data.media.payload, "base64");
                dgConnection.send(audio);
            }
        }

        if (data.event === "stop") {
            console.log(">> Call Ended");
            clearInterval(silenceCheckInterval);
            if (speechTimeout) clearTimeout(speechTimeout);
            dgConnection.finish();

            // --- SEND FINAL SUMMARY SMS ---
            console.log(`>> 🛑 Call End Debug: Bookings=${sessionBookings.length}, Phone=${savedPhone}`);

            if (sessionBookings.length > 0 && savedPhone && savedPhone !== "Unknown") {
                console.log(">> 📤 Preparing Final Booking Summary...");
                let messageBody = "✅ Final Booking Confirmation:\n\n";
                let grandTotal = 0;

                sessionBookings.forEach(b => {
                    const dateStr = b.dates.join(", ");
                    const costStr = b.cost > 0 ? `$${b.cost}` : "TBD";
                    messageBody += `- ${b.qty} x ${b.item}\n  Dates: ${dateStr}\n  Cost: ${costStr}\n\n`;
                    grandTotal += b.cost;
                });

                messageBody += `💰 Grand Total: $${grandTotal}\n\nThank you for your business!`;

                console.log("\n👇 =============== SMS PREVIEW =============== 👇");
                console.log(messageBody);
                console.log("👆 =========================================== 👆\n");

                try {
                    console.log(`>> 📨 Sending SMS From: ${process.env.TWILIO_PHONE_NUMBER} To: ${savedPhone}`);
                    // We don't await here to avoid blocking any cleanup, but since it's the end of the event loop it's fine.
                    twilioClient.messages.create({
                        body: messageBody,
                        from: process.env.TWILIO_PHONE_NUMBER,
                        to: savedPhone
                    }).then(() => console.log(">> 📩 Final Summary SMS Sent Successfully!"))
                        .catch(e => console.error(`>> ❌ Failed to send Final SMS. Code: ${e.code}, Message: ${e.message}`));

                } catch (smsError) {
                    console.error(">> ❌ Failed to initiate SMS:", smsError);
                }
            }
        }
    });

    async function speakToUser(text) {
        if (speechTimeout) clearTimeout(speechTimeout);

        isBotSpeaking = true;
        let cleanText = text.replace("[HANGUP]", "").replace("[WAIT]", "").trim();
        let shouldHangup = text.includes("[HANGUP]");

        if (!cleanText) {
            isBotSpeaking = false;
            return;
        }

        try {
            const response = await deepgram.speak.request(
                { text: cleanText },
                {
                    model: "aura-asteria-en",
                    encoding: "mulaw",
                    sample_rate: 8000,
                    container: "none"
                }
            );

            const stream = await response.getStream();
            if (stream) {
                const reader = stream.getReader();
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const payload = Buffer.from(value).toString("base64");
                    if (streamSid && ws.readyState === ws.OPEN) {
                        ws.send(JSON.stringify({
                            event: "media",
                            streamSid: streamSid,
                            media: { payload }
                        }));
                    }
                }
            }
        } catch (e) { console.error("TTS Error:", e); }

        const estimatedDuration = (cleanText.length * 50) + 1000;

        speechTimeout = setTimeout(() => {
            isBotSpeaking = false;
            lastInteractionTime = Date.now();
            console.log(">> Bot finished speaking.");

            if (shouldHangup) {
                if (callSid) twilioClient.calls(callSid).update({ status: 'completed' });
            }
        }, estimatedDuration);
    }
});
