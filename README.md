<div align="center">
  <h1>🧬 Exo-Helix</h1>
  <p><strong>Structural PDF Translation powered by Universal AI</strong></p>
  
  <p>
    <img src="https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
    <img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Framer_Motion-0055FF?style=for-the-badge&logo=framer&logoColor=white" alt="Framer Motion" />
  </p>
</div>

---

## 📖 Overview

**Exo-Helix** is a state-of-the-art PDF translation engine that feels like magic. Wait behind the days of copy-pasting text from PDFs and losing all your formatting. Exo-Helix extracts the exact coordinate layout of your document, sends the text through top-tier language models, and seamlessly rebuilds the PDF in your target language—keeping images, fonts, and spatial structures completely intact.

<br>

## ✨ Key Features

- **🧱 Structural Integrity**: Translates text while preserving the original PDF layout, font styles, and positioning.
- **🌐 Universal AI Providers**: Bring your own API keys. Natively supports the biggest LLM providers:
  - **Google Gemini** (gemini-2.5-flash, gemini-1.5-pro, etc.)
  - **OpenAI** (gpt-4o, gpt-4o-mini, etc.)
  - **Anthropic Claude** (claude-3-5-sonnet, claude-3-5-haiku, etc.)
- **⚡ Real-time Live Preview**: Watch the translation unfold. A built-in side-by-side PDF viewer updates your document instantly as each page finishes translating.
- **🎯 Smart Re-translation Tooling**: Spot a translation error on page 4? Type `4` into the targeted re-translate toolbar to fix that single page in seconds without reprocessing the entire document.
- **🛡 Safe Processing**: Your API keys never touch our servers. They are stored strictly in your browser's local memory to ensure maximum privacy and compliance.
- **🧠 Intelligent Caching**: The engine caches previously translated strings in memory. Correcting small mistakes or restarting a stopped translation skips redundant API calls, saving you time and API costs.

<br>

## 🚀 Getting Started

### Prerequisites

You need [Node.js](https://nodejs.org/) installed on your machine.
You will also need at least one valid API key from [Google AI Studio](https://aistudio.google.com/), [OpenAI Platform](https://platform.openai.com/), or [Anthropic Console](https://console.anthropic.com/).

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/exo-helix.git
   cd exo-helix
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. **Open the app:**
   Open [http://localhost:3000](http://localhost:3000) with your browser to see the application.

<br>

## 💡 How to Use

1. **Select your AI Provider**: Choose between Google Gemini, OpenAI, or Anthropic.
2. **Enter your API Key**: Paste your key. It's safe and runs entirely client-side.
3. **Select target language**: Choose the language you wish to translate the document into.
4. **Upload a PDF**: Drag and drop or browse for a PDF file.
5. **Translate**: Click **Translate Now**. The left panel will show progress, while the right panel gives you a real-time view of the newly formed PDF.
6. **Tweak & Download**: If any page isn't perfect, use the Re-translate tool below the viewer to retry specific pages. When you are happy with the result, click **Download PDF**.

<br>

## 🛠️ Tech Stack

- **Framework**: Next.js (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Animations**: Framer Motion
- **Icons**: Lucide React
- **Core AI**: `@google/generative-ai`, `openai`, `@anthropic-ai/sdk`
- **PDF Processing**: Custom layout mapping and embedding engines

<br>

---
<div align="center">
  <i>Built for structural integrity. Precision. Control.</i>
</div>
