# Quel temps faisait-il ?

Le temps qu'il a fait en France, par commune, sur les relevés de stations Météo-France (API DPClim). 
Front statique SvelteKit + D3, proxy Cloudflare Worker pour le token et le polling.

## Setup
1. **Worker**:
   ```
   cd worker
   npx wrangler deploy                # définir un subdomain pour le worker
   npx wrangler secret put MF_TOKEN   # API key pour https://portail-api.meteofrance.fr/web/fr/api/DonneesPubliquesClimatologie
   ```
2. Reporte l'URL du worker dans `src/lib/config.js` (`API_BASE`).
3. **Front** : `npm install && npm run dev`

