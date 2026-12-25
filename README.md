<h1>Voice of the People (VotP)</h1>

Disclaimer: Code generation was assisted by Claude and Gemini at the request of Gronuk Labs, Inc. because Gronuk hates javascript today.

<b>Bring back the classic YouTube 5-star rating system and see what modern QoL we can add. <br>
Voice of the People (VotP) is a lightweight browser extension for Chrome and Edge that lets you rate YouTube videos and see community averages.</b>

Installation (Takes 30 Seconds)

1. Download the latest VotP-extension.zip from the Releases page.
2. Unzip the downloaded file into a folder on your computer (keep this folder somewhere safe, like your Documents folder, so the extension stays active).
3. Open Chrome or Edge and go to chrome://extensions (or edge://extensions).
4. Turn on Developer mode using the toggle in the top-right corner.
5. Click Load unpacked and select the unzipped folder.

How to Use

1. Open any video on YouTube.
2. Click the VotP icon in your browser's extensions toolbar (pin it for easy access).
3. Click Dislike or 1 to 5 stars to submit or update your rating and view the community score:

    ![VotP Extension Preview](.github/assets/operation.01.png)
4. Click ">>" to expand ratings breakdown:

    ![VotP Extension Preview](.github/assets/operation.02.png)
5. Click the dots for options:

    ![VotP Extension Preview](.github/assets/operation.03.png)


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

Roadmap(unsorted)

1. Chrome Web Store & Edge Add-ons store publishing (one-click install without Developer mode)
2. User sign-in / account linking
3. Enhanced rate limiting and anti-spam protections
4. Data deletion controls for users
5. Firefox Add-on build
6. User profile(ie. voting record) visibility sharing all or specific communities(tbd)
7. User recommendations to communities for vids not rated by your community(tbd)