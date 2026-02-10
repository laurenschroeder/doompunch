import express from "express";
import fetch from "node-fetch";

const app = express();

// Reddit JSON proxy
app.get("/reddit", async (req, res) => {
    const url = req.query.url;
    if (!url || typeof url !== "string") {
        return res.status(400).json({ error: "Missing or invalid url query param" });
    }

    try {
        const r = await fetch(url, {
            headers: {
                "User-Agent": "doomscroller-punch/1.0",
                "Accept": "application/json",
            },
        });

        const text = await r.text();

        // Check if it's JSON
        if (!text.trim().startsWith("{")) {
            console.error("Reddit returned non-JSON:", text.slice(0, 200));
            return res.status(500).json({ error: "Reddit returned non-JSON" });
        }

        const data = JSON.parse(text);
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.json(data);
    } catch (err) {
        console.error("Reddit fetch failed:", err);
        res.status(500).json({ error: "Fetch failed" });
    }
});

// Image proxy (for i.redd.it)
app.get("/image", async (req, res) => {
    const url = req.query.url;
    if (!url || typeof url !== "string") {
        return res.status(400).json({ error: "Missing or invalid url query param" });
    }

    try {
        const r = await fetch(url);
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Content-Type", r.headers.get("content-type") || "image/png");
        r.body.pipe(res);
    } catch (err) {
        console.error("Image fetch failed:", err);
        res.status(500).json({ error: "Fetch failed" });
    }
});

app.listen(3000, () =>
    console.log("✅ Server running on http://localhost:3000")
);
