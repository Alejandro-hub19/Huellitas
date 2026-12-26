FROM nginx:1.27-alpine

# La imagen de nginx convierte /etc/nginx/templates/*.template en configuración
# al arrancar, cambiando ${CLIENTES_API_URL} por el valor de la variable.
# Por defecto apunta al contenedor del mismo Docker Compose; con máquinas
# virtuales se cambia a la IP de la VM (ver vm/compose.web.yml).
ENV CLIENTES_API_URL=http://clientes-api:8000

COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY index.html app.js styles.css /usr/share/nginx/html/
COPY huellitas/ /usr/share/nginx/html/huellitas/

EXPOSE 80
