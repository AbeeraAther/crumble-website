# Crumble — website + kitchen board

One small Python server (standard library only, no installs) serves the shop, the kitchen board and the orders API, with orders stored in SQLite.

## Run locally

```
python server.py
```

- Website: http://localhost:5191
- Kitchen board: http://localhost:5191/kitchen (PIN from the `CRUMBLE_PIN` environment variable, default `1234`)

## Deploy

`render.yaml` deploys it as one web service on Render. Set `CRUMBLE_PIN` there to a private PIN.
