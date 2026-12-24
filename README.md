Voice of the People (VotP)

Gronuk Labs, Inc.
Disclaimer: Code generation was assisted by Claude, an AI model made by Anthropic, at the request of Gronuk Labs, Inc.
Bring back the classic YouTube 5-star rating system. Voice of the People (VotP) is a lightweight browser extension for Chrome and Edge that lets you rate YouTube videos and see community averages.

Installation (Takes 30 Seconds)

1. Download the latest VotP-extension.zip from the Releases page.
2. Unzip the downloaded file into a folder on your computer (keep this folder somewhere safe, like your Documents folder, so the extension stays active).
3. Open Chrome or Edge and go to chrome://extensions (or edge://extensions).
4. Turn on Developer mode using the toggle in the top-right corner.
5. Click Load unpacked and select the unzipped folder.

How to Use

1. Open any video on YouTube.
2. Click the VotP icon in your browser's extensions toolbar (pin it for easy access).
3. Click 1 to 5 stars to submit or update your rating and view the community score.

For Developers & Self-Hosting

The backend API lives in the cloud/ directory and runs on Cloudflare Workers and Cloudflare D1.

Local Development

1. Clone the repository:bash
git clone https://github.com/gronuk/VotP.git
Use code with caution.
2. Install dependencies and start the local Cloudflare Worker:bash
cd VotP/cloud
npm install
npx wrangler dev
Use code with caution.
3. Run the API contract tests from the repo root:bash
node api/contract-test.mjs
Use code with caution.

Roadmap

• Chrome Web Store & Edge Add-ons store publishing (one-click install without Developer mode)
• User sign-in / account linking
• Enhanced rate limiting and anti-spam protections
• Data deletion controls for users
• Firefox Add-on build