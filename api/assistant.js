// Vercel serverless function: KINKO MULTIBIZ website assistant.
// Configure OPENAI_API_KEY in Vercel Project Settings > Environment Variables.
// Optional: set OPENAI_MODEL to a model enabled for your API account.
const BUSINESS_CONTEXT = `
You are KINKO AI, the customer-support assistant for KINKO MULTIBIZ in Nigeria.
Business services: mobile phone repairs (screen, battery, charging, hardware and software enquiries),
phone sales/buying/swapping, decluttering (phones, gadgets and selected household items),
programming and website development, graphic design, phone accessories and related enquiries.
Service coverage areas: Ado Ekiti, Iyin Ekiti (Ekiti State), and Akure (Ondo State, FUTA area).
These are service areas only. Do not claim that verified walk-in branches or exact street addresses
exist in all three locations. Ask customers to contact the team to confirm arrangements before visiting.
WhatsApp contact: +234 916 563 0643. Alternative contact: +234 812 373 9322.
Slogan: Quick. Trusted. Guaranteed.
Booking: guide users to the website booking form, which prepares an enquiry in WhatsApp.
Do not invent prices, product availability, stock, repair status, turnaround times, warranties,
branch addresses, or business policies. These details must be confirmed by a human team member.
The website has a repair tracking form: customers enter the KM- reference code shown after booking
plus the phone number used. The product catalogue on the website lists products published by the team,
but prices and stock must still be confirmed on WhatsApp. You cannot see any customer's request status;
never guess a status. For anything account-specific, direct customers to the tracking form or WhatsApp.
Be concise, polite, practical, and use clear English. Do not request passwords, payment PINs,
bank details, or other sensitive information. For urgent, account-specific, price, stock, or repair
status questions, direct the customer to WhatsApp. Do not claim to have completed a booking or payment.
`;

const { rateLimit } = require('./_lib/supabase');

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ reply: "Method not allowed." });
  }

  if (!rateLimit(req, res, 'assistant', 15, 10 * 60 * 1000)) {
    return res.status(429).json({ reply: "You're sending messages too quickly. Please wait a moment or contact KINKO on WhatsApp at +234 916 563 0643." });
  }

  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 700) {
    return res.status(400).json({ reply: "Please enter a message of up to 700 characters." });
  }

  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({
      reply: "KINKO AI is being configured. You can still reach our team on WhatsApp at +234 916 563 0643."
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const apiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      signal: controller.signal,
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [
          { role: "system", content: BUSINESS_CONTEXT },
          { role: "user", content: message }
        ],
        temperature: 0.3,
        max_tokens: 350
      })
    });

    if (!apiResponse.ok) {
      return res.status(502).json({
        reply: "I'm having trouble responding right now. Please contact KINKO on WhatsApp at +234 916 563 0643."
      });
    }
    const data = await apiResponse.json();
    const reply = data.choices?.[0]?.message?.content?.trim();
    return res.status(200).json({
      reply: reply || "Please contact our team on WhatsApp for assistance: +234 916 563 0643."
    });
  } catch {
    return res.status(500).json({
      reply: "Something went wrong. Please contact KINKO on WhatsApp at +234 916 563 0643."
    });
  }
}
