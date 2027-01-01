import fs from "fs";
import path from "path";

// Usage: node fandom_scrapers\imgs.js <jsonFile> <folderName>
const [jsonFile, folderName] = process.argv.slice(2);

if (!jsonFile || !folderName) {
    console.error("Usage: node fandom_scrapers/imgs.js <jsonFile> <folderName>");
    process.exit(1);
}

const links = JSON.parse(fs.readFileSync(jsonFile, "utf8"));
const folder = path.join("images", folderName);
fs.mkdirSync(folder, { recursive: true });

const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Referer": "https://www.fandom.com/",
    "Accept": "image/png,image/*;q=0.8,*/*;q=0.5"
};

for (const [i, link] of links.entries()) {
    const filename = `vol_${String(i + 1).padStart(3, "0")}.png`;
    const filepath = path.join(folder, filename);

    // Checked before any request, so skips are instant
    if (fs.existsSync(filepath)) {
        console.log(`Skipped ${filename}`);
        continue;
    }

    try {
        const url = new URL(link);
        url.searchParams.set("format", "original"); // PNG instead of WebP on Fandom

        const res = await fetch(url, { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        fs.writeFileSync(filepath, Buffer.from(await res.arrayBuffer()));
        console.log(`Downloaded ${filename}`);
    } catch (err) {
        console.error(`Failed ${link}: ${err.message}`);
    }
}