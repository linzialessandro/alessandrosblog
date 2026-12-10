# Alessandro's Blog

A minimalist static blog for sharing insights on AI, technology, and learning. Built with vanilla HTML, CSS, and JavaScript for maximum performance and simplicity.

🔗 **Live Site:** [alessandrosblog](https://alessandrosblog.it.eu.org/)

## Overview

This is a lightweight, static blog that prioritizes:
- **Performance**: No frameworks, no build steps for the main site
- **Privacy**: No cookies. Aggregate, cookieless Cloudflare Web Analytics, disclosed on the privacy page. Fonts and syntax highlighting are self-hosted.
- **Simplicity**: Pure HTML/CSS/JS with a clean, readable design
- **Quality**: Automated validation and semantic checks for content

## Project Structure

```
.
├── index.html              # SPA shell (homepage meta + WebSite JSON-LD + Atom link)
├── posts.json              # Blog posts source data (validated by blogq)
├── feed.xml                # Atom feed (latest 20 posts)
├── sitemap.xml             # SEO sitemap (prefers static post URLs)
├── api/                    # Static API endpoints for lazy loading
│   ├── index.json          # Metadata index of all posts (loaded on startup)
│   └── posts/              # Individual post JSON files (loaded on demand)
├── posts/                  # Pre-rendered HTML pages per post (crawlers / social)
├── assets/
│   ├── css/                # Design system and self-hosted font faces
│   ├── fonts/              # DM Sans and Playfair Display (SIL OFL)
│   ├── js/                 # SPA modules (store, router, renderer, build-id)
│   ├── vendor/prism/       # Prism 1.29.0 (MIT), self-hosted
│   └── pdfs/               # PDF versions of blog posts
├── docs/                   # Project documentation (OKF Knowledge Graph)
├── scripts/
│   ├── build-static-api.js     # Splits posts.json + writes BUILD_ID
│   ├── build-static-pages.js   # Pre-renders posts/{slug}.html
│   └── build-pdfs.mjs          # PDF generation (local; needs pandoc + xelatex)
├── tools/
│   ├── blogq/              # Posts validation tool (+ unit tests)
│   ├── generate-feed.js    # Atom feed generator
│   ├── generate-sitemap.js # Sitemap generator
│   └── compile-contrib-posts.js
└── .github/workflows/
    └── publish.yml         # CI: validate + regenerate API/pages/feed/sitemap
```

## Local Development

To view the blog locally, serve the directory using a simple HTTP server:

```bash
# Using Python 3
python3 -m http.server 8000

# Then visit http://localhost:8000
```

## Tools

### blogq - Blog Post Validator

A Python-based CLI tool for validating `posts.json` against a JSON schema and performing semantic checks.

**Features:**
- JSON schema validation (structure, required fields, data types)
- Semantic checks (slug format, duplicate detection, security validation)
- Validates `target="_blank"` links include `rel="noopener"` for security
- Checks for whitespace in tags and other quality issues

**Installation:**

```bash
# Create and activate a virtual environment (recommended)
python3 -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate

# Install blogq in editable mode
cd tools/blogq
pip install -e .
```

**Usage:**

```bash
# Validate posts.json
blogq check posts.json

# Get help
blogq --help
```

**Example output:**
```
ERROR <schema> /posts/5/slug: Slug violates policy.
WARN  my-post /posts/3/tags/0: Tag has leading/trailing whitespace.
```

### Sitemap Generator

A Node.js script to generate `sitemap.xml` from `posts.json`. It prefers static HTML files (`/posts/{slug}.html`) when present, otherwise falls back to hash routes (`/#post/...`).

**Usage:**

```bash
# Generate sitemap.xml
node tools/generate-sitemap.js

# Dry run (print to console without writing)
node tools/generate-sitemap.js --dry-run
```

### Atom Feed Generator

Produces `feed.xml` (Atom) from `posts.json`, linking to static post URLs and embedding full HTML content from the static API.

```bash
node tools/generate-feed.js
node tools/generate-feed.js --dry-run
```

The homepage advertises the feed via:

```html
<link rel="alternate" type="application/atom+xml" title="Alessandro's blog" href="feed.xml">
```

### Static HTML Pre-Renderer

Generates crawler-friendly `posts/{slug}.html` pages with title, description, Open Graph tags, canonical URL, and Article JSON-LD.

```bash
node scripts/build-static-pages.js
```

### Full publish pipeline

After changing `posts.json` (or accepting a contribution), regenerate artifacts in this order:

```bash
blogq check posts.json
node scripts/build-static-api.js      # API + BUILD_ID + index.html ?v= for CSS/JS
python3 scripts/build-og-images.py    # requires: pip install pillow
node scripts/build-static-pages.js
node tools/generate-feed.js
node tools/generate-sitemap.js
node tools/check-seo.js
node scripts/build-pdfs.mjs           # requires pandoc + xelatex
```

On push to `main`, `.github/workflows/publish.yml` rebuilds API/OG/pages/feed/sitemap, runs the SEO check, builds PDFs in a second job, and commits artifacts with `[skip gha]`.

`BUILD_ID` is a short content hash of `posts.json`. It cache-busts API fetches and SPA shell assets (`style.css`, `main.js`).

**After the first deploy of static pages:** submit `https://alessandrosblog.it.eu.org/sitemap.xml` in Google Search Console and request indexing for a few post URLs (see `docs/knowledge/workflows/seo.md`).

## Content Guidelines

When adding new blog posts to `posts.json`:

1. **Required fields**: `title`, `slug`, `publishedAt`, `summary`, `tags`, `content`, `source`
2. **Optional fields**: `sourceName` (e.g., "Anthropic News" instead of just the domain link)
3. **Slug format**: Lowercase letters, numbers, and hyphens only (e.g., `my-blog-post`)
4. **Date format**: ISO 8601 datetime (e.g., `2025-12-20T10:00:00Z`)
5. **Summary**: Maximum 600 characters
6. **Tags**: At least one tag, no duplicates, no leading/trailing whitespace
7. **External links**: Use `target="_blank" rel="noopener noreferrer"` for security

Always run `blogq check posts.json` before committing changes.

## Contributing

**Contributions are welcome!** 🎉

This blog is now open source, and I encourage contributions from the community. Whether you want to contribute features or content, please follow these guidelines:

### Contributing Features or Code

If you're interested in contributing to the codebase:

1. **Study the codebase thoroughly** before making changes
2. **Only contribute what you understand** - ensure you fully comprehend how your changes integrate with the existing architecture
3. **Respect the privacy-first philosophy** - no cookies and no advertising trackers. Cloudflare Web Analytics provides aggregate, cookieless statistics, which the privacy notice discloses. Do not add third-party fonts, CDNs, or other requests that the privacy notice does not describe.
4. Follow the existing code style and patterns
5. Test your changes locally before submitting
6. Run validation tools (e.g., `blogq`) to ensure quality

### Contributing Blog Posts

If you'd like to contribute a blog post:

**Content Guidelines:**

Posts should align with the blog's focus on **AI, technology, and learning**. Acceptable topics include:
- Artificial Intelligence and machine learning insights
- Technology trends, tools, and best practices
- Software development and engineering
- Learning experiences, tutorials, and educational content
- Research summaries and technical analysis

**Prohibited content:**
- Unlawful, illegal, or harmful content
- Spam, promotional content, or advertisements
- Offensive, discriminatory, or inflammatory material
- Topics unrelated to the blog's core philosophy
- Low-quality or AI-generated content without human insight

**Submission Process:**

We offer two frictionless ways to submit your work, directly accessible via the "Contribute" section on the blog's homepage:

1. **Submit via Web (Recommended)**: If you have a **free GitHub account**, you can submit your draft directly through the web browser. Click the "Submit a Post →" button on the website and select "Submit via GitHub Web Editor". It will open a pre-filled Markdown file in our repository. Simply replace the placeholder content with your article, and propose the new file!
2. **Submit via Email**: If you prefer not to use GitHub, you can send your draft via email to `alessandro.linzi.phd@icloud.com`. The link on the website will open your default email client with a pre-filled template.

**Manual / Advanced Submission:**

For users who want full control:
1. Fork the repository and clone it locally.
2. Draft your post as a `.md` file in `submissions/inbox/`.
3. Add the Front Matter (see below).
4. Submit a Pull Request.

**Draft Format Example:**

```markdown
---
title: My Insightful Post
summary: A brief summary of the post (max 600 chars).
tags: AI, Technology
source: https://example.com/source-article
sourceName: Example News
contributor: Your Name
publishedAt: 2025-12-25T10:00:00+01:00
slug: my-insightful-post
---

Here is the body of the post. You can use:
- Paragraphs
- ## Headers
- - Lists
- [Links](https://example.com)
- \`inline code\`
```

**Maintainer Instructions:**

To compile accepted drafts into `posts.json` and regenerate site artifacts:

1.  Move the draft to `submissions/accepted/`.
2.  Run the compiler:
    ```bash
    # Check what will happen
    node tools/compile-contrib-posts.js --dry-run
    
    # Compile and update posts.json (moves draft to processed/)
    node tools/compile-contrib-posts.js
    ```
3.  Validate and regenerate artifacts:
    ```bash
    blogq check posts.json
    node scripts/build-static-api.js
    python3 scripts/build-og-images.py
    node scripts/build-static-pages.js
    node tools/generate-feed.js
    node tools/generate-sitemap.js
    node tools/check-seo.js
    # optional locally: node scripts/build-pdfs.mjs
    ```
    Or push to `main` and let the publish workflow regenerate artifacts (including PDFs).


### General Guidelines

- Fix typos or improve content clarity
- Suggest new features or improvements
- Report bugs or issues
- Enhance the tooling or build process

Feel free to open an issue or submit a pull request on [GitHub](https://github.com/linzialessandro/alessandrosblog).

If you'd like to build a similar blog using this codebase, you're welcome to do so under the MIT license.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

Content © Alessandro Linzi.
