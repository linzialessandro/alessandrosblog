import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync, execSync } from "child_process";

const REPO_ROOT = process.cwd();
const POSTS_JSON = path.join(REPO_ROOT, "posts.json");
const PDFS_DIR = path.join(REPO_ROOT, "assets", "pdfs");

if (!fs.existsSync(PDFS_DIR)) fs.mkdirSync(PDFS_DIR, { recursive: true });

function getPublishedAt(post) {
  return post.publishedAt || post.publishedat || "";
}

function normalizePostsJson(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.posts)) return data.posts;
  return [];
}

function stripReadMoreParagraphs(html) {
  if (!html) return "";
  return html.replace(/<p[^>]*>\s*read more here[\s\S]*?<\/p>/gi, "");
}

function latexEscapeTitle(s) {
  return (s ?? "")
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/[{]/g, "\\{")
    .replace(/[}]/g, "\\}")
    .replace(/[$]/g, "\\$")
    .replace(/[%]/g, "\\%")
    .replace(/[#]/g, "\\#")
    .replace(/[_]/g, "\\_")
    .replace(/[&]/g, "\\&")
    .replace(/\^/g, "\\textasciicircum{}")
    .replace(/~/g, "\\textasciitilde{}");
}

function toLatexBodyViaPandoc(html) {
  let latex = execSync("pandoc -f html -t latex --wrap=none --no-highlight", {
    input: html,
    encoding: "utf-8",
  });
  // Pandoc 3.x emits \def\LTcaptype{none} so uncaptioned tables
  // do not increment a counter. memoir's longtable treats LTcaptype
  // as a counter name and then errors with "No counter 'none'".
  latex = latex.replace(/\\def\\LTcaptype\{none\}/g, "");
  return breakableInlineCode(latex);
}

// Let inline code break after underscores, dots, slashes, and hyphens, so long identifiers
// in prose move to the next line instead of running past the margin.
// Command names inside the code (for example \textless{} or \_) are skipped,
// except \_ itself, which is the underscore.
function breakableInlineCode(latex) {
  const tag = "\\texttt{";
  let out = "";
  let i = 0;
  for (;;) {
    const j = latex.indexOf(tag, i);
    if (j < 0) {
      out += latex.slice(i);
      return out;
    }
    out += latex.slice(i, j + tag.length);
    let k = j + tag.length;
    let depth = 1;
    let body = "";
    while (k < latex.length && depth > 0) {
      const ch = latex[k];
      if (ch === "\\") {
        const next = latex[k + 1] ?? "";
        if (/[A-Za-z]/.test(next)) {
          let m = k + 1;
          while (m < latex.length && /[A-Za-z]/.test(latex[m])) m++;
          body += latex.slice(k, m);
          k = m;
          continue;
        }
        body += latex.slice(k, k + 2);
        if (next === "_") body += "\\allowbreak{}";
        k += 2;
        continue;
      }
      if (ch === "{") depth++;
      if (ch === "}") depth--;
      if (depth === 0) break;
      body += ch;
      if (ch === "." || ch === "/" || ch === "-") body += "\\allowbreak{}";
      k++;
    }
    out += body + "}";
    i = k + 1;
  }
}

function memoirDoc({ title, bodyLatex }) {
  return String.raw`\documentclass[11pt,a4paper,oneside]{memoir}

% Unicode via XeLaTeX. Text stays TeX Gyre Pagella. Code is DejaVu Sans Mono
% because Inconsolata has no Greek, operators, or combining marks used in posts.
% Pagella also lacks superscripts ⁰⁴⁶⁸⁹; those fall back to DejaVu Serif.
% microtype is omitted: its Palatino setup errors on those active characters.
\usepackage{fontspec}
\setmainfont{TeX Gyre Pagella}
\setmonofont{DejaVu Sans Mono}[Scale=MatchLowercase]
\newfontfamily\supfallback{DejaVu Serif}
\usepackage{newunicodechar}
\newunicodechar{⁰}{{\supfallback ⁰}}
\newunicodechar{⁴}{{\supfallback ⁴}}
\newunicodechar{⁶}{{\supfallback ⁶}}
\newunicodechar{⁸}{{\supfallback ⁸}}
\newunicodechar{⁹}{{\supfallback ⁹}}

% Layout (memoir-native)
\setlrmarginsandblock{1.15in}{1.15in}{*}
\setulmarginsandblock{1.0in}{1.0in}{*}
\checkandfixthelayout

% No headers/footers/page numbers
\pagestyle{empty}

% Paragraph style
\setlength{\parindent}{0pt}
\setlength{\parskip}{0.55\baselineskip}

% Pandoc helpers
\usepackage{longtable}
\usepackage{booktabs}
\usepackage{xcolor}
\usepackage[hidelinks]{hyperref}
% Allow long URLs / path segments to break at line ends (needs texlive-latex-extra / xurl)
\usepackage{xurl}
% Wrap long lines in code blocks instead of letting them run off the page.
% Continuation lines keep the original indentation plus a hanging indent.
\usepackage{fvextra}
\RecustomVerbatimEnvironment{verbatim}{Verbatim}{%
  breaklines,
  breakanywhere,
  breakautoindent=true,
  breakindent=2em,
  breaksymbolleft={},
}
\providecommand{\tightlist}{%
  \setlength{\itemsep}{0pt}\setlength{\parskip}{0pt}}

% Logo stamp
\usepackage{eso-pic}
\usepackage{graphicx}
\AddToShipoutPictureBG{%
  \AtPageUpperLeft{%
    \raisebox{-1.5cm}{\hspace{\paperwidth}\hspace{-2.5cm}\includegraphics[width=1.5cm]{logo.png}}%
  }
}

% Allow a loose line rather than an overfull one when a long word or code token
% cannot fit; used only on an extra pass, so normal paragraphs are unchanged.
\setlength{\emergencystretch}{3em}

\begin{document}

{\Large\bfseries ${latexEscapeTitle(title)}\par}
\vspace{1.25em}

${bodyLatex}

\end{document}
`;
}

function main() {
  const data = JSON.parse(fs.readFileSync(POSTS_JSON, "utf-8"));
  const posts = normalizePostsJson(data);

  posts.sort((a, b) => new Date(getPublishedAt(b)) - new Date(getPublishedAt(a)));

  console.log(`Found ${posts.length} posts. Generating missing PDFs only...\n`);

  const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), "alessandrosblog-pdf-"));

  let ok = 0;
  let skipped = 0;
  let fail = 0;

  for (const post of posts) {
    const slug = post.slug;
    const title = post.title || "Untitled";
    const contentHtml = post.content || "";

    if (!slug) {
      console.warn("Skipping post without slug\n");
      continue;
    }

    const outPdf = path.join(PDFS_DIR, `${slug}.pdf`);

    // Skip rule: if the PDF already exists, do nothing.
    if (fs.existsSync(outPdf)) {
      console.log(`Skipping: ${slug}.pdf (already exists)\n`);
      skipped++;
      continue;
    }

    console.log(`Building: ${slug}.pdf`);

    const jobDir = fs.mkdtempSync(path.join(baseTmp, `${slug}-`));
    const texPath = path.join(jobDir, `${slug}.tex`);
    const pdfPath = path.join(jobDir, `${slug}.pdf`);

    try {
      const filteredHtml = stripReadMoreParagraphs(contentHtml);
      const bodyLatex = toLatexBodyViaPandoc(filteredHtml);
      const fullTex = memoirDoc({ title, bodyLatex });

      fs.writeFileSync(texPath, fullTex, "utf-8");

      // Copy logo
      const logoSrc = path.join(REPO_ROOT, "assets", "logo.png");
      if (fs.existsSync(logoSrc)) {
        fs.copyFileSync(logoSrc, path.join(jobDir, "logo.png"));
      }

      execFileSync("xelatex", ["-halt-on-error", "-interaction=nonstopmode", `${slug}.tex`], {
        cwd: jobDir,
        stdio: "inherit",
      });

      if (!fs.existsSync(pdfPath)) throw new Error("xelatex did not produce a PDF");
      fs.copyFileSync(pdfPath, outPdf);

      console.log(`  ✓ Created pdfs/${slug}.pdf\n`);
      ok++;
    } catch (e) {
      console.error(`  ✗ Failed for ${slug}: ${e.message}`);
      console.error(`  ↳ Temp dir (inspect .log): ${jobDir}\n`);
      fail++;
    }
  }

  console.log(`Done. ${ok} PDFs created, ${skipped} skipped, ${fail} failed.`);
  if (fail > 0) process.exitCode = 1;
}

main();