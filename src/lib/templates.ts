export interface LatexTemplate {
  id: string;
  name: string;
  description: string;
  code: string;
}

export const DEFAULT_LATEX_CODE = `\\documentclass[11pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath,amssymb}
\\usepackage{graphicx}
\\usepackage{hyperref}

\\title{\\textbf{Welcome to TeXSpace}}
\\author{Collaborative LaTeX Document}
\\date{\\today}

\\begin{document}

\\maketitle

\\begin{abstract}
TeXSpace is a sleek, modern collaborative LaTeX editor with real-time synchronization, instant PDF preview, and seamless cloud backup. Share the URL with colleagues to edit simultaneously.
\\end{abstract}

\\section{Introduction}
Real-time collaborative editing is powered by conflict-free replicated data types (CRDTs) with \\textbf{Yjs}. All collaborators can view each other's live cursors and type together in real time.

\\section{Mathematics Demonstration}
LaTeX excels at typesetting complex mathematics. For example, Euler's identity relates five fundamental constants:
\\begin{equation}
    e^{i\\pi} + 1 = 0
\\end{equation}

The Cauchy-Schwarz inequality states that for all vectors $u$ and $v$ in an inner product space:
\\begin{equation}
    |\\langle u, v \\rangle|^2 \\leq \\langle u, u \\rangle \\cdot \\langle v, v \\rangle
\\end{equation}

We can also write integral equations:
\\begin{equation}
    \\int_{-\\infty}^{\\infty} e^{-x^2} \\, dx = \\sqrt{\\pi}
\\end{equation}

\\section{Key Features}
\\begin{itemize}
    \\item \\textbf{Real-Time Sync:} Instant peer-to-peer and cloud synchronization.
    \\item \\textbf{Monochrome Aesthetic:} Clean, distraction-free writing environment.
    \\item \\textbf{Fast PDF Compilation:} One-click compile or press \\texttt{Ctrl+Enter}.
    \\item \\textbf{Room Isolation:} Secure document rooms with unique shareable links.
\\end{itemize}

\\end{document}
`;

export const TEMPLATES: LatexTemplate[] = [
  {
    id: "article",
    name: "Standard Article",
    description: "Standard clean document for papers, essays, and notes.",
    code: DEFAULT_LATEX_CODE,
  },
  {
    id: "math",
    name: "Mathematics & Homework",
    description: "Formulas, theorems, lemmas, and aligned equations.",
    code: `\\documentclass[12pt]{article}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage{geometry}
\\geometry{a4paper, margin=1in}

\\newtheorem{theorem}{Theorem}
\\newtheorem{lemma}[theorem]{Lemma}

\\title{Mathematics Notes & Problem Set}
\\author{Student Name}
\\date{\\today}

\\begin{document}
\\maketitle

\\section{Linear Algebra}
Let $A \\in \\mathbb{R}^{n \\times n}$ be a symmetric matrix. By the Spectral Theorem:
\\begin{equation}
    A = Q \\Lambda Q^T
\\end{equation}
where $Q$ is orthogonal and $\\Lambda$ is diagonal with eigenvalues $\\lambda_1, \\dots, \\lambda_n$.

\\section{Calculus \& Analysis}
\\begin{theorem}[Fundamental Theorem of Calculus]
If $f$ is continuous on $[a, b]$ and $F$ is an antiderivative of $f$, then:
\\begin{equation}
    \\int_a^b f(x)\\,dx = F(b) - F(a)
\\end{equation}
\\end{theorem}

\\end{document}
`,
  },
  {
    id: "beamer",
    name: "Beamer Presentation",
    description: "Slide deck for talks and presentations.",
    code: `\\documentclass{beamer}
\\usetheme{Madrid}
\\usecolortheme{beaver}

\\title{TeXSpace Presentation}
\\subtitle{Collaborative LaTeX in Real Time}
\\author{Research Team}
\\date{\\today}

\\begin{document}

\\begin{frame}
\\titlepage
\\end{frame}

\\begin{frame}{Project Motivation}
\\begin{itemize}
    \\item Real-time collaboration without complex setup
    \\item Seamless synchronization via Yjs CRDTs
    \\item Instant PDF compilation and preview
\\end{itemize}
\\end{frame}

\\begin{frame}{Mathematics on Slides}
\\[
    \\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}, \\quad
    \\nabla \\times \\mathbf{B} - \\frac{1}{c^2}\\frac{\\partial \\mathbf{E}}{\\partial t} = \\mu_0 \\mathbf{J}
\\]
\\end{frame}

\\end{document}
`,
  },
  {
    id: "cheatsheet",
    name: "Formula Cheatsheet",
    description: "Multi-column compact cheatsheet for formulas.",
    code: `\\documentclass[10pt,landscape]{article}
\\usepackage{multicol}
\\usepackage[landscape,margin=0.5in]{geometry}
\\usepackage{amsmath,amssymb}

\\begin{document}
\\begin{multicols*}{3}
\\section*{Essential Identities}
$\\sin^2 x + \\cos^2 x = 1$ \\\\
$\\tan x = \\frac{\\sin x}{\\cos x}$ \\\\
$e^{x} = \\sum_{n=0}^{\\infty} \\frac{x^n}{n!}$

\\section*{Derivatives}
$\\frac{d}{dx} [x^n] = n x^{n-1}$ \\\\
$\\frac{d}{dx} [\\ln x] = \\frac{1}{x}$ \\\\
$\\frac{d}{dx} [e^x] = e^x$

\\section*{Integrals}
$\\int x^n \\, dx = \\frac{x^{n+1}}{n+1} + C$ \\\\
$\\int \\frac{1}{x} \\, dx = \\ln|x| + C$
\\end{multicols*}
\\end{document}
`,
  },
];
