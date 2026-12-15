# Architecture

```mermaid
flowchart LR
    Browser["React / Vercel"] -->|"POST /analyses"| API["FastAPI / Render"]
    API --> Service["Analysis service"]
    Service -->|"Public PR metadata and file changes"| GitHub["GitHub REST API"]
    Service -->|"Bounded diff excerpts"| AI["OpenAI"]
    Service -->|"No key or usable AI response"| Rules["Local rules"]
    Service -->|"Store result"| DB[("PostgreSQL / Neon")]
    Service -->|"Typed result + analysis source"| API
```

## Design decisions

- **One response contract.** Pydantic validates requests and AI-generated review fields. The local path returns the same response shape and labels the result `local`, so the UI never has to present a heuristic as an AI review.
- **Public data only.** The GitHub client calls a fixed upstream API host and checks the target repository's visibility before requesting diffs. Database records are not exposed through a public history endpoint. Credentials stay on the API server.
- **Bounded review context.** GitHub file previews are truncated before they enter the model prompt, and results are review suggestions, not proof that tests ran. PR content is treated as untrusted data, not instructions.
- **Reproducible checks.** Route tests use simulated provider responses and verify persistence; CI uses a disposable PostgreSQL service plus a frontend build. The local test suite does not require access to any deployed service.

## Demo tradeoffs

The quota is shared by visitors on the same process and resets if that process restarts. It is not a per-user limit or a hard budget across multiple instances. Diff coverage is intentionally bounded; large PRs may need a manual review beyond the files and excerpts examined. The app initializes its demo schema at startup. Before supporting multiple instances or changing the schema, use a shared quota store and versioned migrations rather than expanding startup table creation.
