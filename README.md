# Pipedrive Sync Assignment

A TypeScript script to sync a person to Pipedrive.

## Prerequisites
- Node.js 18+ and pnpm
- Pipedrive API access

## Setup
1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Create a .env file (this is gitignored) with your keys:
   ```env
   PIPEDRIVE_API_KEY=your_api_key_here
   PIPEDRIVE_COMPANY_DOMAIN=your_company_subdomain
   ```
   - Example: if your Pipedrive URL is https://myteam.pipedrive.com, use myteam for PIPEDRIVE_COMPANY_DOMAIN.
   - Do not quote values and avoid spaces around =.

3. (Optional) Adjust input/mapping files:
   - Data: [src/mappings/inputData.json](src/mappings/inputData.json)
   - Mappings: [src/mappings/mappings.json](src/mappings/mappings.json)
   - Entry point: [src/index.ts](src/index.ts)

## Run
- Development:
  ```bash
  pnpm dev
  ```
- Build and run:
  ```bash
  pnpm build
  pnpm start
  ```

## Notes
- .env is already listed in [.gitignore](.gitignore) and will not be committed.
- Missing or invalid API keys will cause a clear validation