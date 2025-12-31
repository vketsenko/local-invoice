const fs = require('fs');
const path = require('path');
const { minify: minifyJS } = require('terser');
const { minify: minifyCSS } = require('csso');

const SRC_DIR = __dirname;
const DIST_DIR = path.join(__dirname, 'dist');

// Read site URL from build.config.json (if exists)
const configPath = path.join(__dirname, 'build.config.json');
let siteUrl = '';
if (fs.existsSync(configPath)) {
    siteUrl = JSON.parse(fs.readFileSync(configPath, 'utf8')).url || '';
}

async function build() {
    console.log('Building LocalInvoice...\n');

    if (siteUrl) {
        console.log(`Site URL: ${siteUrl}\n`);
    } else {
        console.log('No --url specified, canonical URL and sitemap will be empty.\n');
    }

    // Read source files
    const html = fs.readFileSync(path.join(SRC_DIR, 'index.html'), 'utf8');
    const js = fs.readFileSync(path.join(SRC_DIR, 'app.js'), 'utf8');
    const css = fs.readFileSync(path.join(SRC_DIR, 'style.css'), 'utf8');

    console.log('Source sizes:');
    console.log(`  HTML: ${(html.length / 1024).toFixed(2)} KB`);
    console.log(`  JS:   ${(js.length / 1024).toFixed(2)} KB`);
    console.log(`  CSS:  ${(css.length / 1024).toFixed(2)} KB`);
    console.log(`  Total: ${((html.length + js.length + css.length) / 1024).toFixed(2)} KB\n`);

    // Minify JS
    console.log('Minifying JavaScript...');
    const minifiedJS = await minifyJS(js, {
        compress: {
            drop_console: false,
            passes: 2
        },
        mangle: true,
        format: {
            comments: false
        }
    });

    if (minifiedJS.error) {
        throw new Error(`JS minification failed: ${minifiedJS.error}`);
    }

    // Minify CSS
    console.log('Minifying CSS...');
    const minifiedCSS = minifyCSS(css);

    // Replace external references with inline content
    console.log('Inlining assets...');
    let output = html;

    // Replace CSS link with inline style
    output = output.replace(
        /<link\s+rel="stylesheet"\s+href="style\.css"\s*\/?>/i,
        `<style>${minifiedCSS.css}</style>`
    );

    // Replace JS script with inline script
    output = output.replace(
        /<script\s+src="app\.js"\s*><\/script>/i,
        `<script>${minifiedJS.code}</script>`
    );

    // Minify HTML (basic - remove extra whitespace between tags)
    output = output
        .replace(/>\s+</g, '><')
        .replace(/\s{2,}/g, ' ')
        .trim();

    // Inject site URL into canonical tag
    if (siteUrl) {
        output = output.replace(
            /<link\s+rel="canonical"\s+href="">/i,
            `<link rel="canonical" href="${siteUrl}">`
        );
    }

    // Ensure dist directory exists
    if (!fs.existsSync(DIST_DIR)) {
        fs.mkdirSync(DIST_DIR, { recursive: true });
    }

    // Write output
    const outputPath = path.join(DIST_DIR, 'index.html');
    fs.writeFileSync(outputPath, output);

    console.log('\nMinified sizes:');
    console.log(`  JS:   ${(minifiedJS.code.length / 1024).toFixed(2)} KB`);
    console.log(`  CSS:  ${(minifiedCSS.css.length / 1024).toFixed(2)} KB`);
    console.log(`  Total output: ${(output.length / 1024).toFixed(2)} KB`);

    const savings = ((html.length + js.length + css.length - output.length) / (html.length + js.length + css.length) * 100).toFixed(1);
    console.log(`  Saved: ${savings}%\n`);

    console.log(`✓ Build complete: ${outputPath}`);

    // Generate sitemap.xml with injected URL
    if (siteUrl) {
        const sitemap = fs.readFileSync(path.join(SRC_DIR, 'sitemap.xml'), 'utf8');
        const sitemapOutput = sitemap.replace('__SITE_URL__', siteUrl);
        const sitemapPath = path.join(DIST_DIR, 'sitemap.xml');
        fs.writeFileSync(sitemapPath, sitemapOutput);
        console.log(`✓ Sitemap generated: ${sitemapPath}`);
    }
}

build().catch(err => {
    console.error('Build failed:', err);
    process.exit(1);
});
