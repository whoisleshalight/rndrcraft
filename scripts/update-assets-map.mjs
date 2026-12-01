import fs from 'node:fs';
import path from 'node:path';

const buildDirectory = path.resolve('dist');
const pages = {};
const pageNames = fs.readdirSync(buildDirectory).filter((name) => {
    return name.endsWith('.html') && !name.startsWith('_');
}).sort();

for (const pageName of pageNames) {
    const html = fs.readFileSync(path.join(buildDirectory, pageName), 'utf8');
    const scripts = Array.from(html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi), (match) => match[1]);
    const styles = Array.from(html.matchAll(/<link\b[^>]*>/gi))
        .map((match) => match[0])
        .filter((tag) => /\brel="stylesheet"/i.test(tag))
        .map((tag) => tag.match(/\bhref="([^"]+)"/i)?.[1])
        .filter(Boolean);
    const attributes = Array.from(new Set(Array.from(html.matchAll(/\b(data-fls-[\w-]+)/g), (match) => match[1])));

    for (const resource of [...scripts, ...styles]) {
        if (/^(https?:)?\/\//.test(resource)) continue;
        const resourcePath = resource.split(/[?#]/)[0].replace(/^\//, '');
        if (!fs.existsSync(path.join(buildDirectory, resourcePath))) {
            throw new Error(`${pageName}: missing asset ${resource}`);
        }
    }
    pages[pageName] = { styles, scripts, attributes };
}

const map = {
    generatedOn: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date()),
    description: 'JS/CSS references from production HTML, regenerated after npm run build. Preserve the complete asset tree and ES module imports. This is a reference map, not a WordPress enqueue manifest.',
    pages,
};
const contents = `${JSON.stringify(map, null, 2)}\n`;
fs.writeFileSync('src/files/woocommerce-assets-map.json', contents);
fs.writeFileSync(path.join(buildDirectory, 'files/woocommerce-assets-map.json'), contents);
console.log(`Assets map updated: ${pageNames.length} pages, all direct JS/CSS resources exist.`);
