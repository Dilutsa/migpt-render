FROM idootop/mi-gpt:latest

WORKDIR /app

COPY .migpt.js /app/.migpt.js
COPY render-start.mjs /app/render-start.mjs

ENTRYPOINT []
CMD ["node", "/app/render-start.mjs"]
