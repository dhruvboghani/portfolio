const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(__dirname);
const SITE_URL = (process.env.SITE_URL || 'https://www.dhruvboghani.com').trim().replace(/\/+$/, '');
const AUTHOR = 'Dhruv Boghani';
const SITE_NAME = 'Dhruv Boghani';
const OG_IMAGE = `${SITE_URL}/assets/og-image.png`;
const CACHE_TTL_MS = 5 * 60 * 1000;

const CORE_PAGES = [
    '/',
    '/blog.html',
    '/work.html',
    '/experience.html',
    '/contact.html',
    '/faq.html',
    '/privacy.html',
    '/terms.html',
    '/pipeline.html',
    '/voice-agent.html',
    '/voice-avatar.html',
    '/admin-assistant.html',
    '/invoice-ai.html',
];

let cache = { posts: null, fetchedAt: 0 };

function loadLocalEnv() {
    const envPath = path.join(ROOT, '.env');
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith('#') || !line.includes('=')) continue;
        const idx = line.indexOf('=');
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (!(k in process.env)) process.env[k] = v;
    }
}

loadLocalEnv();

function todayIST() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

function escHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function escText(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function inlineMd(s) {
    let out = escText(s);
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
    return out;
}

function renderMarkdown(mdText) {
    const out = [];
    let p = [];
    let inList = false;
    let codeLines = null;

    const flushP = () => {
        if (p.length) {
            out.push(`<p>${inlineMd(p.join(' '))}</p>`);
            p = [];
        }
    };
    const flushUl = () => {
        if (inList) {
            out.push('</ul>');
            inList = false;
        }
    };

    for (const ln of String(mdText || '').split('\n')) {
        if (ln.startsWith('```')) {
            if (codeLines === null) {
                flushP();
                flushUl();
                codeLines = [];
            } else {
                out.push(`<pre><code>${escText(codeLines.join('\n'))}</code></pre>`);
                codeLines = null;
            }
            continue;
        }
        if (codeLines !== null) {
            codeLines.push(ln);
            continue;
        }
        const hMatch = ln.match(/^(#{2,3}) (.+)/);
        if (hMatch) {
            flushP();
            flushUl();
            const lvl = hMatch[1].length;
            out.push(`<h${lvl}>${inlineMd(hMatch[2])}</h${lvl}>`);
            continue;
        }
        if (ln.startsWith('- ')) {
            flushP();
            if (!inList) {
                out.push('<ul>');
                inList = true;
            }
            out.push(`<li>${inlineMd(ln.slice(2))}</li>`);
            continue;
        }
        if (!ln.trim()) {
            flushP();
            flushUl();
            continue;
        }
        flushUl();
        p.push(ln.trim());
    }
    flushP();
    flushUl();
    return out.join('\n');
}

function getShellTemplate() {
    const raw = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    return raw.replace(/<!--seo-->[\s\S]*?<!--\/seo-->\n?/g, '');
}

function renderShell(title, desc, body, cur, depth = 0) {
    let h = getShellTemplate();
    if (depth) {
        h = h.replace(/(href|src)="(?!https?:|mailto:|tel:|#|data:|\/)/g, '$1="../');
    }
    h = h.replace(/<title>.*?<\/title>/, () => `<title>${escHtml(title)}</title>`);
    h = h.replace(/(<meta name="description" content=").*?(">)/, (_, a, b) => `${a}${escHtml(desc)}${b}`);
    h = h.replace(/(<main>\n)[\s\S]*?(\n<footer)/, (_, a, b) => `${a}${body}${b}`);
    h = h.replace(/(<script src="[^"]*common\.js[^"]*"><\/script>)[\s\S]*?(<\/body>)/, '$1$2');
    h = h.replace(/ class="on" aria-current="page"/g, '');
    const prefix = depth ? '../' : '';
    const navTarget = `<a href="${prefix}${cur}">`;
    const navActive = `<a href="${prefix}${cur}" class="on" aria-current="page">`;
    h = h.replace(navTarget, navActive);
    return h;
}

function seoBlock(url, title, desc, type, ld) {
    const og = (a, b) => `<meta property="${a}" content="${escHtml(b)}">`;
    const tw = (a, b) => `<meta name="${a}" content="${escHtml(b)}">`;
    const tags = [
        `<link rel="canonical" href="${escHtml(url)}">`,
        `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">`,
        `<meta name="author" content="${escHtml(AUTHOR)}">`,
        `<link rel="icon" href="/favicon.ico" sizes="48x48">`,
        `<link rel="icon" type="image/png" sizes="192x192" href="/assets/icon-192.png">`,
        `<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">`,
        `<meta name="theme-color" content="#ECEBE6">`,
        og('og:site_name', SITE_NAME),
        og('og:locale', 'en_IN'),
        og('og:type', type),
        og('og:title', title),
        og('og:description', desc),
        og('og:url', url),
        og('og:image', OG_IMAGE),
        og('og:image:width', '1200'),
        og('og:image:height', '630'),
        og('og:image:alt', 'Dhruv Boghani, AI/ML, data and full-stack engineer'),
        tw('twitter:card', 'summary_large_image'),
        tw('twitter:title', title),
        tw('twitter:description', desc),
        tw('twitter:image', OG_IMAGE),
        `<script type="application/ld+json">${JSON.stringify(ld).replace(/<\//g, '<\\/')}</script>`,
    ];
    return `<!--seo-->\n${tags.join('\n')}\n<!--/seo-->\n`;
}

function serpTitle(t) {
    const full = `${t} | ${AUTHOR}`;
    return full.length <= 62 ? full : t;
}

function crumbs(items) {
    return {
        '@type': 'BreadcrumbList',
        itemListElement: items.map(([name, item], i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name,
            item,
        })),
    };
}

async function fetchPublishedPosts() {
    const now = Date.now();
    if (cache.posts && now - cache.fetchedAt < CACHE_TTL_MS) {
        return cache.posts;
    }

    const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return null;

    const today = todayIST();
    const endpoint = `${url}/rest/v1/blog_posts?select=slug,title,description,content_md,tags,published_at,updated_at,reading_mins&draft=eq.false&published_at=lte.${today}&order=published_at.desc`;
    const resp = await fetch(endpoint, {
        headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
        },
    });
    if (!resp.ok) {
        const body = await resp.text();
        throw new Error(`Supabase fetch failed (${resp.status}): ${body}`);
    }
    const rows = await resp.json();
    cache = { posts: rows, fetchedAt: now };
    return rows;
}

async function fetchPostBySlug(slug) {
    const posts = await fetchPublishedPosts();
    if (!posts) return null;
    return posts.find((p) => p.slug === slug) || null;
}

function renderBlogIndexHtml(posts) {
    const tagCounts = {};
    for (const p of posts) {
        for (const t of p.tags || []) {
            tagCounts[t] = (tagCounts[t] || 0) + 1;
        }
    }
    const topTags = Object.entries(tagCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([t]) => t);

    const filterChips = [
        `<button type="button" class="bf-chip on" data-tag="all">All (${posts.length})</button>`,
        ...topTags.map((t) => `<button type="button" class="bf-chip" data-tag="${escHtml(t)}">${escHtml(t)}</button>`),
    ].join('');

    const rows = posts.length
        ? posts
              .map((p) => {
                  const tagList = p.tags || [];
                  const tags = tagList.map((t) => `<span>${escHtml(t)}</span>`).join('');
                  const searchBlob = `${p.title} ${p.description} ${tagList.join(' ')}`.toLowerCase();
                  return `<a class="pr" href="blog/${escHtml(p.slug)}.html" data-tags="${escHtml(tagList.join(','))}" data-search="${escHtml(searchBlob)}"><span class="m u">${escHtml(p.published_at)} / ${p.reading_mins || 3} min read</span><h2>${escHtml(p.title)}</h2><p>${escHtml(p.description)}</p><p class="m tg">${tags}</p></a>`;
              })
              .join('')
        : '<p class="pb">First post coming soon.</p>';

    const filterUi = `<style>.bf-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 18px}.bf-in{flex:1 1 220px;min-width:180px;padding:9px 12px;border:1.5px solid var(--ink);background:transparent;font:inherit;color:var(--ink)}.bf-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 18px}.bf-chip{border:1px solid var(--line);background:transparent;color:var(--ink);padding:4px 10px;font-size:11px;text-transform:uppercase;letter-spacing:.06em;cursor:pointer}.bf-chip.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}</style><div class="bf-bar"><input id="bf-q" class="bf-in" type="search" placeholder="Search ${posts.length} engineering guides..." aria-label="Search blog posts"></div><div class="bf-chips" id="bf-chips">${filterChips}</div>`;
    const filterScript = `<script>(function(){var q=document.getElementById('bf-q'),cs=document.querySelectorAll('#bf-chips .bf-chip'),ps=document.querySelectorAll('.pn .pr'),tag='all';function apply(){var v=(q&&q.value||'').trim().toLowerCase();ps.forEach(function(el){var ts=(el.getAttribute('data-tags')||'').split(','),sb=el.getAttribute('data-search')||'';var okT=(tag==='all'||ts.indexOf(tag)!==-1),okQ=(!v||sb.indexOf(v)!==-1);el.style.display=(okT&&okQ)?'':'none';});}if(q)q.addEventListener('input',apply);cs.forEach(function(c){c.addEventListener('click',function(){cs.forEach(function(x){x.classList.remove('on');});c.classList.add('on');tag=c.getAttribute('data-tag');apply();});});})();</script>`;

    const body = `<section class="rv in"><div class="ttl"><h1>Engineering <span>blog</span></h1></div><p class="sub">Practical notes on AI, LLMs and data engineering. <a href="rss.xml"><b>RSS</b></a></p>${filterUi}<div class="pn">${rows}</div>${filterScript}<div style="height:50px"></div></section>`;
    const title = `AI, LLM & Data Engineering Blog | ${AUTHOR}`;
    const desc = 'Practical guides on LLMs, RAG, voice AI agents, vector databases and real-time data pipelines (Kafka, Flink, Iceberg), from production work.';
    const ld = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Blog',
                name: `${AUTHOR} Blog`,
                url: `${SITE_URL}/blog.html`,
                description: desc,
                author: { '@id': `${SITE_URL}/#person` },
            },
            crumbs([
                ['Home', `${SITE_URL}/`],
                ['Blog', `${SITE_URL}/blog.html`],
            ]),
        ],
    };
    const html = renderShell(title, desc, body, 'blog.html', 0);
    return html.replace('</head>', `${seoBlock(`${SITE_URL}/blog.html`, title, desc, 'website', ld)}</head>`);
}

function getRelatedPosts(post, allPosts, limit = 3) {
    const targetTags = new Set(post.tags || []);
    return (allPosts || [])
        .filter((p) => p.slug !== post.slug)
        .map((p) => {
            const overlap = (p.tags || []).filter((t) => targetTags.has(t)).length;
            return { post: p, overlap };
        })
        .sort((a, b) => b.overlap - a.overlap || String(b.post.published_at).localeCompare(String(a.post.published_at)))
        .slice(0, limit)
        .map((x) => x.post);
}

function renderBlogPostHtml(post, allPosts = []) {
    const url = `${SITE_URL}/blog/${post.slug}.html`;
    const articleHtml = renderMarkdown(post.content_md);
    const tagsStr = (post.tags || []).join(', ');
    const mins = post.reading_mins || Math.max(1, Math.round(String(post.content_md || '').split(/\s+/).length / 200));

    const authorBox = `<div class="pn pb" style="margin-top:34px"><p class="m u" style="color:var(--mute);margin-bottom:6px">Written by</p><h3 style="margin:0 0 6px">${AUTHOR}</h3><p style="margin:0 0 10px">Senior Full Stack, AI &amp; Data Platform Engineer (5+ years experience) building production RAG pipelines, real-time voice AI agents, and Kafka/Flink/Iceberg streaming lakehouses in Ahmedabad, India.</p><p class="m u"><a href="../experience.html">Experience &rarr;</a> &middot; <a href="../work.html">Work &amp; stack &rarr;</a> &middot; <a href="../contact.html">Get in touch &rarr;</a></p></div>`;

    const related = getRelatedPosts(post, allPosts, 3);
    const relatedHtml = related.length
        ? `<div style="margin-top:28px"><p class="m u" style="color:var(--mute);margin-bottom:10px">Related guides</p><div class="pn"><div class="also" style="--c:${related.length}">${related
              .map(
                  (r) =>
                      `<a href="${escHtml(r.slug)}.html"><span class="m u" style="color:var(--mute)">${escHtml(r.published_at)}</span><h3>${escHtml(r.title)}</h3><p>${escHtml(r.description)}</p><span class="m u go">Read &rarr;</span></a>`
              )
              .join('')}</div></div></div>`
        : '';

    const body = `<section class="rv in"><p class="m u"><a href="../blog.html">&larr; All posts</a></p><h1 class="ph1">${escHtml(post.title)}</h1><p class="m u meta">${escHtml(post.published_at)} / ${mins} min read / ${escHtml(tagsStr)}</p><article class="post">${articleHtml}</article>${authorBox}${relatedHtml}</section><a class="nx pn" href="../blog.html"><span class="m u">More</span><b>All posts &rarr;</b></a>`;

    const authorRef = { '@type': 'Person', '@id': `${SITE_URL}/#person`, name: AUTHOR, url: `${SITE_URL}/` };
    const ld = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'BlogPosting',
                headline: post.title,
                description: post.description,
                image: OG_IMAGE,
                datePublished: post.published_at,
                dateModified: post.updated_at || post.published_at,
                author: authorRef,
                publisher: authorRef,
                mainEntityOfPage: url,
                inLanguage: 'en',
                keywords: tagsStr,
                articleSection: (post.tags && post.tags[0]) || 'Technology',
                wordCount: articleHtml.split(/\s+/).length,
                timeRequired: `PT${mins}M`,
                speakable: {
                    '@type': 'SpeakableSpecification',
                    cssSelector: ['.ph1', '.post > p:first-of-type', '.post > h2:first-of-type'],
                },
            },
            crumbs([
                ['Home', `${SITE_URL}/`],
                ['Blog', `${SITE_URL}/blog.html`],
                [post.title, url],
            ]),
        ],
    };
    const html = renderShell(serpTitle(post.title), post.description, body, 'blog.html', 1);
    return html.replace('</head>', `${seoBlock(url, post.title, post.description, 'article', ld)}</head>`);
}

function renderHomeWithLatest(posts) {
    let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    if (posts && posts.length) {
        const latest = posts.slice(0, 3);
        const cards = latest
            .map(
                (p) =>
                    `<a href="blog/${escHtml(p.slug)}.html"><span class="m u" style="color:var(--mute)">${escHtml(p.published_at)}</span><h3>${escHtml(p.title)}</h3><p>${escHtml(p.description)}</p><span class="m u go">Read &rarr;</span></a>`
            )
            .join('');
        const sec = `<section id="latest" class="rv"><div class="ttl"><h2>Latest <span>posts</span></h2></div><div class="pn"><div class="also" style="--c:${latest.length}">${cards}</div></div></section>`;
        html = html.replace(/<section id="latest"[\s\S]*?<\/section>/, () => sec);
    }
    return html;
}

function renderCompactSitemap(posts, maxBlogs = 15) {
    const today = todayIST();
    const urls = [
        ...CORE_PAGES.map((p) => ({
            loc: p === '/' ? `${SITE_URL}/` : `${SITE_URL}${p}`,
            lastmod: today,
        })),
        ...(posts || []).slice(0, maxBlogs).map((p) => ({
            loc: `${SITE_URL}/blog/${p.slug}.html`,
            lastmod: p.updated_at || p.published_at,
        })),
    ];

    const entries = urls
        .map((u) => `  <url><loc>${escHtml(u.loc)}</loc><lastmod>${escHtml(u.lastmod)}</lastmod></url>`)
        .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function renderRssXml(posts) {
    const items = (posts || [])
        .slice(0, 30)
        .map((p) => {
            const pubDate = new Date(`${p.published_at}T00:00:00Z`).toUTCString();
            const link = `${SITE_URL}/blog/${p.slug}.html`;
            return `<item><title>${escHtml(p.title)}</title><link>${link}</link><guid>${link}</guid><pubDate>${pubDate}</pubDate><description>${escHtml(p.description)}</description></item>`;
        })
        .join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${AUTHOR} Blog</title><link>${SITE_URL}/blog.html</link><description>AI, LLM and data engineering</description>\n${items}\n</channel></rss>\n`;
}

function renderLlmsTxt(posts) {
    const postLines = (posts || [])
        .map((p) => `- [${p.title}](${SITE_URL}/blog/${p.slug}.html): ${p.description} (${p.published_at})`)
        .join('\n');
    return (
        `# Dhruv Boghani — Senior Full Stack, AI & Data Platform Engineer\n\n` +
        `> Official portfolio and technical knowledge base for Dhruv Boghani (Ahmedabad, India). Specializing in Generative AI, RAG pipelines, conversational Voice AI agents (WebRTC/Twilio/Pipecat), 3D Avatars, and real-time streaming lakehouses (Kafka, Redpanda, Apache Flink, Apache Iceberg, Trino).\n\n` +
        `## Core Contact & Identity\n` +
        `- Website: https://www.dhruvboghani.com\n` +
        `- GitHub: https://github.com/dhruvboghani\n` +
        `- LinkedIn: https://www.linkedin.com/in/dhruv-boghani-21b8781b1\n` +
        `- Email: ramboghani726@gmail.com\n` +
        `- Phone: +91 84909 81272\n\n` +
        `## Live Products\n` +
        `- [Grahavani](https://grahavanii.com/): Free Vedic astrology platform in 6 Indian languages with Janma Kundali, Guna Milan, and Panchang checked against the Swiss Ephemeris.\n` +
        `- [PulseWire](https://pulsewire.dhruvboghani.com/): Real-time global newsroom delivering breaking world news, live cricket scores, and financial market intelligence.\n` +
        `- [Sathi](https://sathi.dhruvboghani.com/): Daily India desk for state gold and fuel rates, government scheme eligibility, and automated citizen paperwork in English, Gujarati, and Hindi.\n\n` +
        `## Engineering Blog Directory (${(posts || []).length} Guides)\n` +
        postLines +
        '\n'
    );
}

function renderLlmsFullTxt(posts) {
    let faqText = '';
    try {
        const faq = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/faq.json'), 'utf8'));
        faqText = faq.map(([q, a]) => `### Q: ${q}\nA: ${a}\n`).join('\n');
    } catch (_) {}
    const postBlocks = (posts || [])
        .map(
            (p) =>
                `### ${p.title}\n- URL: ${SITE_URL}/blog/${p.slug}.html\n- Date: ${p.published_at}\n- Description: ${p.description}\n- Keywords: ${(p.tags || []).join(', ')}\n`
        )
        .join('\n');
    return (
        `# Dhruv Boghani - Complete Knowledge Base for AI & Answer Engines\n\n` +
        `## Summary\n` +
        `Dhruv Boghani is a Senior Full Stack, AI & Data Platform Engineer with 5+ years of production experience delivering generative AI applications, enterprise SaaS platforms, and real-time streaming lakehouses. He is based in Ahmedabad, Gujarat, India.\n\n` +
        `## Products Shipped\n` +
        `1. Grahavani (https://grahavanii.com/): Free multilingual Vedic astrology platform in 6 Indian languages.\n` +
        `2. PulseWire (https://pulsewire.dhruvboghani.com/): Real-time global newsroom and financial market intelligence.\n` +
        `3. Sathi (https://sathi.dhruvboghani.com/): Daily India desk for state gold & fuel rates, government schemes, and citizen paperwork in English, Gujarati, and Hindi.\n\n` +
        `## Frequently Asked Questions (FAQ)\n${faqText}\n` +
        `## Technical Articles & Guides (${(posts || []).length} Published)\n` +
        postBlocks
    );
}

function clearCache() {
    cache = { posts: null, fetchedAt: 0 };
}

module.exports = {
    fetchPublishedPosts,
    fetchPostBySlug,
    renderBlogIndexHtml,
    renderBlogPostHtml,
    renderHomeWithLatest,
    renderCompactSitemap,
    renderRssXml,
    renderLlmsTxt,
    renderLlmsFullTxt,
    clearCache,
};
