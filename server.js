const express = require('express');
const fs = require('fs');
const cors = require('cors');
const path = require('path');
const blogSsr = require('./lib/blog_ssr');

const app = express();
const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'inquiry.json');

// Middleware
app.use(cors()); // Allows index.html to talk to this server
app.use(express.json());

// --- SEO: one domain ---
// The site lives at www.dhruvboghani.com. Send visitors and search engines that
// arrive on the old Vercel address there with a permanent redirect.
// (Preview deployments use other *.vercel.app hosts and are not affected.)
const CANONICAL_HOST = 'www.dhruvboghani.com';
const OLD_HOSTS = new Set(['dhruv-boghani.vercel.app', 'dhruvboghani.com']);
app.use((req, res, next) => {
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0].toLowerCase();
    if (!OLD_HOSTS.has(host)) return next();
    res.redirect(301, 'https://' + CANONICAL_HOST + req.originalUrl);
});

// --- SEO: one URL per page ---
// 301 duplicate URLs to their canonical form so Google only indexes one version:
//   //work.html -> /work.html,  /index.html -> /,  /blog/index.html -> /blog/
app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const clean = req.path.replace(/\/{2,}/g, '/').replace(/\/index\.html$/, '/');
    if (clean === req.path) return next();
    const q = req.originalUrl.indexOf('?');
    res.redirect(301, clean + (q >= 0 ? req.originalUrl.slice(q) : ''));
});
// --- Dynamic Blog, Sitemap, RSS, and LLMs.txt (Supabase-backed) ---
app.get('/', async (req, res, next) => {
    try {
        const posts = await blogSsr.fetchPublishedPosts();
        if (!posts) return res.sendFile(path.join(__dirname, 'index.html'));
        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        return res.type('html').send(blogSsr.renderHomeWithLatest(posts));
    } catch (err) {
        console.error('Dynamic home error:', err.message);
        return res.sendFile(path.join(__dirname, 'index.html'));
    }
});

app.get('/blog.html', async (req, res, next) => {
    try {
        const posts = await blogSsr.fetchPublishedPosts();
        if (!posts) return next();
        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        return res.type('html').send(blogSsr.renderBlogIndexHtml(posts));
    } catch (err) {
        console.error('Dynamic blog index error:', err.message);
        return next();
    }
});

app.get('/blog/:slug.html', async (req, res, next) => {
    try {
        const posts = await blogSsr.fetchPublishedPosts();
        if (!posts) return next();
        const post = posts.find((p) => p.slug === req.params.slug);
        if (!post) return next();
        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        return res.type('html').send(blogSsr.renderBlogPostHtml(post, posts));
    } catch (err) {
        console.error('Dynamic blog post error:', err.message);
        return next();
    }
});

app.get('/sitemap.xml', async (req, res, next) => {
    try {
        const posts = await blogSsr.fetchPublishedPosts();
        if (!posts) return next();
        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        return res.type('application/xml').send(blogSsr.renderCompactSitemap(posts, 15));
    } catch (err) {
        console.error('Dynamic sitemap error:', err.message);
        return next();
    }
});

app.get('/rss.xml', async (req, res, next) => {
    try {
        const posts = await blogSsr.fetchPublishedPosts();
        if (!posts) return next();
        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        return res.type('application/rss+xml').send(blogSsr.renderRssXml(posts));
    } catch (err) {
        console.error('Dynamic rss error:', err.message);
        return next();
    }
});

app.get('/llms.txt', async (req, res, next) => {
    try {
        const posts = await blogSsr.fetchPublishedPosts();
        if (!posts) return next();
        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        return res.type('text/plain; charset=utf-8').send(blogSsr.renderLlmsTxt(posts));
    } catch (err) {
        console.error('Dynamic llms.txt error:', err.message);
        return next();
    }
});

app.get('/llms-full.txt', async (req, res, next) => {
    try {
        const posts = await blogSsr.fetchPublishedPosts();
        if (!posts) return next();
        res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
        return res.type('text/plain; charset=utf-8').send(blogSsr.renderLlmsFullTxt(posts));
    } catch (err) {
        console.error('Dynamic llms-full.txt error:', err.message);
        return next();
    }
});

app.use(express.static(__dirname)); // Serve static files (css, js, images)

// Initialize JSON file if it doesn't exist (Only locally)
if (!process.env.VERCEL && !fs.existsSync(DATA_FILE)) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify([]));
    } catch (e) {
        console.error("Could not create data file:", e);
    }
}

// --- API: Save Inquiry ---
app.post('/save-inquiry', (req, res) => {
    const newData = req.body;
    newData.saved_at = new Date().toLocaleString();

    // If running on Vercel (Read-Only System), just log and return success
    if (process.env.VERCEL) {
        console.log(`[VERCEL LOG] New Lead: ${JSON.stringify(newData)}`);
        return res.json({ status: 'success', message: 'Logged to Vercel System', vercel: true });
    }
    
    // 1. Read existing file
    fs.readFile(DATA_FILE, 'utf8', (err, fileData) => {
        if (err) {
            console.error('Error reading file:', err);
            return res.status(500).json({ status: 'error', message: 'Internal Server Error' });
        }

        // 2. Parse JSON
        let jsonArray = [];
        try {
            jsonArray = JSON.parse(fileData || '[]');
        } catch (e) {
            jsonArray = [];
        }

        // 3. Add Timestamp & Push
        newData.saved_at = new Date().toLocaleString();
        jsonArray.push(newData);

        // 4. Write back to file
        fs.writeFile(DATA_FILE, JSON.stringify(jsonArray, null, 2), (err) => {
            if (err) {
                console.error('Error writing file:', err);
                return res.status(500).json({ status: 'error', message: 'Failed to save' });
            }
            console.log(`[${new Date().toLocaleTimeString()}] ✅ New Lead Saved: ${newData.name}`);
            res.json({ status: 'success', message: 'Saved successfully' });
        });
    });
});

// --- API: Export (Optional Admin Feature) ---
app.get('/get-inquiries', (req, res) => {
    fs.readFile(DATA_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).send("Error");
        res.json(JSON.parse(data));
    });
});

// Export the app for Vercel Serverless
module.exports = app;

// Only listen if running locally
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`------------------------------------------------`);
        console.log(`🚀 Server running at http://localhost:${PORT}`);
        console.log(`📂 Saving data to: ${DATA_FILE}`);
        console.log(`------------------------------------------------`);
    });
}