# Contexte de build : racine du dépôt. Pas de npm, Playwright ou modèle en production.
FROM node:24-bookworm-slim
WORKDIR /app/clinamen
RUN mkdir -p /data && chown node:node /data
COPY clinamen/package.json ./
COPY clinamen/src/hasard.js clinamen/src/solfege.js ./src/
COPY clinamen/src/son/perception.js ./src/son/
COPY clinamen/atelier/place-vide/attente.mjs clinamen/atelier/place-vide/table.mjs clinamen/atelier/place-vide/futurs.mjs ./atelier/place-vide/
COPY clinamen/atelier/foret/fruit.mjs clinamen/atelier/foret/chambre.mjs clinamen/atelier/foret/bois.mjs clinamen/atelier/foret/gravure.mjs clinamen/atelier/foret/nerf.mjs clinamen/atelier/foret/membrane.mjs ./atelier/foret/
COPY clinamen/atelier/foret/temoins/hiver-long.json ./atelier/foret/temoins/
COPY clinamen/atelier/veille/seuil.html clinamen/atelier/veille/bois.css clinamen/atelier/veille/public.mjs clinamen/atelier/veille/echo.mjs clinamen/atelier/veille/fauteuils.mjs clinamen/atelier/veille/reserve.mjs clinamen/atelier/veille/fil.mjs clinamen/atelier/veille/serveur.mjs ./atelier/veille/
# Le volume doit être inscriptible par uid 1000. Un déploiement n'est jamais une graine.
USER node
ENV NODE_ENV=production SOL=/data/veille.sqlite PORT=4190
EXPOSE 4190
CMD ["node", "atelier/veille/serveur.mjs"]
