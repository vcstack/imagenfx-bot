
const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { chromium } = require("playwright");

const app = express();
const PORT = 3000;

// Thư mục tạm lưu prompt upload
const upload = multer({ dest: "uploads/" });

// Thư mục lưu ảnh generate
const TMP_IMAGES = path.join(__dirname, "tmp_images");
if (!fs.existsSync(TMP_IMAGES)) fs.mkdirSync(TMP_IMAGES, { recursive: true });

app.use(express.static(__dirname)); // để phục vụ HTML + JS

// API generate ảnh từ file prompt
app.post("/generate", upload.single("promptFile"), async (req, res) => {
    if (!req.file) return res.status(400).send("Không có file prompt");

    const prompts = fs.readFileSync(req.file.path, "utf-8")
        .split(/\r?\n/)
        .map(p => p.trim())
        .filter(p => p.length > 0);

    const folderName = path.parse(req.file.originalname).name;
    const outputDir = path.join(TMP_IMAGES, folderName);
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    const generatedFiles = [];

    for (let i = 0; i < prompts.length; i++) {
        const prompt = prompts[i];
        console.log("Generating:", prompt);
        await page.goto("https://imagenfx.art/image", { timeout: 60000 });
        await page.fill("textarea#prompt", prompt);
        await page.click("button:has-text('Generate')");

        try {
            const imgSelector = "img[src^='data:image/png;base64']";
            await page.waitForSelector(imgSelector, { timeout: 0 });

            const imgBase64 = await page.$eval(imgSelector, el => el.src.split(",")[1]);
            const promptShort = prompt.substring(0, 100).replace(/[\\/*?:"<>|]/g, "_");
            const filename = `${String(i + 1).padStart(3, "0")}_${promptShort}.png`;
            const filepath = path.join(outputDir, filename);

            fs.writeFileSync(filepath, Buffer.from(imgBase64, "base64"));
            generatedFiles.push(`/tmp_images/${folderName}/${filename}`);
        } catch (err) {
            console.log("Failed prompt:", prompt);
        }
    }

    await browser.close();
    res.json({ files: generatedFiles });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
