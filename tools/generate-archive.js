const fs = require('fs');
const path = require('path');

const POSTS_PATH = path.join(__dirname, '../posts.json');
const ARCHIVE_PATH = path.join(__dirname, '../archive.html');
const POSTS_DIR = path.join(__dirname, '../posts');
const DOMAIN = 'https://alessandrosblog.it.eu.org';

function escapeHtml(unsafe) {
    if (!unsafe) return '';
    return String(unsafe)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
    });
}

function formatIsoDate(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return '';
    return date.toISOString().split('T')[0];
}

function getYear(dateStr) {
    if (!dateStr) return 'Undated';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return 'Undated';
    return String(date.getUTCFullYear());
}

function buildArchiveHtml(linkedPosts) {
    const groups = new Map();
    for (const post of linkedPosts) {
        const year = getYear(post.publishedAt);
        if (!groups.has(year)) {
            groups.set(year, []);
        }
        groups.get(year).push(post);
    }

    const sectionsHtml = [];
    for (const [year, yearPosts] of groups.entries()) {
        const itemsHtml = yearPosts
            .map((post) => {
                const href = `/posts/${escapeHtml(post.slug)}`;
                const title = escapeHtml(post.title);
                const isoDate = escapeHtml(formatIsoDate(post.publishedAt));
                const displayDate = escapeHtml(formatDate(post.publishedAt));
                return [
                    '          <li class="archive-item">',
                    `            <time class="archive-date" datetime="${isoDate}">${displayDate}</time>`,
                    `            <a class="archive-link" href="${href}">${title}</a>`,
                    '          </li>',
                ].join('\n');
            })
            .join('\n');

        sectionsHtml.push(
            [
                `      <section class="archive-year" aria-labelledby="year-${escapeHtml(year)}">`,
                `        <h2 id="year-${escapeHtml(year)}">${escapeHtml(year)}</h2>`,
                '        <ul class="archive-list">',
                itemsHtml,
                '        </ul>',
                '      </section>',
            ].join('\n')
        );
    }

    const canonicalUrl = `${DOMAIN}/archive`;
    const description = "Complete chronological archive of all posts on Alessandro's blog.";

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Archive — Alessandro's blog</title>
  <meta name="description" content="${escapeHtml(description)}">

  <link rel="canonical" href="${canonicalUrl}">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">

  <link rel="stylesheet" href="/assets/css/fonts.css">
  <link rel="stylesheet" href="/assets/css/style.css">
  <link rel="stylesheet" href="/assets/css/static-post.css">

  <style>
    .archive-year {
      margin-top: 2.5rem;
    }
    .archive-year h2 {
      font-family: var(--font-serif);
      font-size: 1.5rem;
      font-weight: 600;
      padding-bottom: 0.5rem;
      margin-bottom: 1rem;
      border-bottom: 1px solid var(--border);
    }
    .archive-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .archive-item {
      display: flex;
      align-items: baseline;
      gap: 1.25rem;
      padding: 0.6rem 0;
      border-bottom: 1px solid var(--border);
    }
    .archive-item:last-child {
      border-bottom: none;
    }
    .archive-date {
      flex: 0 0 9.5rem;
      font-size: 0.85rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--text-3);
      white-space: nowrap;
    }
    .archive-link {
      font-family: var(--font-serif);
      font-size: 1.15rem;
      color: var(--text);
      text-decoration: none;
    }
    .archive-link:hover {
      color: var(--accent);
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    @media (max-width: 640px) {
      .archive-item {
        flex-direction: column;
        gap: 0.25rem;
      }
      .archive-date {
        flex: none;
      }
    }
  </style>
</head>
<body class="static-post">
  <nav class="site-nav" aria-label="Site navigation">
    <div class="wrap">
      <a href="/" class="nav-brand" style="display:flex;align-items:center;gap:0.85rem;text-decoration:none;color:inherit;">
        <img src="/assets/logo.png" alt="" class="nav-avatar">
        <span class="nav-name">Alessandro's blog</span>
      </a>
    </div>
  </nav>

  <main class="static-main">
    <div class="wrap post-page-wrap">
      <header class="post-header">
        <h1>Archive</h1>
        <div class="post-info">
          <span>${linkedPosts.length} posts</span>
        </div>
      </header>

${sectionsHtml.join('\n\n')}

      <div class="read-more">
        <a href="/">← Back to home</a>
      </div>
    </div>
  </main>
</body>
</html>
`;
}

function generateArchive() {
    const isDryRun = process.argv.includes('--dry-run');

    console.log('Reading posts from:', POSTS_PATH);
    const postsData = JSON.parse(fs.readFileSync(POSTS_PATH, 'utf8'));

    if (!postsData.posts || !Array.isArray(postsData.posts)) {
        console.error('Error: posts.json must contain a top-level "posts" array.');
        process.exit(1);
    }

    const posts = [...postsData.posts];

    // Sort by publishedAt newest first, tie-break by slug for deterministic output
    posts.sort((a, b) => {
        const timeDiff = new Date(b.publishedAt) - new Date(a.publishedAt);
        if (timeDiff !== 0) return timeDiff;
        const slugA = a.slug || '';
        const slugB = b.slug || '';
        return slugA < slugB ? -1 : slugA > slugB ? 1 : 0;
    });

    const linkedPosts = [];
    let skippedCount = 0;

    for (const post of posts) {
        if (!post.slug) {
            console.warn(`Warning: Post missing slug: "${post.title}"`);
            skippedCount++;
            continue;
        }

        const htmlPath = path.join(POSTS_DIR, `${post.slug}.html`);
        if (!fs.existsSync(htmlPath)) {
            console.warn(`Warning: No static HTML for "${post.slug}" — skipping from archive`);
            skippedCount++;
            continue;
        }

        linkedPosts.push(post);
    }

    const html = buildArchiveHtml(linkedPosts);

    if (isDryRun) {
        console.log('--- Dry Run Output ---');
        console.log(html);
        console.log('--- End Dry Run ---');
    } else {
        fs.writeFileSync(ARCHIVE_PATH, html, 'utf8');
        console.log(`Archive written to ${ARCHIVE_PATH}`);
    }

    console.log('Summary:');
    console.log(`  Linked posts: ${linkedPosts.length}`);
    console.log(`  Skipped posts: ${skippedCount}`);
}

generateArchive();
